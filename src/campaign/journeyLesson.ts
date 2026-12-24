// Port of prototype/scripts/journey_lesson.gd; see CREDITS.md and LICENSE.
import type {EncounterSimulation} from '../engine/encounterSimulation';
import type {HarvestResult} from './journeyHarvest';
import {HarvestOrganism} from '../ecology/harvestOrganism';
import {add,scale} from '../ecology/drifter';
export const SMALL_LESSON=[0,8,9],WIDE_LESSON=[0,1,2,10,9,8];
export class JourneyLesson {
  stepIndex=-1;nodes:number[]=[];
  active(run:EncounterSimulation):boolean{return run.stageIndex===0&&this.stepIndex>=0&&this.stepIndex<4;}
  route():number[]{return this.stepIndex<2?SMALL_LESSON:WIDE_LESSON;}
  limit():number{return this.stepIndex<2?3:9;}
  practice(run:EncounterSimulation):boolean{
    return this.active(run)&&(this.stepIndex===0||this.stepIndex===2)&&run.harvest.nourishment>=this.limit();
  }
  canContinue(run:EncounterSimulation):boolean{
    return run.state==='active'&&this.practice(run)&&!run.selection.active&&run.clots.length===0;
  }
  continue(run:EncounterSimulation):boolean{
    if(!this.canContinue(run))return false;
    run.enemies=[];this.nodes=[];this.stepIndex++;
    return true;
  }
  begin(run:EncounterSimulation):void{this.stepIndex=0;this.nodes=[];run.enemies=[];run.harvest.nourishment=0;this.seedFood(run);}
  private seedFood(run:EncounterSimulation):void{
    run.enemies=[];const a=run.board.anchors;
    const centers=[scale(add(add(a[0],a[8]),a[9]),1/3)];
    if(this.stepIndex===2)centers.push(scale(add(add(a[1],a[2]),a[10]),1/3));
    for(const center of centers)for(let i=0;i<3;i++)run.enemies.push(new HarvestOrganism(++run.nextEnemyId,'food',add(center,{x:(i-1)*16,y:0}),{x:0,y:0},i));
  }
  record(run:EncounterSimulation,result:HarvestResult):void{
    if(!this.active(run)||result.rawFood===0||run.enemies.length)return;
    // A cap reached in fragments offers one free demonstration. Completing the
    // practice food in any number of gestures also advances the lesson.
    if(result.practice||(this.stepIndex===0&&[3,4].includes(result.nodes.length))||
      (this.stepIndex===2&&result.nodes.length>=6&&result.rawFood===6)){
      this.nodes=[...result.nodes];this.stepIndex++;
    }
  }
  step(run:EncounterSimulation):void{
    for(const body of run.enemies)body.age=Math.min(body.age,3);
    if([1,3].includes(this.stepIndex)&&this.nodes.every(id=>run.isReady(id))){
      this.stepIndex++;this.nodes=[];if(this.stepIndex===2)this.seedFood(run);
    }else if([0,2].includes(this.stepIndex)&&!run.enemies.length&&!run.clots.length)this.seedFood(run);
  }
  instruction(run:EncounterSimulation,clickMode=false):{title:string;detail:string}{
    if([1,3].includes(this.stepIndex))return {title:'Watch your cells return',detail:`Ready again in ${Math.max(0,...this.nodes.map(id=>run.cells[id].remaining)).toFixed(1)}s. Longer links take a little more time.`};
    if(this.practice(run))return {
      title:this.stepIndex===0?'Practice a triangle':'Practice a wide loop',
      detail:run.clots.length?'Food saved. Wait for your cells to return.':run.selection.active?
        'Food saved. Finish your practice loop or cancel it to continue.':'Food saved. Follow the numbers for free practice or tap Continue.',
    };
    const start=clickMode?'Tap':'Drag',finish=clickMode?'tap Capture':'release';
    return this.stepIndex===2?{title:'Try a wider capture',detail:`${start} through 1 to 6 around both food clusters. Return to 1, then ${finish}.`}:
      {title:'Try a small capture',detail:`${start} 1 → 2 → 3 → 1, then ${finish}. Any ready blue cells can connect.`};
  }
}
