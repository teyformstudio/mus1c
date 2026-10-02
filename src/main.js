import * as THREE from 'three';
import {buildScene} from './objects.js';
import config from './calibration.json';
import {makeEnvironment} from './materials.js';
import {SoundDeck} from './audio.js';
import {createReferenceCamera,createCameraController} from './camera.js';
import {createRenderer,createResolutionController} from './rendering.js';
import {loadSceneTextures} from './assets.js';
import {bindSceneUI} from './scene-ui.js';
import {createViewerLoop} from './viewer-loop.js';
import {installDiagnostics} from './diagnostics.js';
import {createLacquerReflectionPass} from './light-effects.js';
import {captureCassetteReflections} from './deck-glass.js';
import {createCinematicRenderer} from './cinematic.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

async function start(){
  const assets=window.SCENE_ASSETS,viewport=document.getElementById('viewport'),status=document.getElementById('loading');
  const renderer=createRenderer();
  RectAreaLightUniformsLib.init();
  viewport.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','Interactive 3D scene with a Sharp QT88 tape recorder. Drag to orbit; use the Camera button below for WASD and mouse controls.');
  renderer.domElement.tabIndex=-1;
  renderer.domElement.setAttribute('role','img');
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x090709);
  const refCamera=createReferenceCamera(config),cameraRig=createCameraController(refCamera,renderer.domElement,config);
  makeEnvironment(renderer,scene);
  const textures=await loadSceneTextures(assets,renderer.capabilities.getMaxAnisotropy());
  const model=buildScene({scene,refCamera,config,...textures}),sound=new SoundDeck();
  scene.traverse(light=>{if(light.isLight&&light.castShadow){const size=Math.min(4096,renderer.capabilities.maxTextureSize);light.shadow.mapSize.set(size,size);}});
  const reflections=createLacquerReflectionPass({scene,model,renderer});
  const resolution=createResolutionController(renderer,viewport,cameraRig.camera,config.width/config.height);
  const cinematic=createCinematicRenderer({renderer,scene,model,camera:cameraRig.camera,config,onStyleChange:()=>reflections.reset()});
  let ui;
  const loop=createViewerLoop({renderer,scene,model,cameraRig,sound,resolution,reflections,cinematic,status,getViewState:()=>ui.getState()});
  ui=bindSceneUI({renderer,cameraRig,refCamera,config,model,sound,assets,cinematic,setLavaPaused:loop.setLavaPaused,render:loop.render});
  installDiagnostics({model,renderer,cameraRig,refCamera,config,sound,resolution,cinematic,getViewState:ui.getState,setSimulationTime:loop.setSimulationTime,syncTransport:ui.syncTransport,reset:ui.reset,focus:ui.focus,render:loop.render});
  ui.reset(true);loop.render();
  // The first complete render initializes the cached room shadows. Capture
  // those shadows with the room before switching the optical materials over.
  captureCassetteReflections(renderer,scene,model,refCamera);reflections.reset();
  loop.render();loop.start();
  status.hidden=true;document.getElementById('interface').hidden=false;window.SCENE_READY=true;
}

start().catch(error=>{
  console.error(error);
  const status=document.getElementById('loading');status.hidden=false;
  status.innerHTML='<p>Unable to load the 3D scene.</p><p>'+String(error.message).replaceAll('<','&lt;')+'</p>';
});
