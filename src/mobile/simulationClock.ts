// Bounded fixed simulation steps keep gesture/render frame timing out of rules.
export class SimulationClock {
  private previous:number|undefined;private accumulator=0;
  reset():void{this.previous=undefined;this.accumulator=0;}
  advance(timestamp:number,running:boolean,step:(delta:number)=>void):number{
    if(!Number.isFinite(timestamp)){this.reset();return 0;}
    if(this.previous===undefined||!running){this.previous=timestamp;this.accumulator=0;return 0;}
    const delta=Math.max(0,Math.min(0.25,(timestamp-this.previous)/1000));this.previous=timestamp;this.accumulator+=delta;
    let steps=0;
    while(this.accumulator>=1/60-1e-9){this.accumulator=Math.max(0,this.accumulator-1/60);step(1/60);steps++;}
    return steps;
  }
}

// Keep presentation on the original 30 Hz timeline. A late callback consumes
// one slot and skips missed slots in constant time, without delaying the next
// deadline or changing the fixed simulation step. Allow 1 µs timestamp rounding.
export class RenderDeadline {
  private origin=0;
  private last=-Infinity;
  private slot=-1;

  reset():void{this.last=-Infinity;this.slot=-1;}

  due(now:number):boolean{
    if(!Number.isFinite(now)){this.reset();return false;}
    if(this.slot<0||now<this.last){this.origin=now;this.slot=-1;}
    this.last=now;
    const slot=Math.floor((now-this.origin+.001)*30/1000);
    if(slot<=this.slot)return false;
    this.slot=slot;
    return true;
  }
}
