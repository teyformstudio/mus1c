import * as THREE from 'three';
import {bindProjectInfo} from './project-info.js';

export function bindSceneUI({renderer,cameraRig,refCamera,model,sound,cinematic,render}){
  const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
  const presets=[0,1,2,3,4,5,6,7];
  const ids=['scene-menu','menu-backdrop','menu-panel','menu-title','menu-back','menu-home','presets-menu','presets-page','info-page','resume','camera-reticle','camera-status','camera-status-text','camera-open-tab','interface','info',...presets.map(preset=>`preset-${preset}`)];
  const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  const information=bindProjectInfo();
  let menuOpen=false,page='home',unlockTime=-Infinity;
  function syncInterface(){
    ui.interface.classList.toggle('fly-mode',fly.active);document.body?.classList.toggle('fly-mode',fly.active);
    ui['scene-menu'].hidden=!menuOpen;ui['menu-panel'].inert=fly.active||fly.pending;
    ui['menu-home'].hidden=page!=='home';ui['presets-page'].hidden=page!=='presets';ui['info-page'].hidden=page!=='info';
    ui['menu-title'].textContent=page==='home'?'Menu':page==='presets'?'Presets':'Information';
    ui['menu-back'].hidden=page==='home';ui['presets-menu'].setAttribute('aria-expanded',String(menuOpen&&page==='presets'));
    ui['camera-reticle'].hidden=!fly.active;
    ui['camera-status-text'].textContent=fly.errorReason==='sandbox'?'Mouse capture is blocked in this view.':fly.errorReason==='unsupported'?'Mouse capture is unavailable in this browser.':fly.errorReason==='timeout'?'Mouse capture timed out. Click to retry.':'Mouse capture was denied. Click to retry.';
    ui['camera-status'].hidden=!fly.error||fly.active||fly.pending||menuOpen;
    ui['camera-open-tab'].hidden=!fly.error||fly.errorReason==='unsupported';
    // A scene gesture belongs to flight, never to the legacy orbit controller.
    controls.enabled=false;
  }
  function setPage(next){
    page=next;information.close();if(next==='info')information.open();syncInterface();
    if(!menuOpen)return;
    if(next==='presets')ui[`preset-${cinematic?.preset??0}`].focus?.({preventScroll:true});
    else if(next==='info')ui['menu-back'].focus?.({preventScroll:true});
    else ui['presets-menu'].focus?.({preventScroll:true});
  }
  function setMenu(open){
    menuOpen=open;setPage('home');cameraRig.cancel();syncInterface();
    if(open)ui.resume.focus?.({preventScroll:true});
  }
  function capture(){
    // Native capture stays in the original click stack; no menu or awaited work.
    setMenu(false);fly.start();
  }
  ui.resume.onclick=capture;ui['menu-backdrop'].onclick=capture;
  renderer.domElement.addEventListener('click',event=>{
    if(event.button===0&&!fly.active&&!fly.pending&&!menuOpen){event.stopPropagation();capture();}
  },true);
  ui['presets-menu'].onclick=()=>{if(menuOpen&&!fly.active&&!fly.pending)setPage('presets');};
  ui.info.onclick=()=>{if(menuOpen&&!fly.active&&!fly.pending)setPage('info');};
  ui['menu-back'].onclick=()=>{if(menuOpen)setPage('home');};
  for(const preset of presets)ui[`preset-${preset}`].onclick=()=>{
    if(!menuOpen||page!=='presets'||fly.active||fly.pending)return;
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
  fly.addEventListener('change',event=>{
    if(fly.active){menuOpen=false;page='home';information.close();}
    else if(!fly.pending&&(event.exitReason==='escape'||event.exitReason==='unlock')){
      unlockTime=performance.now();setMenu(true);
    }
    // A denied request leaves the scene visible. Only Esc / native unlock opens a menu.
    syncInterface();
  });
  window.addEventListener('keydown',event=>{
    if(fly.active||fly.pending)return;
    if(event.code==='Escape'){
      event.preventDefault();
      // Native Esc can unlock before delivering its key event; keep that first menu open.
      if(event.repeat||menuOpen&&performance.now()-unlockTime<220)return;
      if(menuOpen&&page!=='home')setPage('home');else setMenu(!menuOpen);return;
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
  return {reset,focus,syncTransport,getState:()=>({comparing:false,photoEnabled:true,wireframe:false,infoVisible:menuOpen&&information.visible,menu:menuOpen?'scene':null,menuPage:menuOpen?page:null,visualPreset:cinematic?.preset??0,cameraMode:fly.active?'fly':menuOpen?'menu':'ready',mouseInput:fly.inputMode})};
}
