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
  document.getElementById('camera-menu').onclick();assert.equal(ui.getState().menu,'camera');assert.equal(rig.controls.enabled,true);
  ui.reset(true);assert.equal(rig.controls.enabled,true);assert.equal(ui.getState().comparing,false);
  document.getElementById('camera-menu').onclick();document.getElementById('fly').onclick();
  assert.equal(ui.getState().cameraMode,'fly');assert.equal(element.style.cursor,'none');assert.equal(rig.controls.enabled,false);
  assert(document.getElementById('camera-panel').hidden);assert(document.getElementById('controls-dock').inert);assert(document.getElementById('interface').classList.contains('fly-mode'));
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

test('blur and native pointer loss release flight; request rejection keeps relative flight working',async()=>{
  installDOM();const element=pointerLockElement(),camera=new THREE.PerspectiveCamera(),fly=createFlyCamera(camera,element);
  fly.start();fly.update(0);window.dispatch('keydown',{code:'KeyW'});fly.update(100);window.dispatch('blur');
  assert.equal(fly.active,false);assert.equal(element.style.cursor,'');assert.equal(document.pointerLockElement,null);
  fly.start();const position=camera.position.clone();fly.update(1000);fly.update(1100);assert(camera.position.equals(position));
  document.exitPointerLock();assert.equal(fly.active,false);
  element.requestPointerLock=()=>Promise.reject(new Error('Denied'));fly.start();assert(fly.pending);
  await Promise.resolve();assert(fly.active&&!fly.pending);assert.equal(fly.inputMode,'relative');assert.equal(fly.error,'');assert.equal(element.style.cursor,'none');
  fly.update(2000);window.dispatch('keydown',{code:'KeyW'});fly.update(2100);assert(camera.position.distanceTo(position)>.02);
  window.dispatch('keydown',{code:'Escape'});assert.equal(fly.active,false);assert.equal(element.style.cursor,'');fly.dispose();
});

test('a sandbox denial cannot freeze WASD, mouse look or the orbit camera after Esc',()=>{
  installDOM();const element=new Element(),ref=createReferenceCamera(config),rig=createCameraController(ref,element,config);
  element.requestPointerLock=()=>{throw new DOMException('Blocked in sandbox','SecurityError');};
  const model={focus:new THREE.Vector3(),interactive:[],state:{},setPhoto(){},setWireframe(){}};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:ref,config,model,sound:{},assets:{reference:'test'},setLavaPaused(){},render(){}});
  document.getElementById('fly').onclick();assert.equal(ui.getState().mouseInput,'relative');assert.equal(ui.getState().cameraMode,'fly');
  rig.update(0);const start=rig.camera.position.clone(),rotation=rig.camera.quaternion.clone();
  document.dispatch('mousemove',{clientX:400,clientY:200});document.dispatch('mousemove',{clientX:500,clientY:240});
  window.dispatch('keydown',{code:'KeyW'});for(let frame=1;frame<=60;frame++)rig.update(frame*1000/60);
  assert(start.distanceTo(rig.camera.position)>.3);assert(rotation.angleTo(rig.camera.quaternion)>.15);
  assert.equal(document.getElementById('camera-status').hidden,true);assert(document.body.classList.contains('fly-mode'));
  assert(document.dispatch('pointerdown').defaultPrevented,'flight owns clicks while the dock is inert');
  window.dispatch('keydown',{code:'Escape'});assert.equal(rig.controls.enabled,true);
  const orbitStart=rig.camera.position.clone();
  element.dispatch('pointerdown',{pointerId:1,pointerType:'mouse',button:0,clientX:600,clientY:500});
  element.dispatch('pointermove',{pointerId:1,pointerType:'mouse',clientX:800,clientY:540});element.dispatch('pointerup',{pointerId:1,pointerType:'mouse'});
  rig.update(1016);assert(rig.camera.position.distanceTo(orbitStart)>.01);rig.dispose();
});

test('missing or unanswered pointer lock still allows mouse turning, including at the window edge',()=>{
  installDOM();const element=new Element(),camera=new THREE.PerspectiveCamera(),fly=createFlyCamera(camera,element);
  fly.start();assert(fly.active&&!fly.pending);assert.equal(fly.inputMode,'relative');fly.update(0);
  document.dispatch('mousemove',{clientX:window.innerWidth-1,clientY:window.innerHeight/2});
  for(let frame=1;frame<=60;frame++)fly.update(frame*1000/60);
  assert(camera.quaternion.angleTo(new THREE.Quaternion())>1);
  document.dispatch('mouseout',{relatedTarget:null});for(let frame=61;frame<=120;frame++)fly.update(frame*1000/60);
  const stopped=camera.quaternion.clone();fly.update(2100);assert(stopped.angleTo(camera.quaternion)<1e-7);
  fly.stop();element.requestPointerLock=()=>{};fly.start();assert(fly.active&&fly.pending);
  fly.update(performance.now()+2000);assert(fly.active&&!fly.pending);assert.equal(fly.inputMode,'relative');
  fly.dispose();assert.equal(element.style.cursor,'');
});

test('the scene fits above the open dock and reacts to its height without changing the lens',()=>{
  installDOM();window.innerWidth=1200;window.innerHeight=700;
  const dock=document.getElementById('controls-dock');dock.offsetHeight=150;
  let observed,resize;globalThis.ResizeObserver=class{constructor(callback){resize=callback;}observe(element){observed=element;}};
  const viewport=new Element(),camera=new THREE.PerspectiveCamera(29.2594),renderer={setPixelRatio(){},setSize(w,h){this.size=[w,h];}};
  createResolutionController(renderer,viewport,camera,4/3);
  assert.equal(observed,dock);assert.deepEqual(renderer.size,[733,550]);assert.equal(viewport.style.bottom,'150px');
  dock.offsetHeight=230;resize();assert.deepEqual(renderer.size,[627,470]);assert.equal(document.documentElement.style['--dock-height'],'230px');
  assert.equal(camera.fov,29.2594);assert.equal(camera.aspect,4/3);delete globalThis.ResizeObserver;
});

test('the viewer loop never re-enables orbit during pointer-lock flight',()=>{
  installDOM();const element=pointerLockElement(),rig=createCameraController(createReferenceCamera(config),element),scene=new THREE.Scene();
  let next,rendered=0;globalThis.requestAnimationFrame=callback=>{next=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
  const loop=createViewerLoop({renderer:{domElement:element,shadowMap:{},render(){rendered++;}},scene,model:{setCamera(){},state:{},update(){return false;}},cameraRig:rig,sound:{level:()=>0},resolution:{update(){}},getViewState:()=>({comparing:false}),status:new Element()});
  rig.fly.start();loop.start();next(0);next(16);assert.equal(rig.controls.enabled,false);assert.equal(rendered,2);
  rig.dispose();delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
});
