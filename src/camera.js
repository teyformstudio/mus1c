import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildCameraRoute,createCameraTour} from './camera-route.js';
import {createFlyCamera} from './fly-camera.js';

export const inspectionViews={
  'view-table':{position:[1.635,1.4,1.8],target:[.485,-.03,0],fov:55,label:'Desk overhead'},
  'view-corner':{position:[.40,.60,.85],target:[-.25,.18,-.26],fov:50,label:'Lava lamp corner'},
  'view-cassettes':{position:[-.035,.22,.50],target:[-.014,.027,.152],fov:35,label:'Cassettes'},
  'view-collection':{position:[1.18,.60,.70],target:[1.15,.41,-.34],fov:50,label:'Cassette collection'},
  'view-screen':{position:[1.10,.32,.63],target:[.775,.084,-.085],fov:40,label:'LED ticker display'}
};

export function createReferenceCamera(config){
  const camera=new THREE.PerspectiveCamera(config.fov,config.width/config.height,.005,12);
  camera.name='Reference view';camera.position.fromArray(config.position);camera.quaternion.fromArray(config.quaternion);
  camera.updateMatrixWorld(true);camera.updateProjectionMatrix();return camera;
}

export function createRoomBoundary({roomCorner,roomYaw},clearance=.020){
  const corner=new THREE.Vector3().fromArray(roomCorner),planes=[new THREE.Vector3(Math.sin(roomYaw),0,Math.cos(roomYaw)),new THREE.Vector3(Math.cos(roomYaw),0,-Math.sin(roomYaw))];
  function clamp(point){
    let changed=false;
    for(const normal of planes){
      const distance=normal.dot(point)-normal.dot(corner);
      if(distance<clearance-1e-9){point.addScaledVector(normal,clearance-distance);changed=true;}
    }
    return changed;
  }
  return (position,target)=>{const changed=clamp(position);return target===position?changed:clamp(target)||changed;};
}

export function createCameraController(refCamera,element,room=null){
  const camera=refCamera.clone(),controls=new OrbitControls(camera,element);
  camera.name='Interactive inspection camera';
  controls.enableDamping=true;controls.dampingFactor=.14;
  controls.minDistance=.11;controls.maxDistance=3.8;
  controls.maxPolarAngle=Math.PI*.56;controls.minPolarAngle=.08;
  controls.zoomSpeed=1;controls.rotateSpeed=.85;controls.screenSpacePanning=true;
  const initialPosition=refCamera.position.clone(),forward=new THREE.Vector3(0,0,-1).applyQuaternion(refCamera.quaternion);
  const originalTarget=initialPosition.clone().addScaledVector(forward,refCamera.position.z),originalUp=new THREE.Vector3(0,1,0).applyQuaternion(refCamera.quaternion);
  let transition=null;
  const events=new THREE.EventDispatcher();
  function alignControls(){controls.target.copy(camera.position).addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion),.5);}
  const tour=createCameraTour(camera,{onChange:()=>events.dispatchEvent({type:'tourchange'}),onFinish:()=>{alignControls();events.dispatchEvent({type:'tourfinished'});}});
  const boundary=room?createRoomBoundary(room):()=>false;
  function constrain(){if(boundary(camera.position,controls.target)){camera.lookAt(controls.target);camera.updateMatrixWorld();return true;}return false;}
  camera.up.copy(originalUp);controls.target.copy(originalTarget);controls.update();
  function clearInertia(){controls.enableDamping=false;controls.update();controls.enableDamping=true;}
  let orbitDistance=1;
  const fly=createFlyCamera(camera,element,{constrain:room?createRoomBoundary(room,.030):()=>false,onEnter:()=>{
    tour.stop();transition=null;clearInertia();orbitDistance=camera.position.distanceTo(controls.target);controls.enabled=false;
  },onExit:()=>{
    const direction=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
    let distance=THREE.MathUtils.clamp(orbitDistance,.11,3.8);
    if(room){
      const corner=new THREE.Vector3().fromArray(room.roomCorner),yaw=room.roomYaw;
      for(const normal of [new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw))]){
        const toward=normal.dot(direction);
        if(toward<0)distance=Math.min(distance,Math.max(.0001,(normal.dot(camera.position.clone().sub(corner))-.020)/-toward));
      }
    }
    controls.target.copy(camera.position).addScaledVector(direction,distance);
    controls.minDistance=Math.min(.11,distance);controls.minPolarAngle=.02;controls.maxPolarAngle=Math.PI-.02;
    controls.enabled=true;
  }});
  function restoreOrbitLimits(){controls.minDistance=.11;controls.minPolarAngle=.08;controls.maxPolarAngle=Math.PI*.56;}
  function place(position,target){clearInertia();camera.position.copy(position);controls.target.copy(target);controls.update();constrain();}
  function goTo(position,target,instant=false){
    tour.stop();fly.stop();restoreOrbitLimits();camera.fov=refCamera.fov;camera.updateProjectionMatrix();clearInertia();
    if(instant){transition=null;place(position,target);return;}
    transition={from:camera.position.clone(),to:position.clone(),fromTarget:controls.target.clone(),toTarget:target.clone(),start:performance.now()};
  }
  function reset(instant=false){fly.stop();camera.up.copy(originalUp);goTo(initialPosition,originalTarget,instant);}
  function inspect(position,target,fov=refCamera.fov){
    tour.stop();fly.stop();restoreOrbitLimits();transition=null;camera.up.set(0,1,0);camera.fov=fov;camera.updateProjectionMatrix();
    place(new THREE.Vector3().fromArray(position),new THREE.Vector3().fromArray(target));
  }
  function update(now){
    if(fly.active||fly.pending)return fly.update(now);
    if(tour.playing){const changed=tour.update(now);alignControls();return changed;}
    if(!controls.enabled&&!transition)return false;
    const transitioning=!!transition;
    if(transition){
      const t=Math.min(1,(now-transition.start)/420),smooth=t*t*(3-2*t);
      camera.position.lerpVectors(transition.from,transition.to,smooth);controls.target.lerpVectors(transition.fromTarget,transition.toTarget,smooth);
      if(t===1)transition=null;
    }
    const changed=controls.update();return constrain()||changed||transitioning;
  }
  function snapshot(){return {position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),up:camera.up.toArray(),fov:camera.fov};}
  function restore(frame){
    tour.stop();fly.stop();transition=null;clearInertia();applyFrame(frame);
    controls.target.copy(camera.position).addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion),.5);
  }
  function applyFrame(frame){camera.position.fromArray(frame.position);camera.quaternion.fromArray(frame.quaternion);camera.up.fromArray(frame.up);if(camera.fov!==frame.fov){camera.fov=frame.fov;camera.updateProjectionMatrix();}camera.updateMatrixWorld();}
  function playRoute(route){fly.stop();transition=null;clearInertia();controls.enabled=false;tour.play(route);alignControls();}
  const suspendTour=()=>tour.suspend();window.addEventListener('blur',suspendTour);document.addEventListener('visibilitychange',suspendTour);
  controls.addEventListener('start',()=>{tour.stop();transition=null;});
  return {camera,controls,fly,initialPosition,originalTarget,tour,createRoute:(frames,options={})=>buildCameraRoute(frames,{...options,room}),playRoute,applyFrame,addEventListener:(...args)=>events.addEventListener(...args),goTo,reset,inspect,snapshot,restore,update,dispose:()=>{tour.stop();fly.dispose();controls.dispose();window.removeEventListener('blur',suspendTour);document.removeEventListener('visibilitychange',suspendTour);},cancel:()=>{tour.stop();alignControls();transition=null;},get transitioning(){return !!transition;}};
}
