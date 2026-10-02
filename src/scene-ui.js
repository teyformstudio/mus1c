import * as THREE from 'three';
import {bindProjectInfo} from './project-info.js';

export function bindSceneUI({renderer,cameraRig,refCamera,model,sound,cinematic,render}){
  const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
  const presets=[0,1,2,3,4,5,6,7];
  const ids=['fly','fly-hint','camera-status','camera-status-text','camera-open-tab','controls-dock','interface','view-label','presets-menu','presets-panel','info',...presets.map(preset=>`preset-${preset}`)];
  const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  const information=bindProjectInfo(),toggleInformation=ui.info.onclick;
  let menu=null;
  function setMenu(value){
    menu=value;
    ui['presets-panel'].hidden=menu!=='presets';ui['presets-menu'].setAttribute('aria-expanded',String(menu==='presets'));
  }
  setMenu(null);
  ui.info.onclick=()=>{if(fly.active||fly.pending)return;setMenu(null);toggleInformation();};
  ui['presets-menu'].onclick=()=>{if(!fly.active&&!fly.pending)setMenu(menu==='presets'?null:'presets');};
  document.addEventListener('pointerdown',e=>{if(!ui['controls-dock'].contains?.(e.target))setMenu(null);});
  for(const preset of presets)ui[`preset-${preset}`].onclick=()=>{
    if(fly.active||fly.pending)return;
    cinematic?.setPreset(preset);
    for(const selected of presets)ui[`preset-${selected}`].setAttribute('aria-pressed',String(selected===preset));
    setMenu(null);render();
  };
  function setViewLabel(text){if(ui['view-label'].textContent!==text)ui['view-label'].textContent=text;}
  function goTo(position,target,instant=false){setMenu(null);cameraRig.goTo(position,target,instant);controls.enabled=true;}
  function reset(instant=false){fly.stop();camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);goTo(initialPosition,originalTarget,instant);setViewLabel('Reference view');}
  function focus(){fly.stop();camera.up.set(0,1,0);goTo(new THREE.Vector3(-.15,.23,.78),model.focus);setViewLabel('Tape recorder');}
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
  const flyButton=ui.fly,flyHint=ui['fly-hint'],cameraStatus=ui['camera-status'],dock=ui['controls-dock'];
  flyButton.onclick=()=>{setMenu(null);information.close();fly.start();};
  let wasFlying=false;
  fly.addEventListener('change',()=>{
    ui.interface.classList.toggle('fly-mode',fly.active);document.body?.classList.toggle('fly-mode',fly.active);dock.inert=fly.active;
    flyHint.hidden=!fly.active;flyButton.setAttribute('aria-pressed',String(fly.active));
    flyHint.textContent='WASD — Move · Mouse — Look · Shift — Faster · Esc — Exit';
    ui['camera-status-text'].textContent=fly.pending?'Capturing mouse…':fly.error;cameraStatus.hidden=!fly.pending&&!fly.error;
    ui['camera-open-tab'].hidden=!fly.error||fly.errorReason==='unsupported';controls.enabled=!fly.active&&!fly.pending;
    if(fly.active){down=null;setMenu(null);setViewLabel('WASD + mouse');}else if(wasFlying)setViewLabel('Free camera');
    wasFlying=fly.active;
  });
  controls.addEventListener('start',()=>{cameraRig.cancel();setMenu(null);});
  controls.addEventListener('change',()=>{if(!cameraRig.transitioning)setViewLabel('Free camera');});
  window.addEventListener('keydown',e=>{
    if(fly.active||fly.pending)return;
    if(e.code==='Escape'){setMenu(null);information.close();return;}
    if(e.target.matches('input,button,textarea,select')||e.target.isContentEditable)return;
    if(e.code==='KeyR'){reset();e.preventDefault();}if(e.code==='KeyF'){focus();e.preventDefault();}
  });
  return {reset,focus,syncTransport,getState:()=>({comparing:false,photoEnabled:true,wireframe:false,infoVisible:information.visible,menu,visualPreset:cinematic?.preset??0,cameraMode:fly.active?'fly':'orbit',mouseInput:fly.inputMode})};
}
