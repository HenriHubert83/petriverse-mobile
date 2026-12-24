// Capture, scoring, blooms and ordinary encounter rules from journey_harvest.gd.
// Legacy final surge remains separate migration work.
// See CREDITS.md and LICENSE.
import type {Point} from '../geometry/loopGeometry';
import {distanceToSegment} from '../geometry/loopGeometry';
import type {CapturePlan} from '../geometry/loopResolver';
import type {EncounterSimulation} from '../engine/encounterSimulation';
import {damage} from '../evolution/captureRules';
import {Drifter,add,sub,scale,unit} from '../ecology/drifter';
import {Amoeba} from '../ecology/amoeba';
import {EcologyEnemy} from '../ecology/ecologyEnemy';
import {HarvestOrganism} from '../ecology/harvestOrganism';
import {EncounterEcology} from '../ecology/encounterEcology';
import {JourneyBoss} from './journeyBoss';
import {captureMastery} from './journeyMastery';
import type {Feat} from './journeyMastery';
import {BLOOM_CYCLE} from './encounterRhythm';
import {HabitatEvents} from './habitatEvents';
import {beginDiscoveries,stepDiscoveries} from './journeyDiscoveries';
import {formDefinition} from '../content/creatureCatalogue';
import {trimHabitatBloom} from './journeyHabitats';
import {advancePassage,launchPassage,moveInCurrent,pearlSite} from './journeyPassage';
import type {Passage} from './journeyPassage';

export interface EncounterSpec {
  stage:number;mode:'feed'|'rescue'|'purify'|'defend'|'sectors'|'boss';
  food:number;target:number;duration:number;generated?:boolean;
  name?:string;lesson?:string;threats?:number;featured?:string;families?:readonly string[];
  hunter?:string;sectorStep?:number;phageLesson?:boolean;
  event?:'migration'|'hatching'|'traveller';eventAt?:number;
  revision?:1|2;par?:number;currentFork?:boolean;escort?:boolean;
}
export interface HarvestOutcome {
  food:number;poison:number;threats:number;rescued:number;purified:number;rawFood:number;
  filtered:number;bossLayers:number;wardens:number;salvage:number;foodBonuses:Record<string,number>;cellsRescued:number;
  practice?:boolean;armorHits?:number;frenzy?:boolean;escortRescued?:number;
}
export interface HarvestResult extends HarvestOutcome {
  valid:true;ids:number[];points:number;captureGrade:string;captureBonus:number;flow:number;flowBonus:number;
  polygon:Point[];positions:Point[];preyKinds:string[];preyForms:string[];nodes:number[];
  kills:number;bodies:number;armorHits:number;restoredNode:number;recovery:number;mastery:Feat[];
}
export const FLOW_WINDOW=3,FLOW_STEP=40;
export class JourneyHarvest {
  readonly ecology=new EncounterEcology();
  readonly events=new HabitatEvents();
  nourishment=0;poisonTaken=0;rescued=0;purified=0;defended=0;visited:number[]=[];
  cleanFood=0;huntersCaptured=0;bossHits=0;flow=0;bestFlow=0;lastFlowTime=-100;
  lossTitle='The mother died.';lossReason='';rotation=0;
  blooms=0;sporesSpawned=0;threatsSpawned=0;nextBloom=18;lastRefill=0;
  visitorAt=-1;visitorSpawned=false;
  passage:Passage|null=null;
  fractureSupplied=false;
  constructor(readonly spec:Readonly<EncounterSpec>){}

  begin(run:EncounterSimulation):void{
    this.rotation=run.rng.int(0,7);
    for(const area of run.stageIndex===0?[0,3,6]:this.spec.mode==='boss'?[0]:[0,3])this.spawnBloom(run,(this.rotation+area)%8);
    this.nextBloom=run.stageIndex>0?BLOOM_CYCLE:18;
    if(this.spec.escort)launchPassage(run);
    else if(this.spec.mode==='rescue')this.spawnSpore(run);
    if(this.spec.mode==='boss'){
      const boss=new JourneyBoss(++run.nextEnemyId,run.board,Math.floor(run.stageIndex/4) as 0|1|2);
      run.enemies.push(boss);run.discover(boss.kind);
    }
    run.discover('food');run.discover('cyst');this.ecology.begin(run);beginDiscoveries(run);this.events.begin(run);
  }
  spawnBloom(run:EncounterSimulation,sector:number):void{
    const first=run.enemies.length;
    const next=(sector+1)%8,anchors=run.board.anchors;
    const a=anchors[sector],b=anchors[8+sector],c=anchors[8+next],d=anchors[next];
    const phase=run.rng.float(0,2*Math.PI),rich=scale(add(add(a,c),d),1/3);
    const outward=unit(sub(rich,run.board.center)),tangent={x:outward.y,y:-outward.x};
    const sites=[add(add(scale(a,0.25),scale(b,0.45)),scale(c,0.30)),
      add(add(scale(a,0.25),scale(b,0.23)),scale(c,0.52)),add(add(scale(a,0.48),scale(b,0.26)),scale(c,0.26)),
      sub(add(rich,scale(tangent,26)),scale(outward,9)),sub(sub(rich,scale(tangent,25)),scale(outward,8)),
      add(rich,scale(tangent,6)),add(sub(rich,scale(tangent,13)),scale(outward,10))];
    this.blooms++;
    for(let i=0;i<sites.length;i++){
      const body=new HarvestOrganism(++run.nextEnemyId,i<5?'food':'cyst',sites[i],i<3?{x:8,y:6}:{x:16,y:13},phase+i*1.71);
      body.bloomId=this.blooms;
      if(i>=5&&['purify','boss'].includes(this.spec.mode)){
        const outerA=anchors[8+sector],outerB=anchors[16+sector],outerC=anchors[16+next];
        body.origin=add(add(scale(outerA,0.25),scale(outerB,i===5?0.48:0.27)),scale(outerC,i===5?0.27:0.48));
        body.nucleus={...body.origin};body.drift={x:7,y:5};
      }
      run.enemies.push(body);if(run.creatureContentEnabled)run.assignForm(body);
    }
    if(run.habitatApplied)trimHabitatBloom(run,run.enemies.slice(first));
  }
  spawnSpore(run:EncounterSimulation,area=-1):HarvestOrganism{
    const sector=area<0?(this.rotation+this.sporesSpawned*3+1)%8:area,a=run.board.anchors;
    const at=scale(add(add(a[8+sector],a[16+sector]),a[16+(sector+1)%8]),1/3);
    const site=this.spec.revision===2&&!this.spec.escort?pearlSite(run,at):at;
    const spore=new HarvestOrganism(++run.nextEnemyId,'spore',site,{x:5,y:4},this.sporesSpawned++);
    run.enemies.push(spore);run.discover('spore');if(run.creatureContentEnabled)run.assignForm(spore);
    return spore;
  }
  stepContent(run:EncounterSimulation,delta:number):void{
    if(run.lessonActive()){run.lesson.step(run);return;}
    run.enemies=run.enemies.filter(b=>!(b instanceof HarvestOrganism)||!['food','cyst','spore'].includes(b.kind)||b.age<b.lifetime());
    const now=run.stageElapsed,needsFood=this.nourishment<(this.spec.mode==='boss'?3:this.spec.food);
    if(needsFood&&run.enemies.filter(b=>b.kind==='food').length<2&&now-this.lastRefill>=18&&this.nextBloom-now>8&&now<this.spec.duration-18){
      this.nextBloom=now;this.lastRefill=now;
    }
    while(now>=this.nextBloom&&this.nextBloom<this.spec.duration-18){
      this.spawnBloom(run,(this.rotation+this.blooms*3+1)%8);
      if(this.spec.mode==='rescue'&&!this.passage&&this.rescued<this.spec.target&&run.enemies.filter(b=>b.kind==='spore').length<2)this.spawnSpore(run);
      this.nextBloom+=run.stageIndex>0?BLOOM_CYCLE:26;
    }
    if(this.passage)advancePassage(run);
    this.stepExistingBodies(run,delta);
  }

  outcome(ids:readonly number[],run:EncounterSimulation,loopSize=run.selection.path.length):HarvestOutcome{
    const result:HarvestOutcome={food:0,poison:0,threats:0,rescued:0,purified:0,rawFood:0,filtered:0,
      bossLayers:0,wardens:0,salvage:0,foodBonuses:{},cellsRescued:0};
    let cysts=0,caughtNuclei=0;
    const frenzy=run.mutations.includes('frenzy'),power=damage(run.mutations,loopSize);
    for(const body of run.enemies){
      if(!ids.includes(body.id))continue;
      if(frenzy&&(body.isBoss()?body.canTakePulse()&&this.nourishment>=3&&body.health===1:body.health<=power)){
        caughtNuclei+=body.nuclei().length;
      }
      if(body.kind==='food')result.rawFood++;
      else if(body.kind==='cyst')cysts++;
      else if(body.kind==='spore'){
        result.rescued++;
        if(this.passage?.ids.includes(body.id))result.escortRescued=(result.escortRescued??0)+1;
      }
      else if(body.kind==='warden')result.wardens++;
      else if(body.isBoss()){
        if(this.nourishment>=3&&body.canTakePulse())result.bossLayers++;
      }else if(body.health<=power){
        result.threats++;
        if(body instanceof Amoeba&&body.captiveNode>=0)result.cellsRescued++;
        if(body instanceof EcologyEnemy&&['grazer','bacterium'].includes(body.kind))result.salvage+=body.storedFood;
        result.salvage+=body.carriedFood;
      }else if(body.kind==='shellback')result.armorHits=(result.armorHits??0)+1;
    }
    if(frenzy&&caughtNuclei>=3)result.frenzy=true;
    result.food=result.rawFood+result.salvage;result.poison=cysts;
    if(this.spec.mode==='purify'&&result.rawFood===0&&result.rescued===0&&result.threats===0&&ids.length===cysts){
      result.purified=cysts;result.poison=0;
    }else if(run.mutations.includes('filter')){result.filtered=Math.min(1,cysts);result.poison-=result.filtered;}
    const has=(id:string)=>run.mutations.includes(id),bonuses=result.foodBonuses;
    if(has('fission')&&loopSize<=4&&result.rawFood>0&&result.poison===0)bonuses.fission=1;
    if(has('elastic')&&loopSize>=6&&result.rawFood>0)bonuses.elastic=result.rawFood;
    if(has('feast')&&result.rawFood>=4)bonuses.feast=2;
    if(has('grazer')&&[1,2].includes(result.rawFood)&&result.poison===0)bonuses.grazer=1;
    if(has('symbiosis')&&result.threats>0)bonuses.symbiosis=result.threats*2;
    if(has('catalyst')&&result.purified===0&&cysts>0)bonuses.catalyst=cysts*2;
    if(run.growthActive('feeder')>0&&result.rawFood>=4&&result.poison===0)bonuses.feeder=run.growthActive('feeder');
    result.food+=Object.values(bonuses).reduce((a,b)=>a+b,0);
    if(run.lessonActive()){
      result.food=Math.min(result.rawFood,Math.max(0,run.lesson.limit()-this.nourishment));
      result.foodBonuses={};
      if(run.lesson.practice(run))result.practice=true;
    }
    return result;
  }
  hunterQuota():number{return this.spec.mode==='feed'&&this.spec.generated&&this.spec.stage>=4?2:0;}

  commit(plan:CapturePlan,run:EncounterSimulation):HarvestResult{
    const {nodes,polygon,ids,recovery}=plan,result=this.outcome(ids,run,nodes.length);
    const positions:Point[]=[],preyKinds:string[]=[],preyForms:string[]=[],absorbed:number[]=[],splitHearts:Point[]=[];
    let armorHits=0,bossLayers=0,poisonLeft=result.poison;
    run.motherDamage.prepareIntegrity(run.integrity);
    for(const body of run.enemies){
      if(!ids.includes(body.id))continue;
      if(body.isBoss()){
        if(this.nourishment<3||!body.canTakePulse())continue;
        this.nourishment-=3;bossLayers++;this.bossHits++;
        if(!body.applyPulse(1)){
          if(body instanceof JourneyBoss&&body.variant===2)splitHearts.push({...body.nucleus});
          continue;
        }
        run.bossDefeated=true;
      }else if(!['food','cyst','spore'].includes(body.kind)){
        if(!body.applyPulse(damage(run.mutations,nodes.length))){armorHits++;continue;}
        if(['drifter','shellback','twinspore','divider'].includes(body.kind))this.huntersCaptured++;
      }
      if(body.kind==='food'){
        const v=sub(body.nucleus,run.board.center),angle=Math.atan2(v.y,v.x)/(Math.PI/4);
        // Godot roundi resolves half-way values away from zero, unlike Math.round.
        const sector=((Math.sign(angle)*Math.floor(Math.abs(angle)+0.5))%8+8)%8;
        if(!this.visited.includes(sector))this.visited.push(sector);
      }
      if(body.kind==='cyst'&&poisonLeft>0){
        const origin=add(run.board.center,scale(unit(sub(body.nucleus,run.board.center)),43));
        run.motherDamage.record(body.id,origin,run.board.center,'cyst',[origin]);poisonLeft--;
      }
      if(body.kind==='spore')run.rescuedSpecimens.push({token:`${run.runSeed}:${run.stageIndex}:${body.id}`,
        form:body.form,stage:run.stageIndex,encounter:run.encounterIndex+1,rare:body.visitor||!!formDefinition(body.form)?.expedition,story:body.story,
        ...(this.spec.revision===2?{loop:{polygon:polygon.map(p=>({...p})),pearl:{...body.nucleus}}}:{})});
      if(body instanceof Amoeba)run.amoebas.rescue(run,body);
      absorbed.push(body.id);
      for(const p of body.nuclei()){positions.push({...p});preyKinds.push(body.kind);preyForms.push(body.form);}
    }
    for(const at of splitHearts){
      const offset=sub(at,run.board.center),birthplace=add(run.board.center,scale(unit(offset),Math.max(180,Math.hypot(offset.x,offset.y))));
      const young=new Drifter(++run.nextEnemyId,birthplace,5.4,'twinspore');young.stunned=3;young.foragingDone=true;
      run.enemies.push(young);run.discover('twinspore');
      this.ecology.announce('Young hearts are hatching nearby · catch both before they reach Mother');
    }
    this.nourishment+=result.food;if(this.spec.mode==='boss')this.nourishment=Math.min(6,this.nourishment);
    run.bankFood(result.food);run.totalFood+=result.food;this.poisonTaken+=result.poison;
    run.integrity=Math.max(0,run.integrity-result.poison);
    this.rescued+=result.rescued;this.purified+=result.purified;this.defended+=result.threats;run.totalRescued+=result.rescued;
    if(this.passage)this.passage.rescued+=result.escortRescued??0;
    const mastery=captureMastery(run,absorbed,result.poison);
    run.enemies=run.enemies.filter(b=>!absorbed.includes(b.id));
    const center=scale(polygon.reduce(add,{x:0,y:0}),1/polygon.length);
    if(absorbed.length&&run.stageIndex>=2)this.ecology.disturbSurvivors(run,center);
    this.ecology.resolveGates(run);
    const lesson=run.lessonActive(),kills=(lesson?result.food:result.rawFood)+result.threats;
    run.kills+=kills;run.bestCapture=Math.max(run.bestCapture,result.rawFood);run.loopsDrawn++;
    let captureGrade='',captureBonus=0,flowBonus=0;
    if(!lesson&&result.poison===0){
      if(positions.length>=7){captureGrade='Living constellation';captureBonus=300;}
      else if(positions.length>=5){captureGrade='Grand sweep';captureBonus=150;}
      else if(result.rawFood>=2&&result.threats>=1){captureGrade='Balanced harvest';captureBonus=75;}
    }
    const meaningful=result.food>0||result.threats>0||result.rescued>0||result.purified>0||bossLayers>0;
    if(!lesson&&meaningful&&result.poison===0){
      this.flow=run.stageElapsed-this.lastFlowTime<=FLOW_WINDOW?this.flow+1:1;
      this.lastFlowTime=run.stageElapsed;this.bestFlow=Math.max(this.bestFlow,this.flow);flowBonus=FLOW_STEP*Math.min(this.flow-1,5);
    }else this.flow=0;
    const points=result.food*25+result.threats*100+result.rescued*150+result.purified*30+bossLayers*300+captureBonus+flowBonus;
    run.score+=points;
    if(run.mutations.includes('nursery')&&result.poison===0){
      this.cleanFood+=result.rawFood;
      if(this.cleanFood>=12&&run.integrity>0){this.cleanFood-=12;run.heal(1);}
    }
    let restoredNode=-1;
    if(result.frenzy){restoredNode=nodes[0];run.cells[restoredNode].remaining=0;}
    if(run.mutations.includes('lure'))for(const body of run.enemies){
      if(body.kind==='food'&&polygon.some((p,i)=>distanceToSegment(body.nucleus,p,polygon[(i+1)%polygon.length])<110))body.pullToward(center,22);
    }
    if(run.mutations.includes('residual'))run.residuals.push({polygon:polygon.map(p=>({...p})),remaining:4});
    return {...result,valid:true,ids:[...ids],points,captureGrade,captureBonus,flow:this.flow,flowBonus,
      polygon:polygon.map(p=>({...p})),positions,preyKinds,preyForms,nodes:[...nodes],kills,
      bodies:positions.length,armorHits,restoredNode,recovery,bossLayers,mastery};
  }
  objectiveCount():number{
    if(this.passage)return this.passage.arrived+this.passage.rescued;
    switch(this.spec.mode){
      case 'feed':return this.hunterQuota()>0?this.huntersCaptured:this.nourishment;
      case 'rescue':return this.rescued;
      case 'purify':return this.purified;
      case 'defend':return this.defended;
      case 'sectors':return this.visited.length;
      case 'boss':return this.bossHits;
    }
  }
  objectiveLabel():string{
    if(this.passage)return 'young safe';
    if(this.hunterQuota()>0)return 'hunters captured';
    return {rescue:'spores rescued',purify:'cysts neutralized',defend:'hunters captured',sectors:'feeding sectors',boss:'layers dissolved',feed:'food gathered'}[this.spec.mode];
  }
  deadline():number{return this.spec.duration;}
  checkCompletion(run:EncounterSimulation):void{
    if(run.state!=='active'||run.lessonActive())return;
    if(run.integrity<=0){
      this.lossTitle='The mother was poisoned.';this.lossReason='A mixed meal cost Mother her last core. Keep purple cysts outside the loop or nudge them away first.';run.state='loss';
    }else if(this.spec.mode==='boss'?run.bossDefeated:
      (!this.passage||this.passage.arrived>0)&&this.nourishment>=this.spec.food&&
        (this.spec.mode==='feed'?this.huntersCaptured>=this.hunterQuota():this.objectiveCount()>=this.spec.target)){
      run.finishEncounter();
    }
    if(run.state==='active'&&run.stageElapsed>=this.deadline()){
      this.lossTitle='The current moved on.';this.lossReason="The encounter's goals were unfinished. Retry this encounter with your colony intact.";run.state='loss';
    }
    if(run.state!=='active')run.selection.cancel();
  }
  stepExistingBodies(run:EncounterSimulation,delta:number):void{
    run.enemies=run.enemies.filter(b=>!(b instanceof HarvestOrganism)||!['food','cyst','spore'].includes(b.kind)||b.age<b.lifetime());
    this.ecology.stepExistingBodies(run,delta);
    if(run.contentEnabled){stepDiscoveries(run,delta);this.events.step(run,delta);}
    if(run.stageIndex>=4){
      const now=run.stageElapsed;
      const current=run.stageIndex>=8?{x:Math.cos(now*0.025)*0.65,y:Math.sin(now*0.025)*0.65}:
        {x:Math.floor(now/18)%2===0?0.7:-0.7,y:0.18*Math.sin(now*0.1)};
      for(const body of run.enemies)if(body instanceof HarvestOrganism&&['food','cyst','spore'].includes(body.kind)){
        if(body.story==='escort')continue;
        if(body.story==='channel'||body.story==='shelter')moveInCurrent(run,body,delta);
        else body.origin=add(body.origin,scale(current,delta));
      }
    }
  }
}
