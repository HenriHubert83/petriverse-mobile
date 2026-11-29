#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const POOL = 'petriverse_skia';

function fail(message) {
  throw new Error(`[Petriverse native limit] ${message}`);
}

function readNinjaRecords(filename, visited = new Set(), ninjaRoot = path.dirname(path.resolve(filename))) {
  const absolute = path.resolve(filename);
  if (visited.has(absolute)) return [];
  visited.add(absolute);
  if (!fs.existsSync(absolute)) fail(`Missing generated Ninja file: ${absolute}`);
  const lines = fs.readFileSync(absolute, 'utf8').replace(/\$\r?\n[ \t]*/g, '').split(/\r?\n/);
  const records = [];
  let current = null;
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (/^\s/.test(line)) {
      const binding = line.match(/^\s+([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (current && binding) current.bindings[binding[1]] = binding[2];
      continue;
    }
    current = { header: line.trim(), bindings: {}, filename: absolute };
    records.push(current);
    const include = line.match(/^(?:include|subninja)\s+(.+)$/);
    if (include) {
      // CMake uses paths relative to the top-level Ninja working directory.
      const includePath = include[1].trim().replace(/\$ /g, ' ').replace(/\$:/g, ':').replace(/\$\$/g, '$');
      if (/\$[A-Za-z{]/.test(includePath)) fail(`Unsupported variable in Ninja include: ${includePath}`);
      records.push(...readNinjaRecords(path.resolve(ninjaRoot, includePath), visited, ninjaRoot));
    }
  }
  return records;
}

function verifyNinjaFile(filename) {
  const records = readNinjaRecords(filename);
  const pools = records.filter((record) => record.header === `pool ${POOL}`);
  if (pools.length !== 1 || pools[0].bindings.depth !== '1') {
    fail(`${filename}: expected exactly one ${POOL} pool with depth = 1.`);
  }
  const rules = new Map(records.filter((record) => record.header.startsWith('rule '))
    .map((record) => [record.header.slice(5), record.bindings]));
  let compileEdges = 0;
  let linkEdges = 0;
  for (const record of records) {
    const build = record.header.match(/^build\s+.+?(?<!\$):\s*(\S+)/);
    if (!build) continue;
    const rule = build[1];
    const isCompile = /^CXX_COMPILER__rnskia(?:_|$)/.test(rule);
    const isLink = /^CXX_SHARED_LIBRARY_LINKER__rnskia(?:_|$)/.test(rule);
    if (!isCompile && !isLink) continue;
    const assignedPool = record.bindings.pool ?? rules.get(rule)?.pool;
    if (assignedPool !== POOL) fail(`${filename}: rnskia ${isCompile ? 'compile' : 'link'} edge lacks pool ${POOL}: ${record.header}`);
    if (isCompile) compileEdges += 1;
    if (isLink) linkEdges += 1;
  }
  if (compileEdges === 0 || linkEdges === 0) {
    fail(`${filename}: expected rnskia C++ compile and shared-library link edges, found ${compileEdges} / ${linkEdges}.`);
  }
  return { file: path.resolve(filename), pool: POOL, depth: 1, compileEdges, linkEdges };
}

function findNinjaFiles(projectDirectory, taskName) {
  const task = taskName.match(/^buildCMake([^\[]+)\[([^\]]+)\]$/);
  if (!task) fail(`Unexpected Skia native task name: ${taskName}`);
  const [, configuration, abi] = task;
  const stagingRoot = path.join(projectDirectory, '.cxx', configuration);
  if (!fs.existsSync(stagingRoot)) fail(`CMake has not generated its expected build directory: ${stagingRoot}`);
  const files = [];
  function visit(directory, depth) {
    if (depth > 4) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const candidate = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(candidate, depth + 1);
      else if (entry.isFile() && entry.name === 'build.ninja' && path.basename(directory) === abi) files.push(candidate);
    }
  }
  visit(stagingRoot, 0);
  if (files.length === 0) fail(`No generated Ninja configuration found for ${taskName} under ${stagingRoot}.`);
  // Validate every matching hash, so stale configuration cannot silently pass.
  return files.sort();
}

if (require.main === module) {
  try {
    const [projectDirectory, taskName, ...extra] = process.argv.slice(2);
    if (!projectDirectory || !taskName || extra.length) fail('Usage: node scripts/verify-skia-ninja.cjs <Skia Android project directory> <buildCMake task name>');
    for (const file of findNinjaFiles(projectDirectory, taskName)) {
      console.log(`[Petriverse native limit] Verified ${JSON.stringify(verifyNinjaFile(file))}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { verifyNinjaFile, findNinjaFiles };
