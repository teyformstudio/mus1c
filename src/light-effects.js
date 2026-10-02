import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {createRenderState} from './render-state.js';

// The lacquer samples an actual mirrored view of the room. No drawn light
// streaks, source positions or camera-facing light pools are added to its colour.
export function installLacquerReflections(material){
  const baseCompile=material.onBeforeCompile,baseProgramCacheKey=material.customProgramCacheKey;
  const uniforms={lacquerMap:{value:null},lacquerProjector:{value:new THREE.Matrix4()},lacquerTexel:{value:new THREE.Vector2(1/640,1/480)},lacquerReady:{value:0}};
  material.envMapIntensity=.35;
  material.onBeforeCompile=shader=>{
    baseCompile(shader);Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform mat4 lacquerProjector;
      varying vec4 vLacquerProjection;varying vec3 vLacquerPoint,vLacquerNormal;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 lacquerWorld=modelMatrix*vec4(position,1.);
      vLacquerProjection=lacquerProjector*lacquerWorld;vLacquerPoint=lacquerWorld.xyz;
      vLacquerNormal=normalize(mat3(modelMatrix)*normal);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D lacquerMap;uniform vec2 lacquerTexel;uniform float lacquerReady;
      varying vec4 vLacquerProjection;varying vec3 vLacquerPoint,vLacquerNormal;
      vec3 softLacquerReflection(vec2 uv,vec2 d){
        vec3 c=texture2D(lacquerMap,uv).rgb*.25;
        c+=(texture2D(lacquerMap,uv+vec2(d.x,0.)).rgb+texture2D(lacquerMap,uv-vec2(d.x,0.)).rgb+texture2D(lacquerMap,uv+vec2(0.,d.y)).rgb+texture2D(lacquerMap,uv-vec2(0.,d.y)).rgb)*.125;
        c+=(texture2D(lacquerMap,uv+d).rgb+texture2D(lacquerMap,uv-d).rgb+texture2D(lacquerMap,uv+vec2(d.x,-d.y)).rgb+texture2D(lacquerMap,uv+vec2(-d.x,d.y)).rgb)*.0625;
        return c;
      }`).replace('#include <opaque_fragment>',`
      if(lacquerReady>.5&&vLacquerNormal.y>.95&&abs(vLacquerPoint.y)<.002&&vLacquerProjection.w>.00001){
        vec2 lacquerUV=vLacquerProjection.xy/vLacquerProjection.w;
        if(all(greaterThan(lacquerUV,vec2(0.)))&&all(lessThan(lacquerUV,vec2(1.)))){
          float lacquerView=clamp(dot(normalize(vLacquerNormal),normalize(cameraPosition-vLacquerPoint)),0.,1.);
          float coatFresnel=.04+.96*pow(1.-lacquerView,5.);
          float lacquerGrain=.78+.22*grainValue(vGrain.xz*vec2(18.,750.));
          vec2 lacquerBlur=lacquerTexel*(2.+6.*(1.-lacquerView));
          vec3 reflectedRoom=softLacquerReflection(lacquerUV,lacquerBlur);
          vec2 reflectionMargin=lacquerBlur*1.5+lacquerTexel;
          vec2 reflectionBorder=min(lacquerUV,vec2(1.)-lacquerUV)/reflectionMargin;
          float reflectionFade=smoothstep(0.,1.,min(reflectionBorder.x,reflectionBorder.y));
          outgoingLight=mix(outgoingLight,reflectedRoom,coatFresnel*.82*lacquerGrain*reflectionFade);
        }
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'cherry-lacquer-planar-reflection-v2';
  material.userData.hasPlanarReflections=true;
  // A separate wood shader prevents render-target feedback in the mirror pass.
  const reflectionPassMaterial=material.clone();reflectionPassMaterial.onBeforeCompile=baseCompile;
  reflectionPassMaterial.customProgramCacheKey=baseProgramCacheKey;reflectionPassMaterial.userData={};
  return {material,uniforms,reflectionPassMaterial};
}

export function createLacquerReflectionPass({scene,model,renderer}){
  const {material,uniforms,reflectionPassMaterial}=model.lacquer;
  const mirror=new Reflector(new THREE.PlaneGeometry(1,1),{textureWidth:640,textureHeight:480,clipBias:.0001,multisample:0});
  mirror.rotation.x=-Math.PI/2;mirror.position.y=.00008;mirror.updateMatrixWorld(true);
  const texture=mirror.getRenderTarget().texture;texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;
  uniforms.lacquerMap.value=texture;
  const inverseMirror=mirror.matrixWorld.clone().invert(),previousMatrix=new THREE.Matrix4(),previousProjection=new THREE.Matrix4();
  const viewProjection=new THREE.Matrix4(),frustum=new THREE.Frustum();
  const reflectedWood=model.all.filter(mesh=>mesh.material===material);
  const renderState=createRenderState(renderer);
  let last=-Infinity,frames=0;
  function update(camera,now=performance.now(),force=false){
    if(camera.position.y<=.002||!camera.matrixWorld.elements.every(Number.isFinite)||!camera.projectionMatrix.elements.every(Number.isFinite)||!reflectedWood.some(object=>object.material===material)){uniforms.lacquerReady.value=0;return;}
    const cameraChanged=!previousMatrix.equals(camera.matrixWorld)||!previousProjection.equals(camera.projectionMatrix);
    // One small offscreen pass at 20 Hz, at most 30 Hz while orbiting. Cached
    // shadows and all shared scene geometry remain in use.
    if(!force&&uniforms.lacquerReady.value!==0&&now-last<(cameraChanged?1000/30:50))return;
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!reflectedWood.some(object=>object.visible&&object.material===material&&frustum.intersectsObject(object))){uniforms.lacquerReady.value=0;return;}
    for(const object of reflectedWood)object.material=reflectionPassMaterial;
    const state=renderState.save();let completed=false;
    try{
      mirror.onBeforeRender(renderer,scene,camera);
      if(!mirror.camera.projectionMatrix.elements.every(Number.isFinite))return;
      uniforms.lacquerProjector.value.copy(mirror.material.uniforms.textureMatrix.value).multiply(inverseMirror);
      if(!uniforms.lacquerProjector.value.elements.every(Number.isFinite))return;
      uniforms.lacquerReady.value=1;previousMatrix.copy(camera.matrixWorld);previousProjection.copy(camera.projectionMatrix);
      last=now;frames++;completed=true;
    }finally{
      for(const object of reflectedWood)object.material=material;
      if(!completed)uniforms.lacquerReady.value=0;
      renderState.restore(state.shadowDirty&&!completed);
    }
  }
  function reset(){last=-Infinity;uniforms.lacquerReady.value=0;}
  function dispose(){mirror.dispose();mirror.geometry.dispose();reflectionPassMaterial.dispose();}
  return {update,reset,dispose,get frames(){return frames;}};
}
