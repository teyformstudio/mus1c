import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {Element,installDOM} from './support.mjs';
import {createFlyCamera} from '../src/fly-camera.js';
import {createReferenceCamera,createCameraController} from '../src/camera.js';
import {bindSceneUI} from '../src/scene-ui.js';
import {createViewerLoop} from '../src/viewer-loop.js';
import {createResolutionController} from '../src/rendering.js';

const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url)));
function pointerLockElement(){
  const element=new Element();
  element.requestPointerLock=()=>{document.pointerLockElement=element;document.dispatch('pointerlockchange');};
  return element;
}
function movement(fps,codes=['KeyW']){
  installDOM();const camera=new THREE.PerspectiveCamera(),element=pointerLockElement(),fly=createFlyCamera(camera,element);
  fly.start();fly.update(0);for(const code of codes)window.dispatch('keydown',{code});
  for(let frame=1;frame<=fps;frame++)fly.update(frame*1000/fps);
  const position=camera.position.clone();fly.dispose();return position;
}

test('flight has consistent speed across frame rates and normalized diagonal movement',()=>{
  const low=movement(30),high=movement(144),diagonal=movement(60,['KeyW','KeyD']);
  assert(low.distanceTo(high)<1e-10);assert(Math.abs(low.length()-diagonal.length())<1e-10);
  assert(low.z<-.59&&low.z>-.61);assert(diagonal.x>.4&&diagonal.z<-.4);
  assert.equal(movement(60,['KeyW','ShiftLeft']).length(),0,'Shift freezes movement instead of accelerating it');
});

test('mouse smoothly aims the camera and W follows its full viewing direction',()=>{
  installDOM();const camera=new THREE.PerspectiveCamera(),fly=createFlyCamera(camera,pointerLockElement());
  fly.start();fly.update(0);document.dispatch('mousemove',{movementX:200,movementY:-160});
  fly.update(16);const first=camera.quaternion.clone();fly.update(32);assert(first.angleTo(camera.quaternion)>0);
  for(let frame=3;frame<=60;frame++)fly.update(frame*1000/60);
  window.dispatch('keydown',{code:'KeyW'});for(let frame=61;frame<=120;frame++)fly.update(frame*1000/60);
  assert(camera.position.x>.1);assert(camera.position.y>.1);assert(camera.position.z<-.4);
  document.dispatch('mousemove',{movementY:-100000});for(let frame=121;frame<=180;frame++)fly.update(frame*1000/60);
  assert(new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').x<Math.PI/2);
  fly.dispose();
});

test('the first scene click captures the pointer and Esc opens a stationary menu',()=>{
  installDOM();const element=pointerLockElement(),ref=createReferenceCamera(config),rig=createCameraController(ref,element,config);
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:ref,model:{focus:new THREE.Vector3(),interactive:[],state:{}},sound:{},render(){}});
  assert.equal(ui.getState().cameraMode,'ready');assert(document.getElementById('scene-menu').hidden);
  element.dispatch('click',{button:0});assert.equal(ui.getState().cameraMode,'fly');assert.equal(element.style.cursor,'none');assert(!rig.controls.enabled);
  assert(document.getElementById('scene-menu').hidden);assert(document.getElementById('menu-panel').inert);assert(!document.getElementById('camera-reticle').hidden);
  rig.update(0);document.dispatch('mousemove',{movementX:-250,movementY:200});for(let frame=1;frame<=60;frame++)rig.update(frame*1000/60);
  const position=rig.camera.position.clone(),rotation=rig.camera.quaternion.clone();
  const escape=window.dispatch('keydown',{code:'Escape'});assert(escape.defaultPrevented);assert.equal(document.pointerLockElement,null);
  assert.equal(element.style.cursor,'');assert.equal(ui.getState().cameraMode,'menu');assert.equal(ui.getState().menu,'scene');assert(!rig.controls.enabled);
  assert(!document.getElementById('scene-menu').hidden);assert(!document.getElementById('menu-panel').inert);assert(document.getElementById('camera-reticle').hidden);
  window.dispatch('keydown',{code:'KeyW'});for(let frame=61;frame<=90;frame++)rig.update(frame*1000/60);
  assert(position.distanceTo(rig.camera.position)<1e-8);assert(rotation.angleTo(rig.camera.quaternion)<1e-6);
  document.getElementById('info').onclick();assert(ui.getState().infoVisible);
  document.getElementById('resume').onclick();assert.equal(ui.getState().cameraMode,'fly');assert(!ui.getState().infoVisible);assert.equal(document.pointerLockElement,element);
  rig.update(1600);assert(position.distanceTo(rig.camera.position)<1e-8);rig.dispose();
});

test('wall collision preserves viewing direction and orbit resumes beside the wall',()=>{
  installDOM();const element=pointerLockElement(),rig=createCameraController(createReferenceCamera(config),element,config);
  rig.inspect([.1,.25,-.30],[.1,.25,-.5]);element.requestPointerLock(); // Unrequested locks cannot start flight.
  assert.equal(rig.fly.active,false);assert.equal(document.pointerLockElement,null);
  rig.fly.start();rig.update(0);window.dispatch('keydown',{code:'KeyW'});
  for(let frame=1;frame<=180;frame++)rig.update(frame*1000/60);
  assert(rig.camera.position.z>=config.roomCorner[2]+.030-1e-9);
  const position=rig.camera.position.clone(),rotation=rig.camera.quaternion.clone();
  rig.fly.stop();rig.update(3016);assert(position.distanceTo(rig.camera.position)<1e-8);assert(rotation.angleTo(rig.camera.quaternion)<1e-6);
  rig.dispose();
});

test('blur and native pointer loss release flight; a rejected lock leaves orbit and cursor usable',async()=>{
  installDOM();const element=pointerLockElement(),camera=new THREE.PerspectiveCamera(),fly=createFlyCamera(camera,element);
  fly.start();fly.update(0);window.dispatch('keydown',{code:'KeyW'});fly.update(100);window.dispatch('blur');
  assert.equal(fly.active,false);assert.equal(element.style.cursor,'');assert.equal(document.pointerLockElement,null);
  fly.start();const position=camera.position.clone();fly.update(1000);fly.update(1100);assert(camera.position.equals(position));
  document.exitPointerLock();assert.equal(fly.active,false);
  element.requestPointerLock=()=>Promise.reject(new Error('Denied'));fly.start();assert(fly.pending&&!fly.active);
  await Promise.resolve();await Promise.resolve();assert(!fly.active&&!fly.pending);assert.equal(fly.inputMode,null);assert(fly.error);assert.equal(element.style.cursor,'');
  fly.update(2000);window.dispatch('keydown',{code:'KeyW'});fly.update(2100);assert(camera.position.equals(position));fly.dispose();
});

test('a denied first click keeps the scene visible and never opens the menu or unconfined WASD',()=>{
  installDOM();const element=new Element(),ref=createReferenceCamera(config),rig=createCameraController(ref,element,config);
  element.requestPointerLock=()=>{throw new DOMException('Blocked in sandbox','SecurityError');};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:ref,model:{focus:new THREE.Vector3(),interactive:[],state:{}},sound:{},render(){}});
  element.dispatch('click',{button:0});assert.equal(ui.getState().cameraMode,'ready');assert(document.getElementById('scene-menu').hidden);assert(!rig.fly.active&&!rig.fly.pending);
  assert(!document.getElementById('camera-status').hidden);assert(!document.getElementById('camera-open-tab').hidden);
  assert(!document.getElementById('menu-panel').inert);assert(!document.dispatch('pointerdown',{button:0}).defaultPrevented);
  const position=rig.camera.position.clone();window.dispatch('keydown',{code:'KeyW'});rig.update(1016);assert(rig.camera.position.equals(position));
  document.getElementById('info').onclick();assert(!ui.getState().infoVisible);
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menuPage,'home');
  document.getElementById('info').onclick();assert(ui.getState().infoVisible);rig.dispose();
});

test('flight waits for actual pointer lock and a cancelled late lock is released',()=>{
  installDOM();const element=new Element(),camera=new THREE.PerspectiveCamera(),fly=createFlyCamera(camera,element);
  fly.start();assert(!fly.active&&!fly.pending);assert(fly.error);assert.equal(element.style.cursor,undefined);
  element.requestPointerLock=()=>{};fly.start();assert(!fly.active&&fly.pending);const position=camera.position.clone();
  window.dispatch('keydown',{code:'KeyW'});document.dispatch('mousemove',{movementX:300});fly.update(performance.now()+6000);
  assert(!fly.active&&!fly.pending);assert(camera.position.equals(position));assert(camera.quaternion.equals(new THREE.Quaternion()));
  fly.start();window.dispatch('keydown',{code:'Escape'});assert(!fly.pending);
  document.pointerLockElement=element;document.dispatch('pointerlockchange');assert.equal(document.pointerLockElement,null);assert(!fly.active);
  fly.start();document.pointerLockElement=element;document.dispatch('pointerlockchange');assert(fly.active&&!fly.pending);assert.equal(fly.inputMode,'locked');assert.equal(element.style.cursor,'none');
  document.dispatch('mouseout',{relatedTarget:null});assert(fly.active);assert.equal(document.pointerLockElement,element);
  window.dispatch('keydown',{code:'Escape'});assert(!fly.active);assert.equal(document.pointerLockElement,null);assert.equal(element.style.cursor,'');fly.dispose();
});

test('a delayed rejection cannot cancel a later Camera click',async()=>{
  installDOM();const element=new Element(),fly=createFlyCamera(new THREE.PerspectiveCamera(),element);
  let rejectFirst;element.requestPointerLock=()=>new Promise((resolve,reject)=>{rejectFirst=reject;});
  fly.start();fly.stop();element.requestPointerLock=()=>{};fly.start();assert(fly.pending);
  rejectFirst(new DOMException('Denied','NotAllowedError'));await Promise.resolve();
  assert(fly.pending);assert.equal(fly.error,'');
  document.pointerLockElement=element;document.dispatch('pointerlockchange');assert(fly.active);
  fly.dispose();
});

test('missed native lock events recover and unlock opens the menu even without an Esc key event',()=>{
  installDOM();const element=new Element(),rig=createCameraController(createReferenceCamera(config),element);element.requestPointerLock=()=>{};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:rig.camera,model:{interactive:[]},sound:{},render(){}});
  window.dispatch('keydown',{code:'Escape'});document.getElementById('info').onclick();assert(ui.getState().infoVisible);
  document.getElementById('resume').onclick();assert(rig.fly.pending);assert(!ui.getState().infoVisible);
  assert(document.getElementById('camera-status').hidden);assert(document.getElementById('scene-menu').hidden);
  document.pointerLockElement=element;rig.update(performance.now()+6000);assert(rig.fly.active);
  const start=rig.camera.position.clone();window.dispatch('keydown',{code:'KeyW'});rig.update(performance.now()+6100);assert(rig.camera.position.distanceTo(start)>.001);
  document.pointerLockElement=null;rig.update(performance.now()+6200);assert(!rig.fly.active);assert.equal(ui.getState().cameraMode,'menu');
  assert(!document.getElementById('menu-panel').inert);assert.equal(element.style.cursor,'');
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menu,'scene','the native unlock key must not immediately close the menu');
  document.getElementById('info').onclick();assert(ui.getState().infoVisible);document.getElementById('resume').onclick();assert(!ui.getState().infoVisible);
  rig.dispose();
});

test('the scene fills the entire wide or portrait window and overlays do not change its projection',()=>{
  installDOM();window.innerWidth=1200;window.innerHeight=700;
  const viewport=new Element(),camera=new THREE.PerspectiveCamera(29.2594),renderer={setPixelRatio(){},setSize(w,h){this.size=[w,h];}};
  camera.position.set(.96,.24,1.05);camera.lookAt(0,.1,0);camera.updateMatrixWorld();const pose=camera.position.clone(),rotation=camera.quaternion.clone();
  const resolution=createResolutionController(renderer,viewport,camera);assert.deepEqual(renderer.size,[1200,700]);
  for(const [width,height]of [[1920,1080],[3440,1440],[390,844],[844,390]]){
    window.innerWidth=width;window.innerHeight=height;window.dispatch('resize');
    assert.deepEqual(renderer.size,[width,height]);assert.equal(camera.aspect,width/height);
    const ray=new THREE.Vector3(1,0,.5).unproject(camera).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
    assert(Math.abs(ray.x/-ray.z-Math.tan(camera.fov*Math.PI/360)*camera.aspect)<1e-10);
    assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));assert.equal(camera.fov,29.2594);
    assert(resolution.pixels<=3050000);assert.equal(viewport.style.width,width+'px');assert.equal(viewport.style.height,height+'px');
    const projection=camera.projectionMatrix.clone();document.getElementById('scene-menu').hidden=false;
    assert(camera.projectionMatrix.equals(projection));assert.deepEqual(renderer.size,[width,height]);
  }
});

test('the export preview fits the selected projection in any window and capture restores its framing without changing the lens or pose',()=>{
  installDOM();const viewport=new Element(),camera=new THREE.PerspectiveCamera(35),renderer={setPixelRatio(value){this.ratio=value;},setSize(w,h){this.size=[w,h];}};
  camera.position.set(.7,.3,1.1);camera.lookAt(0,.1,0);camera.updateMatrixWorld();const pose=camera.position.clone(),rotation=camera.quaternion.clone();
  const resolution=createResolutionController(renderer,viewport,camera);
  resolution.setPreviewAspect(9/16);
  for(const [w,h]of [[1920,1080],[390,844],[844,390]]){
    window.innerWidth=w;window.innerHeight=h;window.dispatch('resize');
    const width=Math.min(w,h*9/16),height=width*16/9;assert.deepEqual(renderer.size,[Math.round(width),Math.round(height)]);
    assert.equal(camera.aspect,9/16);assert.equal(viewport.style.left,(w-width)/2+'px');assert.equal(viewport.style.top,(h-height)/2+'px');assert(viewport.classList.contains('export-framing'));
    const projection=camera.projectionMatrix.clone();resolution.beginCapture(1080,1920);assert.deepEqual(renderer.size,[1080,1920]);assert.equal(renderer.ratio,1);assert(camera.projectionMatrix.equals(projection));
    assert.equal(resolution.setPreviewAspect(16/9),false);resolution.endCapture();assert.equal(camera.aspect,9/16);assert.deepEqual(renderer.size,[Math.round(width),Math.round(height)]);
    assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));assert.equal(camera.fov,35);
  }
  resolution.setPreviewAspect(16/9);assert.equal(camera.aspect,16/9);
  resolution.setPreviewAspect(null);assert.equal(camera.aspect,844/390);assert.deepEqual(renderer.size,[844,390]);assert(!viewport.classList.contains('export-framing'));
});

test('the viewer loop never re-enables orbit during pointer-lock flight',()=>{
  installDOM();const element=pointerLockElement(),rig=createCameraController(createReferenceCamera(config),element),scene=new THREE.Scene();
  let next,rendered=0;globalThis.requestAnimationFrame=callback=>{next=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
  const loop=createViewerLoop({renderer:{domElement:element,shadowMap:{},render(){rendered++;}},scene,model:{setCamera(){},state:{},update(){return false;}},cameraRig:rig,sound:{level:()=>0},resolution:{update(){}},getViewState:()=>({comparing:false}),status:new Element()});
  rig.fly.start();loop.start();next(0);next(16);assert.equal(rig.controls.enabled,false);assert.equal(rendered,2);
  rig.dispose();delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
});

test('the capture click never actuates a recorder key; locked centre clicks do',()=>{
  installDOM();const camera=new THREE.PerspectiveCamera(30,1,.005,12),element=pointerLockElement(),fly=createFlyCamera(camera,element);
  const button=new THREE.Mesh(new THREE.BoxGeometry(.10,.10,.02),new THREE.MeshBasicMaterial());
  button.position.z=-.5;button.userData={action:'play',deck:1};button.updateMatrixWorld();camera.updateMatrixWorld();
  const actions=[],sounds=[],state={deck:0,lids:[false,false],audioPlaying:false,volume:.5,balance:0};
  const model={interactive:[button],state,transport(action,deck){actions.push([action,deck]);state.audioPlaying=true;}};
  const rig={camera,fly,controls:{enabled:true},cancel(){},initialPosition:camera.position.clone(),originalTarget:new THREE.Vector3(0,0,-1)};
  const sound={started:true,mechanical(action,details){sounds.push([action,details.deck]);},sync(){}};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:camera,model,sound,render(){}});
  element.dispatch('click',{button:0});assert(fly.active);assert.deepEqual(actions,[]);
  const click=document.dispatch('pointerdown',{button:0});assert(click.defaultPrevented);assert.deepEqual(actions,[['play',1]]);assert.deepEqual(sounds,[['play',1]]);
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menu,'scene');document.dispatch('pointerdown',{button:0});assert.equal(actions.length,1);
  fly.dispose();button.geometry.dispose();button.material.dispose();
});


test('menu sections are exclusive, information is cleared on Back, and failed or blurred capture never opens a menu',()=>{
  installDOM();const element=new Element(),rig=createCameraController(createReferenceCamera(config),element);element.requestPointerLock=()=>{};
  let preset=0;const cinematic={get preset(){return preset;},setPreset(next){preset=next;}};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:rig.camera,model:{interactive:[]},sound:{},cinematic,render(){}});
  element.dispatch('click',{button:0});assert(rig.fly.pending);assert.equal(ui.getState().menu,null);
  rig.update(performance.now()+6000);assert(!rig.fly.pending);assert.equal(ui.getState().cameraMode,'ready');assert(document.getElementById('scene-menu').hidden);
  element.dispatch('click',{button:0});window.dispatch('blur');assert.equal(ui.getState().cameraMode,'ready');assert.equal(ui.getState().menu,null);
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menuPage,'home');
  assert(!document.getElementById('menu-home').hidden);assert(document.getElementById('presets-page').hidden);assert(document.getElementById('info-page').hidden);
  document.getElementById('preset-7').onclick();assert.equal(preset,0,'hidden preset buttons cannot change the scene');
  document.getElementById('presets-menu').onclick();assert.equal(ui.getState().menuPage,'presets');assert(document.getElementById('menu-home').hidden);assert(!document.getElementById('presets-page').hidden);assert(document.getElementById('info-page').hidden);
  document.getElementById('preset-7').onclick();assert.equal(preset,7);assert.equal(ui.getState().menuPage,'presets');assert(!rig.fly.active&&!rig.fly.pending);
  document.getElementById('menu-back').onclick();document.getElementById('info').onclick();assert.equal(ui.getState().menuPage,'info');assert(ui.getState().infoVisible);assert(document.getElementById('presets-page').hidden);
  document.getElementById('menu-back').onclick();assert.equal(ui.getState().menuPage,'home');assert(!ui.getState().infoVisible);assert(document.getElementById('project-info').hidden);
  document.getElementById('presets-menu').onclick();window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menuPage,'home');
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menu,null);
  element.requestPointerLock=()=>{document.pointerLockElement=element;document.dispatch('pointerlockchange');};
  element.dispatch('click',{button:0});assert(rig.fly.active);window.dispatch('blur');assert.equal(ui.getState().menu,null);assert.equal(ui.getState().cameraMode,'ready');
  element.dispatch('click',{button:0});window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menuPage,'home');
  rig.dispose();
});


test('holding Shift exposes a bounded cursor, freezes flight and directs real recorder clicks without releasing pointer lock',()=>{
  installDOM();const camera=new THREE.PerspectiveCamera(30,1,.005,12),element=pointerLockElement();element.clientWidth=800;element.clientHeight=800;
  const fly=createFlyCamera(camera,element),button=new THREE.Mesh(new THREE.BoxGeometry(.06,.06,.02),new THREE.MeshBasicMaterial());button.position.set(.11,0,-.5);button.userData={action:'pause',deck:0};button.updateMatrixWorld();camera.updateMatrixWorld();
  const actions=[],state={deck:0,lids:[false,false]},rig={camera,fly,controls:{enabled:true},cancel(){},initialPosition:camera.position.clone(),originalTarget:new THREE.Vector3(0,0,-1)};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:camera,model:{interactive:[button],state,transport(action,deck){actions.push([action,deck]);}},sound:{mechanical(){},sync(){}},render(){}});
  element.dispatch('click',{button:0});fly.update(0);window.dispatch('keydown',{code:'ShiftLeft'});assert(fly.interacting);assert.equal(document.pointerLockElement,element);assert(!document.getElementById('interaction-cursor').hidden);assert(document.getElementById('camera-reticle').hidden);
  const pose=camera.position.clone(),rotation=camera.quaternion.clone();document.dispatch('mousemove',{movementX:330,movementY:0});window.dispatch('keydown',{code:'KeyW'});fly.update(100);assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));
  document.dispatch('pointerdown',{button:0});assert.deepEqual(actions,[['pause',0]]);
  window.dispatch('keydown',{code:'ShiftRight'});window.dispatch('keyup',{code:'ShiftLeft'});assert(fly.interacting);window.dispatch('keyup',{code:'ShiftRight'});assert(!fly.interacting);assert(document.getElementById('interaction-cursor').hidden);assert.equal(ui.getState().cameraMode,'fly');assert.equal(document.pointerLockElement,element);
  fly.update(200);window.dispatch('keydown',{code:'KeyW'});fly.update(300);assert(camera.position.distanceTo(pose)>.02);window.dispatch('keydown',{code:'ShiftLeft'});window.dispatch('keydown',{code:'Escape'});assert(!fly.interacting);assert(document.getElementById('interaction-cursor').hidden);assert.equal(ui.getState().menuPage,'home');fly.dispose();
});
