import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCinematicRenderer} from '../src/cinematic.js';
import {artPresets,isMangaPreset,isCinemaPreset} from '../src/art-presets.js';
import {installDOM} from './support.mjs';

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

test('all eleven presets respond to musical dynamics, restore their quiet view and leave camera and focus unchanged',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,16/9,.005,12),renderer=recordingRenderer(scene);
  const model={state:{musicEnergy:0},focus:new T.Vector3(0,.1,0)},presentation=createCinematicRenderer({renderer,scene,camera,model});
  const position=camera.position.clone(),projection=camera.projectionMatrix.clone();let now=0;
  for(let preset=0;preset<11;preset++){
    presentation.setPreset(preset);model.state.musicFeatures=undefined;model.state.musicEnergy=0;now+=1000;presentation.render(now);
    assert.equal(presentation.preset,preset);assert.equal(presentation.audit().bloomStrength,.085);assert(presentation.audit().musicReactive);
    assert.equal(presentation.audit().highlightCurve,'open-whites');assert.equal(presentation.audit().highlightKnee,.5);
    model.state.musicEnergy=.25;model.state.musicFeatures={pulse:.9,beatId:preset+1,beatAge:.01,strength:.95};presentation.render(now+1000/30);
    assert(presentation.audit().bloomStrength>.085&&presentation.audit().bloomStrength<.17);
    assert(renderer.musicDraws.at(-1).pulse>0,`preset ${preset} receives a musical accent`);
    if(isMangaPreset(preset)){assert(presentation.audit().manga);assert.equal(renderer.musicDraws.at(-1).style,preset);assert(!presentation.audit().depthOfField);}
    if(isCinemaPreset(preset)){assert(!presentation.audit().manga);assert(presentation.audit().depthOfField);assert.equal(presentation.audit().surfaceSaturation,.5);}
    assert(camera.position.equals(position)&&camera.projectionMatrix.equals(projection));assert.equal(presentation.audit().focusDistance,.8);
  }
  model.state.musicEnergy=0;model.state.musicFeatures=undefined;presentation.setPreset(0);presentation.render(now+2000);
  assert(!presentation.audit().manga);assert(presentation.audit().depthOfField);assert.equal(presentation.audit().bloomStrength,.085);presentation.dispose();
});

test('all manga palettes reuse the Neon Tokyo pass and restore the main lens without moving the camera',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera}),pose=camera.position.clone();
  presentation.render(0);assert.equal(renderer.finishDraws.length,1);
  for(const preset of [1,3,4,8,9,1,9]){
    presentation.setPreset(preset);presentation.render(1000+preset);
    assert(presentation.audit().manga);assert.equal(presentation.audit().mangaStyle,artPresets[preset].slug);
    assert(!presentation.audit().depthOfField);assert(!presentation.audit().dreamPaint);assert(!presentation.audit().cartoonShapes);
    assert.equal(renderer.musicDraws.at(-1).style,preset);assert(camera.position.equals(pose));
    assert.equal(renderer.finishDraws.length,1);assert.equal(renderer.dreamDraws.length,0);assert.equal(renderer.paintDraws.length,0);
  }
  presentation.setPreset(0);presentation.render(3000);assert(!presentation.audit().manga);assert.equal(renderer.finishDraws.length,2);
  assert.deepEqual(renderer.focusDraws,[.8,.8]);assert(presentation.audit().depthOfField);presentation.dispose();
});

test('photographic grades reuse the main lens and restore their own grain after art switches',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,4/3,.005,12),renderer=recordingRenderer(scene);
  const presentation=createCinematicRenderer({renderer,scene,camera}),pose=camera.position.clone(),projection=camera.projectionMatrix.clone();
  for(const [preset,mode,grain,grainPixel]of [[0,0,.021,1.1],[6,1,.060,1.25],[7,2,.021,1.1],[6,1,.060,1.25],[0,0,.021,1.1]]){
    presentation.setPreset(preset);presentation.render(1000);
    assert.deepEqual(renderer.filmDraws.at(-1),{mode,saturation:preset===7?.88:preset===0?1:.76,grain,grainPixel,vignette:.055});
    assert.equal(presentation.audit().grainTextureBytes,128*1024);
    assert(presentation.audit().depthOfField);assert(!presentation.audit().dreamPaint);assert(!presentation.audit().cartoonShapes);
    assert.equal(presentation.audit().focusDistance,.8);assert.equal(presentation.audit().bloomStrength,.085);
    assert(camera.position.equals(pose));assert(camera.projectionMatrix.equals(projection));
    presentation.setPreset(1);presentation.render(1001);
    assert.equal(renderer.filmDraws.length,renderer.focusDraws.length);
    presentation.setPreset(4);presentation.render(1002);assert.equal(renderer.musicDraws.at(-1).style,4);
  }
  assert.equal(renderer.focusDraws.length,5);assert(renderer.focusDraws.every(value=>value===.8));
  assert.equal(renderer.dreamMaterials.size,0);presentation.dispose();
});

test('cinema variants retain main depth, pigment grading, film texture and their distinct active musical animations',()=>{
  const scene=new T.Scene(),parent=new T.Group(),lamp=new T.Group();scene.add(parent,lamp);const camera=new T.PerspectiveCamera(35,16/9),renderer=recordingRenderer(scene);
  const model={hero:parent,state:{musicEnergy:0},musicEmitters:[{position:new T.Vector3(0,.1,0),radius:.06}],organic:{musicEmitter:{parent:lamp,position:new T.Vector3(0,.35,0),radius:.02}}};
  const presentation=createCinematicRenderer({renderer,scene,camera,model}),pose=camera.position.clone(),projection=camera.projectionMatrix.clone();
  for(const [preset,mode,animation]of [[2,3,'rose-breath'],[5,4,'golden-caustics']]){
    model.state.musicEnergy=0;model.state.musicFeatures=undefined;presentation.setPreset(preset);presentation.render(0);
    const powers=[];for(let frame=1;frame<=15;frame++){model.state.musicEnergy=frame%6===2?.25:.09;model.state.musicFeatures=frame%6===2?{pulse:.9,beatId:frame,beatAge:.01,strength:.95}:{};presentation.render(frame*1000/30);powers.push(presentation.audit().windowIntensity);}
    const state=presentation.audit();assert(!state.manga);assert(state.depthOfField);assert.equal(state.surfaceSaturation,.5);assert.equal(state.focusDistance,.8);assert(state.filmGrain>0);assert.equal(renderer.filmDraws.at(-1).mode,mode);
    assert.equal(state.musicAnimation,animation);assert.equal(state.musicInkDots,0);assert(state.organicMusic);assert(Math.max(...powers)>Math.min(...powers)*1.1);assert.equal(state.windowLight,preset===2?'morning':'evening');assert(camera.position.equals(pose));assert(camera.projectionMatrix.equals(projection));
    presentation.setPreset(9);presentation.render(550);assert(presentation.audit().manga);assert(!presentation.audit().depthOfField);assert.equal(presentation.audit().surfaceSaturation,1);
  }
  presentation.setPreset(0);presentation.render(600);assert.equal(presentation.audit().filmGrade,'main');assert(!presentation.audit().speakerInk);assert.equal(presentation.audit().musicAnimation,'practical-glow');assert.equal(presentation.audit().windowLight,null);assert.equal(presentation.audit().surfaceSaturation,.5);presentation.dispose();
});

test('titles render after the selected style on the export clock, and Matrix restores main surface pigments',()=>{
  installDOM();const scene=new T.Scene(),material=new T.MeshStandardMaterial({color:0xff6030,emissive:0x0044ff}),hero=new T.Mesh(new T.BoxGeometry(1,1,1),material);scene.add(hero);
  const camera=new T.PerspectiveCamera(35,16/9),renderer=recordingRenderer(scene),draws=[],original=renderer.render;
  renderer.render=object=>{original(object);const u=object.material?.uniforms;if(u?.titleTime)draws.push({kind:'titles',time:u.titleTime.value,variation:u.titleVariation.value});else if(u?.matrixTime)draws.push({kind:'matrix',time:u.matrixTime.value});};
  const presentation=createCinematicRenderer({renderer,scene,camera});presentation.setTrack({artist:'ARTIST',title:'TRACK'});presentation.setPreset(10);
  for(const time of [0,5000,10000,15100]){presentation.render(time);assert.equal(draws.at(-2).kind,'matrix');assert.equal(draws.at(-1).kind,'titles');assert(Math.abs(draws.at(-1).time-(time/1000)%5)<1e-9);}
  assert(presentation.audit().matrix);assert.equal(presentation.audit().surfaceSaturation,1);assert.equal(presentation.audit().titleRasterizations,1);
  presentation.setTrack({artist:'ARTIST',title:'TRACK'});assert.equal(presentation.audit().titleRasterizations,1);
  presentation.setPreset(0);presentation.render(20000);assert.equal(presentation.audit().surfaceSaturation,.5);assert(presentation.audit().colouredLightPreserved);assert.equal(material.emissive.getHex(),0x0044ff);
  presentation.setTrack(null);presentation.render(20100);assert(!presentation.audit().trackTitles);presentation.dispose();hero.geometry.dispose();material.dispose();
});

test('all styles and titles resize their full postprocessing pipeline for native portrait HD',()=>{
  installDOM();const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,9/16),renderer=recordingRenderer(scene),draws=[],original=renderer.render;
  renderer.getSize=v=>v.set(1080,1920);renderer.getDrawingBufferSize=v=>v.set(1080,1920);
  renderer.render=object=>{original(object);const u=object.material?.uniforms;if(u?.titleAtlas)draws.push({kind:'titles',size:u.resolution.value.toArray(),aspect:u.titleAspect.value});else if(u?.tColor&&u?.aspect)assert.equal(u.aspect.value,9/16);else if(u?.matrixTime||u?.mangaStyle)assert.deepEqual(u.resolution.value.toArray(),[1080,1920]);};
  const presentation=createCinematicRenderer({renderer,scene,camera});presentation.setTrack({artist:'ARTIST',title:'TRACK'});
  for(let preset=0;preset<11;preset++){presentation.setPreset(preset);presentation.render(preset*1000);assert.equal(presentation.audit().postProcessingPixels,1080*1920);assert.deepEqual(draws.at(-1),{kind:'titles',size:[1080,1920],aspect:.1875});assert.equal(camera.aspect,9/16);}
  assert.equal(presentation.audit().titleRasterizations,2,'quiet art presets do not allocate a headline atlas');presentation.dispose();
});

test('camera shake is absent from every preset, including Dynamic styles and strong kick inputs',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,9/16),renderer=recordingRenderer(scene),model={state:{musicEnergy:.3}},presentation=createCinematicRenderer({renderer,scene,camera,model}),pose=camera.position.clone(),rotation=camera.quaternion.clone();
  for(let preset=0;preset<11;preset++){
    presentation.setPreset(preset);model.state.musicFeatures={pulse:1,kickActivity:1,kickPulse:1,beatId:1,beatAge:0};presentation.render(preset*1000);
    assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));assert(!Object.hasOwn(presentation.audit(),'cameraImpact'));
  }
  assert.equal(presentation.applyCameraImpact,undefined);assert.equal(presentation.restoreCameraImpact,undefined);presentation.dispose();
});

test('Matrix reconstructs real depth once per frame, follows camera transforms, and restores transparent geometry and render state',()=>{
  installDOM();const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,16/9,.005,12),renderer=recordingRenderer(scene),opaque=new T.Mesh(new T.BoxGeometry(.4,.2,.1),new T.MeshStandardMaterial()),glass=new T.Mesh(new T.PlaneGeometry(.2,.1),new T.MeshBasicMaterial({transparent:true,depthWrite:false}));scene.add(opaque,glass);
  const model={focus:new T.Vector3(.12,.08,-.2),state:{musicFeatures:{time:1.03,rhythmPhase:.37,kickActivity:1,pulse:.7},musicEnergy:.2}},presentation=createCinematicRenderer({renderer,scene,camera,model}),depths=[],matrices=[],render=renderer.render;
  renderer.render=object=>{if(object===scene&&scene.overrideMaterial)depths.push({glass:glass.visible,opaque:opaque.visible,target:renderer.getRenderTarget()});const u=object.material?.uniforms;if(u?.sceneDepth)matrices.push({world:u.cameraWorld.value.clone(),projection:u.inverseProjection.value.clone(),origin:u.codeOrigin.value.clone(),phase:u.rhythmPhase.value,depth:u.sceneDepth.value,time:u.matrixTime.value});render(object);};
  presentation.setPreset(10);
  for(const position of [[.1,.2,1.1],[.9,.6,.3]]){camera.position.fromArray(position);camera.lookAt(model.focus);camera.updateMatrixWorld();presentation.render(performance.now());assert(matrices.at(-1).world.equals(camera.matrixWorld));assert(matrices.at(-1).projection.equals(camera.projectionMatrixInverse));assert(matrices.at(-1).origin.equals(model.focus));assert.equal(matrices.at(-1).time,1.03);assert.equal(matrices.at(-1).phase,.37);assert(glass.visible);assert.equal(scene.overrideMaterial,null);assert.equal(renderer.getRenderTarget(),null);}
  assert.equal(depths.length,2);assert(depths.every(d=>!d.glass&&d.opaque));assert.equal(depths[0].target,depths[1].target);assert.equal(matrices[0].depth,matrices[1].depth);
  presentation.setPreset(9);presentation.render(5000);assert.equal(depths.length,2,'the extra depth draw is exclusive to Matrix or the photographic lens');presentation.dispose();for(const object of [opaque,glass]){object.geometry.dispose();object.material.dispose();}
});
