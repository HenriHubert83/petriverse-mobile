import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EncounterSimulation} from '../src/engine/encounterSimulation';
import {authoredStage} from '../src/campaign/journeyPlan';
import {makeRoute} from '../src/campaign/journeyRoute';
import {chooseHabitat} from '../src/campaign/journeyHabitats';
import {SMALL_LESSON,WIDE_LESSON} from '../src/campaign/journeyLesson';
import {JourneyBoss} from '../src/campaign/journeyBoss';
import {Bacterium} from '../src/ecology/bacterium';
import {Drifter,add,scale} from '../src/ecology/drifter';
import {HarvestOrganism} from '../src/ecology/harvestOrganism';
import {CaptureFeedback,captureSummary,guidanceGoals,nextAction,previewWarning,selectedLoopConfidence} from '../src/mobile/gameGuidance';

const inside=(run:EncounterSimulation)=>scale(SMALL_LESSON.map(i=>run.board.anchors[i]).reduce(add),1/3);
function select(run:EncounterSimulation,path=SMALL_LESSON){
  run.selection.start(run.board.anchors[path[0]]);
  for(const id of [...path.slice(1),path[0]])run.selection.visit(id);
  assert.ok(run.selection.closed);
}
function opening(){
  const run=new EncounterSimulation(authoredStage(0),{content:true,seed:73});
  run.begin();return run;
}

test('wrong gesture offers free practice. Continue requires recovery and cannot skip a paid step',()=>{
  const run=opening();
  assert.match(nextAction(run,true).detail,/Tap 1 .*tap Capture/);
  assert.equal(run.lesson.continue(run),false);
  const miss=run.capture(WIDE_LESSON);
  assert.ok(miss.valid);assert.equal(miss.food,3);
  assert.equal(run.lesson.practice(run),true);
  assert.equal(run.lesson.continue(run),false);
  run.step(7);
  assert.equal(run.lesson.stepIndex,0);
  assert.match(nextAction(run).detail,/Continue/);
  run.togglePause();assert.equal(run.lesson.continue(run),false);run.togglePause();
  select(run);assert.equal(run.lesson.continue(run),false);
  assert.match(nextAction(run,true).title,/Tap Capture to practice/);
  assert.match(selectedLoopConfidence(run)!.summary,/Practice/);
  run.selection.cancel();assert.equal(run.lesson.continue(run),true);
  run.step(0);
  assert.equal(run.lesson.stepIndex,2);assert.equal(run.enemies.length,6);
  assert.equal(run.lesson.continue(run),false);
  assert.equal(run.harvest.nourishment,3);assert.equal(run.stageElapsed,0);
});

test('finishing a fragmented wide meal with six nodes still offers a free demonstration with no extra earnings',()=>{
  const run=opening();
  run.capture(SMALL_LESSON);run.step(7);
  const half=run.capture(SMALL_LESSON);assert.ok(half.valid);assert.equal(half.rawFood,3);
  run.step(7);
  const other=run.capture(WIDE_LESSON);assert.ok(other.valid);assert.equal(other.rawFood,3);
  run.step(7);
  assert.equal(run.lesson.stepIndex,2);assert.equal(run.lesson.canContinue(run),true);
  assert.equal(run.harvest.nourishment,9);assert.equal(run.biomass,9);
  const before=run.score;
  const first=run.capture(SMALL_LESSON);assert.ok(first.valid);assert.equal(first.food,0);assert.equal(first.points,0);
  run.step(7);
  const last=run.capture([1,2,10]);assert.ok(last.valid);assert.equal(last.rawFood,3);
  assert.equal(last.practice,true);assert.equal(last.food,0);assert.equal(run.score,before);
  assert.equal(run.harvest.bestFlow,0);assert.equal(run.totalFood,9);assert.equal(run.biomass,9);
  run.step(7);assert.equal(run.state,'complete');
});

test('a stationary loop follows moving bodies and shares one meal per presentation frame',()=>{
  const run=new EncounterSimulation(authoredStage(1));run.begin();
  const food=run.addBody(new HarvestOrganism(1,'food',inside(run),{x:0,y:0},0));
  const cyst=run.addBody(new HarvestOrganism(2,'cyst',run.board.center,{x:0,y:0},0));
  select(run);
  const feedback=new CaptureFeedback();feedback.observe(run,0);
  const first=run.selectionPreview()!;
  assert.deepEqual(first.targets,[food.id]);
  assert.equal(selectedLoopConfidence(run,feedback,first)!.outcome,first.outcome);
  assert.equal(nextAction(run,false,first).title,'Release to collect food');
  cyst.nucleus=inside(run);food.nucleus=run.board.center;
  feedback.observe(run,.1);
  const second=run.selectionPreview()!;
  assert.deepEqual(second.targets,[cyst.id]);assert.equal(second.outcome.food,0);
  assert.equal(selectedLoopConfidence(run,feedback,second)!.poisonEntered,true);
  assert.equal(first.outcome.poison,0);
  // A stale preview never controls the commit.
  cyst.nucleus=run.board.center;food.nucleus=inside(run);
  const result=run.release();assert.ok(result.valid);assert.deepEqual(result.ids,[food.id]);assert.equal(result.poison,0);
  feedback.observe(run,0);assert.equal(feedback.warningRemaining,0);assert.equal(run.selectionPreview(),null);
});

test('armor, stolen food, and the Frenzy starting cell agree with the committed loop',()=>{
  const run=new EncounterSimulation(authoredStage(1),{mutations:['frenzy']});run.begin();
  const shell=run.addBody(new Drifter(1,inside(run),0,'shellback'));
  const thief=run.addBody(new Bacterium(2,inside(run)));thief.storedFood=2;
  assert.match(nextAction(run).detail,/bacterium carries 2/);
  thief.infectionAge=1;assert.match(nextAction(run).detail,/2 food inside/);
  for(const id of [3,4])run.addBody(new HarvestOrganism(id,'food',inside(run),{x:0,y:0},0));
  select(run);
  const preview=selectedLoopConfidence(run)!;
  assert.match(preview.summary,/Cracks armor/);assert.match(preview.summary,/START stays ready/);
  assert.match(preview.detail,/2 stolen food/);
  const result=run.release();assert.ok(result.valid);
  assert.equal(result.food,4);assert.equal(result.armorHits,preview.outcome.armorHits);
  assert.match(captureSummary(result),/Armor cracked/);
  assert.equal(shell.health,1);assert.equal(run.isReady(0),true);
});

test('a meal cannot fund its own boss strike and the preview shows the capped charge balance',()=>{
  const run=new EncounterSimulation(authoredStage(3));run.begin();
  const boss=run.addBody(new JourneyBoss(1,run.board,0));boss.nucleus=inside(run);boss.openRemaining=10;
  run.harvest.nourishment=2;
  run.addBody(new HarvestOrganism(2,'food',inside(run),{x:0,y:0},0));select(run);
  assert.match(nextAction(run).detail,/next attack/);
  assert.match(selectedLoopConfidence(run)!.detail,/3\/6/);
  const first=run.release();assert.ok(first.valid);assert.equal(first.bossLayers,0);assert.equal(run.harvest.nourishment,3);
  run.cells.forEach(cell=>cell.remaining=0);run.harvest.nourishment=6;
  for(const id of [3,4,5,6])run.addBody(new HarvestOrganism(id,'food',inside(run),{x:0,y:0},0));
  select(run);
  const second=selectedLoopConfidence(run)!;
  assert.match(second.summary,/Boss hit/);assert.match(second.detail,/6\/6/);
  const strike=run.release();assert.ok(strike.valid);assert.equal(strike.bossLayers,1);assert.equal(run.harvest.nourishment,6);
});

test('current guidance follows the habitat. A loop taking the last swimmer warns before release',()=>{
  const route=makeRoute(73,2);
  for(const choice of ['bloom','refuge'] as const){
    const run=new EncounterSimulation(route[7],{content:true,seed:73});
    assert.ok(chooseHabitat(run,choice));run.begin();
    assert.match(nextAction(run).title,choice==='refuge'?/eddies/:/channel/);
  }
  const run=new EncounterSimulation(route[11],{content:true,seed:73});run.begin();
  assert.match(guidanceGoals(run).join(' '),/swim all the way/);
  const passage=run.harvest.passage!;
  run.enemies=run.enemies.filter(b=>passage.ids.includes(b.id));
  assert.match(nextAction(run).title,/shore/);
  for(const b of run.enemies)b.nucleus=inside(run);
  select(run);
  assert.match(previewWarning(run),/Leave one/);assert.equal(nextAction(run).urgent,true);
  run.enemies[0].nucleus=run.board.center;
  assert.equal(previewWarning(run),'');assert.equal(nextAction(run).title,'Release to rescue');
});
