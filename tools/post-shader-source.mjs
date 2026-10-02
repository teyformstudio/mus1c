import {NoToneMapping,SRGBColorSpace} from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';

// Capture Three's actual expanded ShaderMaterial sources, including its
// automatic function declarations. Standalone GLSL misses those conflicts.
export function postShaderSource(shader,name='post_effect',parameters={}){
  const sources={name};
  const gl={VERTEX_SHADER:0x8b31,FRAGMENT_SHADER:0x8b30,createProgram:()=>({}),createShader:type=>({type}),
    shaderSource:(item,source)=>{sources[item.type===0x8b31?'vertex':'fragment']=source;},
    compileShader(){},attachShader(){},linkProgram(){}};
  new WebGLProgram({getContext:()=>gl},name,{defines:shader.defines??{},precision:'highp',shaderType:'ShaderMaterial',shaderName:name,
    vertexShader:shader.vertexShader,fragmentShader:shader.fragmentShader,toneMapping:NoToneMapping,outputColorSpace:SRGBColorSpace,
    numDirLights:0,numPointLights:0,numSpotLights:0,numRectAreaLights:0,numHemiLights:0,numLightProbes:0,
    numDirLightShadows:0,numPointLightShadows:0,numSpotLightShadows:0,numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,
    numClippingPlanes:0,numClipIntersection:0,rendererExtensionParallelShaderCompile:false,...parameters},{});
  return sources;
}
