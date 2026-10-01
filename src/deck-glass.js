import * as THREE from 'three';

// A thin transparent cover keeps the dielectric reflection independent of its
// faint haze. Ordinary opacity would attenuate the Fresnel reflection twice.
export function createDeckGlassMaterial({cassette=false}={}){
  const material=new THREE.MeshPhysicalMaterial({
    color:cassette?0xb4ccc9:0x738e91,transparent:true,opacity:cassette?.12:.20,roughness:cassette?.075:.10,metalness:0,
    ior:1.49,specularIntensity:1,envMapIntensity:cassette?2.2:2.8,clearcoat:0,
    depthWrite:false,premultipliedAlpha:true,side:THREE.FrontSide,fog:false
  });
  material.name=cassette?'Polished clear moulded cassette window':'Smoky polished cassette door glazing';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vPanePoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPanePoint=position.xy;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vPanePoint;
      float paneSmudge(vec2 p){
        vec2 a=(p-vec2(-.027,.016))/vec2(.016,.010);
        vec2 b=(p-vec2(.028,-.020))/vec2(.021,.009);
        return .65*exp(-dot(a,a))+.35*exp(-dot(b,b));
      }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=.065*paneSmudge(vPanePoint);`)
      .replace('#include <opaque_fragment>',`
        float paneCosine=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float paneF0=pow((ior-1.)/(ior+1.),2.);
        float paneFresnel=paneF0+(1.-paneF0)*pow(1.-paneCosine,5.);
        float paneHaze=opacity+.018*paneSmudge(vPanePoint);
        float paneAlpha=paneFresnel+(1.-paneFresnel)*paneHaze;
        diffuseColor.a=paneAlpha;
        outgoingLight=(totalSpecular+totalDiffuse*paneHaze)/max(paneAlpha,.001);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'dielectric-cassette-cover-v2';
  return material;
}

// Capture the surrounding room once. Optical covers then reflect actual
// objects and coloured walls rather than just the general studio softboxes.
// Only these materials use this probe; it adds no per-frame render pass.
export function captureCassetteReflections(renderer,scene,model){
  const materials=new Set(model.all.map(part=>part.material).filter(material=>
    material.name==='Smoky polished cassette door glazing'||material.name==='Polished clear moulded cassette window'));
  const target=new THREE.WebGLCubeRenderTarget(128,{type:THREE.HalfFloatType});
  const camera=new THREE.CubeCamera(.004,5,target);
  scene.updateMatrixWorld(true);
  camera.position.copy(model.hero.localToWorld(new THREE.Vector3(0,.085,.035)));
  const pmrem=new THREE.PMREMGenerator(renderer);
  const visible=model.hero.visible;
  const shadowUpdate=renderer.shadowMap.autoUpdate,shadowDirty=renderer.shadowMap.needsUpdate;
  // Keep the boombox in the shadow map, but out of the reflection capture.
  // The main pass creates the complete shadow map after the probe is finished.
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
  model.hero.visible=false;
  try{
    camera.update(renderer,scene);
    const environment=pmrem.fromCubemap(target.texture);
    for(const material of materials){material.envMap=environment.texture;material.needsUpdate=true;}
    return environment;
  }finally{
    model.hero.visible=visible;renderer.shadowMap.autoUpdate=shadowUpdate;renderer.shadowMap.needsUpdate=shadowDirty;
    target.dispose();pmrem.dispose();
  }
}
