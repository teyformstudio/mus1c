import * as THREE from 'three';

export function installDiagnostics({model,renderer,cameraRig,refCamera,config,sound,resolution,cinematic,getViewState,setSimulationTime,syncTransport,getCapturePlan,reset,focus,render}){
const {camera}=cameraRig;
window.reelLocations=()=>{const locations=[];model.hero.traverse(m=>{if(m.name==='Rotating cassette reel'){const q=m.getWorldPosition(new THREE.Vector3()).project(camera),r=renderer.domElement.getBoundingClientRect();locations.push({x:r.left+(q.x+1)*r.width/2,y:r.top+(1-q.y)*r.height/2});}});return locations;};
window.sceneDiagnostics=()=>({meshes:model.all.length,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,camera:camera.position.toArray(),cameraInput:cameraRig.fly?.audit(),referenceCamera:config.position,photoSurfaces:model.projected.length,errors:renderer.debug?.sceneErrors?.map(error=>({...error}))??[],...getViewState(),renderPixels:resolution.pixels,pixelRatio:resolution.pixelRatio,...model.audit(),...cinematic?.audit(),transport:{...model.state},audioStarted:sound.started});
window.resetScene=()=>reset(true);
window.focusScene=focus;
window.transportScene=(action,deck)=>{const s=model.transport(action,deck);syncTransport(action,deck??model.state.deck);return s;};
window.capturePlan=getCapturePlan;
window.captureAudioStream=()=>sound.getCaptureStream();
window.setSimulationTime=setSimulationTime;
window.setInspectionCamera=(position,target,fov=config.fov)=>{cameraRig.inspect(position,target,fov);render();};
window.controlLocations=()=>model.interactive.map(m=>{const p=m.getWorldPosition(new THREE.Vector3()).project(camera),r=renderer.domElement.getBoundingClientRect();return {action:m.userData.action,deck:m.userData.deck,x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};});
window.inspectAngle=angle=>{cameraRig.inspect([Math.sin(angle)*.94,.30,Math.cos(angle)*.94],model.focus.toArray(),camera.fov);render();};
window.exportScene=async heroOnly=>{
  const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
  const {photoEnabled,wireframe}=getViewState();
  model.setWireframe(false);model.setPhoto(true);
  try{
    const exportRoot=new THREE.Scene();
    exportRoot.add((heroOnly?model.hero:model.assembly).clone(true));exportRoot.add(refCamera.clone());
    exportRoot.userData={title:'mus1c',units:'metres',reference:'Composition inspired by the supplied photograph'};
    const data=await new GLTFExporter().parseAsync(exportRoot,{binary:true,onlyVisible:true,maxTextureSize:2048});
    const chunks=[],bytes=new Uint8Array(data);
    for(let i=0;i<bytes.length;i+=32768)chunks.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
    return btoa(chunks.join(''));
  }finally{model.setPhoto(photoEnabled);model.setWireframe(wireframe);renderer.shadowMap.needsUpdate=true;}
};
}
