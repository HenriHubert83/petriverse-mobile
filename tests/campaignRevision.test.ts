import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JourneySession} from '../src/campaign/journeySession';
import {makeRoute,type RouteRevision} from '../src/campaign/journeyRoute';
import {habitatOptions} from '../src/campaign/journeyHabitats';
import {JourneyBoss} from '../src/campaign/journeyBoss';
import {Bacterium} from '../src/ecology/bacterium';
import {HarvestOrganism} from '../src/ecology/harvestOrganism';
import {currentLayout} from '../src/experiments/producerLabRules';
import {SMALL_LESSON} from '../src/campaign/journeyLesson';
import {readRescueLoop} from '../src/campaign/rescueLoop';

function visit(index:number,revision:RouteRevision=2,buy=false):JourneySession{
  const session=new JourneySession(73,{routeRevision:revision});
  while(session.index<index){
    session.begin();
    const run=session.current;
    if(run.lessonActive())run.lesson.stepIndex=4;
    run.finishEncounter();
    session.update(2);
    run.biomass=30;
    assert.ok(session.chooseEvolution(buy&&session.offers.length?session.offers[0]:'continue'));
  }
  return session;
}
function tick(s:JourneySession,seconds:number):void{
  for(let i=0;i<Math.round(seconds*30);i++)s.update(1/30);
}
function resume(s:JourneySession):JourneySession{
  const saved=s.snapshot();
  const restored=JourneySession.restore(JSON.parse(JSON.stringify(saved)),{pauseOnResume:false});
  assert.deepEqual(restored.snapshot(),saved);
  return restored;
}

test('updated journeys still have 15 visits with distinct neighboring tasks and enemy families',()=>{
  for(let seed=0;seed<100;seed++){
    const route=makeRoute(seed);
    assert.equal(route.length,15);
    assert.ok(route.every(spec=>spec.revision===2));
    assert.deepEqual([3,7,11].map(index=>route[index].name),['Small allies','Fork in the reeds','Safe passage']);
    for(const i of [3,7,11]){
      assert.notEqual(route[i].mode,route[i-1].mode);
      assert.notEqual(route[i].mode,route[i+1].mode);
      if(i!==3)assert.equal(new Set(route[i].families).size,2);
    }
  }
});

test('schema 3 journeys keep their original habitat clock, recipe and retries across re-saving',()=>{
  const s=visit(7,1);
  assert.ok(s.chooseHabitat('refuge'));
  s.begin();
  const saved=JSON.parse(JSON.stringify(s.snapshot()));
  saved.version=3;
  delete saved.replay;
  delete saved.encounter.harvest.fractureSupplied;
  delete saved.encounter.harvest.passage;
  const old=JourneySession.restore(saved);
  assert.equal(old.routeRevision,1);
  assert.equal(old.current.harvest.visitorAt,36);
  assert.ok(old.route.every(spec=>!spec.revision&&!spec.currentFork&&!spec.escort));
  const recovered=resume(old);
  recovered.current.state='loss';
  assert.ok(recovered.retry());
  recovered.begin();
  assert.equal(recovered.current.harvest.visitorAt,36);
  assert.equal(recovered.current.enemies.filter(e=>e.kind==='food').length,8);
  assert.equal(JourneySession.restore(recovered.entrySnapshot()).routeRevision,1);
});

test('the first bacterium eats a meal, receives a guided phage and releases its stolen food',()=>{
  const s=visit(3);
  assert.ok(s.chooseHabitat('bloom'));
  s.begin();
  tick(s,8);
  const run=s.current,rod=run.enemies.find(b=>b.kind==='bacterium'),helper=run.phages.freeCluster();
  assert.ok(rod instanceof Bacterium&&helper);
  assert.equal(rod.storedFood,1);
  assert.equal(run.nudge.pick(run,helper.nucleus),helper);
  assert.ok(run.nudge.begin(run,helper.nucleus));
  assert.ok(run.nudge.release(run,rod.nucleus));
  tick(s,2);
  assert.equal(helper.hostId,rod.id);
  const continued=resume(s);
  tick(continued,9);
  assert.ok(continued.current.enemies.some(b=>b.story==='phage_salvage'));
  assert.ok(!continued.current.enemies.some(b=>b.id===rod.id));
});

test('fast and sheltered currents use matching forecasts once, resume and retry deterministically',()=>{
  for(const habitat of ['bloom','refuge'] as const){
    const s=visit(7),choice=habitat==='refuge'?'shelter':'channel';
    assert.deepEqual(habitatOptions(s.current).map(h=>h.name),['Fast channel','Sheltered eddies']);
    assert.ok(s.chooseHabitat(habitat));
    const selected=resume(s);
    selected.begin();
    const run=selected.current,chart=currentLayout(choice,run.board.center,selected.seed);
    const food=run.enemies.filter(b=>b.kind==='food');
    assert.equal(food.length,9);
    assert.ok(food.every(b=>b.story===choice));
    assert.deepEqual(food.map(b=>b.nucleus),chart.food);
    if(habitat==='refuge')assert.equal(run.harvest.visitorAt,16);
    tick(selected,1);
    if(choice==='channel')assert.ok(food[0].nucleus.x>chart.food[0].x+20);
    const saved=resume(selected);
    tick(selected,1);tick(saved,1);
    assert.deepEqual(selected.snapshot(),saved.snapshot());
    saved.current.state='loss';
    assert.ok(saved.retry());
    saved.begin();
    assert.deepEqual(saved.current.enemies.filter(b=>b.kind==='food').map(b=>b.nucleus),chart.food);
    saved.current.stageElapsed=190;
    saved.update(.5);
    assert.equal(saved.current.state,'active');
    saved.current.finishEncounter();
    assert.equal(saved.current.stageBonus.swift,0);
  }
});

test('escorts require a swimmer at shore, restart a lost cohort and keep unrelated rescues separate',()=>{
  const s=visit(11);
  const entry=resume(s),run=entry.current;
  assert.ok(entry.chooseHabitat('bloom'));
  entry.begin();
  const h=run.harvest;
  assert.equal(h.passage?.ids.length,3);
  const first=h.passage!.ids.slice();
  const center=SMALL_LESSON.reduce((p,i)=>({x:p.x+run.board.anchors[i].x/3,y:p.y+run.board.anchors[i].y/3}),{x:0,y:0});
  for(const id of first.slice(0,2)){
    const pearl=run.enemies.find(e=>e.id===id);
    assert.ok(pearl instanceof HarvestOrganism);
    pearl.origin=pearl.nucleus=center;
  }
  const other=new HarvestOrganism(++run.nextEnemyId,'spore',center,{x:0,y:0},0);
  run.enemies=run.enemies.filter(e=>e.story==='escort');
  run.enemies.push(other);
  h.nourishment=14;
  const capture=run.capture(SMALL_LESSON);
  assert.ok(capture.valid&&capture.rescued===3&&capture.escortRescued===2);
  assert.equal(h.objectiveCount(),2);
  assert.equal(h.rescued,3);
  const imprint=run.rescuedSpecimens[0].loop;
  assert.deepEqual(imprint,{polygon:capture.polygon,pearl:center});
  const damaged=entry.snapshot();
  damaged.encounter.run.rescuedSpecimens[0].loop!.polygon=[];
  assert.throws(()=>JourneySession.restore(damaged));
  assert.throws(()=>readRescueLoop({...imprint,pearl:{x:Infinity,y:0}}));
  assert.throws(()=>readRescueLoop({...imprint,pearl:{x:0,y:0}}));
  assert.equal(run.state,'active','Two loop rescues do not replace a shore arrival');
  resume(entry);
  run.enemies=run.enemies.filter(e=>e.story!=='escort');
  run.stageElapsed=run.elapsed=5;
  const health=run.integrity;
  entry.update(1/30);
  assert.equal(run.state,'active');
  assert.equal(run.stageElapsed,5+1/30);
  assert.equal(run.integrity,health);
  assert.equal(h.nourishment,14);
  assert.equal(h.passage?.rescued,0);
  assert.ok(h.passage!.ids.every(id=>!first.includes(id)));
  assert.equal(run.enemies.filter(e=>e.story==='escort').length,3);
  assert.equal(run.enemies.filter(e=>e.kind==='drifter').length,0);
  const fresh=resume(entry);
  fresh.current.state='loss';
  assert.ok(fresh.retry());
  assert.deepEqual(fresh.current.harvest.passage?.ids,first);
  assert.equal(fresh.current.harvest.nourishment,0);
  assert.equal(fresh.current.totalRescued,0);
});

test('real shore arrivals become residents, persist through a save and complete a fed escort',()=>{
  const s=visit(11);
  s.begin();
  const r=s.current;
  r.enemies=r.enemies.filter(b=>b.story==='escort');
  r.harvest.nourishment=14;
  tick(s,15);
  assert.equal(r.harvest.passage?.arrived,1);
  assert.equal(r.state,'active');
  assert.equal(r.totalRescued,1);
  assert.equal(r.rescuedSpecimens[0].story,'escort');
  assert.equal(r.rescuedSpecimens[0].loop,undefined);
  const corrupt=s.snapshot();
  corrupt.encounter.harvest.passage!.ids[0]=corrupt.encounter.harvest.passage!.ids[1];
  assert.throws(()=>JourneySession.restore(corrupt));
  const continued=resume(s);
  tick(continued,4);
  assert.equal(continued.current.state,'complete');
  assert.equal(continued.current.totalRescued,2);
  assert.equal(continued.current.rescuedSpecimens.length,2);
  assert.notEqual(continued.current.rescuedSpecimens[0].token,continued.current.rescuedSpecimens[1].token);
  resume(continued);
});

test('Regent fracture moves shields and supplies food once, followed by a free last-slot exchange',()=>{
  const s=visit(9,2,true),r=s.current;
  assert.equal(r.mutations.length,6);
  assert.equal(r.harvest.deadline(),240);
  s.begin();
  const boss=r.boss();
  assert.ok(boss instanceof JourneyBoss);
  const original=r.enemies.filter(e=>e.kind==='warden').map(b=>b.nucleus);
  r.enemies=r.enemies.filter(e=>e.kind!=='warden');
  r.harvest.ecology.resolveGates(r);
  assert.equal(boss.openRemaining,14);
  boss.applyPulse(1);
  tick(s,4.2);
  assert.equal(r.harvest.fractureSupplied,true);
  assert.equal(boss.gateIds.length,2);
  assert.notDeepEqual(r.enemies.filter(e=>e.kind==='warden').map(b=>b.nucleus),original);
  const count=r.enemies.filter(e=>e.kind==='food').length;
  assert.equal(count,8);
  const continued=resume(s),run=continued.current;
  run.harvest.ecology.spawnGates(run);
  assert.equal(run.enemies.filter(e=>e.kind==='food').length,count);
  run.finishEncounter();continued.update(2);
  const traits=[...run.mutations],balance=run.biomass;
  assert.equal(continued.canExchange(),true);
  assert.equal(continued.evolutionCost(),0);
  assert.ok(continued.offers.length);
  const exchange=resume(continued),choice=exchange.offers[0];
  assert.ok(!exchange.chooseEvolution(traits[0]));
  assert.ok(exchange.chooseEvolution(choice));
  assert.equal(exchange.current.biomass,balance);
  assert.deepEqual(exchange.current.mutations,[...traits.slice(0,5),choice]);
  assert.ok(continued.chooseEvolution('continue'));
  assert.deepEqual(continued.current.mutations,traits);
  const prior=visit(9,1,true);
  prior.begin();prior.current.finishEncounter();prior.update(2);
  assert.equal(prior.canExchange(),false);
  assert.deepEqual(prior.offers,[]);
});

test('replay keeps the route, colony and original expedition roster but starts with fresh spawn flags',()=>{
  const old=new JourneySession(17,{routeRevision:1,colonyId:'weaver',knownSpecies:['sail_spore','glasswing_spore']});
  old.current.expeditionRoster[0].spawned=true;
  const fresh=new JourneySession(old.seed,old.replayOptions());
  assert.equal(fresh.replay,true);
  assert.equal(fresh.colonyId,'weaver');
  assert.deepEqual(fresh.route,old.route);
  assert.deepEqual(fresh.current.expeditionRoster,old.current.expeditionRoster.map(v=>({...v,spawned:false})));
  assert.ok(old.current.expeditionRoster[0].spawned);
  fresh.begin();
  assert.equal(resume(fresh).replay,true);
  assert.equal(JourneySession.restore(fresh.entrySnapshot()).replay,true);
});

test('repair previews exactly the two missing organs that will regrow',()=>{
  const s=visit(5),r=s.current;
  s.begin();
  assert.equal(s.repairPreview(),'');
  r.growthRoles[1]='feeder';
  for(const slot of [0,1,3])r.motherDamage.lost[slot]=true;
  r.integrity-=3;
  r.finishEncounter();
  s.update(2);
  assert.equal(s.repairPreview(),'Core + Feeder');
  assert.ok(s.chooseEvolution('repair'));
  assert.equal(s.repairPreview(),'Core');
  assert.equal(s.current.motherDamage.lost[3],true);
});
