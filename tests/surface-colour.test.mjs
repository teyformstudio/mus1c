import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createSurfaceColour} from '../src/surface-colour.js';
import {makeMaterials} from '../src/materials.js';import {installLacquerReflections} from '../src/light-effects.js';import {installDOM} from './support.mjs';

test('main grades pigments after wood generation but leaves every visible emitter and coloured light unchanged',()=>{
  installDOM();const scene=new T.Scene(),materials=makeMaterials(),lacquer=installLacquerReflections(materials.wood);
  const geometry=new T.BoxGeometry(1,1,1);for(const material of [materials.wood,materials.amber,materials.warm,materials.leaf])scene.add(new T.Mesh(geometry,material));
  const light=new T.PointLight(0xff256a,3),compile=materials.amber.onBeforeCompile,colour=light.color.clone();scene.add(light);
  const grade=createSurfaceColour(scene,[lacquer.reflectionPassMaterial]);
  for(const material of [materials.wood,materials.leaf,lacquer.reflectionPassMaterial]){
    const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.surfaceSaturation.value,.5);assert(shader.fragmentShader.includes('diffuseColor.rgb=mix'));
    if(material===materials.wood)assert(shader.fragmentShader.indexOf('float rings=woodLine')<shader.fragmentShader.indexOf('float surfaceLuma'));
    grade.setPreset(10);assert.equal(shader.uniforms.surfaceSaturation.value,1);grade.setPreset(0);assert.equal(shader.uniforms.surfaceSaturation.value,.5);
  }
  assert.equal(materials.amber.onBeforeCompile,compile);assert.equal(materials.amber.emissiveIntensity,.72);assert(light.color.equals(colour));assert.equal(light.intensity,3);
  grade.dispose();geometry.dispose();for(const material of Object.values(materials))material.dispose();lacquer.reflectionPassMaterial.dispose();
});
