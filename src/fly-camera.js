import * as THREE from 'three';

const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight']);

// Flight starts only after the browser locks the pointer to the scene.
export function createFlyCamera(camera,element,{constrain=()=>false,onEnter=()=>{},onExit=()=>{}}={}){
  const document=element.ownerDocument??globalThis.document,window=document.defaultView??globalThis.window;
  const events=new THREE.EventDispatcher(),keys=new Set(),look=new THREE.Euler(0,0,0,'YXZ'),orientation=new THREE.Quaternion();
  const velocity=new THREE.Vector3(),desired=new THREE.Vector3(),previous=new THREE.Vector3(),rotation=new THREE.Quaternion();
  let active=false,pending=false,lastTime=null,error='',previousCursor='',inputMode=null,requestDeadline=0;
  const notify=()=>events.dispatchEvent({type:'change',active,pending,error,inputMode});
  function finish(){
    const wasActive=active,wasPending=pending;
    active=false;pending=false;inputMode=null;lastTime=null;requestDeadline=0;keys.clear();velocity.set(0,0,0);
    if(wasActive){element.style.cursor=previousCursor;onExit();}
    if(wasActive||wasPending)notify();
  }
  function stop(){
    finish();
    if(document.pointerLockElement===element)document.exitPointerLock?.();
  }
  function activate(){
    onEnter();look.setFromQuaternion(camera.quaternion,'YXZ');look.z=0;
    camera.up.set(0,1,0);orientation.setFromEuler(look);
    previousCursor=element.style.cursor??'';element.style.cursor='none';
    active=true;inputMode='locked';lastTime=null;
  }
  function fail(){
    if(!pending||active)return;
    error='Не удалось захватить мышь. Откройте сцену в отдельной вкладке и нажмите «Камера».';
    finish();
  }
  function start(){
    if(active||pending)return;
    error='';
    if(typeof element.requestPointerLock!=='function'){error='Этот браузер не поддерживает захват мыши.';notify();return;}
    pending=true;requestDeadline=performance.now()+1500;notify();
    element.focus?.({preventScroll:true});
    // Called synchronously by the Camera click to retain browser user activation.
    try{const request=element.requestPointerLock();request?.then(lockChanged).catch(fail);}catch{fail();}
  }
  function lockChanged(){
    if(document.pointerLockElement!==element){if(active)finish();return;}
    if(!active&&!pending){document.exitPointerLock?.();return;}
    if(!active)activate();
    pending=false;inputMode='locked';notify();
  }
  function aim(dx,dy){
    look.y-=dx;
    look.x=THREE.MathUtils.clamp(look.x-dy,-Math.PI/2+.025,Math.PI/2-.025);
    orientation.setFromEuler(look);
  }
  function mouseMoved(event){
    if(!active||document.pointerLockElement!==element)return;
    aim((event.movementX||0)*.002,(event.movementY||0)*.002);
  }
  function keyChanged(event,pressed){
    if(!active&&!pending)return;
    event.stopImmediatePropagation();
    if(!event.ctrlKey&&!event.metaKey)event.preventDefault();
    if(event.code==='Escape'){if(pressed)stop();return;}
    if(active&&movementKeys.has(event.code)){
      if(pressed&&!event.ctrlKey&&!event.metaKey&&!event.altKey)keys.add(event.code);else keys.delete(event.code);
    }
  }
  const keyDown=event=>keyChanged(event,true),keyUp=event=>keyChanged(event,false),hidden=()=>{if(document.hidden)stop();};
  const blockPointer=event=>{if(active||pending){event.preventDefault();event.stopImmediatePropagation();}};
  document.addEventListener('pointerlockchange',lockChanged);
  document.addEventListener('pointerlockerror',fail);
  document.addEventListener('mousemove',mouseMoved);
  document.addEventListener('pointerdown',blockPointer,true);
  document.addEventListener('wheel',blockPointer,{capture:true,passive:false});
  window.addEventListener('keydown',keyDown,true);window.addEventListener('keyup',keyUp,true);
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',hidden);
  function update(now){
    if(pending){if(now>=requestDeadline)fail();return false;}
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
    document.removeEventListener('pointerdown',blockPointer,true);document.removeEventListener('wheel',blockPointer,true);
    window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',hidden);
  }
  return {start,stop,update,dispose,addEventListener:(...args)=>events.addEventListener(...args),get active(){return active;},get pending(){return pending;},get error(){return error;},get inputMode(){return inputMode;}};
}
