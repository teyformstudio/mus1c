import * as THREE from 'three';

const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight']);
const edgeAxis=(position,size)=>position<24?-(24-position)/24:position>size-24?(position-(size-24))/24:0;

// Flight owns input even when an embedded browser refuses native pointer lock.
export function createFlyCamera(camera,element,{constrain=()=>false,onEnter=()=>{},onExit=()=>{}}={}){
  const document=element.ownerDocument??globalThis.document,window=document.defaultView??globalThis.window;
  const events=new THREE.EventDispatcher(),keys=new Set(),look=new THREE.Euler(0,0,0,'YXZ'),orientation=new THREE.Quaternion();
  const velocity=new THREE.Vector3(),desired=new THREE.Vector3(),previous=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const edge=new THREE.Vector2(),mousePosition=new THREE.Vector2();
  let active=false,pending=false,lastTime=null,error='',previousCursor='',inputMode=null,hasMousePosition=false,requestDeadline=0;
  const notify=()=>events.dispatchEvent({type:'change',active,pending,error,inputMode});
  function finish(){
    const wasActive=active,wasPending=pending;
    active=false;pending=false;inputMode=null;lastTime=null;hasMousePosition=false;edge.set(0,0);keys.clear();velocity.set(0,0,0);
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
    element.focus?.({preventScroll:true});active=true;inputMode='relative';lastTime=null;
  }
  function fail(){
    if(!active||inputMode==='locked')return;
    pending=false;error='';inputMode='relative';notify();
  }
  function start(){
    if(active||pending)return;
    error='';activate();
    pending=typeof element.requestPointerLock==='function';requestDeadline=performance.now()+1500;notify();
    if(!pending)return;
    try{const request=element.requestPointerLock();request?.catch(()=>{if(pending)fail();});}catch{fail();}
  }
  function lockChanged(){
    if(document.pointerLockElement!==element){if(inputMode==='locked')finish();else if(pending)fail();return;}
    if(!active){document.exitPointerLock?.();return;}
    pending=false;inputMode='locked';hasMousePosition=false;edge.set(0,0);notify();
  }
  function aim(dx,dy){
    look.y-=dx;
    look.x=THREE.MathUtils.clamp(look.x-dy,-Math.PI/2+.025,Math.PI/2-.025);
    orientation.setFromEuler(look);
  }
  function mouseMoved(event){
    if(!active)return;
    let dx=event.movementX||0,dy=event.movementY||0;
    if(inputMode==='relative'&&Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)){
      const x=event.clientX,y=event.clientY;
      if(hasMousePosition){dx=x-mousePosition.x;dy=y-mousePosition.y;}else{dx=0;dy=0;}
      mousePosition.set(x,y);hasMousePosition=true;
      edge.set(THREE.MathUtils.clamp(edgeAxis(x,window.innerWidth),-1,1),THREE.MathUtils.clamp(edgeAxis(y,window.innerHeight),-1,1));
    }
    aim(dx*.002,dy*.002);
  }
  function keyChanged(event,pressed){
    if(!active&&!pending)return;
    event.stopImmediatePropagation();
    if(!event.ctrlKey&&!event.metaKey)event.preventDefault();
    if(event.code==='Escape'){if(pressed)stop();return;}
    if(movementKeys.has(event.code)){
      if(pressed&&!event.ctrlKey&&!event.metaKey&&!event.altKey)keys.add(event.code);else keys.delete(event.code);
    }
  }
  const keyDown=event=>keyChanged(event,true),keyUp=event=>keyChanged(event,false),hidden=()=>{if(document.hidden)stop();};
  const mouseLeft=event=>{if(!event.relatedTarget){hasMousePosition=false;edge.set(0,0);}};
  const blockPointer=event=>{if(active){event.preventDefault();event.stopImmediatePropagation();}};
  document.addEventListener('pointerlockchange',lockChanged);
  document.addEventListener('pointerlockerror',fail);
  document.addEventListener('mousemove',mouseMoved);
  document.addEventListener('mouseout',mouseLeft);document.addEventListener('pointerdown',blockPointer,true);
  document.addEventListener('wheel',blockPointer,{capture:true,passive:false});
  window.addEventListener('keydown',keyDown,true);window.addEventListener('keyup',keyUp,true);
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',hidden);
  function update(now){
    if(!active)return false;
    if(pending&&now>=requestDeadline)fail();
    const dt=lastTime===null?0:THREE.MathUtils.clamp((now-lastTime)/1000,0,.1);lastTime=now;
    previous.copy(camera.position);rotation.copy(camera.quaternion);
    if(inputMode==='relative')aim(edge.x*1.3*dt,edge.y*1.3*dt);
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
    document.removeEventListener('mouseout',mouseLeft);document.removeEventListener('pointerdown',blockPointer,true);document.removeEventListener('wheel',blockPointer,true);
    window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',hidden);
  }
  return {start,stop,update,dispose,addEventListener:(...args)=>events.addEventListener(...args),get active(){return active;},get pending(){return pending;},get error(){return error;},get inputMode(){return inputMode;}};
}
