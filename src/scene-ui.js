import * as THREE from 'three';
import {inspectionViews} from './camera.js';

export function bindSceneUI({renderer,cameraRig,refCamera,config,model,sound,assets,setLavaPaused,render}){
const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
const compare=document.getElementById('comparison');compare.src=assets.reference;
let comparing=false,photoEnabled=true,wireframe=false;

function goTo(position,target,instant=false){
  comparing=false;compare.hidden=true;document.getElementById('compare').setAttribute('aria-pressed','false');
  cameraRig.goTo(position,target,instant);
  controls.enabled=true;
}
function reset(instant=false){
  fly.stop();
  camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
  goTo(initialPosition,originalTarget,instant);
  document.getElementById('view-label').textContent='Исходный ракурс';
}
function focus(){
  fly.stop();
  camera.up.set(0,1,0);
  goTo(new THREE.Vector3(-.15,.23,.78),model.focus);
  document.getElementById('view-label').textContent='Магнитофон';
}
document.getElementById('reset').onclick=()=>reset();
document.getElementById('focus').onclick=focus;
document.getElementById('compare').onclick=()=>{
  fly.stop();
  comparing=!comparing;
  if(comparing){reset(true);comparing=true;compare.hidden=false;}
  else compare.hidden=true;
  controls.enabled=!comparing;
  document.getElementById('compare').setAttribute('aria-pressed',String(comparing));
};
document.getElementById('photo-texture').onchange=e=>{photoEnabled=e.target.checked;model.setPhoto(photoEnabled);renderer.shadowMap.needsUpdate=true;};
document.getElementById('wireframe').onchange=e=>{wireframe=e.target.checked;model.setWireframe(wireframe);renderer.shadowMap.needsUpdate=true;};
function syncTransport(){
  sound.sync(model.state.audioPlaying,model.state.volume,model.state.balance);
  const b=document.getElementById('sound');b.textContent=sound.started?(model.state.audioPlaying?'Ⅱ Пауза':'▶ Пуск'):'▶ Звук';
  b.setAttribute('aria-pressed',String(sound.started&&model.state.audioPlaying));document.getElementById('volume').value=model.state.volume;
}
function actuate(action,deck=model.state.deck){
  const wasOpen=model.state.lids[deck];model.transport(action,deck);
  void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
}
document.getElementById('sound').onclick=async()=>{if(sound.started&&model.state.audioPlaying){for(let d=0;d<2;d++){const mechanism=model.audit().deckTransportStates[d];if(mechanism.mode==='play'&&!mechanism.paused)actuate('pause',d);}}else{actuate('play');await sound.start();}syncTransport();};
document.getElementById('volume').oninput=e=>{model.state.volume=Number(e.target.value);syncTransport();};
document.getElementById('motion').onchange=e=>setLavaPaused(!e.target.checked);
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
renderer.domElement.addEventListener('pointerdown',e=>{down=fly.active||fly.pending?null:{x:e.clientX,y:e.clientY};});
renderer.domElement.addEventListener('pointercancel',()=>{down=null;});
renderer.domElement.addEventListener('pointerup',async e=>{
  const start=down;down=null;if(!start||fly.active||fly.pending||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5||comparing)return;
  const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(model.interactive,false)[0];if(!hit)return;
  const action=hit.object.userData.action;actuate(action,hit.object.userData.deck??model.state.deck);
  if(action==='play'&&!sound.started)await sound.start();syncTransport();
});
for(const [id,view]of Object.entries(inspectionViews))document.getElementById(id).onclick=()=>{
  comparing=false;compare.hidden=true;controls.enabled=true;document.getElementById('compare').setAttribute('aria-pressed','false');
  cameraRig.inspect(view.position,view.target,view.fov);render();document.getElementById('view-label').textContent=view.label;
  document.getElementById('settings').hidden=true;document.getElementById('options').setAttribute('aria-expanded','false');
};
document.getElementById('fullscreen').onclick=()=>{
  if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.();
};
document.getElementById('options').onclick=()=>{
  const panel=document.getElementById('settings');panel.hidden=!panel.hidden;
  document.getElementById('options').setAttribute('aria-expanded',String(!panel.hidden));
};
document.getElementById('close-settings').onclick=()=>{document.getElementById('settings').hidden=true;document.getElementById('options').setAttribute('aria-expanded','false');};
const flyButton=document.getElementById('fly'),flyHint=document.getElementById('fly-hint'),cameraStatus=document.getElementById('camera-status');
flyButton.onclick=()=>{
  comparing=false;compare.hidden=true;document.getElementById('compare').setAttribute('aria-pressed','false');
  document.getElementById('settings').hidden=true;document.getElementById('options').setAttribute('aria-expanded','false');
  flyButton.blur?.();fly.start();
};
let wasFlying=false;
fly.addEventListener('change',()=>{
  document.getElementById('interface').classList.toggle('fly-mode',fly.active);
  flyHint.hidden=!fly.active;flyButton.disabled=fly.pending;flyButton.setAttribute('aria-pressed',String(fly.active));
  cameraStatus.textContent=fly.error;cameraStatus.hidden=!fly.error;
  controls.enabled=!comparing&&!fly.active&&!fly.pending;
  if(fly.active){down=null;document.getElementById('hint').classList.add('dismissed');document.getElementById('view-label').textContent='WASD + мышь';}
  else if(wasFlying)document.getElementById('view-label').textContent='Свободная камера';
  wasFlying=fly.active;
});
controls.addEventListener('start',()=>{cameraRig.cancel();document.getElementById('hint').classList.add('dismissed');});
controls.addEventListener('change',()=>{if(!cameraRig.transitioning)document.getElementById('view-label').textContent='Свободная камера';});
window.addEventListener('keydown',e=>{
  if(fly.active||fly.pending)return;
  if(e.code==='Escape'){
    document.getElementById('settings').hidden=true;document.getElementById('options').setAttribute('aria-expanded','false');
    if(comparing)document.getElementById('compare').click();return;
  }
  if(e.target.matches('input,button,textarea,select')||e.target.isContentEditable)return;
  if(e.code==='KeyR'){reset();e.preventDefault();}
  if(e.code==='KeyF'){focus();e.preventDefault();}
});
return {reset,focus,syncTransport,getState:()=>({comparing,photoEnabled,wireframe,cameraMode:fly.active?'fly':'orbit'})};
}
