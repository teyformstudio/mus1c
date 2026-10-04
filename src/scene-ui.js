import {createCameraFrames} from './camera-frames.js';
import * as THREE from 'three';
import {bindProjectInfo} from './project-info.js';
import {createVideoExporter,VIDEO_FORMATS} from './video-export.js';
import {CAMERA_TOUR_PACE} from './camera-route.js';
import {styleCameraRoute} from './camera-style-motion.js';
import {PRESET_IDS} from './art-presets.js';
import {createSupportPrompt} from './support-prompt.js';

export function bindSceneUI({renderer,cameraRig,refCamera,model,sound,cinematic,render,viewerLoop,exportFactory=createVideoExporter,supportPrompt=false}){
  const {camera,controls,fly,initialPosition,originalTarget}=cameraRig;
  const presets=PRESET_IDS;
  const ids=['scene-menu','menu-backdrop','menu-panel','menu-title','menu-back','menu-home','presets-menu','presets-page','info-page','audio-menu','audio-page','audio-choose','audio-file','audio-name','audio-details','audio-error','frames-menu','frames-page','frame-status','motion-menu','tour-page','tour-summary','tour-play','tour-error','export-menu','export-page','export-details','export-start','export-status','export-progress','export-cancel','export-download',...Object.keys(VIDEO_FORMATS).map(value=>`export-${value}`),...[30,60,90,'full'].map(value=>`export-${value}`),'interaction-cursor','resume','camera-reticle','camera-status','camera-status-text','camera-open-tab','interface','info',...presets.map(preset=>`preset-${preset}`),...[0,1,2,3].flatMap(slot=>['save','recall','clear','state'].map(action=>`frame-${slot}-${action}`))];
  const ui=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  for(const id of ['support-page','support-follow','support-continue','controls-hint'])ui[id]=document.getElementById(id);
  const support=supportPrompt?createSupportPrompt():null;
  const information=bindProjectInfo(),frames=createCameraFrames(cameraRig);
  let preparedRoute=null,returnPage='tour',menuOpen=false,page='home',unlockTime=-Infinity,durationChoice=30,formatChoice='landscape',loopAudio=false,startingLoop=false;
  const exporter=viewerLoop?exportFactory({renderer,cameraRig,loop:viewerLoop,sound,model,onState:state=>{
    if(state.phase!=='idle')ui['export-status'].textContent=({preparing:state.progress>0?`Preparing audio · ${Math.round(state.progress*100)}%`:'Preparing video…',encoding:`Exporting · ${Math.round(state.progress*100)}%`,finalizing:'Finishing MP4…',complete:state.saved?'Video saved.':'Video ready.',canceled:'Export canceled.',error:state.error})[state.phase];
    ui['export-progress'].hidden=!state.active||state.phase==='preparing';ui['export-progress'].value=state.progress??1;
    ui['export-cancel'].hidden=!state.active;ui['export-start'].hidden=state.active;ui['menu-back'].disabled=state.active;ui.resume.disabled=state.active;
    for(const value of [30,60,90,'full'])ui[`export-${value}`].disabled=state.active;
    for(const value of Object.keys(VIDEO_FORMATS))ui[`export-${value}`].disabled=state.active;
    if(state.phase==='complete'&&state.url){ui['export-download'].href=state.url;ui['export-download'].download=state.filename;ui['export-download'].hidden=false;ui['export-download'].click?.();}
  }}):null;
  const canExport=()=>!!sound.trackInfo&&!sound.trackInfo.analysing&&frames.export().length===4;
  function syncInterface(){
    ui.interface.classList.toggle('fly-mode',fly.active);document.body?.classList.toggle('fly-mode',fly.active);
    ui['scene-menu'].hidden=!menuOpen;ui['menu-panel'].inert=fly.active||fly.pending;
    ui['support-page'].hidden=page!=='support';ui['controls-hint'].hidden=menuOpen;
    ui['menu-home'].hidden=page!=='home';ui['presets-page'].hidden=page!=='presets';ui['info-page'].hidden=page!=='info';ui['audio-page'].hidden=page!=='audio';ui['frames-page'].hidden=page!=='frames';ui['tour-page'].hidden=page!=='tour';ui['export-page'].hidden=page!=='export';
    ui['export-menu'].disabled=!canExport();ui['export-menu'].title=canExport()?'':'Save four frames and load audio';
    ui['menu-title'].textContent=page==='home'?'mus1c':({support:'Support mus1c',presets:'Presets',info:'Information',audio:'Load audio',frames:'Frames',tour:'Camera motion',export:'Export video'})[page];
    ui['menu-back'].hidden=page==='home'||page==='support';ui['presets-menu'].setAttribute('aria-expanded',String(menuOpen&&page==='presets'));
    ui['camera-reticle'].hidden=!fly.active||fly.interacting;ui['interaction-cursor'].hidden=!fly.active||!fly.interacting;
    ui['camera-status-text'].textContent=fly.errorReason==='sandbox'?'Mouse capture is blocked in this view.':fly.errorReason==='unsupported'?'Mouse capture is unavailable in this browser.':fly.errorReason==='timeout'?'Mouse capture timed out. Click to retry.':'Mouse capture was denied. Click to retry.';
    ui['camera-status'].hidden=!fly.error||fly.active||fly.pending||menuOpen;
    ui['camera-open-tab'].hidden=!fly.error||fly.errorReason==='unsupported';
    // A scene gesture belongs to flight, never to the legacy orbit controller.
    controls.enabled=false;
  }
  function setPage(next){
    page=next;information.close();if(next==='info')information.open();syncInterface();
    if(!menuOpen)return;
    if(next==='support')ui['support-follow'].focus?.({preventScroll:true});
    else if(next==='presets')ui[`preset-${cinematic?.preset??0}`].focus?.({preventScroll:true});
    else if(next==='audio')ui['audio-choose'].focus?.({preventScroll:true});
    else if(next==='frames')ui['frame-0-save'].focus?.({preventScroll:true});
    else if(next==='tour')ui['tour-play'].focus?.({preventScroll:true});
    else if(next==='export')ui['export-start'].focus?.({preventScroll:true});
    else if(next==='info')ui['menu-back'].focus?.({preventScroll:true});
    else ui['presets-menu'].focus?.({preventScroll:true});
  }
  function setMenu(open){
    menuOpen=open;setPage(open&&support?.pending?'support':'home');cameraRig.cancel();syncInterface();
    if(open&&page!=='support')ui.resume.focus?.({preventScroll:true});
  }
  function dismissSupport(){support?.dismiss();setPage('home');}
  ui['support-continue'].onclick=dismissSupport;
  ui['support-follow'].onclick=dismissSupport;
  function capture(){
    if(exporter?.active)return;
    if(menuOpen&&page==='support')support?.dismiss();
    // Native capture stays in the original click stack; no menu or awaited work.
    setMenu(false);fly.start();
  }
  ui.resume.onclick=capture;ui['menu-backdrop'].onclick=capture;
  renderer.domElement.addEventListener('click',event=>{
    if(event.button===0&&!cameraRig.tour?.playing&&!fly.active&&!fly.pending&&!menuOpen){event.stopPropagation();capture();}
  },true);
  ui['presets-menu'].onclick=()=>{if(menuOpen&&!fly.active&&!fly.pending)setPage('presets');};
  ui['audio-menu'].onclick=()=>{if(menuOpen)setPage('audio');};
  ui['frames-menu'].onclick=()=>{if(menuOpen){syncFrames();setPage('frames');}};
  ui.info.onclick=()=>{if(menuOpen&&!fly.active&&!fly.pending)setPage('info');};
  ui['menu-back'].onclick=()=>{if(menuOpen&&!exporter?.active)setPage('home');};
  for(const preset of presets)ui[`preset-${preset}`].onclick=()=>{
    if(!menuOpen||page!=='presets'||fly.active||fly.pending)return;
    cinematic?.setPreset(preset);preparedRoute=null;
    for(const selected of presets)ui[`preset-${selected}`].setAttribute('aria-pressed',String(selected===preset));
    render();
  };
  function reset(instant=false){
    fly.stop();setMenu(false);camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
    cameraRig.goTo(initialPosition,originalTarget,instant);
  }
  function focus(){fly.stop();setMenu(false);camera.up.set(0,1,0);cameraRig.goTo(new THREE.Vector3(-.15,.23,.78),model.focus);}
  function syncTransport(action,deck=model.state.deck){
    if(sound.syncTransport)sound.syncTransport(model.state,action,deck);else sound.sync?.(model.state.audioPlaying,model.state.volume,model.state.balance);
    if(sound.currentTrack)model.setNowPlaying(sound.currentTrack);
  }
  function actuate(action,deck=model.state.deck){
    const wasOpen=model.state.lids[deck];model.transport(action,deck);
    syncTransport(action,deck);
    void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
  }
  // Locked input uses a centre ray so the recorder stays operable with a hidden cursor.
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(0,0);
  fly.addEventListener('cursor',event=>{const rect=renderer.domElement.getBoundingClientRect();ui['interaction-cursor'].style.transform=`translate(${rect.left+event.x}px,${rect.top+event.y}px)`;});
  fly.addEventListener('interact',async event=>{
    if(!fly.active||menuOpen)return;
    if(event.cursor){pointer.set(event.cursor.x/renderer.domElement.clientWidth*2-1,1-event.cursor.y/renderer.domElement.clientHeight*2);}else pointer.set(0,0);
    raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(model.interactive,false)[0];if(!hit)return;
    const action=hit.object.userData.action;actuate(action,hit.object.userData.deck??model.state.deck);
    if(action==='play'&&!sound.started)await sound.start();
  });
  function syncFrames(){
    for(let slot=0;slot<4;slot++){
      const saved=!!frames.get(slot);ui[`frame-${slot}-state`].textContent=saved?'Saved':'Empty';
      ui[`frame-${slot}-recall`].disabled=!saved;ui[`frame-${slot}-clear`].disabled=!saved;
    }
    ui['export-menu'].disabled=!canExport();
  }
  for(let slot=0;slot<4;slot++){
    ui[`frame-${slot}-save`].onclick=()=>{if(!menuOpen||page!=='frames')return;const {persistent}=frames.save(slot);preparedRoute=null;syncFrames();ui['frame-status'].textContent=persistent?`Frame ${slot+1} saved.`:`Frame ${slot+1} saved for this session.`;};
    ui[`frame-${slot}-recall`].onclick=()=>{if(!menuOpen||page!=='frames')return;if(frames.recall(slot)){controls.enabled=false;render();ui['frame-status'].textContent=`Frame ${slot+1} restored.`;}};
    ui[`frame-${slot}-clear`].onclick=()=>{if(!menuOpen||page!=='frames')return;frames.clear(slot);preparedRoute=null;syncFrames();ui['frame-status'].textContent=`Frame ${slot+1} cleared.`;};
  }
  function prepareRoute(){
    const settings={mode:'auto',loop:true,speed:.08,pace:CAMERA_TOUR_PACE,target:model.focus?.toArray()??[0,.1,0]};
    try{
      preparedRoute=styleCameraRoute(cameraRig.createRoute(frames.export(),settings),cinematic?.preset??0);
      const details=preparedRoute.audit(),moves=[...new Set(details.segments.map(segment=>segment.kind))].join(' · ');
      ui['tour-summary'].textContent=`${moves} · ${details.duration.toFixed(1)} s loop${details.speedMultiplier?` · ${details.motionStyle} · ${details.speedMultiplier}×`:""}`;
      ui['tour-error'].hidden=true;ui['tour-play'].disabled=false;
    }catch(error){preparedRoute=null;ui['tour-summary'].textContent='';ui['tour-error'].textContent=error.message;ui['tour-error'].hidden=false;ui['tour-play'].disabled=true;}
  }
  ui['motion-menu'].onclick=()=>{if(!menuOpen||page!=='home')return;prepareRoute();setPage('tour');};
  function stopLoopAudio(){if(!loopAudio)return;loopAudio=false;sound.stopLoop?.();model.transport?.('stop',sound.activeDeck??model.state.deck??1);}
  ui['tour-play'].onclick=async()=>{
    if(!menuOpen||page!=='tour'||!preparedRoute||startingLoop)return;
    const route=preparedRoute;returnPage='tour';startingLoop=true;ui['tour-play'].disabled=true;
    try{
      if(sound.trackInfo&&sound.startLoop){const started=await sound.startLoop();if(!started)return;if(!menuOpen||page!=='tour'){sound.stopLoop();return;}loopAudio=true;model.transport('play',sound.activeDeck??model.state.deck??1);model.setNowPlaying?.(sound.currentTrack);}
      setMenu(false);cameraRig.playRoute(route);render();
    }catch(error){ui['tour-error'].hidden=false;ui['tour-error'].textContent=error.message;}
    finally{startingLoop=false;ui['tour-play'].disabled=!preparedRoute;}
  };
  function previewFormat(){
    const {width,height,aspect}=VIDEO_FORMATS[formatChoice];
    ui['export-details'].textContent=`MP4 · ${width} × ${height} · 30 fps · ${ui[`preset-${cinematic?.preset??0}`].textContent?.trim()||'Selected style'}`;
    for(const value of Object.keys(VIDEO_FORMATS))ui[`export-${value}`].setAttribute('aria-pressed',String(value===formatChoice));
    if(viewerLoop?.setPreviewAspect)viewerLoop.setPreviewAspect(aspect);
    else{camera.aspect=aspect;camera.updateProjectionMatrix();render();}
  }
  ui['export-menu'].onclick=()=>{if(!menuOpen||!canExport()||exporter?.active)return;setPage('export');previewFormat();};
  for(const format of Object.keys(VIDEO_FORMATS))ui[`export-${format}`].onclick=()=>{if(!menuOpen||page!=='export'||exporter?.active)return;formatChoice=format;previewFormat();};
  for(const value of [30,60,90,'full'])ui[`export-${value}`].onclick=()=>{if(!menuOpen||page!=='export'||exporter?.active)return;durationChoice=value;for(const candidate of [30,60,90,'full'])ui[`export-${candidate}`].setAttribute('aria-pressed',String(value===candidate));};
  ui['export-start'].onclick=async()=>{
    if(!menuOpen||page!=='export'||!canExport()||exporter?.active)return;
    ui['export-download'].hidden=true;
    try{prepareRoute();if(!preparedRoute)throw new Error(ui['tour-error'].textContent);await exporter.start({route:preparedRoute,choice:durationChoice,preset:cinematic?.preset??0,frameCount:frames.export().length,format:formatChoice});render();}
    catch(error){ui['export-status'].textContent=error.message;}
  };
  ui['export-cancel'].onclick=()=>exporter?.cancel();
  cameraRig.addEventListener?.('tourchange',syncInterface);
  cameraRig.addEventListener?.('tourfinished',()=>{setMenu(true);syncFrames();setPage(returnPage);});
  function syncAudio(){
    const track=sound.trackInfo;ui['audio-name'].textContent=track?.name??'No audio selected';
    cinematic?.setTrack?.(track?sound.currentTrack:null);
    ui['audio-details'].textContent=track?(track.analysing?'Analysing rhythm…':`${Math.floor(track.duration/60)}:${String(Math.floor(track.duration%60)).padStart(2,'0')}${track.bpm?` · ${track.bpm.toFixed(2)} BPM`:''} · Local file`):'WAV or MP3 · Stays on your device';
    ui['audio-error'].textContent=track?.error??'';ui['audio-error'].hidden=!track?.error;
    ui['export-menu'].disabled=!canExport();
  }
  sound.onTrackChange=syncAudio;sound.onTrackEnd=deck=>{model.transport('stop',deck);syncTransport('stop',deck);};
  ui['audio-choose'].onclick=()=>{if(menuOpen&&page==='audio')ui['audio-file'].click();};
  let audioRequest=0;
  ui['audio-file'].onchange=async()=>{
    const file=ui['audio-file'].files?.[0];ui['audio-file'].value='';if(!file)return;
    const request=++audioRequest;ui['audio-details'].textContent='Reading audio…';ui['audio-error'].hidden=true;
    try{
      const loaded=await sound.load(file);if(request!==audioRequest||!loaded)return;
      model.transport('stop',0);model.transport('stop',1);syncTransport('stop',1);syncAudio();
    }catch(error){if(request!==audioRequest)return;syncAudio();ui['audio-error'].textContent=error.message;ui['audio-error'].hidden=false;}
  };
  syncFrames();syncAudio();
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
      if(menuOpen&&page==='support'){dismissSupport();return;}
      if(exporter?.active){exporter.cancel();return;}
      if(cameraRig.tour?.playing){cameraRig.cancel();stopLoopAudio();setMenu(true);setPage(returnPage);return;}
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
  return {reset,focus,syncTransport,getCapturePlan:()=>({version:1,video:{format:formatChoice,...VIDEO_FORMATS[formatChoice]},style:{preset:cinematic?.preset??0,...cinematic?.audit()},camera:cameraRig.snapshot(),frames:frames.export(),motion:preparedRoute?.audit()??null,audio:sound.trackInfo,renderSource:'postprocessed-canvas'}),getState:()=>({comparing:false,photoEnabled:true,wireframe:false,infoVisible:menuOpen&&information.visible,menu:menuOpen?'scene':null,menuPage:menuOpen?page:null,visualPreset:cinematic?.preset??0,videoFormat:formatChoice,cameraMode:cameraRig.tour?.playing?'tour':fly.active?(fly.interacting?'interact':'fly'):menuOpen?'menu':'ready',mouseInput:fly.inputMode})};
}
