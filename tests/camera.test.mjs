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
  assert(movement(60,['KeyW','ShiftLeft']).length()>low.length()*2.4);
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

test('Esc releases pointer lock, blocks menu shortcuts and restores orbit without a jump',()=>{
  installDOM();const element=pointerLockElement(),ref=createReferenceCamera(config),rig=createCameraController(ref,element,config);
  const model={focus:new THREE.Vector3(),interactive:[],state:{},setPhoto(){},setWireframe(){}},sound={};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:ref,config,model,sound,assets:{reference:'test'},setLavaPaused(){},render(){}});
  document.getElementById('presets-menu').onclick();assert.equal(ui.getState().menu,'presets');assert.equal(rig.controls.enabled,true);
  ui.reset(true);assert.equal(rig.controls.enabled,true);assert.equal(ui.getState().comparing,false);
  document.getElementById('presets-menu').onclick();document.getElementById('fly').onclick();
  assert.equal(ui.getState().cameraMode,'fly');assert.equal(element.style.cursor,'none');assert.equal(rig.controls.enabled,false);
  assert.equal(ui.getState().menu,null);assert(document.getElementById('presets-panel').hidden);assert(document.getElementById('controls-dock').inert);assert(document.getElementById('interface').classList.contains('fly-mode'));
  rig.update(0);document.dispatch('mousemove',{movementX:-250,movementY:200});
  for(let frame=1;frame<=60;frame++)rig.update(frame*1000/60);
  const position=rig.camera.position.clone(),rotation=rig.camera.quaternion.clone();
  window.dispatch('keydown',{code:'KeyR'});window.dispatch('keydown',{code:'KeyF'});
  assert.equal(rig.transitioning,false);assert.equal(ui.getState().cameraMode,'fly');
  const escape=window.dispatch('keydown',{code:'Escape'});assert(escape.defaultPrevented);
  assert.equal(document.pointerLockElement,null);assert.equal(element.style.cursor,'');assert.equal(rig.controls.enabled,true);
  assert.equal(ui.getState().cameraMode,'orbit');assert(!document.getElementById('interface').classList.contains('fly-mode'));
  assert.equal(document.getElementById('controls-dock').inert,false);assert(!document.body.classList.contains('fly-mode'));
  rig.update(1016);assert(position.distanceTo(rig.camera.position)<1e-8);assert(rotation.angleTo(rig.camera.quaternion)<1e-6);
  ui.reset(true);assert(rig.camera.position.distanceTo(ref.position)<1e-9);assert(rig.camera.quaternion.angleTo(ref.quaternion)<1e-7);
  rig.dispose();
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

test('a sandbox denial never starts unconfined WASD or breaks the orbit camera',()=>{
  installDOM();const element=new Element(),ref=createReferenceCamera(config),rig=createCameraController(ref,element,config);
  element.requestPointerLock=()=>{throw new DOMException('Blocked in sandbox','SecurityError');};
  const model={focus:new THREE.Vector3(),interactive:[],state:{}};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:ref,model,sound:{},render(){}});
  document.getElementById('fly').onclick();assert.equal(ui.getState().cameraMode,'orbit');assert.equal(rig.controls.enabled,true);
  assert.equal(document.getElementById('camera-status').hidden,false);assert(!document.body.classList.contains('fly-mode'));
  assert(!document.getElementById('controls-dock').inert);assert(!document.dispatch('pointerdown').defaultPrevented);
  const orbitStart=rig.camera.position.clone();
  element.dispatch('pointerdown',{pointerId:1,pointerType:'mouse',button:0,clientX:600,clientY:500});
  element.dispatch('pointermove',{pointerId:1,pointerType:'mouse',clientX:800,clientY:540});element.dispatch('pointerup',{pointerId:1,pointerType:'mouse'});
  rig.update(1016);assert(rig.camera.position.distanceTo(orbitStart)>.01);rig.dispose();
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

test('missed native lock events recover from actual browser state and restore the dock on unlock',()=>{
  installDOM();const element=new Element(),rig=createCameraController(createReferenceCamera(config),element);
  element.requestPointerLock=()=>{};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:rig.camera,model:{interactive:[]},sound:{},render(){}});
  document.getElementById('info').onclick();assert(ui.getState().infoVisible);
  document.getElementById('fly').onclick();assert(rig.fly.pending);assert(!ui.getState().infoVisible);
  assert.equal(document.getElementById('camera-status-text').textContent,'Capturing mouse…');
  document.pointerLockElement=element;rig.update(performance.now()+6000);assert(rig.fly.active);assert(document.getElementById('controls-dock').inert);
  const start=rig.camera.position.clone();window.dispatch('keydown',{code:'KeyW'});rig.update(performance.now()+6100);assert(rig.camera.position.distanceTo(start)>.001);
  document.pointerLockElement=null;rig.update(performance.now()+6200);assert(!rig.fly.active);assert(rig.controls.enabled);
  assert(!document.getElementById('controls-dock').inert);assert.equal(element.style.cursor,'');
  document.getElementById('info').onclick();assert(ui.getState().infoVisible);window.dispatch('keydown',{code:'Escape'});assert(!ui.getState().infoVisible);
  rig.dispose();
});

test('the scene fills wide and portrait windows above the dock without stretching or moving the camera',()=>{
  installDOM();window.innerWidth=1200;window.innerHeight=700;
  const dock=document.getElementById('controls-dock');dock.offsetHeight=150;
  let observed,resize;globalThis.ResizeObserver=class{constructor(callback){resize=callback;}observe(element){observed=element;}};
  const viewport=new Element(),camera=new THREE.PerspectiveCamera(29.2594),renderer={setPixelRatio(){},setSize(w,h){this.size=[w,h];}};
  camera.position.set(.96,.24,1.05);camera.lookAt(0,.1,0);camera.updateMatrixWorld();const pose=camera.position.clone(),rotation=camera.quaternion.clone();
  const resolution=createResolutionController(renderer,viewport,camera);
  assert.equal(observed,dock);assert.deepEqual(renderer.size,[1200,550]);assert.equal(viewport.style.bottom,'150px');
  dock.offsetHeight=230;resize();assert.deepEqual(renderer.size,[1200,470]);assert.equal(document.documentElement.style['--dock-height'],'230px');
  for(const [width,height]of [[1920,1080],[3440,1440],[390,844],[844,390]]){
    window.innerWidth=width;window.innerHeight=height;dock.offsetHeight=54;resize();
    assert.deepEqual(renderer.size,[width,height-54]);assert.equal(camera.aspect,width/(height-54));
    const ray=new THREE.Vector3(1,0,.5).unproject(camera).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
    assert(Math.abs(ray.x/-ray.z-Math.tan(camera.fov*Math.PI/360)*camera.aspect)<1e-10,'horizontal field of view follows viewport width');
    assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));assert.equal(camera.fov,29.2594);
    assert(resolution.pixels<=3050000);assert.equal(viewport.style.width,width+'px');assert.equal(viewport.style.height,(height-54)+'px');
  }
  delete globalThis.ResizeObserver;
});

test('the viewer loop never re-enables orbit during pointer-lock flight',()=>{
  installDOM();const element=pointerLockElement(),rig=createCameraController(createReferenceCamera(config),element),scene=new THREE.Scene();
  let next,rendered=0;globalThis.requestAnimationFrame=callback=>{next=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
  const loop=createViewerLoop({renderer:{domElement:element,shadowMap:{},render(){rendered++;}},scene,model:{setCamera(){},state:{},update(){return false;}},cameraRig:rig,sound:{level:()=>0},resolution:{update(){}},getViewState:()=>({comparing:false}),status:new Element()});
  rig.fly.start();loop.start();next(0);next(16);assert.equal(rig.controls.enabled,false);assert.equal(rendered,2);
  rig.dispose();delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
});
