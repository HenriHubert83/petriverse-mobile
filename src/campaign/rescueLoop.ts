// A rescue records only board-space coordinates. No renderer or device data
// enters a journey checkpoint or the permanent pond collection.
import {contains,simplePolygon,type Point} from '../geometry/loopGeometry';
import type {RescueLoop,RescuedSpecimen} from '../engine/encounterSimulation';

function isRecord(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
function readPoint(value:unknown):Point{
  if(!isRecord(value)||typeof value.x!=='number'||typeof value.y!=='number'||
    !Number.isFinite(value.x)||!Number.isFinite(value.y)||Math.abs(value.x)>1e5||Math.abs(value.y)>1e5){
    throw Error('Invalid rescue position');
  }
  return {x:value.x,y:value.y};
}
export function readRescueLoop(value:unknown):RescueLoop{
  if(!isRecord(value)||!Array.isArray(value.polygon)||value.polygon.length<3||value.polygon.length>10){
    throw Error('Invalid rescue loop');
  }
  const polygon=Array.from(value.polygon,readPoint),pearl=readPoint(value.pearl);
  if(!simplePolygon(polygon)||!contains(pearl,polygon))throw Error('Invalid rescue geometry');
  return {polygon,pearl};
}
export function copySpecimen(specimen:RescuedSpecimen):RescuedSpecimen{
  const {loop}=specimen;
  return loop?{...specimen,loop:{polygon:loop.polygon.map(p=>({...p})),pearl:{...loop.pearl}}}:{...specimen};
}
