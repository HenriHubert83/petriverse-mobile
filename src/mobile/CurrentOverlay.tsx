import React,{useMemo} from 'react';
import {Circle,Group,Path,vec} from '@shopify/react-native-skia';
import {eddyCenters,escortArc} from '../experiments/producerLabRules';
import type {CurrentChoice} from '../experiments/producerLabRules';
import type {Point} from '../geometry/loopGeometry';

const path=(points:readonly Point[])=>'M '+points.map(p=>p.x+' '+p.y).join(' L ');
const eddyPath=path(Array.from({length:25},(_,n)=>{
  const angle=.3+1.9*n/24;
  return {x:62*Math.cos(angle),y:62*Math.sin(angle)};
}))+' M 49 24 L 59 18 L 63 29';

// The lab and campaign draw the same geometry in board coordinates. Passing
// time=0 keeps the direction cues readable when reduced motion is enabled.
export function CurrentOverlay({center,choice,time}:{center:Point;choice:CurrentChoice;time:number}){
  const marks=useMemo(()=>{
    const lane=Array.from({length:7},(_,i)=>{
      const x=center.x-270+i*88,y=center.y-150;
      return `M ${x} ${y} L ${x+42} ${y} M ${x+30} ${y-7} L ${x+42} ${y} L ${x+30} ${y+7}`;
    }).join(' ');
    return {lane,pockets:eddyCenters(center)};
  },[center.x,center.y]);
  if(choice==='channel')return <Path path={marks.lane} style="stroke" strokeWidth={3} color="#80d9ff" opacity={0.8}/>;
  return <Group>{marks.pockets.map((p,i)=><Group key={i} transform={[{translateX:p.x},{translateY:p.y}]}>
    <Group origin={vec(0,0)} transform={[{rotate:-time*.4}]}>
      <Path path={eddyPath} style="stroke" strokeWidth={3} color="#80e6cc" opacity={0.7}/>
    </Group>
  </Group>)}</Group>;
}

export function EscortOverlay({center,swimmers}:{center:Point;swimmers:readonly {id:number;nucleus:Point}[]}){
  const {arc,goal}=useMemo(()=>{
    const points=escortArc(center);
    return {arc:path(points),goal:points[points.length-1]};
  },[center.x,center.y]);
  return <Group>
    <Path path={arc} style="stroke" strokeWidth={3} color="#8ce6d9" opacity={0.5}/>
    <Circle cx={goal.x} cy={goal.y} r={16} color="#99ffcc" opacity={0.35}/>
    <Circle cx={goal.x} cy={goal.y} r={16} style="stroke" strokeWidth={2} color="#ccffe5"/>
    {swimmers.map(body=><Circle key={body.id} cx={body.nucleus.x} cy={body.nucleus.y} r={18} style="stroke" strokeWidth={1.6} color="#ccffe5" opacity={0.7}/>)}
  </Group>;
}
