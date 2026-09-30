import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {prepareCassette} from './cassette.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildScene } from './objects.js';
import config from './calibration.json';
import {makeEnvironment} from './materials.js';
import {SoundDeck} from './audio.js';

async function start(){
const assets=window.SCENE_ASSETS;
const viewport=document.getElementById('viewport');
const status=document.getElementById('loading');
let renderer;
try{
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
}catch(error){
  status.innerHTML='<p>Для сцены нужен браузер с поддержкой WebGL.</p><p>Откройте этот файл в Chrome, Edge, Firefox или Safari.</p>';
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.transmissionResolutionScale=.65;
renderer.setClearColor(0x090709);
viewport.appendChild(renderer.domElement);
renderer.domElement.setAttribute('aria-label','Объёмная сцена с магнитофоном Sharp QT88. Перетаскивайте для вращения камеры.');
renderer.domElement.setAttribute('role','img');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x090709);
const refCamera=new THREE.PerspectiveCamera(config.fov,config.width/config.height,.005,12);
refCamera.name='Исходный ракурс — supplied photograph';
refCamera.position.fromArray(config.position);refCamera.quaternion.fromArray(config.quaternion);
refCamera.updateMatrixWorld(true);refCamera.updateProjectionMatrix();
const camera=refCamera.clone();camera.name='Interactive inspection camera';
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.dampingFactor=.1;controls.minDistance=.11;controls.maxDistance=3.8;
controls.maxPolarAngle=Math.PI*.56;controls.minPolarAngle=.08;controls.zoomSpeed=.8;controls.rotateSpeed=.7;
controls.screenSpacePanning=true;
const initialPosition=refCamera.position.clone();
const originalForward=new THREE.Vector3(0,0,-1).applyQuaternion(refCamera.quaternion);
const originalTarget=initialPosition.clone().addScaledVector(originalForward,config.position[2]);
// Matching the reference camera's roll is necessary for pixel-aligned reset.
camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
controls.target.copy(originalTarget);
controls.update();

makeEnvironment(renderer,scene);
const posterTexture=await new THREE.TextureLoader().loadAsync(assets.posters);posterTexture.colorSpace=THREE.SRGBColorSpace;posterTexture.anisotropy=8;
const clubPosterTextures=await Promise.all(assets.clubPosters.map(async url=>{const texture=await new THREE.TextureLoader().loadAsync(url);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;return texture;}));
const cassetteGLTF=await new GLTFLoader().loadAsync(assets.cassette);
const cassetteAsset=prepareCassette(cassetteGLTF.scene);
const model=buildScene({scene,refCamera,config,posterTexture,cassetteAsset,clubPosterTextures});
const sound=new SoundDeck();
let startTime=performance.now(),fixedTime=null,lavaPaused=false,lavaPauseTime=0,lavaOffset=0;
const compare=document.getElementById('comparison');compare.src=assets.reference;
let comparing=false,locked=false,animation=null,photoEnabled=true,wireframe=false;

function goTo(position,target,instant=false){
  camera.fov=config.fov;camera.updateProjectionMatrix();
  comparing=false;compare.hidden=true;document.getElementById('compare').setAttribute('aria-pressed','false');
  if(instant){camera.position.copy(position);controls.target.copy(target);controls.update();return;}
  animation={from:camera.position.clone(),to:position.clone(),fromTarget:controls.target.clone(),toTarget:target.clone(),start:performance.now()};
}
function reset(instant=false){
  camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
  goTo(initialPosition,originalTarget,instant);
  document.getElementById('view-label').textContent='Исходный ракурс';
}
function focus(){
  camera.up.set(0,1,0);
  goTo(new THREE.Vector3(-.15,.23,.78),model.focus);
  document.getElementById('view-label').textContent='Магнитофон';
}
document.getElementById('reset').onclick=()=>reset();
document.getElementById('focus').onclick=focus;
document.getElementById('compare').onclick=()=>{
  comparing=!comparing;
  if(comparing){reset(true);comparing=true;compare.hidden=false;}
  else compare.hidden=true;
  controls.enabled=!comparing;
  document.getElementById('compare').setAttribute('aria-pressed',String(comparing));
};
document.getElementById('photo-texture').onchange=e=>{photoEnabled=e.target.checked;model.setPhoto(photoEnabled);};
document.getElementById('wireframe').onchange=e=>{wireframe=e.target.checked;model.setWireframe(wireframe);};
function syncTransport(){
  sound.sync(model.state.playing&&model.state.mode==='play',model.state.volume,model.state.balance);
  const b=document.getElementById('sound');b.textContent=sound.started?(model.state.playing?'Ⅱ Пауза':'▶ Пуск'):'▶ Звук';
  b.setAttribute('aria-pressed',String(sound.started&&model.state.playing));document.getElementById('volume').value=model.state.volume;
}
function actuate(action,deck=model.state.deck){
  const wasOpen=model.state.lids[deck];model.transport(action,deck);
  void sound.mechanical(action,{deck,opening:!wasOpen&&model.state.lids[deck],closing:wasOpen&&!model.state.lids[deck]});
}
document.getElementById('sound').onclick=async()=>{if(sound.started&&model.state.playing)actuate('pause');else{actuate('play');await sound.start();}syncTransport();};
document.getElementById('volume').oninput=e=>{model.state.volume=Number(e.target.value);syncTransport();};
document.getElementById('motion').onchange=e=>{const t=fixedTime??(performance.now()-startTime)/1000;lavaPaused=!e.target.checked;if(lavaPaused)lavaPauseTime=t-lavaOffset;else lavaOffset=t-lavaPauseTime;};
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};});
renderer.domElement.addEventListener('pointerup',async e=>{
  if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5||comparing)return;down=null;
  const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(model.interactive,false)[0];if(!hit)return;
  const action=hit.object.userData.action;actuate(action,hit.object.userData.deck??model.state.deck);
  if(action==='play'&&!sound.started)await sound.start();syncTransport();
});
const inspectionViews={
  'view-table':{position:[1.635,1.4,1.8],target:[.485,-.03,0],fov:55,label:'Стол сверху'},
  'view-corner':{position:[.40,.60,.85],target:[-.25,.18,-.26],fov:50,label:'Угол за лавовой'},
  'view-cassettes':{position:[-.035,.22,.50],target:[-.014,.027,.152],fov:35,label:'Кассеты'},
  'view-collection':{position:[1.18,.60,.70],target:[1.15,.41,-.34],fov:50,label:'Коллекция кассет'},
};
for(const [id,view]of Object.entries(inspectionViews))document.getElementById(id).onclick=()=>{
  comparing=false;compare.hidden=true;controls.enabled=true;document.getElementById('compare').setAttribute('aria-pressed','false');
  window.setInspectionCamera(view.position,view.target,view.fov);document.getElementById('view-label').textContent=view.label;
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
controls.addEventListener('start',()=>{animation=null;document.getElementById('hint').classList.add('dismissed');});
controls.addEventListener('change',()=>{if(!animation)document.getElementById('view-label').textContent='Свободная камера';});
window.addEventListener('keydown',e=>{
  if(e.target.matches('input,button'))return;
  if(e.code==='KeyR'){reset();e.preventDefault();}
  if(e.code==='KeyF'){focus();e.preventDefault();}
  if(e.code==='Escape'){document.getElementById('settings').hidden=true;if(comparing)document.getElementById('compare').click();}
});
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();locked=true;status.hidden=false;status.innerHTML='<p>Восстанавливаем 3D-сцену…</p>';});
renderer.domElement.addEventListener('webglcontextrestored',()=>{locked=false;status.hidden=true;});
function resize(){
  const availableW=window.innerWidth,availableH=window.innerHeight;
  const aspect=config.width/config.height;
  let width=availableW,height=width/aspect;
  if(height>availableH){height=availableH;width=height*aspect;}
  viewport.style.width=width+'px';viewport.style.height=height+'px';
  renderer.setSize(Math.round(width),Math.round(height));
  camera.aspect=aspect;camera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);resize();
function tick(){
  if(animation){
    const t=Math.min(1,(performance.now()-animation.start)/650),smooth=t*t*(3-2*t);
    camera.position.lerpVectors(animation.from,animation.to,smooth);controls.target.lerpVectors(animation.fromTarget,animation.toTarget,smooth);
    if(t===1)animation=null;
  }
  controls.enabled=!comparing;controls.update();
  const simTime=fixedTime??(performance.now()-startTime)/1000;
  model.state.audioLevel=sound.level();model.update(simTime,lavaPaused?lavaPauseTime:simTime-lavaOffset);model.setCamera(camera.position);
  if(!locked)renderer.render(scene,camera);
  requestAnimationFrame(tick);
}
reset(true);tick();
status.hidden=true;document.getElementById('interface').hidden=false;
window.SCENE_READY=true;
window.reelLocations=()=>{const locations=[];model.hero.traverse(m=>{if(m.name==='Rotating cassette reel'){const q=m.getWorldPosition(new THREE.Vector3()).project(camera),r=renderer.domElement.getBoundingClientRect();locations.push({x:r.left+(q.x+1)*r.width/2,y:r.top+(1-q.y)*r.height/2});}});return locations;};
window.sceneDiagnostics=()=>({meshes:model.all.length,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,camera:camera.position.toArray(),referenceCamera:config.position,photoSurfaces:model.projected.length,errors:[],photoEnabled,wireframe,...model.audit(),transport:{...model.state},audioStarted:sound.started});
window.resetScene=()=>reset(true);
window.focusScene=focus;
window.transportScene=(action,deck)=>{const s=model.transport(action,deck);syncTransport();return s;};
window.setSimulationTime=t=>{fixedTime=t;model.update(t);renderer.render(scene,camera);};
window.setInspectionCamera=(position,target,fov=config.fov)=>{animation=null;camera.up.set(0,1,0);camera.fov=fov;camera.updateProjectionMatrix();camera.position.fromArray(position);controls.target.fromArray(target);controls.update();model.setCamera(camera.position);renderer.render(scene,camera);};
window.controlLocations=()=>model.interactive.map(m=>{const p=m.getWorldPosition(new THREE.Vector3()).project(camera),r=renderer.domElement.getBoundingClientRect();return {action:m.userData.action,deck:m.userData.deck,x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};});
window.inspectAngle=(angle)=>{
  animation=null;camera.up.set(0,1,0);controls.target.copy(model.focus);
  camera.position.set(Math.sin(angle)*.94,.30,Math.cos(angle)*.94);controls.update();renderer.render(scene,camera);
};
window.exportScene=async heroOnly=>{
  model.setWireframe(false);model.setPhoto(true);
  const old=[];
  for(const m of model.projected){
    old.push([m,m.material]);
    // UVs are baked densely for interoperable glTF; the live viewer uses exact per-pixel projection.
    const mat=m.material.clone();mat.onBeforeCompile=()=>{};mat.customProgramCacheKey=()=>'';delete mat.userData.fallback;m.material=mat;
  }
  const source=heroOnly?model.hero:model.assembly;
  const exportRoot=new THREE.Scene();
  exportRoot.add(source.clone(true));exportRoot.add(refCamera.clone());
  exportRoot.userData={title:'Sharp QT88 procedural reconstruction',units:'metres',reference:'Composition inspired by the supplied photograph',materials:'Procedural cassette shells, exposed tape and animated reels; original generated graphics'};
  const data=await new GLTFExporter().parseAsync(exportRoot,{binary:true,onlyVisible:true,maxTextureSize:2048});
  for(const [m,mat]of old){m.material.dispose();m.material=mat;}
  model.setPhoto(photoEnabled);model.setWireframe(wireframe);
  let str='';const bytes=new Uint8Array(data);for(let i=0;i<bytes.length;i+=32768)str+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(str);
};
}
start().catch(error=>{console.error(error);const status=document.getElementById('loading');status.hidden=false;status.innerHTML='<p>Не удалось загрузить 3D-сцену.</p><p>'+String(error.message).replaceAll('<','&lt;')+'</p>';});
