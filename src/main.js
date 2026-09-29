import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildScene } from './objects.js';
import config from './calibration.json';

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
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;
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
controls.maxPolarAngle=Math.PI*.72;controls.minPolarAngle=.08;controls.zoomSpeed=.8;controls.rotateSpeed=.7;
controls.screenSpacePanning=true;
const initialPosition=refCamera.position.clone();
const originalForward=new THREE.Vector3(0,0,-1).applyQuaternion(refCamera.quaternion);
const originalTarget=initialPosition.clone().addScaledVector(originalForward,2.1);
// Matching the reference camera's roll is necessary for pixel-aligned reset.
camera.up.set(0,1,0).applyQuaternion(refCamera.quaternion);
controls.target.copy(originalTarget);
controls.update();

const loader=new THREE.TextureLoader();
async function tex(name){const t=await loader.loadAsync(assets[name]);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
const textures=Object.fromEntries(await Promise.all(['reference','wall','posters','desk','wood','grille','foliage','foliageResidual','cd1','cd2'].map(async name=>[name,await tex(name)])));
textures.grille.colorSpace=THREE.NoColorSpace;
const model=buildScene({scene,refCamera,textures,config});
const compare=document.getElementById('comparison');compare.src=assets.reference;
let comparing=false,locked=false,animation=null,photoEnabled=true,wireframe=false;

function goTo(position,target,instant=false){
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
  goTo(new THREE.Vector3(.38,.26,1.55),model.focus);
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
  controls.enabled=!comparing;controls.update();if(!locked)renderer.render(scene,camera);
  requestAnimationFrame(tick);
}
reset(true);tick();
status.hidden=true;document.getElementById('interface').hidden=false;
window.SCENE_READY=true;
window.sceneDiagnostics=()=>({meshes:model.all.length,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,camera:camera.position.toArray(),referenceCamera:config.position,photoSurfaces:model.projected.length,errors:[],photoEnabled,wireframe});
window.resetScene=()=>reset(true);
window.focusScene=focus;
window.inspectAngle=(angle)=>{
  animation=null;camera.up.set(0,1,0);controls.target.copy(model.focus);
  camera.position.set(Math.sin(angle)*1.7,.38,Math.cos(angle)*1.7);controls.update();renderer.render(scene,camera);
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
  exportRoot.userData={title:'Sharp QT88 photo reconstruction',units:'metres',reference:'Single user supplied photograph',limitations:'Observed surfaces photo textured. Unseen back and hidden regions approximate.'};
  const data=await new GLTFExporter().parseAsync(exportRoot,{binary:true,onlyVisible:true,maxTextureSize:2048});
  for(const [m,mat]of old){m.material.dispose();m.material=mat;}
  model.setPhoto(photoEnabled);model.setWireframe(wireframe);
  let str='';const bytes=new Uint8Array(data);for(let i=0;i<bytes.length;i+=32768)str+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(str);
};
}
start().catch(error=>{console.error(error);const status=document.getElementById('loading');status.hidden=false;status.innerHTML='<p>Не удалось загрузить 3D-сцену.</p><p>'+String(error.message).replaceAll('<','&lt;')+'</p>';});
