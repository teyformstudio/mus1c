import * as THREE from 'three';

const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD']);
const shiftKeys=new Set(['ShiftLeft','ShiftRight']);

// Flight starts only after the browser locks the pointer to the scene.
export function createFlyCamera(camera,element,{constrain=()=>false,onEnter=()=>{},onExit=()=>{}}={}){
  const document=element.ownerDocument??globalThis.document,window=document.defaultView??globalThis.window;
  const events=new THREE.EventDispatcher(),heldShift=new Set(),cursor={x:0,y:0},keys=new Set(),look=new THREE.Euler(0,0,0,'YXZ'),orientation=new THREE.Quaternion();
  const velocity=new THREE.Vector3(),desired=new THREE.Vector3(),previous=new THREE.Vector3(),rotation=new THREE.Quaternion();
  let active=false,pending=false,interacting=false,lastTime=null,error='',previousCursor='',inputMode=null,requestDeadline=0,requestId=0,errorReason=null,exitReason=null;
  const notify=()=>events.dispatchEvent({type:'change',active,pending,error,inputMode,exitReason,interacting});
  function finish(reason='stop'){
    const wasActive=active,wasPending=pending;
    requestId++;
    active=false;pending=false;inputMode=null;lastTime=null;requestDeadline=0;exitReason=reason;interacting=false;heldShift.clear();keys.clear();velocity.set(0,0,0);
    if(wasActive){element.style.cursor=previousCursor;onExit();}
    if(wasActive||wasPending)notify();
  }
  function stop(reason='stop'){
    finish(reason);
    if(document.pointerLockElement===element)document.exitPointerLock?.();
  }
  function activate(){
    onEnter();look.setFromQuaternion(camera.quaternion,'YXZ');look.z=0;
    camera.up.set(0,1,0);orientation.setFromEuler(look);
    previousCursor=element.style.cursor??'';element.style.cursor='none';
    active=true;inputMode='locked';lastTime=null;
  }
  function fail(reason){
    if(!pending||active)return;
    if(document.pointerLockElement===element){lockChanged();return;}
    errorReason=reason?.name==='SecurityError'?'sandbox':reason?.name==='NotAllowedError'?'denied':reason==='timeout'?'timeout':'unavailable';
    error=errorReason==='sandbox'?'Mouse capture is blocked in this embedded view. Open the scene in its own browser tab and click to explore.'
      :errorReason==='timeout'?'Mouse capture timed out. Click the scene to retry.'
      :'Mouse capture was denied. Open the scene in its own browser tab and click to explore.';
    finish('error');
  }
  function start(){
    if(active||pending)return;
    error='';errorReason=null;exitReason=null;
    if(typeof element.requestPointerLock!=='function'){errorReason='unsupported';error='Mouse capture is unavailable in this browser.';notify();return;}
    const id=++requestId;
    element.focus?.({preventScroll:true});
    pending=true;requestDeadline=performance.now()+5000;notify();
    // Called synchronously by a scene or Resume click to retain browser user activation.
    try{
      const request=element.requestPointerLock();
      if(typeof request?.then==='function')request.then(()=>{if(id===requestId)lockChanged();},reason=>{if(id===requestId)fail(reason);});
    }catch(reason){if(id===requestId)fail(reason);}
  }
  function lockChanged(){
    if(document.pointerLockElement!==element){if(active)finish('unlock');return;}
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
    if(interacting){
      cursor.x=THREE.MathUtils.clamp(cursor.x+(event.movementX||0),0,element.clientWidth);cursor.y=THREE.MathUtils.clamp(cursor.y+(event.movementY||0),0,element.clientHeight);
      events.dispatchEvent({type:'cursor',...cursor});return;
    }
    aim((event.movementX||0)*.002,(event.movementY||0)*.002);
  }
  function keyChanged(event,pressed){
    if(!active&&!pending)return;
    event.stopImmediatePropagation();
    if(!event.ctrlKey&&!event.metaKey)event.preventDefault();
    if(event.code==='Escape'){if(pressed)stop('escape');return;}
    if(active&&shiftKeys.has(event.code)){
      if(pressed)heldShift.add(event.code);else heldShift.delete(event.code);
      const next=heldShift.size>0;if(next!==interacting){
        interacting=next;keys.clear();velocity.set(0,0,0);lastTime=null;
        if(next){orientation.copy(camera.quaternion);look.setFromQuaternion(camera.quaternion,'YXZ');cursor.x=element.clientWidth/2;cursor.y=element.clientHeight/2;events.dispatchEvent({type:'cursor',...cursor});}
        notify();
      }
      return;
    }
    if(active&&!interacting&&movementKeys.has(event.code)){
      if(pressed&&!event.ctrlKey&&!event.metaKey&&!event.altKey)keys.add(event.code);else keys.delete(event.code);
    }
  }
  const keyDown=event=>keyChanged(event,true),keyUp=event=>keyChanged(event,false),hidden=()=>{if(document.hidden)stop('hidden');},blur=()=>stop('blur');
  const blockPointer=event=>{
    if(!active&&!pending)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(active&&document.pointerLockElement===element&&event.type==='pointerdown'&&event.button===0)events.dispatchEvent({type:'interact',cursor:interacting?{...cursor}:null});
  };
  document.addEventListener('pointerlockchange',lockChanged);
  document.addEventListener('pointerlockerror',fail);
  document.addEventListener('mousemove',mouseMoved);
  document.addEventListener('pointerdown',blockPointer,true);
  document.addEventListener('wheel',blockPointer,{capture:true,passive:false});
  window.addEventListener('keydown',keyDown,true);window.addEventListener('keyup',keyUp,true);
  window.addEventListener('blur',blur);document.addEventListener('visibilitychange',hidden);
  function update(now){
    if(pending){
      // Some hosts delay or miss pointerlockchange while a frame is rendering.
      if(document.pointerLockElement===element)lockChanged();
      else {if(now>=requestDeadline)fail('timeout');return false;}
    }
    if(!active)return false;
    if(document.pointerLockElement!==element){finish('unlock');return false;}
    if(interacting){lastTime=null;return false;}
    const dt=lastTime===null?0:THREE.MathUtils.clamp((now-lastTime)/1000,0,.1);lastTime=now;
    previous.copy(camera.position);rotation.copy(camera.quaternion);
    camera.quaternion.slerp(orientation,1-Math.exp(-32*dt));
    desired.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
    const moving=desired.lengthSq()>0,speed=.65;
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
    window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',hidden);
  }
  return {start,stop,update,dispose,addEventListener:(...args)=>events.addEventListener(...args),get active(){return active;},get pending(){return pending;},get interacting(){return interacting;},get error(){return error;},get errorReason(){return errorReason;},get inputMode(){return inputMode;},audit:()=>({active,pending,interacting,pointerLocked:document.pointerLockElement===element,documentFocused:document.hasFocus?.()??null,errorReason,error})};
}
