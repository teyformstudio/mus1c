import * as THREE from 'three';
import {makeMaterials} from './materials.js';
import {geometryTools} from './geometry.js';
import {buildRadio} from './radio.js';
import {buildProps} from './props.js';
import {buildOrganic} from './organic.js';
import {batchStatic,freezeStaticTransforms} from './batching.js';
import {installLacquerReflections} from './light-effects.js';
import {buildCollection} from './collection.js';
import {buildDeskClutter} from './desk-clutter.js';
import {buildLedDisplay} from './led-display.js';

export function buildScene({scene,refCamera,config,posterTexture,cassetteAsset={finishes:new Map()},clubPosterTextures=[],gumInsertTextures={},batching=true}){
  const api=geometryTools({scene,refCamera,config,mat:makeMaterials()});
  api.posterTexture=posterTexture;api.clubPosterTextures=clubPosterTextures;api.gumInsertTextures=gumInsertTextures;api.cassetteAsset=cassetteAsset;api.wallZ=config.roomCorner[2];api.roomYaw=config.roomYaw;
  const radio=buildRadio(api);buildProps(api);buildCollection(api);const deskClutter=buildDeskClutter(api),ledDisplay=buildLedDisplay(api),organic=buildOrganic(api);
  const lacquer=installLacquerReflections(api.mat.wood);
  scene.fog=new THREE.FogExp2(0x392736,.09);
  const batch=batching?batchStatic(api):{batchedParts:0,staticBatches:0};
  api.releaseConstructionCaches();
  const {all,assembly,hero,V}=api;
  const clay=new THREE.MeshStandardMaterial({color:0x94969b,roughness:.74,side:THREE.DoubleSide});
  function setPhoto(enabled){for(const m of all){if(!m.userData.material)m.userData.material=m.material;m.material=enabled?m.userData.material:clay;if(m.name==='Soft contact shadow')m.visible=enabled;}}
  function setWireframe(enabled){for(const m of all){if(m.isMarchingCubes||m.isInstancedMesh)continue;if(enabled&&!m.userData.wire){const wire=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry,28),new THREE.LineBasicMaterial({color:0x70dcca,transparent:true,opacity:.6}));m.add(wire);m.userData.wire=wire;}if(m.userData.wire)m.userData.wire.visible=enabled;}}
  function update(time,lavaTime=time){const shadowsChanged=radio.update(time);organic.update(time,lavaTime);ledDisplay.update(time);return shadowsChanged;}
  const lastCamera=V(Infinity,Infinity,Infinity);
  function setCamera(position){if(lastCamera.distanceToSquared(position)<1e-12)return;lastCamera.copy(position);for(const veil of api.coffeeSteamMeshes)veil.lookAt(position);}
  function projectedCornerX(){const a=api.roomCorner.clone().project(refCamera),b=api.roomCorner.clone().add(V(0,.6,0)).project(refCamera),x0=(a.x+1)*config.width/2,x1=(b.x+1)*config.width/2,y0=(1-a.y)*config.height/2,y1=(1-b.y)*config.height/2;return x0+(450-y0)*(x1-x0)/(y1-y0);}
  function audit(){return {...api.auditSolids(),photoProjectedSurfaces:0,referencePrintedPosters:0,rebuiltPrintedPosters:1,smallSidePosters:2,...api.collectionAudit(),...api.coffeeAudit(),...api.deskClutterAudit(),wallBehindRecorderZ:api.wallZ,roomCorner:true,cornerBehindLava:true,cornerReferencePixelX:projectedCornerX(),wallCornerAngleDegrees:90,tableShape:api.tableAudit(),cassetteVariations:api.cassetteVariations,tableTopY:0,closedCDCases:2,cdCaseThickness:.0128,cassetteCaseThickness:.0175,cassetteCases:39,tabletopCassetteCases:3,cassetteDecks:2,rotatingReels:4,individualLeaves:organic.leafCount,...organic.audit(),...radio.audit(),...batch};}
  update(0);
  freezeStaticTransforms(scene);
  const musicExtras=[{parent:api.coffeeSteamMeshes[0].parent,position:V(0,.078,0),radius:.027,kind:'coffee'},
    {parent:ledDisplay.root,position:V(0,.134,.018),radius:.10,kind:'display'},
    {parent:deskClutter,position:V(.285,.003,.218),radius:.065,kind:'desk'}];
  return {assembly,hero,all,lacquer,ledDisplay,musicEmitters:radio.speakers,musicExtras,projected:[],focus:hero.position.clone().add(V(0,config.radioHeight*.51,.015)),interactive:api.interactive,state:radio.state,transport:radio.transport,setNowPlaying:ledDisplay.setTrack,update,setCamera,setView:organic.setView,setPhoto,setWireframe,audit:()=>({...audit(),...ledDisplay.audit()}),at:api.at,organic};
}
