import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {installDOM} from './support.mjs';
import {buildScene} from '../src/objects.js';
import {createReferenceCamera} from '../src/camera.js';
import {createCartoonShapes} from '../src/cartoon-shapes.js';

test('cartoon forms reuse alternatives, preserve the moving mechanisms and restore all original geometry',()=>{
  installDOM();
  const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url))),scene=new THREE.Scene();
  const model=buildScene({scene,config,refCamera:createReferenceCamera(config),posterTexture:new THREE.Texture()});
  const original=new Map();model.assembly.traverse(mesh=>{if(mesh.geometry)original.set(mesh,mesh.geometry);});
  const scale=model.hero.scale.clone(),light=scene.getObjectByName('Extended warm desk lamp emitter'),lightPosition=light.position.clone();
  const shapes=createCartoonShapes(model,config);assert(shapes.setEnabled(true));
  assert(shapes.audit().cartoonRoundedMeshes>0);assert(shapes.audit().cartoonShapeGroups>=6);assert(!model.hero.scale.equals(scale));assert(!light.position.equals(lightPosition));
  const alternatives=new Map();for(const [mesh,geometry]of original)if(mesh.geometry!==geometry)alternatives.set(mesh,mesh.geometry);
  model.transport('stop',1);model.transport('eject',1);for(let frame=0;frame<=120;frame++)model.update(frame/60);
  assert(model.audit().doorAngles[1]>.70);assert(model.audit().reelHubSolidSectors===3);
  shapes.setEnabled(false);assert(model.hero.scale.equals(scale));assert(light.position.equals(lightPosition));
  for(const [mesh,geometry]of original)assert.equal(mesh.geometry,geometry);
  assert(model.audit().doorAngles[1]>.70,'restoring style does not reset the open door');
  shapes.setEnabled(true);for(const [mesh,geometry]of alternatives)assert.equal(mesh.geometry,geometry,'alternate buffers are reused');
  shapes.dispose();for(const [mesh,geometry]of original)assert.equal(mesh.geometry,geometry);
});
