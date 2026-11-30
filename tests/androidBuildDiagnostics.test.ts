import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,mkdirSync,copyFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const require = createRequire(import.meta.url);
const {parseCounters, parseMeminfo, summarize} = require('../scripts/android-build-diagnostics.cjs');

test('Android build diagnostics whitelist kernel memory values and event counters',()=>{
  assert.deepEqual(parseMeminfo('MemTotal: 2097152 kB\nMemAvailable: 1048576 kB\nSecret: hidden\n'),{
    totalMiB:2048,availableMiB:1024,freeMiB:null,swapTotalMiB:null,swapFreeMiB:null,
  });
  assert.deepEqual(parseCounters('oom 2\noom_kill 1\nsecret 123\nunder_oom 0\n'),{oom:2,oom_kill:1,under_oom:0});
});

test('Android build diagnostics retain bounded sanitized summaries and OOM deltas',()=>{
  const records=Array.from({length:41},(_,i)=>({elapsedSeconds:i*30,secret:'never print',system:{totalMiB:8000,availableMiB:4000-i*10},
    cgroups:[{id:'cgroup-0',kind:'v2',scope:'ancestor',level:1,currentMiB:1000+i,limitMiB:4000,counters:{oom:i>=40?4:2,oom_kill:i>=40?2:1,secret:123},privatePath:'/private'}]}));
  const result=summarize(records);
  assert.equal(result.sampleCount,41);
  assert.equal(result.samples.length,20);
  assert.equal(result.samples[0].elapsedSeconds,0);
  assert.equal(result.samples[19].elapsedSeconds,1200);
  assert.equal(result.systemMinimumAvailableMiB,3600);
  assert.equal(result.cgroups[0].sampledPeakMiB,1040);
  assert.equal(result.cgroups[0].countersDelta.oom,2);
  assert.equal(result.cgroups[0].countersDelta.oom_kill,1);
  assert.equal(JSON.stringify(result).includes('secret'),false);
  assert.equal(JSON.stringify(result).includes('/private'),false);
});

test('Android build diagnostics represent missing or reset counters as unknown',()=>{
  assert.equal(summarize([]).status,'unavailable');
  const result=summarize([{elapsedSeconds:0,cgroups:[{id:'cgroup-0',kind:'v1',scope:'self',counters:{failcnt:5,oom_kill:2}}]},
    {elapsedSeconds:30,cgroups:[{id:'cgroup-0',kind:'v1',scope:'self',counters:{failcnt:1}}]}]);
  assert.equal(result.cgroups[0].countersDelta.failcnt,null);
  assert.equal(result.cgroups[0].countersDelta.oom_kill,null);
  assert.equal(summarize([{elapsedSeconds:0}]).cgroupStatus,'unavailable');
});

test('Android build diagnostics require both Android and an explicit diagnostic flag',()=>{
  const directory=mkdtempSync(join(tmpdir(),'petriverse-diagnostic-gate-'));
  try {
    mkdirSync(join(directory,'scripts'));
    const script=join(directory,'scripts','android-build-diagnostics.cjs');
    copyFileSync(require.resolve('../scripts/android-build-diagnostics.cjs'),script);
    for(const environment of [
      {EAS_BUILD_PLATFORM:'ios',PETRIVERSE_BUILD_DIAGNOSTICS:'1'},
      {EAS_BUILD_PLATFORM:'android',PETRIVERSE_BUILD_DIAGNOSTICS:'0'},
      {EAS_BUILD_PLATFORM:'android'},
    ]) {
      const result=spawnSync(process.execPath,[script,'start'],{env:{...environment,NODE_ENV:'test'},encoding:'utf8'});
      assert.equal(result.status,0);
      assert.equal(result.stdout,'');
      assert.equal(existsSync(join(directory,'build-diagnostics')),false);
    }
  } finally {rmSync(directory,{recursive:true,force:true});}
});
