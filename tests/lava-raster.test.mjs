import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {buildScene} from '../src/objects.js';import config from '../src/calibration.json' with {type:'json'};import {createReferenceCamera} from '../src/camera.js';import {installDOM} from './support.mjs';import {postShaderSource} from '../tools/post-shader-source.mjs';

test('actual lava geometry and shaders produce finite HDR pixels in close left/right edge views with tiny camera movements', {timeout:15000},t=>{
  if(process.platform!=='linux'){t.skip('native EGL requires Linux');return;}
  installDOM();const scene=new T.Scene(),refCamera=createReferenceCamera(config),model=buildScene({scene,refCamera,config,batching:false});scene.updateMatrixWorld(true);
  const meshes=model.organic.lava.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material!==undefined),sources=[];
  for(const mesh of meshes){
    if(!mesh.material.isShaderMaterial&&mesh.material!==model.organic.lava.children[0].material)continue;
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry;
    const count=Math.min(geometry.attributes.position.count,Number.isFinite(geometry.drawRange.count)?geometry.drawRange.count:geometry.attributes.position.count),attributes={};
    for(const name of ['position','normal'])if(geometry.attributes[name])attributes[name]=Array.from(geometry.attributes[name].array.subarray(0,count*3));
    geometry.computeBoundingBox();const centre=geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld),size=geometry.boundingBox.getSize(new T.Vector3()).multiply(mesh.scale),distance=Math.max(.16,size.y*1.25,size.x*2);
    const camera=new T.PerspectiveCamera(50,2,.003,5),shader=mesh.material.isShaderMaterial?mesh.material:{uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
    if(!mesh.material.isShaderMaterial)mesh.material.onBeforeCompile(shader);
    const source=postShaderSource(shader,mesh.name.replaceAll(' ','_'),mesh.material.isShaderMaterial?{}:{shaderType:'MeshStandardMaterial'}),frames=[];
    for(const angle of [-.8,0,.8])for(const side of [-1,1])for(const delta of [-.0001,0,.0001]){
      camera.position.copy(centre).add(new T.Vector3(Math.sin(angle)*distance,.01,Math.cos(angle)*distance));camera.lookAt(centre);camera.rotateY(Math.atan(side*.92*camera.aspect*Math.tan(T.MathUtils.degToRad(camera.fov/2)))+delta);camera.updateMatrixWorld();
      const view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld),uniforms={projectionMatrix:{kind:'m4',value:camera.projectionMatrix.elements},modelViewMatrix:{kind:'m4',value:view.elements},modelMatrix:{kind:'m4',value:mesh.matrixWorld.elements},viewMatrix:{kind:'m4',value:camera.matrixWorldInverse.elements},normalMatrix:{kind:'m3',value:new T.Matrix3().getNormalMatrix(view).elements},cameraPosition:{kind:'v3',value:camera.position.toArray()},roughness:{kind:'f',value:.15},metalness:{kind:'f',value:1},opacity:{kind:'f',value:1}};
      for(const [name,{value}]of Object.entries(shader.uniforms??{})){
        if(typeof value==='number')uniforms[name]={kind:'f',value};
        else if(value?.isVector3||value?.isColor)uniforms[name]={kind:'v3',value:value.toArray()};
        else if(Array.isArray(value)&&value[0]?.isVector3)uniforms[name+'[0]']={kind:'v3',value:value.flatMap(v=>v.toArray())};
      }
      frames.push(uniforms);
    }
    source.raster={name:source.name,attributes,count,frames};sources.push(source);if(geometry!==mesh.geometry)geometry.dispose();
  }
  const result=spawnSync('python3',[fileURLToPath(new URL('./support-gles.py',import.meta.url))],{input:JSON.stringify(sources),encoding:'utf8',timeout:15000,maxBuffer:2**20});
  if(result.status===77||result.error?.code==='ENOENT'){t.skip('native EGL unavailable');return;}
  assert.equal(result.status,0,result.stderr||String(result.error));assert(sources.length>=5);for(const source of sources)assert(result.stdout.includes(`FINITE: ${source.name} 18`));
});
