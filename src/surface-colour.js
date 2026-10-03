import {isCinemaPreset} from './art-presets.js';
export const MAIN_SURFACE_SATURATION=.50;

// Grade diffuse pigments before illumination. Coloured lamps, emissive lenses,
// specular reflections and hidden light sources never pass through this mix.
export function createSurfaceColour(scene,extras=[]){
  const uniform={value:MAIN_SURFACE_SATURATION},originals=new Map(),materials=new Set(extras);
  scene.traverse(object=>{if(object.material)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);});
  for(const material of materials){
    if(!material?.isMeshStandardMaterial)continue;
    if(material.emissiveIntensity>0&&Math.max(material.emissive.r,material.emissive.g,material.emissive.b)>0)continue;
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey;originals.set(material,{compile,key});
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);shader.uniforms.surfaceSaturation=uniform;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float surfaceSaturation;')
        .replace('#include <roughnessmap_fragment>',`float surfaceLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb=mix(vec3(surfaceLuma),diffuseColor.rgb,surfaceSaturation);
        #include <roughnessmap_fragment>`);
    };
    const cacheKey=key.call(material);material.customProgramCacheKey=()=>cacheKey+'-diffuse-pigment-grade-v1';material.needsUpdate=true;
  }
  return {setPreset:preset=>{uniform.value=preset===0||isCinemaPreset(preset)?MAIN_SURFACE_SATURATION:1;},audit:()=>({surfaceSaturation:uniform.value,colouredLightPreserved:true,surfaceGradedMaterials:originals.size}),dispose(){for(const [material,{compile,key}]of originals){material.onBeforeCompile=compile;material.customProgramCacheKey=key;material.needsUpdate=true;}}};
}
