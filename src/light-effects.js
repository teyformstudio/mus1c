import * as THREE from 'three';

// Rough lacquer spreads each emitter into a long reflection. Its transverse
// width stays bounded, rather than growing like a spotlight cone on the desk.
export const reflectionGLSL=`
  uniform vec3 bandSources[3], bandRadiance[3];
  uniform float bandWidths[3];
  vec3 lacquerBands(vec3 p,vec3 n,vec3 eye){
    if(n.y<.96||abs(p.y)>.002)return vec3(0.);
    vec3 colour=vec3(0.);
    float fresnel=.14+.86*pow(1.-max(0.,dot(normalize(n),normalize(eye-p))),3.);
    for(int i=0;i<3;i++){
      vec2 axis=normalize(eye.xz-bandSources[i].xz);
      vec2 relative=p.xz-bandSources[i].xz;
      float along=dot(relative,axis),across=dot(relative,vec2(-axis.y,axis.x));
      float core=exp(-pow(across/bandWidths[i],2.));
      float shoulder=exp(-pow(across/(bandWidths[i]*2.1),2.))*.20;
      float lengthFade=smoothstep(-.015,.025,along)*exp(-max(0.,along)*.85);
      colour+=bandRadiance[i]*(core+shoulder)*lengthFade*fresnel;
    }
    return colour;
  }`;

export function installLacquerReflections(material,sources){
  const original=material.onBeforeCompile;
  const uniforms={bandSources:{value:sources.map(s=>s.position)},bandRadiance:{value:sources.map(s=>new THREE.Color(s.color).multiplyScalar(s.strength))},bandWidths:{value:sources.map(s=>s.width)}};
  material.onBeforeCompile=shader=>{
    original(shader);Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLacquerPoint,vLacquerNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLacquerPoint=(modelMatrix*vec4(position,1.)).xyz;vLacquerNormal=normalize(mat3(modelMatrix)*normal);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLacquerPoint,vLacquerNormal;\n'+reflectionGLSL).replace('#include <opaque_fragment>',`outgoingLight+=lacquerBands(vLacquerPoint,vLacquerNormal,cameraPosition)*1.20*(.66+.34*grainValue(vGrain.xz*vec2(18.,750.)));
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'cherry-lacquer-reflections-v7';
  material.userData.reflectionUniforms=uniforms;
}
