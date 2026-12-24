// Adapted from Marco van Hylckama Vlieg's journey_passage.gd (58df5d3).
// Current geometry and movement are shared with the mobile Producer Lab.
import type {EncounterSimulation} from '../engine/encounterSimulation';
import type {Point} from '../geometry/loopGeometry';
import {distanceToSegment,polygonFor,touchesMother} from '../geometry/loopGeometry';
import {Drifter,add,scale} from '../ecology/drifter';
import {HarvestOrganism} from '../ecology/harvestOrganism';
import {arcPoint,BROOD_TOTAL,BROOD_SAFE_NEEDED,currentLayout,currentVelocity,insideDish} from '../experiments/producerLabRules';

export interface Passage {ids:number[];arrived:number;rescued:number}
export const TRAVEL_SECONDS=20;
const SPACING=.14;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);

// Reposition just the initial two blooms. Later blooms use ordinary habitat rules.
export function arrangeCurrent(run:EncounterSimulation):void{
  const chart=currentLayout(run.habitatChoice==='refuge'?'shelter':'channel',run.board.center,run.runSeed);
  let food=0,cysts=0;
  run.enemies=run.enemies.filter(body=>{
    if(!(body instanceof HarvestOrganism)||(body.kind!=='food'&&body.kind!=='cyst'))return true;
    const site=body.kind==='food'?chart.food[food++]:chart.cysts[cysts++];
    if(!site)return false;
    body.story=chart.choice;
    body.nucleus=body.origin=site;
    body.drift={x:0,y:0};
    return true;
  });
}
export function moveInCurrent(run:EncounterSimulation,body:HarvestOrganism,delta:number):void{
  if(body.story!=='channel'&&body.story!=='shelter')return;
  const center=run.board.center;
  const velocity=currentVelocity(body.story,body.nucleus,center,run.stageElapsed);
  let next=add(body.origin,scale(velocity,delta));
  if(body.story==='channel'&&next.x>center.x+285)next=add(next,{x:-570,y:0});
  if(insideDish(next,center,run.board.dishRadius))body.origin=next;
}

export function launchPassage(run:EncounterSimulation):void{
  const h=run.harvest;
  if(!h.passage){
    const hunter=new Drifter(++run.nextEnemyId,add(arcPoint(run.board.center,.42),{x:0,y:-46}),5.4);
    run.enemies.push(hunter);
    run.discover('drifter');
  }
  const cohort:Passage={ids:[],arrived:0,rescued:0};
  for(let i=0;i<BROOD_TOTAL;i++){
    const pearl=h.spawnSpore(run);
    pearl.story='escort';
    pearl.drift={x:0,y:0};
    pearl.origin=pearl.nucleus=arcPoint(run.board.center,i*SPACING);
    cohort.ids.push(pearl.id);
  }
  h.passage=cohort;
}

export function advancePassage(run:EncounterSimulation):void{
  const h=run.harvest,cohort=h.passage;
  if(!cohort)return;
  let left=0;
  for(let i=run.enemies.length-1;i>=0;i--){
    const pearl=run.enemies[i];
    if(pearl.story!=='escort'||!(pearl instanceof HarvestOrganism))continue;
    const progress=pearl.age/TRAVEL_SECONDS+cohort.ids.indexOf(pearl.id)*SPACING;
    pearl.origin=pearl.nucleus=arcPoint(run.board.center,progress);
    if(progress<1){left++;continue;}
    run.enemies.splice(i,1);
    cohort.arrived++;
    run.rescuedSpecimens.push({token:[run.runSeed,run.stageIndex,pearl.id].join(':'),form:pearl.form,
      stage:run.stageIndex,encounter:run.encounterIndex+1,rare:false,story:'escort'});
    run.totalRescued++;
    h.rescued++;
    h.ecology.announce('A young pearl reached the shore');
  }
  // Start another cohort only when this one can no longer meet both goals.
  // Past residents, nourishment, damage and the encounter clock stay intact.
  if(cohort.arrived+cohort.rescued+left<BROOD_SAFE_NEEDED||(!cohort.arrived&&!left)){
    run.enemies=run.enemies.filter(body=>body.story!=='escort');
    launchPassage(run);
    h.ecology.announce('New brood · let at least one swim all the way');
  }
}

// Prefer a clear drag route around the pearl, including the touch hit margin.
export function pearlSite(run:EncounterSimulation,preferred:Point):Point{
  const board=run.board;
  let best=-Infinity,site=preferred;
  for(const triangle of board.triangles){
    const points=polygonFor(triangle,board.anchors);
    if(touchesMother(points,board.center,board.motherRadius))continue;
    const center=scale(points.reduce(add),1/3);
    if(distance(center,board.center)>242)continue;
    let margin=Infinity;
    for(let i=0;i<3&&margin>=20;i++){
      const a=points[i],b=points[(i+1)%3];
      margin=Math.min(margin,distanceToSegment(center,a,b));
      for(let j=0;j<board.anchors.length;j++){
        if(j===triangle[i]||j===triangle[(i+1)%3])continue;
        if(distanceToSegment(board.anchors[j],a,b)<board.hitRadius+10){margin=-1;break;}
      }
    }
    if(margin<20)continue;
    let score=Math.min(margin,48)*3-distance(center,preferred)*.32;
    for(const body of run.enemies){
      if(body.kind==='cyst'||body.kind==='spore')score-=Math.max(0,100-distance(center,body.nucleus))*3;
      if(body.kind==='food'&&distance(center,body.nucleus)<35)score-=16;
    }
    for(const id of triangle)if(!run.isReady(id))score-=22;
    if(score>best){best=score;site=center;}
  }
  return site;
}
