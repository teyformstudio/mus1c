import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {buildCameraRoute,createCameraTour,CAMERA_TOUR_PACE} from '../src/camera-route.js';import {createCameraController} from '../src/camera.js';import {bindSceneUI} from '../src/scene-ui.js';import {installDOM,Element} from './support.mjs';
const vec=value=>new THREE.Vector3().fromArray(value),quat=value=>new THREE.Quaternion().fromArray(value);
function frame(position,target=[0,.1,0],fov=35){const camera=new THREE.PerspectiveCamera(fov);camera.position.fromArray(position);camera.lookAt(vec(target));return {position,quaternion:camera.quaternion.toArray(),up:[0,1,0],fov};}
function rates(route,fps=120){let previous=route.sample(0),minimum=Infinity,maximum=0,maxTurn=0;for(let time=1/fps;time<route.duration;time+=1/fps){const current=route.sample(time),speed=vec(current.position).distanceTo(vec(previous.position))*fps;minimum=Math.min(minimum,speed);maximum=Math.max(maximum,speed);maxTurn=Math.max(maxTurn,quat(current.quaternion).angleTo(quat(previous.quaternion))*fps);previous=current;}return {minimum,maximum,maxTurn};}
const room={roomCorner:[-.4,0,-.5],roomYaw:0};
test('a fifty-percent increase over the previous camera pace scales the whole loop without changing poses or smooth joins',()=>{
  const frames=[frame([.05,.3,1]),frame([.08,.3,1],[1,.3,0]),frame([.9,.7,.1]),frame([.04,.31,1])],original=buildCameraRoute(frames,{room,pace:1.15}),faster=buildCameraRoute(frames,{room,pace:CAMERA_TOUR_PACE});
  assert(Math.abs(faster.speed/original.speed-1.5)<1e-12);assert(Math.abs(original.duration/faster.duration-1.5)<1e-12);
  for(let step=0;step<300;step++){const fraction=step/300,a=original.sample(original.duration*fraction),b=faster.sample(faster.duration*fraction);assert(vec(a.position).distanceTo(vec(b.position))<1e-10);assert(quat(a.quaternion).angleTo(quat(b.quaternion))<1e-7);}
});
test('sharp reversals and close keys have continuous acceleration and an automatically bounded turn rate',()=>{
  const frames=[frame([.05,.3,1]),frame([.08,.3,1],[1,.3,0]),frame([.9,.7,.1]),frame([.04,.31,1])],route=buildCameraRoute(frames,{room});
  const h=.005,velocity=(a,b)=>vec(b.position).sub(vec(a.position)).divideScalar(h);
  for(const segment of route.segments){const time=segment.start,a=route.sample(time-2*h),b=route.sample(time-h),c=route.sample(time),d=route.sample(time+h),e=route.sample(time+2*h);
    const before=velocity(b,c).sub(velocity(a,b)).divideScalar(h),after=velocity(d,e).sub(velocity(c,d)).divideScalar(h);assert(before.distanceTo(after)<.005,'acceleration must not jump at a difficult saved frame or the loop seam');}
  const audit=route.audit();assert(audit.maxAngularAcceleration<=.100001);assert(audit.maxTranslationAcceleration<=.025001);assert(audit.maxAngularSpeed<=.220001);
});

test('automatic movement infers an orbit around the object in the saved views, with no user movement choice',()=>{
  const subject=[.8,.35,-.15],a=frame([.8,.55,.85],subject),b=frame([1.4,.55,.65],subject);
  const route=buildCameraRoute([a,b]);assert.equal(route.mode,'auto');assert(route.loop);assert.deepEqual(route.segments.map(segment=>segment.kind),['Orbit','Orbit']);
  const midpoint=vec(route.sample(route.segments[0].duration/2).position),radius=Math.hypot(midpoint.x-subject[0],midpoint.z-subject[2]);assert(Math.abs(radius-1)<.006,'the arc must revolve around the inferred object, not a fixed recorder target');
  const start=frame([.1,.3,1]),dolly=buildCameraRoute([start,frame([.1,.3,.7],[.1,.3,0])]);assert.equal(dolly.segments[0].kind,'Dolly');
  const crane=buildCameraRoute([start,frame([.1,.8,1])]);assert.equal(crane.segments[0].kind,'Crane');
});

test('four arbitrary camera frames form a seamless loop with one speed and continuous rotation, including the fourth-to-first move',()=>{
  const frames=[frame([.1,.4,1]),frame([.45,.35,.85]),frame([.95,.5,.35]),frame([1.2,.4,-.05])],route=buildCameraRoute(frames,{room});
  assert.equal(route.frames.length,4);assert.equal(route.segments.length,4);assert(route.loop);const rate=rates(route);assert(rate.minimum/route.speed>.997);assert(rate.maximum/route.speed<1.003);assert(rate.maxTurn<.263);
  const h=.0001;
  for(const segment of route.segments){
    const time=segment.start,a=route.sample(time-h),b=route.sample(time),c=route.sample(time+h);
    assert(vec(b.position).distanceTo(vec(frames[route.segments.indexOf(segment)].position))<1e-9);
    const incoming=vec(b.position).sub(vec(a.position)).normalize(),outgoing=vec(c.position).sub(vec(b.position)).normalize();assert(incoming.angleTo(outgoing)<.003,'the loop must not reverse or cut at a saved frame');
    const before=quat(a.quaternion).angleTo(quat(b.quaternion))/h,after=quat(b.quaternion).angleTo(quat(c.quaternion))/h;assert(Math.abs(before-after)<.003,'rotation velocity must continue through the loop seam');
  }
  assert.deepEqual(route.sample(route.duration).position,route.sample(0).position);assert.deepEqual(route.sample(route.duration*3).position,route.sample(0).position);
  let finished=0;const camera=new THREE.PerspectiveCamera(),tour=createCameraTour(camera,{onFinish:()=>finished++});tour.play(route);tour.update(0);tour.update(route.duration*2300);assert(tour.playing);assert.equal(finished,0);assert(camera.position.distanceTo(vec(route.sample(route.duration*.3).position))<1e-9);tour.stop();assert(!tour.playing);
});

test('arbitrary viewing directions and uneven frame spacing keep every loop finite, continuous and inside the room',()=>{
  let seed=7123;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let take=0;take<12;take++){
    const frames=Array.from({length:4},()=>{const value=frame([-.34+random()*1.7,.1+random()*.9,-.43+random()*1.8]);value.quaternion=new THREE.Quaternion().setFromEuler(new THREE.Euler((random()-.5)*2,(random()-.5)*Math.PI*2,(random()-.5)*.8,'YXZ')).toArray();return value;});
    const route=buildCameraRoute(frames,{room});
    for(let step=0;step<=1500;step++){const value=route.sample(route.duration*step/1500);assert([...value.position,...value.quaternion,...value.up,value.fov].every(Number.isFinite));assert(value.position[0]>=-.375-1e-8&&value.position[2]>=-.475-1e-8);}
    for(let index=0;index<4;index++){const time=route.segments[index].start,h=.0001,before=route.sample(time-h),at=route.sample(time),after=route.sample(time+h);assert(vec(at.position).distanceTo(vec(frames[index].position))<1e-9);assert(quat(at.quaternion).angleTo(quat(frames[index].quaternion))<1e-7);assert(vec(at.position).sub(vec(before.position)).normalize().angleTo(vec(after.position).sub(vec(at.position)).normalize())<.005);}
    assert(rates(route,30).maxTurn<.263);
  }
});

test('cinematic arc has one measured translational speed and slow turns across unequal keyframe distances',()=>{
  const frames=[frame([.1,.4,1]),frame([.45,.35,.85]),frame([.95,.5,.35]),frame([1.2,.4,-.05])];
  const route=buildCameraRoute(frames,{loop:false,mode:'arc',speed:.12,room,target:[0,.1,0]}),rate=rates(route);
  assert(rate.maximum/route.speed<1.003);assert(rate.minimum/route.speed>.997);assert(rate.maxTurn<.263);
  for(let index=1;index<frames.length-1;index++){
    const time=route.segments[index].start,h=.0001,a=route.sample(time-h),b=route.sample(time),c=route.sample(time+h);
    const incoming=vec(b.position).sub(vec(a.position)).normalize(),outgoing=vec(c.position).sub(vec(b.position)).normalize();assert(incoming.angleTo(outgoing)<.003,'position tangents must continue through a saved key');
    const before=quat(a.quaternion).angleTo(quat(b.quaternion))/h,after=quat(b.quaternion).angleTo(quat(c.quaternion))/h;assert(Math.abs(before-after)<.003,'rotation velocity must be continuous at each key');
    assert(vec(b.position).distanceTo(vec(frames[index].position))<1e-9);
  }
  assert(vec(route.sample(0).position).distanceTo(vec(frames[0].position))<1e-12);assert(quat(route.sample(route.duration).quaternion).angleTo(quat(frames.at(-1).quaternion))<1e-7);
});

test('route curves and every control point remain on the interior side of both walls',()=>{
  const frames=[frame([-.372,.4,.55]),frame([-.35,.3,-.47]),frame([.2,.2,-.468]),frame([.7,.6,.4])],route=buildCameraRoute(frames,{loop:false,mode:'arc',room,target:[0,.1,0]});
  for(let step=0;step<=2000;step++){const point=route.sample(route.duration*step/2000).position;assert(point[0]>=-.375-1e-8);assert(point[2]>=-.475-1e-8);assert(point.every(Number.isFinite));}
  assert.throws(()=>buildCameraRoute([frame([-.5,.4,1]),frames[1]],{room}),/behind a wall/);
});

test('stationary keys become a pan or tilt, redundant frames are skipped and a large turn slows the whole dolly',()=>{
  const start=frame([0,.4,1]),end=frame([0,.4,1],[1,.6,1]),pan=buildCameraRoute([start,start,end],{loop:false});assert.equal(pan.frames.length,2);assert.equal(pan.segments[0].kind,'Pan / Tilt');
  for(let step=0;step<=100;step++)assert.deepEqual(pan.sample(pan.duration*step/100).position,start.position);
  assert(rates(pan).maxTurn<.263);assert.throws(()=>buildCameraRoute([start,start]),/identical/);assert.throws(()=>buildCameraRoute([start]),/at least two/);
  const dolly=buildCameraRoute([start,frame([.05,.4,1],[1,.3,1]),frame([.3,.4,1],[1,.3,1])],{loop:false,mode:'dolly',speed:.14});assert(dolly.speed<.14);const rate=rates(dolly);assert(rate.maximum/dolly.speed<1.003);assert(rate.minimum/dolly.speed>.997);
});

test('tour samples are independent of display rate, suspend without a background jump and stop at the final key',()=>{
  const route=buildCameraRoute([frame([.1,.3,1]),frame([.8,.4,.5])],{loop:false});
  function sample(fps){const camera=new THREE.PerspectiveCamera(),tour=createCameraTour(camera);tour.play(route);tour.update(0);for(let step=1;step<=fps*3;step++)tour.update(step*1000/fps);return camera;}
  const low=sample(30),high=sample(144);assert(low.position.distanceTo(high.position)<1e-10);assert(low.quaternion.angleTo(high.quaternion)<1e-7);
  let ended=0;const camera=new THREE.PerspectiveCamera(),tour=createCameraTour(camera,{onFinish:()=>ended++});tour.play(route);tour.update(0);tour.update(1000);const before=camera.position.clone();tour.suspend();tour.update(9000);assert(camera.position.equals(before));tour.update(9000+route.duration*1000);assert(!tour.playing);assert.equal(ended,1);assert(camera.position.distanceTo(vec(route.frames.at(-1).position))<1e-12);
});

test('Camera motion at the menu root plays without pointer lock and Esc returns to its menu without a camera jump',()=>{
  installDOM();const element=new Element(),camera=new THREE.PerspectiveCamera(35);camera.position.set(.1,.3,1);camera.lookAt(0,.1,0);const rig=createCameraController(camera,element,room);
  const model={focus:new THREE.Vector3(0,.1,0),state:{lids:[false,false]},interactive:[]},ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:camera,model,sound:{},render(){}});
  window.dispatch('keydown',{code:'Escape'});document.getElementById('frames-menu').onclick();document.getElementById('frame-0-save').onclick();rig.inspect([.8,.4,.5],[0,.1,0]);document.getElementById('frame-1-save').onclick();
  document.getElementById('menu-back').onclick();document.getElementById('motion-menu').onclick();assert.equal(ui.getState().menuPage,'tour');assert(!document.getElementById('tour-play').disabled);document.getElementById('tour-play').onclick();assert(rig.tour.playing);assert.equal(ui.getState().cameraMode,'tour');assert(document.getElementById('scene-menu').hidden);assert.equal(document.pointerLockElement,null);
  rig.update(0);rig.update(1000);const before=rig.camera.position.clone();element.dispatch('click',{button:0});assert(rig.tour.playing);assert(!rig.fly.pending);
  window.dispatch('keydown',{code:'Escape'});assert(!rig.tour.playing);assert.equal(ui.getState().menuPage,'tour');rig.update(1016);assert(rig.camera.position.equals(before));assert(!rig.controls.enabled);
  document.getElementById('tour-play').onclick();rig.update(2000);rig.update(2000+rig.tour.route.duration*1000+1);assert(rig.tour.playing);assert.equal(ui.getState().menuPage,null);assert(ui.getCapturePlan().motion.loop);assert(ui.getCapturePlan().motion.constantTranslationSpeed);window.dispatch('keydown',{code:'Escape'});assert(!rig.tour.playing);document.getElementById('menu-back').onclick();assert.equal(ui.getState().menuPage,'home');rig.dispose();
});

test('ordinary camera playback starts the local track from the beginning and Esc stops both camera and recorder',async()=>{
  installDOM();const element=new Element(),camera=new THREE.PerspectiveCamera();camera.position.set(.3,.4,1);camera.lookAt(0,.1,0);const rig=createCameraController(camera,element,room),actions=[];
  const model={focus:new THREE.Vector3(0,.1,0),state:{deck:1,lids:[false,false]},interactive:[],transport:(action,deck)=>actions.push([action,deck]),setNowPlaying(){}},sound={trackInfo:{duration:83},activeDeck:0,startLoop:async()=>{actions.push('restart-audio');return true;},stopLoop:()=>actions.push('pause-audio')};
  bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:camera,model,sound,render(){}});window.dispatch('keydown',{code:'Escape'});document.getElementById('frames-menu').onclick();document.getElementById('frame-0-save').onclick();rig.inspect([.8,.5,.4],[0,.1,0]);document.getElementById('frame-1-save').onclick();document.getElementById('menu-back').onclick();document.getElementById('motion-menu').onclick();await document.getElementById('tour-play').onclick();assert(rig.tour.playing);assert.deepEqual(actions,['restart-audio',['play',0]]);window.dispatch('keydown',{code:'Escape'});assert(!rig.tour.playing);assert.deepEqual(actions.slice(-2),['pause-audio',['stop',0]]);rig.dispose();
});
