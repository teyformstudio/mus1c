import * as THREE from 'three';

// Pointer lock owns input only while this mode is active; orbit and menus own it otherwise.
export function createFlyCamera(camera,element,{constrain=()=>false,onEnter=()=>{},onExit=()=>{}}={}){
  const document=element.ownerDocument??globalThis.document,window=document.defaultView??globalThis.window;
  const events=new THREE.EventDispatcher(),keys=new Set(),look=new THREE.Euler(0,0,0,'YXZ'),orientation=new THREE.Quaternion();
  const velocity=new THREE.Vector3(),desired=new THREE.Vector3(),previous=new THREE.Vector3(),rotation=new THREE.Quaternion();
  let active=false,pending=false,lastTime=null,error='',previousCursor='';
  const notify=()=>events.dispatchEvent({type:'change',active,pending,error});
  function finish(){
    const wasActive=active,wasPending=pending;
    active=false;pending=false;lastTime=null;keys.clear();velocity.set(0,0,0);
    if(wasActive){element.style.cursor=previousCursor;onExit();}
    if(wasActive||wasPending)notify();
  }
  function stop(){
    finish();
    if(document.pointerLockElement===element)document.exitPointerLock?.();
  }
  function fail(){error='Не удалось захватить мышь. Нажмите «WASD + мышь» ещё раз.';finish();notify();}
  function start(){
    if(active||pending)return;
    if(!element.requestPointerLock){error='Для этого режима нужен браузер с поддержкой захвата мыши.';notify();return;}
    error='';pending=true;notify();
    try{const request=element.requestPointerLock();request?.catch(()=>{if(pending)fail();});}catch{fail();}
  }
  function lockChanged(){
    if(document.pointerLockElement!==element){finish();return;}
    if(!pending){if(!active)document.exitPointerLock?.();return;}
    onEnter();look.setFromQuaternion(camera.quaternion,'YXZ');look.z=0;
    camera.up.set(0,1,0);orientation.setFromEuler(look);
    previousCursor=element.style.cursor??'';element.style.cursor='none';
    pending=false;active=true;lastTime=null;notify();
  }
  function mouseMoved(event){
    if(!active)return;
    look.y-=(event.movementX||0)*.002;
    look.x=THREE.MathUtils.clamp(look.x-(event.movementY||0)*.002,-Math.PI/2+.025,Math.PI/2-.025);
    orientation.setFromEuler(look);
  }
  function keyChanged(event,pressed){
    if(!active&&!pending)return;
    event.stopImmediatePropagation();
    if(!event.ctrlKey&&!event.metaKey)event.preventDefault();
    if(event.code==='Escape'){if(pressed)stop();return;}
    if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(event.code)){
      if(pressed&&!event.ctrlKey&&!event.metaKey&&!event.altKey)keys.add(event.code);else keys.delete(event.code);
    }
  }
  const keyDown=event=>keyChanged(event,true),keyUp=event=>keyChanged(event,false),hidden=()=>{if(document.hidden)stop();};
  document.addEventListener('pointerlockchange',lockChanged);
  document.addEventListener('pointerlockerror',fail);
  document.addEventListener('mousemove',mouseMoved);
  window.addEventListener('keydown',keyDown,true);window.addEventListener('keyup',keyUp,true);
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',hidden);
  function update(now){
    if(!active)return false;
    const dt=lastTime===null?0:THREE.MathUtils.clamp((now-lastTime)/1000,0,.1);lastTime=now;
    previous.copy(camera.position);rotation.copy(camera.quaternion);
    camera.quaternion.slerp(orientation,1-Math.exp(-32*dt));
    desired.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
    const moving=desired.lengthSq()>0,speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?1.6:.65;
    desired.normalize().applyQuaternion(camera.quaternion).multiplyScalar(speed);
    const response=moving?12:20,decay=Math.exp(-response*dt);
    // Integrate the damped velocity analytically to keep speed consistent across frame rates.
    camera.position.addScaledVector(desired,dt).addScaledVector(velocity,(1-decay)/response).addScaledVector(desired,-(1-decay)/response);
    velocity.lerp(desired,1-decay);
    if(!moving&&velocity.lengthSq()<1e-8)velocity.set(0,0,0);
    constrain(camera.position,camera.position);camera.updateMatrixWorld();
    return previous.distanceToSquared(camera.position)>1e-12||rotation.angleTo(camera.quaternion)>1e-7;
  }
  function dispose(){
    stop();document.removeEventListener('pointerlockchange',lockChanged);document.removeEventListener('pointerlockerror',fail);
    document.removeEventListener('mousemove',mouseMoved);window.removeEventListener('keydown',keyDown,true);window.removeEventListener('keyup',keyUp,true);
    window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',hidden);
  }
  return {start,stop,update,dispose,addEventListener:(...args)=>events.addEventListener(...args),get active(){return active;},get pending(){return pending;},get error(){return error;}};
}
