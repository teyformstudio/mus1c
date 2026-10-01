import * as THREE from 'three';

// A thin transparent cover keeps the dielectric reflection independent of its
// faint haze. Ordinary opacity would attenuate the Fresnel reflection twice.
export function createDeckGlassMaterial(){
  const material=new THREE.MeshPhysicalMaterial({
    color:0x73808a,transparent:true,opacity:.065,roughness:.09,metalness:0,
    ior:1.49,specularIntensity:1,envMapIntensity:1.7,clearcoat:0,
    depthWrite:false,premultipliedAlpha:true,side:THREE.FrontSide,fog:false
  });
  material.name='Smoky polished cassette door glazing';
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
  material.customProgramCacheKey=()=> 'dielectric-cassette-cover-v1';
  return material;
}
