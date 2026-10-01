import * as THREE from 'three';
import {inspectionViews} from './camera.js';
import {bindProjectInfo} from './project-info.js';

export function bindSceneUI({renderer,cameraRig,refCamera,config,model,sound,assets,cinematic,setLavaPaused,render}){
const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
const ids=['comparison','compare','reset','focus','photo-texture','wireframe','sound','volume','motion','fullscreen','fly','fly-hint','camera-status','controls-dock','interface','hint','view-label',...Object.keys(inspectionViews)];
const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
const projectInfo=bindProjectInfo();
for(const preset of [0,1])document.getElementById(`preset-${preset}`).onclick=()=>{
  cinematic?.setPreset(preset);
  for(const selected of [0,1])document.getElementById(`preset-${selected}`).setAttribute('aria-pressed',String(selected===preset));
  render();
};
const compare=ui.comparison;compare.src=assets.reference;
let comparing=false,photoEnabled=true,wireframe=false;
function setViewLabel(text){if(ui['view-label'].textContent!==text)ui['view-label'].textContent=text;}
function setComparison(enabled){
  comparing=enabled;compare.hidden=!enabled;ui.compare.setAttribute('aria-pressed',String(enabled));
  controls.enabled=!enabled&&!fly.active&&!fly.pending;
}

function goTo(position,target,instant=false){
  setComparison(false);
  cameraRig.goTo(position,target,instant);
  controls.enabled=true;
}
function reset(instant=false){
  fly.stop();
  camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
  goTo(initialPosition,originalTarget,instant);
  setViewLabel('Исходный ракурс');
}
function focus(){
  fly.stop();
  camera.up.set(0,1,0);
  goTo(new THREE.Vector3(-.15,.23,.78),model.focus);
  setViewLabel('Магнитофон');
}
ui.reset.onclick=()=>reset();
ui.focus.onclick=focus;
ui.compare.onclick=()=>{
  fly.stop();
  const enabled=!comparing;if(enabled)reset(true);setComparison(enabled);
};
ui['photo-texture'].onchange=e=>{photoEnabled=e.target.checked;model.setPhoto(photoEnabled);renderer.shadowMap.needsUpdate=true;};
ui.wireframe.onchange=e=>{wireframe=e.target.checked;model.setWireframe(wireframe);renderer.shadowMap.needsUpdate=true;};
function syncTransport(){
  sound.sync(model.state.audioPlaying,model.state.volume,model.state.balance);
  if(sound.currentTrack)model.setNowPlaying(sound.currentTrack);
  const b=ui.sound;b.textContent=sound.started?(model.state.audioPlaying?'Ⅱ Пауза':'▶ Пуск'):'▶ Звук';
  b.setAttribute('aria-pressed',String(sound.started&&model.state.audioPlaying));ui.volume.value=model.state.volume;
}
function actuate(action,deck=model.state.deck){
  const wasOpen=model.state.lids[deck];model.transport(action,deck);
  void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
}
ui.sound.onclick=async()=>{if(sound.started&&model.state.audioPlaying){const mechanisms=model.audit().deckTransportStates;for(let d=0;d<2;d++){const mechanism=mechanisms[d];if(mechanism.mode==='play'&&!mechanism.paused)actuate('pause',d);}}else{actuate('play');await sound.start();}syncTransport();};
ui.volume.oninput=e=>{model.state.volume=Number(e.target.value);syncTransport();};
ui.motion.onchange=e=>setLavaPaused(!e.target.checked);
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
for(const [id,view]of Object.entries(inspectionViews))ui[id].onclick=()=>{
  fly.stop();setComparison(false);
  cameraRig.inspect(view.position,view.target,view.fov);render();setViewLabel(view.label);
};
ui.fullscreen.onclick=()=>{
  if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.();
};
const flyButton=ui.fly,flyHint=ui['fly-hint'],cameraStatus=ui['camera-status'],dock=ui['controls-dock'];
flyButton.onclick=()=>{
  setComparison(false);
  fly.start();
};
let wasFlying=false;
fly.addEventListener('change',()=>{
  ui.interface.classList.toggle('fly-mode',fly.active);
  document.body?.classList.toggle('fly-mode',fly.active);dock.inert=fly.active;
  flyHint.hidden=!fly.active;flyButton.setAttribute('aria-pressed',String(fly.active));
  flyHint.textContent='WASD — движение · Мышь — направление · Shift — быстрее · Esc — выход'+(fly.inputMode==='relative'?' · У края окна — продолжение поворота':'');
  cameraStatus.textContent=fly.error;cameraStatus.hidden=!fly.error;
  controls.enabled=!comparing&&!fly.active&&!fly.pending;
  if(fly.active){down=null;ui.hint.classList.add('dismissed');setViewLabel('WASD + мышь');}
  else if(wasFlying)setViewLabel('Свободная камера');
  wasFlying=fly.active;
});
controls.addEventListener('start',()=>{cameraRig.cancel();ui.hint.classList.add('dismissed');});
controls.addEventListener('change',()=>{if(!cameraRig.transitioning)setViewLabel('Свободная камера');});
window.addEventListener('keydown',e=>{
  if(fly.active||fly.pending)return;
  if(e.code==='Escape'){
    projectInfo.close();
    if(comparing)ui.compare.click();return;
  }
  if(e.target.matches('input,button,textarea,select')||e.target.isContentEditable)return;
  if(e.code==='KeyR'){reset();e.preventDefault();}
  if(e.code==='KeyF'){focus();e.preventDefault();}
});
return {reset,focus,syncTransport,getState:()=>({comparing,photoEnabled,wireframe,infoVisible:projectInfo.visible,visualPreset:cinematic?.preset??0,cameraMode:fly.active?'fly':'orbit',mouseInput:fly.inputMode})};
}
