'use strict';

// Build-worker diagnostics only. Never collect environment values, command lines,
// process lists, private paths, heap dumps, or the contents of JVM crash reports.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');

const DIRECTORY = path.resolve(__dirname, '../build-diagnostics/android-memory');
const SAMPLES = path.join(DIRECTORY, 'samples.jsonl');
const SUMMARY = path.join(DIRECTORY, 'summary.json');
const STOP = path.join(DIRECTORY, '.stop');
const DONE = path.join(DIRECTORY, '.done');
const LOCK = path.join(DIRECTORY, '.lock');
const INTERVAL_MS = 30000;
const MAX_LIFETIME_MS = 2 * 60 * 60 * 1000;
const MAX_GROUPS = 8;
const COUNTERS = ['low', 'high', 'max', 'oom', 'oom_kill', 'oom_group_kill', 'failcnt', 'under_oom'];
const SYSTEM_KEYS = ['totalMiB', 'availableMiB', 'freeMiB', 'swapTotalMiB', 'swapFreeMiB'];
const GROUP_KEYS = ['currentMiB', 'kernelPeakMiB', 'limitMiB', 'swapMiB'];
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const mib = value => number(value) === null ? null : Math.round(value / 1048576 * 10) / 10;
function read(file) { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } }
function scalar(file) {
  const value = read(file)?.trim();
  // v1 uses huge sentinel values for an unlimited allocation.
  return value && /^\d+$/.test(value) && Number(value) < 2 ** 60 ? Number(value) : null;
}
function parseCounters(text) {
  const values = {};
  for (const line of (text || '').split('\n')) {
    const match = /^([a-z_]+)\s+(\d+)$/.exec(line.trim());
    if (match && COUNTERS.includes(match[1])) values[match[1]] = Number(match[2]);
  }
  return values;
}
function parseMeminfo(text) {
  const names = {MemTotal: 'totalMiB', MemAvailable: 'availableMiB', MemFree: 'freeMiB', SwapTotal: 'swapTotalMiB', SwapFree: 'swapFreeMiB'};
  const values = Object.fromEntries(SYSTEM_KEYS.map(key => [key, null]));
  for (const line of (text || '').split('\n')) {
    const match = /^(\w+):\s+(\d+)\s+kB$/.exec(line.trim());
    if (match && names[match[1]]) values[names[match[1]]] = mib(Number(match[2]) * 1024);
  }
  return values;
}
function discoverGroups() {
  const memberships = (read('/proc/self/cgroup') || '').split('\n').map(line => line.split(':'));
  const mounts = (read('/proc/self/mountinfo') || '').split('\n');
  const found = [];
  const decode = value => value.replace(/\\([0-7]{3})/g, (_, digits) => String.fromCharCode(parseInt(digits, 8)));
  for (const line of mounts) {
    const [left, right] = line.split(' - ');
    if (!right) continue;
    const details = right.split(' ');
    const kind = details[0] === 'cgroup2' ? 'v2' : details[0] === 'cgroup' && details.slice(1).join(',').split(',').includes('memory') ? 'v1' : null;
    if (!kind) continue;
    const fields = left.split(' ');
    const mountRoot = decode(fields[3]);
    const mountPoint = decode(fields[4]);
    const member = memberships.find(parts => kind === 'v2' ? parts[0] === '0' && parts[1] === '' : parts[1]?.split(',').includes('memory'));
    const memberPath = member?.slice(2).join(':');
    let candidate = mountPoint;
    if (memberPath && (memberPath === mountRoot || memberPath.startsWith(mountRoot === '/' ? '/' : `${mountRoot}/`))) {
      const relative = path.relative(mountRoot, memberPath);
      if (relative !== '..' && !relative.startsWith(`..${path.sep}`)) candidate = path.join(mountPoint, relative);
    }
    let level = 0;
    // Accessible ancestors can hold the actual worker limit when the child has none.
    while (candidate === mountPoint || candidate.startsWith(`${mountPoint}/`)) {
      if (read(path.join(candidate, kind === 'v2' ? 'memory.current' : 'memory.usage_in_bytes')) !== null && !found.some(group => group.directory === candidate)) {
        found.push({directory: candidate, kind, scope: candidate === mountPoint ? 'mount-root' : level === 0 ? 'self' : 'ancestor', level});
      }
      if (candidate === mountPoint) break;
      candidate = path.dirname(candidate);
      level++;
    }
  }
  // Keep the closest groups and the outermost accessible group if deeply nested.
  const groups = found.length <= MAX_GROUPS ? found : [...found.slice(0, MAX_GROUPS - 1), found[found.length - 1]];
  return groups.map((group, index) => ({...group, id: `cgroup-${index}`}));
}
function sampleGroup(group) {
  const at = name => path.join(group.directory, name);
  const v2 = group.kind === 'v2';
  const events = parseCounters(read(at(v2 ? 'memory.events' : 'memory.oom_control')));
  if (!v2) events.failcnt = scalar(at('memory.failcnt'));
  return {
    id: group.id, kind: group.kind, scope: group.scope, level: group.level,
    currentMiB: mib(scalar(at(v2 ? 'memory.current' : 'memory.usage_in_bytes'))),
    kernelPeakMiB: mib(scalar(at(v2 ? 'memory.peak' : 'memory.max_usage_in_bytes'))),
    limitMiB: mib(scalar(at(v2 ? 'memory.max' : 'memory.limit_in_bytes'))),
    swapMiB: v2 ? mib(scalar(at('memory.swap.current'))) : null,
    counters: events,
  };
}
function sanitized(record) {
  if (!record || number(record.elapsedSeconds) === null) return null;
  const system = Object.fromEntries(SYSTEM_KEYS.map(key => [key, number(record.system?.[key])]));
  const groups = (Array.isArray(record.cgroups) ? record.cgroups : []).slice(0, MAX_GROUPS).flatMap(group => {
    if (!/^cgroup-[0-7]$/.test(group?.id) || !['v1', 'v2'].includes(group.kind)) return [];
    return [{id: group.id, kind: group.kind, scope: ['self', 'ancestor', 'mount-root'].includes(group.scope) ? group.scope : 'unavailable', level: number(group.level),
      ...Object.fromEntries(GROUP_KEYS.map(key => [key, number(group[key])])),
      counters: Object.fromEntries(COUNTERS.filter(key => number(group.counters?.[key]) !== null).map(key => [key, group.counters[key]]))}];
  });
  return {elapsedSeconds: record.elapsedSeconds, system, cgroups: groups};
}
function summarize(rawRecords) {
  const records = rawRecords.map(sanitized).filter(Boolean);
  if (!records.length) return {status: 'unavailable', sampleCount: 0, note: 'No readable diagnostic samples. This does not establish the cause of the build result.'};
  const finite = values => values.filter(value => number(value) !== null);
  const max = values => { const usable = finite(values); return usable.length ? Math.max(...usable) : null; };
  const min = values => { const usable = finite(values); return usable.length ? Math.min(...usable) : null; };
  const first = records[0];
  const last = records[records.length - 1];
  const ids = [...new Set(records.flatMap(record => record.cgroups.map(group => group.id)))];
  const cgroups = ids.map(id => {
    const values = records.flatMap(record => record.cgroups.filter(group => group.id === id));
    const start = values[0];
    const end = values[values.length - 1];
    const deltas = Object.fromEntries(COUNTERS.filter(key => key !== 'under_oom').map(key => {
      const a = number(start.counters[key]);
      const b = number(end.counters[key]);
      return [key, a !== null && b !== null && b >= a ? b - a : null];
    }));
    return {id, kind: start.kind, scope: start.scope, level: start.level, start, end,
      sampledPeakMiB: max(values.map(value => value.currentMiB)), kernelPeakMiB: max(values.map(value => value.kernelPeakMiB)), countersDelta: deltas};
  });
  // At most 20 representative records in console output, retaining first and last.
  const selected = records.length <= 20 ? records : Array.from({length: 20}, (_, i) => records[Math.round(i * (records.length - 1) / 19)]);
  return {status: 'recorded', sampleCount: records.length, elapsedSeconds: last.elapsedSeconds, systemStart: first.system, systemEnd: last.system,
    systemMinimumAvailableMiB: min(records.map(record => record.system.availableMiB)),
    systemSampledPeakUsedMiB: max(records.map(record => record.system.totalMiB !== null && record.system.availableMiB !== null ? record.system.totalMiB - record.system.availableMiB : null)),
    cgroupStatus: cgroups.length ? 'accessible' : 'unavailable', cgroups, samples: selected,
    note: 'System memory may describe the host. Cgroup scope is reported separately; ancestor counters can include sibling workloads. Null means unavailable or reset. No OOM counter increase does not rule out an abrupt kill, JVM OOM, or an inaccessible limit.'};
}
function readSamples() {
  const text = read(SAMPLES) || '';
  return text.split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
}
function writeSummary(print) {
  const summary = summarize(readSamples());
  fs.writeFileSync(SUMMARY, `${JSON.stringify(summary, null, 2)}\n`, {mode: 0o600});
  if (print) console.log(`[android-build-diagnostics] ${JSON.stringify(summary)}`);
}
async function sampler() {
  const started = Date.now();
  const groups = discoverGroups();
  let lastSample = -INTERVAL_MS;
  const append = () => {
    const record = {elapsedSeconds: Math.round((Date.now() - started) / 1000), system: parseMeminfo(read('/proc/meminfo')), cgroups: groups.map(sampleGroup)};
    fs.appendFileSync(SAMPLES, `${JSON.stringify(record)}\n`, {mode: 0o600});
    // Preserve a sanitized partial summary if Gradle or the whole worker is killed.
    writeSummary(false);
    lastSample = Date.now() - started;
  };
  try {
    append();
    while (!fs.existsSync(STOP) && Date.now() - started < MAX_LIFETIME_MS) {
      await delay(1000);
      if (Date.now() - started - lastSample >= INTERVAL_MS) append();
    }
    append();
  } finally {
    fs.writeFileSync(DONE, '', {mode: 0o600});
    fs.rmSync(LOCK, {recursive: true, force: true});
  }
}
async function main(mode, environment = process.env) {
  if (environment.EAS_BUILD_PLATFORM !== 'android' || environment.PETRIVERSE_BUILD_DIAGNOSTICS !== '1') return;
  try {
    if (mode === 'start') {
      fs.mkdirSync(DIRECTORY, {recursive: true, mode: 0o700});
      try { fs.mkdirSync(LOCK); } catch (error) { if (error.code === 'EEXIST') return; throw error; }
      for (const file of [STOP, DONE, SAMPLES, SUMMARY]) fs.rmSync(file, {force: true});
      const child = spawn(process.execPath, [__filename, 'sample'], {detached: true, stdio: 'ignore', env: environment});
      child.on('error', () => { try { fs.rmSync(LOCK, {recursive: true, force: true}); } catch {} });
      child.unref();
      console.log('[android-build-diagnostics] Memory sampling started (30-second interval, two-hour maximum).');
    } else if (mode === 'sample') {
      await sampler();
    } else if (mode === 'stop') {
      fs.mkdirSync(DIRECTORY, {recursive: true, mode: 0o700});
      fs.writeFileSync(STOP, '', {mode: 0o600});
      for (let attempts = 0; attempts < 4 && fs.existsSync(LOCK) && !fs.existsSync(DONE); attempts++) await delay(1000);
      writeSummary(true);
    }
  } catch {
    // Diagnostics must never replace the actual build result or leak raw errors.
    console.log('[android-build-diagnostics] Diagnostics unavailable; build outcome is unchanged.');
  }
}

module.exports = {parseCounters, parseMeminfo, sanitized, summarize, main};
if (require.main === module) void main(process.argv[2]);
