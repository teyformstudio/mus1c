import * as THREE from 'three';
import {bindProjectInfo} from './project-info.js';

export function bindSceneUI({renderer,cameraRig,refCamera,model,sound,cinematic,render}){
  const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
  const presets=[0,1,2,3,4,5,6,7];
  const ids=['scene-menu','menu-backdrop','menu-panel','resume','entry-hint','escape-hint','camera-reticle','capture-status','camera-status','camera-status-text','camera-open-tab','interface','info',...presets.map(preset=>`preset-${preset}`)];
  const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  const information=bindProjectInfo(),toggleInformation=ui.info.onclick;
  let menuOpen=false,wasFlying=false,wasPending=false,unlockTime=-Infinity;
  function syncInterface(){
    ui.interface.classList.toggle('fly-mode',fly.active);document.body?.classList.toggle('fly-mode',fly.active);
    ui['scene-menu'].hidden=!menuOpen;ui['menu-panel'].inert=fly.active||fly.pending;
    ui['entry-hint'].hidden=menuOpen||fly.active||fly.pending;
    ui['escape-hint'].hidden=!fly.active;ui['camera-reticle'].hidden=!fly.active;
    ui['camera-status-text'].textContent=fly.pending?'Capturing mouse…':fly.error;
    ui['camera-status'].hidden=!fly.error;ui['capture-status'].hidden=!fly.pending;
    ui['camera-open-tab'].hidden=!fly.error||fly.errorReason==='unsupported';
    controls.enabled=!menuOpen&&!fly.active&&!fly.pending;
  }
  function setMenu(open){
    menuOpen=open;
    if(!open)information.close();
    cameraRig.cancel();syncInterface();
    if(open)ui[`preset-${cinematic?.preset??0}`].focus?.({preventScroll:true});
  }
  function capture(){setMenu(false);fly.start();}
  ui.resume.onclick=capture;ui['menu-backdrop'].onclick=capture;
  renderer.domElement.addEventListener('click',event=>{if(event.button===0&&!fly.active&&!fly.pending&&!menuOpen)capture();});
  ui.info.onclick=()=>{if(!menuOpen||fly.active||fly.pending)return;toggleInformation();};
  for(const preset of presets)ui[`preset-${preset}`].onclick=()=>{
    if(!menuOpen||fly.active||fly.pending)return;
    cinematic?.setPreset(preset);
    for(const selected of presets)ui[`preset-${selected}`].setAttribute('aria-pressed',String(selected===preset));
    render();
  };
  function reset(instant=false){
    fly.stop();setMenu(false);camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
    cameraRig.goTo(initialPosition,originalTarget,instant);
  }
  function focus(){fly.stop();setMenu(false);camera.up.set(0,1,0);cameraRig.goTo(new THREE.Vector3(-.15,.23,.78),model.focus);}
  function syncTransport(){sound.sync?.(model.state.audioPlaying,model.state.volume,model.state.balance);if(sound.currentTrack)model.setNowPlaying(sound.currentTrack);}
  function actuate(action,deck=model.state.deck){
    const wasOpen=model.state.lids[deck];model.transport(action,deck);
    void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
  }
  // Locked input uses a centre ray so the recorder stays operable with a hidden cursor.
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(0,0);
  fly.addEventListener('interact',async()=>{
    if(!fly.active||menuOpen)return;
    raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(model.interactive,false)[0];if(!hit)return;
    const action=hit.object.userData.action;actuate(action,hit.object.userData.deck??model.state.deck);
    if(action==='play'&&!sound.started)await sound.start();syncTransport();
  });
  fly.addEventListener('change',()=>{
    if(fly.active){menuOpen=false;information.close();}
    else if(!fly.pending&&(wasFlying||wasPending||fly.error)){
      unlockTime=performance.now();setMenu(true);
    }
    wasFlying=fly.active;wasPending=fly.pending;syncInterface();
  });
  window.addEventListener('keydown',event=>{
    if(fly.active||fly.pending)return;
    if(event.code==='Escape'){
      event.preventDefault();
      // Native Esc can unlock before delivering its key event; keep that first menu open.
      if(event.repeat||menuOpen&&performance.now()-unlockTime<220)return;
      setMenu(!menuOpen);return;
    }
    if(menuOpen&&event.code==='Tab'){
      const targets=Array.from(ui['menu-panel'].querySelectorAll?.('button,a[href]')??[]).filter(node=>!node.hidden&&!node.disabled&&node.getClientRects().length);
      if(!targets.length)return;
      const first=targets[0],last=targets.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  syncInterface();
  return {reset,focus,syncTransport,getState:()=>({comparing:false,photoEnabled:true,wireframe:false,infoVisible:menuOpen&&information.visible,menu:menuOpen?'scene':null,visualPreset:cinematic?.preset??0,cameraMode:fly.active?'fly':menuOpen?'menu':'ready',mouseInput:fly.inputMode})};
}
