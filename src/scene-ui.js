import * as THREE from 'three';
import {inspectionViews} from './camera.js';

export function bindSceneUI({renderer,cameraRig,refCamera,model,sound,cinematic,render}){
  const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
  const ids=['reset','focus','fly','fly-hint','camera-status','controls-dock','interface','view-label','camera-menu','presets-menu','camera-panel','presets-panel','preset-0','preset-1',...Object.keys(inspectionViews)];
  const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  let menu=null;
  function setMenu(value){
    menu=value;
    for(const kind of ['camera','presets']){ui[`${kind}-panel`].hidden=menu!==kind;ui[`${kind}-menu`].setAttribute('aria-expanded',String(menu===kind));}
  }
  setMenu(null);
  for(const kind of ['camera','presets'])ui[`${kind}-menu`].onclick=()=>{if(!fly.active&&!fly.pending)setMenu(menu===kind?null:kind);};
  document.addEventListener('pointerdown',e=>{if(!ui['controls-dock'].contains?.(e.target))setMenu(null);});
  for(const preset of [0,1])ui[`preset-${preset}`].onclick=()=>{
    if(fly.active||fly.pending)return;
    cinematic?.setPreset(preset);
    for(const selected of [0,1])ui[`preset-${selected}`].setAttribute('aria-pressed',String(selected===preset));
    setMenu(null);render();
  };
  function setViewLabel(text){if(ui['view-label'].textContent!==text)ui['view-label'].textContent=text;}
  function goTo(position,target,instant=false){setMenu(null);cameraRig.goTo(position,target,instant);controls.enabled=true;}
  function reset(instant=false){fly.stop();camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);goTo(initialPosition,originalTarget,instant);setViewLabel('Исходный ракурс');}
  function focus(){fly.stop();camera.up.set(0,1,0);goTo(new THREE.Vector3(-.15,.23,.78),model.focus);setViewLabel('Магнитофон');}
  ui.reset.onclick=()=>reset();ui.focus.onclick=focus;
  function syncTransport(){sound.sync?.(model.state.audioPlaying,model.state.volume,model.state.balance);if(sound.currentTrack)model.setNowPlaying(sound.currentTrack);}
  function actuate(action,deck=model.state.deck){
    const wasOpen=model.state.lids[deck];model.transport(action,deck);
    void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
  }
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
  renderer.domElement.addEventListener('pointerdown',e=>{setMenu(null);down=fly.active||fly.pending?null:{x:e.clientX,y:e.clientY};});
  renderer.domElement.addEventListener('pointercancel',()=>{down=null;});
  renderer.domElement.addEventListener('pointerup',async e=>{
    const start=down;down=null;if(!start||fly.active||fly.pending||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return;
    const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(model.interactive,false)[0];if(!hit)return;
    const action=hit.object.userData.action;actuate(action,hit.object.userData.deck??model.state.deck);
    if(action==='play'&&!sound.started)await sound.start();syncTransport();
  });
  for(const [id,view]of Object.entries(inspectionViews))ui[id].onclick=()=>{
    fly.stop();setMenu(null);cameraRig.inspect(view.position,view.target,view.fov);render();setViewLabel(view.label);
  };
  const flyButton=ui.fly,flyHint=ui['fly-hint'],cameraStatus=ui['camera-status'],dock=ui['controls-dock'];
  flyButton.onclick=()=>{setMenu(null);fly.start();};
  let wasFlying=false;
  fly.addEventListener('change',()=>{
    ui.interface.classList.toggle('fly-mode',fly.active);document.body?.classList.toggle('fly-mode',fly.active);dock.inert=fly.active;
    flyHint.hidden=!fly.active;flyButton.setAttribute('aria-pressed',String(fly.active));
    flyHint.textContent='WASD — движение · Мышь — направление · Shift — быстрее · Esc — выход'+(fly.inputMode==='relative'?' · У края окна — продолжение поворота':'');
    cameraStatus.textContent=fly.error;cameraStatus.hidden=!fly.error;controls.enabled=!fly.active&&!fly.pending;
    if(fly.active){down=null;setMenu(null);setViewLabel('WASD + мышь');}else if(wasFlying)setViewLabel('Свободная камера');
    wasFlying=fly.active;
  });
  controls.addEventListener('start',()=>{cameraRig.cancel();setMenu(null);});
  controls.addEventListener('change',()=>{if(!cameraRig.transitioning)setViewLabel('Свободная камера');});
  window.addEventListener('keydown',e=>{
    if(fly.active||fly.pending)return;
    if(e.code==='Escape'){setMenu(null);return;}
    if(e.target.matches('input,button,textarea,select')||e.target.isContentEditable)return;
    if(e.code==='KeyR'){reset();e.preventDefault();}if(e.code==='KeyF'){focus();e.preventDefault();}
  });
  return {reset,focus,syncTransport,getState:()=>({comparing:false,photoEnabled:true,wireframe:false,infoVisible:false,menu,visualPreset:cinematic?.preset??0,cameraMode:fly.active?'fly':'orbit',mouseInput:fly.inputMode})};
}
