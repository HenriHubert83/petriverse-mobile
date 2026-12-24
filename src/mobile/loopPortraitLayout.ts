import type {Point} from '../geometry/loopGeometry';

export function fitPortrait(polygon:readonly Point[],positions:readonly Point[]){
  if(polygon.length<3)return null;
  const width=152,height=108,padding=10,points=[...polygon,...positions];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const {x,y} of points){
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  const scale=Math.min((width-2*padding)/Math.max(1,right-left),(height-2*padding)/Math.max(1,bottom-top));
  const project=(p:Point)=>({x:width/2+(p.x-(left+right)/2)*scale,y:height/2+(p.y-(top+bottom)/2)*scale});
  const anchors=polygon.map(project),markers=positions.map(project);
  const outline='M '+anchors.map(p=>p.x+' '+p.y).join(' L ')+' Z';
  return {width,height,anchors,markers,outline};
}
