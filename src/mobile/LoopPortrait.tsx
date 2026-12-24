import React from 'react';
import {View} from 'react-native';
import {Canvas,Circle,Group,Path} from '@shopify/react-native-skia';
import type {Point} from '../geometry/loopGeometry';
import {fitPortrait} from './loopPortraitLayout';

/** Project the recorded board geometry into this small, static keepsake. */
export function LoopPortrait({polygon,positions,kinds,danger=false,label}:{
  polygon:readonly Point[];positions:readonly Point[];kinds:readonly string[];danger?:boolean;label:string;
}){
  const scene=fitPortrait(polygon,positions);
  if(!scene)return null;
  const {width,height,outline,anchors,markers}=scene;
  return <View accessible accessibilityLabel={label} accessibilityRole="image" style={{width,height,alignSelf:'center'}}>
    <Canvas style={{width,height}}>
      <Path path={outline} color={danger?'#422337':'#133d43'}/>
      <Path path={outline} color={danger?'#ff9490':'#75d9da'} style="stroke" strokeWidth={2}/>
      {anchors.map((p,i)=><Circle key={'a'+i} cx={p.x} cy={p.y} r={3.5} color="#c0ebff"/>)}
      {markers.map(({x,y},i)=>{
        const kind=kinds[i];
        if(kind==='cyst'&&danger)return <Path key={i} path={`M ${x-4} ${y-4} l 8 8 M ${x+4} ${y-4} l -8 8`}
          style="stroke" strokeWidth={2.5} color="#ff9ed2"/>;
        if(kind==='spore')return <Group key={i}>
          <Circle cx={x} cy={y} r={8} color="#8be7d0" opacity={0.28}/>
          <Circle cx={x} cy={y} r={4.5} color="#fff4d7"/>
        </Group>;
        return <Circle key={i} cx={x} cy={y} r={3.5} color={kind==='food'?'#a2e47b':kind==='cyst'?'#d590f1':'#ffc174'}/>;
      })}
    </Canvas>
  </View>;
}
