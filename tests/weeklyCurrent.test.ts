import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ProducerLab} from '../src/experiments/producerLab';
import {currentLayout,weeklySeedAt} from '../src/experiments/producerLabRules';
import {TouchController} from '../src/mobile/touchController';
import {toScreen} from '../src/mobile/boardViewport';

const monday=Date.UTC(2026,11,21);
const positions=(lab:ProducerLab)=>lab.run.enemies.map(body=>({...body.nucleus}));
function makeWeekly(at=monday){
  const lab=new ProducerLab(73,()=>at);
  lab.selectExperiment(4);return lab;
}
function tapLoop(lab:ProducerLab,ids:number[]){
  const touch=new TouchController(lab.run);
  touch.resize(690,340);touch.configure({clickMode:true,assistedClosure:false});
  for(const id of [...ids,ids[0]]){
    const p=toScreen(lab.run.board.anchors[id],touch.view);
    assert.ok(touch.begin(1,p));touch.end(1,p);
    // Let food, cysts and anchors move for 200 ms between each tap.
    for(let frame=0;frame<12;frame++)lab.update(1/60);
  }
  assert.ok(lab.run.selection.closed);
  const preview=lab.run.selectionPreview()!;
  const result=touch.captureSelection();
  assert.ok(result?.valid);assert.deepEqual(result.ids,preview.targets);
  lab.observe();return result;
}

test('the weekly seed changes at Monday 00:00 UTC, including across offset and DST boundaries',()=>{
  assert.equal(weeklySeedAt(monday-1),2972);assert.equal(weeklySeedAt(monday),2973);
  assert.equal(weeklySeedAt(Date.parse('2026-12-20T16:00:00-08:00')),2973);
  assert.equal(weeklySeedAt(Date.parse('2026-12-28T00:59:59.999+01:00')),2973);
  assert.equal(weeklySeedAt(monday+604800000),2974);
  const spring=Date.parse('2026-03-30T02:00:00+02:00');
  assert.equal(weeklySeedAt(spring),weeklySeedAt(spring-1)+1);
  assert.throws(()=>weeklySeedAt(NaN),RangeError);
});

test('retry pins the layout across rollover, reopening selects the next week, and standard play stays independent',()=>{
  let now=monday-1;
  const lab=new ProducerLab(999,()=>now);
  lab.selectExperiment(4);
  assert.equal(lab.phase,'brief');assert.equal(lab.currentChoice,'channel');assert.equal(lab.remaining,45);
  assert.equal(lab.chooseCurrent('shelter'),false);
  const chart=currentLayout('channel',lab.run.board.center,2972),initial=positions(lab);
  assert.deepEqual(initial,[...chart.food,...chart.cysts]);
  assert.deepEqual(initial,positions(makeWeekly(now-86400000)));
  lab.begin();lab.update(1);assert.notDeepEqual(positions(lab),initial);
  now=monday;lab.retry();
  assert.equal(lab.weeklySeed,2972);assert.equal(lab.remaining,45);assert.deepEqual(positions(lab),initial);
  lab.showMenu();assert.equal(lab.weeklySeed,undefined);
  lab.selectExperiment(4);assert.equal(lab.currentChoice,'shelter');assert.equal(lab.weeklySeed,2973);
  assert.deepEqual(positions(lab),positions(makeWeekly(monday+3600000)));
  lab.selectExperiment(2);assert.equal(lab.weeklySeed,undefined);assert.equal(lab.phase,'choice');
  lab.chooseCurrent('channel');assert.equal(lab.remaining,75);
  const regular=currentLayout('channel',lab.run.board.center);
  assert.deepEqual(positions(lab),[...regular.food,...regular.cysts]);
});

test('both weekly layouts are winnable with exactly eight food using the real tap input',()=>{
  for(const [at,path] of [[monday-1,[7,23,16,17,18,15,0,1]],[monday,[4,23,16,17,18,1,0,7]]] as const){
    const lab=makeWeekly(at);lab.begin();
    const result=tapLoop(lab,[...path]);
    assert.equal(result.food,8);assert.equal(result.poison,0);
    assert.equal(lab.phase,'won');assert.equal(lab.run.state,'paused');
    assert.ok(Math.abs(lab.remaining-43.2)<1e-8);assert.equal(lab.run.selection.active,false);
  }
});

test('poison beats the food target on the same release. Retry clears poison',()=>{
  const lab=makeWeekly(monday-1);lab.begin();
  const result=tapLoop(lab,[22,23,16,17,18,10,0,6]);
  assert.ok(result.food>=8);assert.ok(result.poison>0);assert.ok(lab.run.integrity>0);
  assert.equal(lab.phase,'lost');assert.match(lab.feedback,/poison/);
  lab.retry();assert.equal(lab.run.harvest.poisonTaken,0);assert.equal(lab.run.harvest.nourishment,0);
  lab.begin();lab.run.harvest.poisonTaken=1;lab.observe();assert.equal(lab.phase,'lost');
});

test('the weekly timer stops when interrupted and expires after 2,700 active ticks even while water slows',()=>{
  const lab=makeWeekly();lab.begin();lab.interrupt();lab.update(100);
  assert.equal(lab.remaining,45);assert.equal(lab.paused,true);
  lab.pause();
  for(let i=0;i<2699;i++)lab.update(.35/60,1/60);
  assert.equal(lab.phase,'playing');assert.ok(lab.remaining>0);
  lab.update(.35/60,1/60);assert.equal(lab.remaining,0);assert.equal(lab.phase,'lost');
  assert.match(lab.feedback,/Time ran out/);
});
