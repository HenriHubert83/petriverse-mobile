// Port of prototype/scripts/water_tracers.gd; see CREDITS.md and LICENSE.
// Visual-only seeded PRNG differs from Godot; gameplay RNG is not affected.
import type {Point} from '../geometry/loopGeometry';
import {smooth} from '../ecology/drifter';
export const CAPACITY=960;
const counts=[240,560,CAPACITY];
export interface TracerFluid {center:Point;sample(at:Point):Point}
export interface TracerLook {key:string;dustSeed:number}
export interface Mote {at:Point;velocity:Point;size:number;depth:number;phase:number;rate:number;response:number;glints:boolean}
interface TracerBatch {mode:'points'|'lines';points:Point[];size:number;opacity:number;color:string}
const TAU=2*Math.PI;
function random(seed:number):()=>number{
  let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export class WaterTracers {
  motes:Mote[]=[];lastTime=-1;recipe='';visibleCount=0;visible=false;
  private rng?:()=>number;

  sync(time:number,motion:number,fluid:TracerFluid,look:TracerLook,quality:number):void{
    if(!this.rng||this.recipe!==look.key||time<this.lastTime){
      this.recipe=look.key;this.rng=random(look.dustSeed^0x47ad11);
      this.motes=[];this.lastTime=time;
    }
    const delta=clamp(time-this.lastTime,0,0.1);this.lastTime=time;
    this.visibleCount=counts[clamp(Math.trunc(quality),0,2)];this.visible=motion>0;
    if(!this.visible)return;

    // All presets share a seeded prefix. Grow it only when requested. Hidden
    // motes stay frozen and resume with the current delta, never a backlog.
    const active=Math.min(this.motes.length,this.visibleCount);
    if(this.motes.length<this.visibleCount){
      const rng=this.rng,range=(a:number,b:number)=>a+(b-a)*rng();
      for(let i=this.motes.length;i<this.visibleCount;i++){
        const angle=rng()*TAU,r=Math.sqrt(range(76*76,366*366));
        const at={x:fluid.center.x+Math.cos(angle)*r,y:fluid.center.y+Math.sin(angle)*r},v=fluid.sample(at);
        this.motes.push({at,velocity:{x:v.x*2.8,y:v.y*2.8},size:range(0.32,0.70),depth:range(0.45,1),phase:rng()*TAU,rate:range(0.45,1.1),response:range(0.08,0.32),glints:i%4===0});
      }
    }
    if(delta<=0)return;
    for(let i=0;i<active;i++){
      const mote=this.motes[i];
      const flow=fluid.sample(mote.at),scale=2.4+mote.depth*0.8,t=1-Math.exp(-delta/mote.response);
      const vx=mote.velocity.x+(flow.x*scale-mote.velocity.x)*t,vy=mote.velocity.y+(flow.y*scale-mote.velocity.y)*t;
      mote.velocity={x:vx,y:vy};mote.at={x:mote.at.x+vx*delta,y:mote.at.y+vy*delta};
      const dx=mote.at.x-fluid.center.x,dy=mote.at.y-fluid.center.y,d=Math.hypot(dx,dy);
      if(d>368||d<68){
        const nx=d?dx/d:1,ny=d?dy/d:0,r=clamp(d,68,368),dot=vx*nx+vy*ny;
        mote.at={x:fluid.center.x+nx*r,y:fluid.center.y+ny*r};
        mote.velocity={x:vx-nx*dot,y:vy-ny*dot};
      }
    }
  }

  // Group by quarter-pixel diameter, eighth-step opacity and glint. Skia
  // draws each trail as an independent pair of points, with no SVG parsing.
  drawBatches(clock:number,quality:0|1|2,reducedMotion:boolean):Map<number,TracerBatch>{
    const batches=new Map<number,TracerBatch>();
    if(reducedMotion||!this.visible)return batches;
    const count=Math.min(this.visibleCount,counts[quality]);
    for(let i=0;i<count;i++){
      const mote=this.motes[i],length=Math.hypot(mote.velocity.x,mote.velocity.y);
      const speed=Math.min(60,length),glint=mote.glints?Math.max(0,Math.sin(clock*mote.rate+mote.phase))**24:0;
      const diameter=Math.max(2,Math.round(mote.size*8)),alpha=Math.round((.43+glint*.55+smooth(5,24,speed)*.18)*mote.depth*8);
      const color=glint>.5?'#f0fafa':'#c2e3f0';
      // Alpha spans 0..9. Negative keys are reserved for the coarser trails.
      const key=(diameter*16+alpha)*2+Number(glint>.5);
      let dots=batches.get(key);
      if(!dots){dots={mode:'points',points:[],size:diameter/4,opacity:alpha/8,color};batches.set(key,dots);}
      dots.points.push(mote.at);

      const tailAlpha=Math.round(alpha/2),tailKey=-1-tailAlpha;
      let trail=batches.get(tailKey);
      if(!trail){trail={mode:'lines',points:[],size:.5,opacity:tailAlpha/4*.2,color};batches.set(tailKey,trail);}
      if(length>0){
        const tail=Math.min(2.5,speed*.055);
        trail.points.push(mote.at,{x:mote.at.x-mote.velocity.x/length*tail,y:mote.at.y-mote.velocity.y/length*tail});
      }
    }
    return batches;
  }

  // Each visible mote: position, rotation, speed fraction, glint flag,
  // size, depth, phase fraction and rate.
  instanceData():Float32Array{
    const data=new Float32Array((this.visible?this.visibleCount:0)*9);
    for(let i=0;i<data.length/9;i++){
      const m=this.motes[i],j=i*9;
      data.set([m.at.x,m.at.y,Math.atan2(m.velocity.y,m.velocity.x),Math.min(Math.hypot(m.velocity.x,m.velocity.y)/60,1),Number(m.glints),m.size,m.depth,m.phase/TAU,m.rate],j);
    }
    return data;
  }
}
