import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import type {CanvasKit,RuntimeEffect} from 'canvaskit-wasm';
import {lightPondSpecimenShader,pondSpecimenShader} from '../src/rendering/shaders/pondSpecimen';

const require=createRequire(import.meta.url);
const kit:Promise<CanvasKit>=require('canvaskit-wasm')({locateFile:(file:string)=>require.resolve('canvaskit-wasm/bin/'+file)});

// Sample all four atlas quadrants over the same water color. A constant
// background isolates the Light source-over calculation from refraction.
test('Light animates the original pond atlas with a single texture and preserves reduced motion',async()=>{
  const C=await kit;
  const full=C.RuntimeEffect.Make(pondSpecimenShader),light=C.RuntimeEffect.Make(lightPondSpecimenShader);
  const waterFx=C.RuntimeEffect.Make('half4 main(float2 p){return half4(0.10,0.20,0.24,1.0);}');
  const art=C.MakeImageFromEncoded(readFileSync('assets/organisms/pond-brightfield-life.png'));
  assert.ok(full&&light&&waterFx&&art);
  const water=waterFx.makeShader(new Float32Array(0));
  const atlas=art.makeShaderOptions(C.TileMode.Clamp,C.TileMode.Clamp,C.FilterMode.Linear,C.MipmapMode.None);
  const size=40,surface=C.MakeSurface(size,size)!;
  const canvas=surface.getCanvas(),paint=new C.Paint();
  canvas.translate(-620,-230);
  function draw(effect:RuntimeEffect,kind:number,clock:number,motion:number){
    const uniforms:Record<string,number|number[]>={
      clock,motion,kind,phase:.7,blur:.005,opacity:.85,water_grade:[.91,1.09,1],water_base:[.055,.115,.15],
      light_direction:[-.6,-.8],depth:.55,frame_origin:[kind%2*.5,Math.floor(kind/2)*.5],
      textureSize:[art!.width(),art!.height()],spriteOrigin:[620,230],displayExtent:size,
      spriteAnchor:[640,250],spriteRotation:0,
    };
    const values=new Float32Array(effect.getUniformFloatCount());
    for(let i=0;i<effect.getUniformCount();i++){
      const value=uniforms[effect.getUniformName(i)];
      values.set(typeof value==='number'?[value]:value,effect.getUniform(i).slot);
    }
    const shader=effect.makeShaderWithChildren(values,effect===full?[water,atlas]:[atlas]);
    canvas.clear(C.Color4f(.10,.20,.24,1));
    paint.setShader(shader);canvas.drawRect(C.XYWHRect(620,230,size,size),paint);surface.flush();
    const snapshot=surface.makeImageSnapshot();
    const pixels=snapshot.readPixels(0,0,{width:size,height:size,colorType:C.ColorType.RGBA_8888,alphaType:C.AlphaType.Premul,colorSpace:C.ColorSpace.SRGB}) as Uint8Array;
    snapshot.delete();shader.delete();return pixels;
  }
  try{
    for(let kind=0;kind<4;kind++){
      const a=draw(full,kind,3,1),b=draw(light,kind,3,1);
      assert.ok(b.some((value,i)=>i%4===1&&value>65),'Specimen should contrast with the water');
      const error=b.reduce((sum,value,i)=>sum+Math.abs(value-a[i]),0);
      assert.ok(error<size*size*3,'Mean channel difference below 1/255');
    }
    assert.notDeepEqual(draw(light,1,1,1),draw(light,1,2,1));
    assert.deepEqual(draw(light,3,1,0),draw(light,3,2,0));
  }finally{
    for(const obj of [paint,surface,atlas,water,art,waterFx,light,full])obj.delete();
  }
});
