import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board,MOTION_STEP} from '../src/geometry/board';
import {FluidField,COUNT,SIZE,STEP} from '../src/engine/fluidField';
import {RenderDeadline} from '../src/mobile/simulationClock';
import {WaterTracers} from '../src/rendering/waterTracers';

const center={x:640,y:450};
const look={key:'stress',dustSeed:17};

test('30 Hz presentation holds its phase across rounded device callback rates',()=>{
  for(const hz of [59.94,60,90,120,144]){
    const gate=new RenderDeadline();let frames=0;
    for(let i=0;i<60*hz;i++){
      const now=350.125+Math.round(1e6*i/hz)/1000;
      if(gate.due(now))frames++;
    }
    assert.equal(frames,1800,String(hz));
  }
});

test('presentation skips stale frames, tolerates clock resets and never drains a backlog',()=>{
  const gate=new RenderDeadline();
  assert.equal(gate.due(500),true);
  assert.equal(gate.due(510),false);
  assert.equal(gate.due(545),true);
  assert.equal(gate.due(566.667),true);
  const resumed=500+86400000;
  assert.equal(gate.due(resumed),true);
  assert.equal(gate.due(resumed),false);
  assert.equal(gate.due(resumed+16),false);
  assert.equal(gate.due(0),true);
  assert.equal(gate.due(NaN),false);
  assert.equal(gate.due(1),true);
  gate.reset();assert.equal(gate.due(1),true);
});

test('every accepted drift also passes the full crossing check after holds, resets and layout replacement',()=>{
  const board=new Board(),probe=new Board();
  const flow={sample:()=>({x:14,y:-9})};
  for(let dish=0;dish<3;dish++){
    const restored=new Board();restored.configureDish(dish);
    // A resumed save can replace all positions without calling resetMotion.
    board.anchors=restored.anchors.slice();board.motionHomes=board.anchors.slice();
    for(let step=0;step<360;step++){
      if(step===120)board.resetMotion();
      if(step===240)board.velocities[0]={x:1100,y:0};
      probe.anchors=board.anchors.slice();
      const held=step%50<12?[2,3,4]:[];
      board.stepMotion(MOTION_STEP,held,flow);
      for(let id=0;id<board.anchors.length;id++){
        if(probe.anchors[id]===board.anchors[id])continue;
        assert.ok(!held.includes(id));
        assert.ok(probe.canMove(id,board.anchors[id]));
        probe.anchors[id]=board.anchors[id];
      }
    }
    assert.deepEqual(board.validateBoard(),[]);
  }
});

test('cached wet neighbors match nine ordered pressure passes for each grid, including a reset',()=>{
  const field=new FluidField();
  for(const radius of [392,180,430,392]){
    field.reset(center,radius,31);
    field.sources=Array.from({length:22},(_,i)=>({x:640+145*Math.sin(i),y:450+162*Math.cos(i),radial:15,curl:7}));
    for(let step=0;step<12;step++){
      field.step(STEP);
      const pressure=new Float32Array(COUNT);
      for(let pass=0;pass<9;pass++)for(let i=0;i<COUNT;i++)if(field.wet[i]){
        let sum=0,count=0;
        for(const j of [i-1,i+1,i-SIZE,i+SIZE])if(field.wet[j]){sum+=pressure[j];count++;}
        pressure[i]=(field.divergence[i]+sum)/Math.max(count,1);
      }
      assert.deepEqual(field.pressure,pressure);
    }
  }
});

test('tracers sample only visible motes, preserve their seeded prefix and do not catch up when re-enabled',()=>{
  let samples=0;
  const fluid={center,sample:()=>{samples++;return {x:3,y:4};}};
  const a=new WaterTracers(),b=new WaterTracers();
  a.sync(0,0,fluid,look,0);assert.equal(samples,0);
  a.sync(0,1,fluid,look,0);assert.equal(samples,240);
  a.sync(0,1,fluid,look,1);assert.equal(samples,560);
  a.sync(0,1,fluid,look,2);assert.equal(samples,960);
  b.sync(0,1,fluid,look,2);assert.deepEqual(a.motes,b.motes);
  const frozen=structuredClone(a.motes.slice(240));samples=0;
  for(let i=1;i<=200;i++)a.sync(i*STEP,1,fluid,look,0);
  assert.equal(samples,200*240);
  assert.deepEqual(a.motes.slice(240),frozen);
  assert.equal(a.instanceData().length,240*9);
  a.sync(10,1,fluid,look,2);assert.deepEqual(a.motes.slice(240),frozen);
  a.sync(0,1,fluid,look,1);assert.deepEqual(a.motes,b.motes.slice(0,560));
  assert.equal(a.drawBatches(0,1,true).size,0);
});

test('numeric water trails are independent line pairs with the original direction and length',()=>{
  const a=new WaterTracers();
  a.sync(0,1,{center,sample:()=>({x:3,y:4})},look,2);
  a.motes[0].velocity={x:0,y:0};
  a.motes[1].velocity={x:100,y:0};
  const source=new Map(a.motes.map(m=>[m.at,m.velocity]));
  for(const quality of [0,1,2] as const){
    const count=[240,560,960][quality];
    const dots=new Set(),tails=new Set();
    for(const batch of a.drawBatches(2,quality,false).values()){
      if(batch.mode==='points'){for(const point of batch.points)dots.add(point);continue;}
      assert.equal(batch.points.length%2,0);
      for(let i=0;i<batch.points.length;i+=2){
        const at=batch.points[i],end=batch.points[i+1],v=source.get(at)!;
        const length=Math.hypot(v.x,v.y),tail=Math.min(2.5,length*.055);
        assert.ok(length>0);
        assert.deepEqual(end,{x:at.x-v.x/length*tail,y:at.y-v.y/length*tail});
        tails.add(at);
      }
    }
    assert.equal(dots.size,count);assert.equal(tails.size,count-1);
  }
});
