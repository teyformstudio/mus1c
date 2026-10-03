import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCinematicRenderer} from '../src/cinematic.js';

function recordingRenderer(scene){
  let target=null,color=new T.Color(0x090709),alpha=1;
  const focusDraws=[],depthDraws=[],paintDraws=[],dreamDraws=[],finishDraws=[],filmDraws=[],musicDraws=[],dreamMaterials=new Set();
  return {focusDraws,depthDraws,paintDraws,dreamDraws,finishDraws,filmDraws,musicDraws,dreamMaterials,capabilities:{maxSamples:2},autoClear:true,outputColorSpace:T.SRGBColorSpace,toneMapping:T.ACESFilmicToneMapping,toneMappingExposure:.9,
    getPixelRatio:()=>1,getSize:v=>v.set(900,675),getDrawingBufferSize:v=>v.set(900,675),getRenderTarget:()=>target,setRenderTarget(value){target=value;},
    getClearColor:c=>c.copy(color),getClearAlpha:()=>alpha,setClearAlpha:value=>{alpha=value;},setClearColor:(c,a=alpha)=>{color.set(c);alpha=a;},clear(){},
    render(object){
      if(object===scene){if(scene.overrideMaterial)depthDraws.push(scene.overrideMaterial);return;}
      if(object.material?.uniforms?.focus&&object.material.uniforms.tColor)focusDraws.push(object.material.uniforms.focus.value);
      const uniforms=object.material?.uniforms;
      if(uniforms?.pixelRatio&&!uniforms.brushTime&&!uniforms.mangaStyle)paintDraws.push(true);
      if(uniforms?.musicPulse)musicDraws.push({style:uniforms.mangaStyle?.value??null,pulse:uniforms.musicPulse.value,energy:uniforms.musicEnergy?.value??null});
      if(uniforms?.brushTime){dreamMaterials.add(object.material);dreamDraws.push({time:uniforms.brushTime.value,size:uniforms.resolution.value.toArray(),ratio:uniforms.pixelRatio.value,style:uniforms.paintStyle.value});}
      if(uniforms?.grainPixel&&!uniforms.brushTime){finishDraws.push(true);filmDraws.push({mode:uniforms.gradeMode.value,saturation:uniforms.saturation.value,grain:uniforms.grain.value,grainPixel:uniforms.grainPixel.value,vignette:uniforms.vignette.value});}
    }
  };
}

test('focus stays fixed when the camera moves, the recorder moves and presets switch',()=>{
  const scene=new T.Scene(),hero=new T.Mesh(new T.BoxGeometry(.58,.17,.11),new T.MeshStandardMaterial());scene.add(hero);
  const camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera});presentation.setPreset(0);
  for(const position of [[.96,.24,1.05],[.24,.1,.17],[.95,.11,.04],[.25,1.2,.02],[2,1.5,3]]){
    camera.position.fromArray(position);hero.position.x+=.02;camera.lookAt(hero.position);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    presentation.render(1000);
    assert.equal(presentation.audit().focusDistance,.8);assert.equal(presentation.audit().recorderSharpMask,false);
  }
  presentation.setPreset(1);presentation.render(1500);assert(!presentation.audit().depthOfField);presentation.setPreset(0);presentation.render(2000);
  assert.deepEqual(renderer.focusDraws,[.8,.8,.8,.8,.8,.8]);
  for(const depth of renderer.depthDraws){assert(depth.isMeshDepthMaterial);assert.equal(depth.depthPacking,T.RGBDepthPacking);assert.equal(depth.side,T.DoubleSide);}
  assert.equal(scene.overrideMaterial,null);assert.equal(renderer.getRenderTarget(),null);assert.equal(renderer.autoClear,true);
  presentation.dispose();hero.geometry.dispose();hero.material.dispose();
});

test('all ten presets respond to original musical dynamics, restore their quiet view and leave camera and focus unchanged',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,16/9,.005,12),renderer=recordingRenderer(scene);
  const model={state:{musicEnergy:0},focus:new T.Vector3(0,.1,0)},presentation=createCinematicRenderer({renderer,scene,camera,model});
  const position=camera.position.clone(),projection=camera.projectionMatrix.clone();let now=0;
  for(let preset=0;preset<10;preset++){
    presentation.setPreset(preset);model.state.musicEnergy=0;now+=1000;presentation.render(now);
    assert.equal(presentation.preset,preset);assert.equal(presentation.audit().bloomStrength,.085);assert(presentation.audit().musicReactive);
    model.state.musicEnergy=.25;presentation.render(now+1000/30);
    assert(presentation.audit().bloomStrength>.085&&presentation.audit().bloomStrength<.17);
    assert(renderer.musicDraws.at(-1).pulse>0,`preset ${preset} receives a musical accent`);
    if(preset>=8){assert(presentation.audit().manga);assert.equal(renderer.musicDraws.at(-1).style,preset-8);assert(!presentation.audit().depthOfField);}
    assert(camera.position.equals(position)&&camera.projectionMatrix.equals(projection));assert.equal(presentation.audit().focusDistance,.8);
  }
  model.state.musicEnergy=0;presentation.setPreset(0);presentation.render(now+2000);
  assert(!presentation.audit().manga);assert(presentation.audit().depthOfField);assert.equal(presentation.audit().bloomStrength,.085);presentation.dispose();
});

test('art presets use independent passes and restore the main fixed lens without moving the camera',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera}),pose=camera.position.clone();
  presentation.render(0);assert.equal(presentation.preset,0);assert(presentation.audit().cinematic);
  assert.equal(presentation.audit().postProcessingPixels,900*675);assert.equal(renderer.paintDraws.length,0);
  presentation.setPreset(1);presentation.render(10);assert(presentation.audit().cartoon);assert.deepEqual(renderer.paintDraws,[true]);
  presentation.setPreset(2);presentation.render(1000);assert(presentation.audit().dreamPaint);assert(!presentation.audit().cartoon);assert(!presentation.audit().depthOfField);assert(!presentation.audit().cartoonShapes);
  presentation.render(2000);assert.deepEqual(renderer.dreamDraws,[{time:1,size:[900,675],ratio:1,style:0},{time:2,size:[900,675],ratio:1,style:0}]);assert.equal(renderer.finishDraws.length,2);
  for(const preset of [3,4,5,2,5,4,3]){
    presentation.setPreset(preset);presentation.render(2200);
    assert.equal(renderer.dreamDraws.at(-1).style,preset-2);
    assert.equal(presentation.audit().paintStyle,preset-2);assert(!presentation.audit().depthOfField);assert(!presentation.audit().cartoonShapes);
    assert(camera.position.equals(pose));assert.equal(renderer.finishDraws.length,2);
  }
  assert.equal(renderer.dreamMaterials.size,1,'all paint variants reuse the same material and pass');
  presentation.setPreset(0);presentation.render(3000);assert(!presentation.audit().cartoon);assert(!presentation.audit().dreamPaint);assert.equal(renderer.finishDraws.length,3);assert.deepEqual(renderer.paintDraws,[true]);
  assert.deepEqual(renderer.focusDraws,[.8,.8]);assert(presentation.audit().depthOfField);assert(camera.position.equals(pose));assert.equal(presentation.audit().bloomStrength,.085);
  presentation.dispose();
});

test('photographic grades reuse the main lens and restore their own grain after art switches',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera}),pose=camera.position.clone(),projection=camera.projectionMatrix.clone();
  for(const [preset,mode,grain,grainPixel]of [[0,0,.021,1.1],[6,1,.060,1.25],[7,2,.021,1.1],[6,1,.060,1.25],[0,0,.021,1.1]]){
    presentation.setPreset(preset);presentation.render(1000);
    assert.deepEqual(renderer.filmDraws.at(-1),{mode,saturation:preset===7?.88:.76,grain,grainPixel,vignette:.055});
    assert.equal(presentation.audit().grainTextureBytes,128*1024);
    assert(presentation.audit().depthOfField);assert(!presentation.audit().dreamPaint);assert(!presentation.audit().cartoonShapes);
    assert.equal(presentation.audit().focusDistance,.8);assert.equal(presentation.audit().bloomStrength,.085);
    assert(camera.position.equals(pose));assert(camera.projectionMatrix.equals(projection));
    presentation.setPreset(1);presentation.render(1001);
    assert.deepEqual(renderer.filmDraws.at(-1),{mode:0,saturation:1,grain:.021,grainPixel:1.1,vignette:.055});
    presentation.setPreset(5);presentation.render(1002);assert.equal(renderer.dreamDraws.at(-1).style,3);
  }
  assert.equal(renderer.focusDraws.length,5);assert(renderer.focusDraws.every(value=>value===.8));
  assert.equal(renderer.dreamMaterials.size,1);presentation.dispose();
});
