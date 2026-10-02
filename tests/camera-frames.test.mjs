import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {installDOM,Element} from './support.mjs';import {createCameraController} from '../src/camera.js';import {createCameraFrames} from '../src/camera-frames.js';
test('four frames preserve exact camera position, orientation and lens, survive reload, and keep slot order after gaps',()=>{
  installDOM();const storage=new Map(),adapter={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  const camera=new THREE.PerspectiveCamera(37,16/9,.005,12);camera.position.set(.8,.5,1.2);camera.lookAt(.2,.1,0);
  const rig=createCameraController(camera,new Element()),frames=createCameraFrames(rig,{storage:adapter});
  const first=rig.snapshot();assert(frames.save(0).persistent);assert.equal(frames.recall(1),false);
  for(let slot=1;slot<4;slot++){rig.inspect([slot*.2,.5,1],[0,.1,0],30+slot*5);frames.save(slot);}
  const last=rig.snapshot();frames.recall(0);assert.deepEqual(rig.snapshot(),first);assert.equal(rig.camera.aspect,16/9);
  const afterReload=createCameraFrames(rig,{storage:adapter});afterReload.recall(3);assert.deepEqual(rig.snapshot(),last);
  afterReload.clear(1);assert.deepEqual(afterReload.export().map(f=>f.slot),[1,3,4]);const copy=afterReload.get(0);copy.position[0]=99;assert.notEqual(afterReload.get(0).position[0],99);
  assert.throws(()=>frames.save(4),RangeError);rig.dispose();
});
test('invalid saved frames and blocked storage do not corrupt a live camera',()=>{
  installDOM();const rig=createCameraController(new THREE.PerspectiveCamera(),new Element());
  const bad=createCameraFrames(rig,{storage:{getItem:()=>JSON.stringify([{position:[0,0,0]},null,null,null])}});assert.equal(bad.export().length,0);
  const blocked=createCameraFrames(rig,{storage:{getItem(){throw Error();},setItem(){throw Error();}}});assert.equal(blocked.save(0).persistent,false);assert(blocked.get(0));rig.dispose();
});

test('menu loads a local track without playing it, saves camera frames and prepares the current rendered style for future capture',async()=>{
  const {bindSceneUI}=await import('../src/scene-ui.js');installDOM();
  const camera=new THREE.PerspectiveCamera(35,16/9,.005,12);camera.position.set(.7,.3,1);camera.lookAt(0,.1,0);const rig=createCameraController(camera,new Element());
  const state={deck:1,lids:[false,false],transports:[{mode:'stop',paused:false},{mode:'play',paused:false}]},actions=[];
  const model={state,interactive:[],setNowPlaying(track){this.track=track;},transport(action,deck){actions.push([action,deck]);state.transports[deck].mode=action;}};
  let preset=0;const cinematic={get preset(){return preset;},setPreset(next){preset=next;},audit:()=>({visualPreset:preset,filmGrain:.021})};
  const sound={trackInfo:null,async load(file){this.trackInfo={name:file.name,duration:83,time:0,mode:'stop',local:true,volume:1,playbackRate:1};this.currentTrack={artist:'LOCAL AUDIO',title:'Song'};return true;},syncTransport(){}};
  const ui=bindSceneUI({renderer:{domElement:rig.controls.domElement},cameraRig:rig,refCamera:camera,model,sound,cinematic,render(){}});
  window.dispatch('keydown',{code:'Escape'});document.getElementById('audio-menu').onclick();assert.equal(ui.getState().menuPage,'audio');assert(document.getElementById('presets-page').hidden);assert(document.getElementById('frames-page').hidden);
  const input=document.getElementById('audio-file');input.files=[{name:'Song.wav',size:100}];await input.onchange();assert.deepEqual(actions,[['stop',0],['stop',1]]);assert.equal(document.getElementById('audio-name').textContent,'Song.wav');assert.equal(model.track.title,'Song');assert.equal(sound.trackInfo.mode,'stop');
  document.getElementById('menu-back').onclick();document.getElementById('frames-menu').onclick();document.getElementById('frame-0-save').onclick();assert(!document.getElementById('frame-0-recall').disabled);
  const saved=rig.snapshot();rig.inspect([.9,.5,1.1],[0,.2,0],50);document.getElementById('frame-0-recall').onclick();assert.deepEqual(rig.snapshot(),saved);
  document.getElementById('menu-back').onclick();document.getElementById('presets-menu').onclick();document.getElementById('preset-7').onclick();
  const plan=ui.getCapturePlan();assert.equal(plan.style.preset,7);assert.equal(plan.style.visualPreset,7);assert.equal(plan.audio.name,'Song.wav');assert.equal(plan.renderSource,'postprocessed-canvas');assert.equal(plan.frames.length,1);assert.equal(plan.frames[0].slot,1);
  rig.dispose();
});
