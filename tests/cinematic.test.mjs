import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCinematicRenderer} from '../src/cinematic.js';

function recordingRenderer(scene){
  let target=null,color=new T.Color(0x090709),alpha=1;
  const focusDraws=[],depthDraws=[];
  return {focusDraws,depthDraws,capabilities:{maxSamples:2},autoClear:true,outputColorSpace:T.SRGBColorSpace,toneMapping:T.ACESFilmicToneMapping,toneMappingExposure:.9,
    getPixelRatio:()=>1,getSize:v=>v.set(900,675),getDrawingBufferSize:v=>v.set(900,675),getRenderTarget:()=>target,setRenderTarget(value){target=value;},
    getClearColor:c=>c.copy(color),getClearAlpha:()=>alpha,setClearAlpha:value=>{alpha=value;},setClearColor:(c,a=alpha)=>{color.set(c);alpha=a;},clear(){},
    render(object){
      if(object===scene){if(scene.overrideMaterial)depthDraws.push(scene.overrideMaterial);return;}
      if(object.material?.uniforms?.focus)focusDraws.push(object.material.uniforms.focus.value);
    }
  };
}

test('focus stays fixed when the camera moves, the recorder moves and presets switch',()=>{
  const scene=new T.Scene(),hero=new T.Mesh(new T.BoxGeometry(.58,.17,.11),new T.MeshStandardMaterial());scene.add(hero);
  const camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera});presentation.setPreset(1);
  for(const position of [[.96,.24,1.05],[.24,.1,.17],[.95,.11,.04],[.25,1.2,.02],[2,1.5,3]]){
    camera.position.fromArray(position);hero.position.x+=.02;camera.lookAt(hero.position);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    presentation.render(1000);
    assert.equal(presentation.audit().focusDistance,.8);assert.equal(presentation.audit().recorderSharpMask,false);
  }
  presentation.setPreset(0);presentation.setPreset(1);presentation.render(2000);
  assert.deepEqual(renderer.focusDraws,[.8,.8,.8,.8,.8,.8]);
  for(const depth of renderer.depthDraws){assert(depth.isMeshDepthMaterial);assert.equal(depth.depthPacking,T.RGBDepthPacking);assert.equal(depth.side,T.DoubleSide);}
  assert.equal(scene.overrideMaterial,null);assert.equal(renderer.getRenderTarget(),null);assert.equal(renderer.autoClear,true);
  presentation.dispose();hero.geometry.dispose();hero.material.dispose();
});

test('default presentation uses the existing direct renderer without allocating postprocessing',()=>{
  let renders=0;
  const renderer={render(){renders++;}},scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const presentation=createCinematicRenderer({renderer,scene,camera});
  presentation.render(0);presentation.setPreset(0);presentation.render(10);
  assert.equal(renders,2);assert.equal(presentation.audit().postProcessingPixels,0);
  assert.equal(presentation.preset,0);presentation.dispose();
});
