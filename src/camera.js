import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export const inspectionViews={
  'view-table':{position:[1.635,1.4,1.8],target:[.485,-.03,0],fov:55,label:'Стол сверху'},
  'view-corner':{position:[.40,.60,.85],target:[-.25,.18,-.26],fov:50,label:'Угол за лавовой'},
  'view-cassettes':{position:[-.035,.22,.50],target:[-.014,.027,.152],fov:35,label:'Кассеты'},
  'view-collection':{position:[1.18,.60,.70],target:[1.15,.41,-.34],fov:50,label:'Коллекция кассет'}
};

export function createReferenceCamera(config){
  const camera=new THREE.PerspectiveCamera(config.fov,config.width/config.height,.005,12);
  camera.name='Исходный ракурс';camera.position.fromArray(config.position);camera.quaternion.fromArray(config.quaternion);
  camera.updateMatrixWorld(true);camera.updateProjectionMatrix();return camera;
}

export function createRoomBoundary({roomCorner,roomYaw}){
  const corner=new THREE.Vector3().fromArray(roomCorner),planes=[new THREE.Vector3(Math.sin(roomYaw),0,Math.cos(roomYaw)),new THREE.Vector3(Math.cos(roomYaw),0,-Math.sin(roomYaw))];
  return (position,target)=>{
    let changed=false;
    for(const point of [position,target])for(const normal of planes){
      const distance=normal.dot(point)-normal.dot(corner);
      if(distance<.020-1e-9){point.addScaledVector(normal,.020-distance);changed=true;}
    }
    return changed;
  };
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
  const boundary=room?createRoomBoundary(room):()=>false;
  function constrain(){if(boundary(camera.position,controls.target)){camera.lookAt(controls.target);camera.updateMatrixWorld();return true;}return false;}
  camera.up.copy(originalUp);controls.target.copy(originalTarget);controls.update();
  function clearInertia(){controls.enableDamping=false;controls.update();controls.enableDamping=true;}
  function place(position,target){clearInertia();camera.position.copy(position);controls.target.copy(target);controls.update();constrain();}
  function goTo(position,target,instant=false){
    camera.fov=refCamera.fov;camera.updateProjectionMatrix();clearInertia();
    if(instant){transition=null;place(position,target);return;}
    transition={from:camera.position.clone(),to:position.clone(),fromTarget:controls.target.clone(),toTarget:target.clone(),start:performance.now()};
  }
  function reset(instant=false){camera.up.copy(originalUp);goTo(initialPosition,originalTarget,instant);}
  function inspect(position,target,fov=refCamera.fov){
    transition=null;camera.up.set(0,1,0);camera.fov=fov;camera.updateProjectionMatrix();
    place(new THREE.Vector3().fromArray(position),new THREE.Vector3().fromArray(target));
  }
  function update(now){
    const transitioning=!!transition;
    if(transition){
      const t=Math.min(1,(now-transition.start)/420),smooth=t*t*(3-2*t);
      camera.position.lerpVectors(transition.from,transition.to,smooth);controls.target.lerpVectors(transition.fromTarget,transition.toTarget,smooth);
      if(t===1)transition=null;
    }
    const changed=controls.update();return constrain()||changed||transitioning;
  }
  controls.addEventListener('start',()=>{transition=null;});
  return {camera,controls,initialPosition,originalTarget,goTo,reset,inspect,update,cancel:()=>{transition=null;},get transitioning(){return !!transition;}};
}
