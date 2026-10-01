import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {installDOM} from './support.mjs';
import {buildScene} from '../src/objects.js';
import {createReferenceCamera} from '../src/camera.js';
import {captureCassetteReflections} from '../src/deck-glass.js';

installDOM();
const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url)));
const scene=new T.Scene(),model=buildScene({scene,refCamera:createReferenceCamera(config),config,posterTexture:new T.Texture()});
const panes=[];
model.hero.traverse(part=>{if(part.name.startsWith('Solid transparent cassette window'))panes.push(part);});

function localRay(mesh,origin,direction){
  const worldOrigin=mesh.localToWorld(origin.clone());
  const worldDirection=direction.clone().transformDirection(mesh.matrixWorld);
  return new T.Raycaster(worldOrigin,worldDirection).intersectObject(mesh,false);
}

test('batched runtime retains solid clear cassette inserts on both faces and open spindle apertures',()=>{
  assert.equal(panes.length,4);
  scene.updateMatrixWorld(true);
  for(const pane of panes){
    assert(pane.userData.keepSeparate);
    pane.geometry.computeBoundingBox();
    const bounds=pane.geometry.boundingBox;
    assert(Math.abs(bounds.max.z-bounds.min.z-.0009)<1e-7);
    assert(Math.abs(pane.position.z)+bounds.max.z<.00635,'the insert stays inside the 12.7 mm shell');
    for(const sign of [-1,1]){
      const hit=localRay(pane,new T.Vector3(.0365,.0005,sign*.02),new T.Vector3(0,0,-sign));
      assert.equal(hit.length,1,'clear plastic covers the tape viewing zone from front and rear');
      assert(Math.abs(hit[0].distance-(.02-.00045))<1e-6);
      assert.equal(localRay(pane,new T.Vector3(.023,.0005,sign*.02),new T.Vector3(0,0,-sign)).length,0,'the spindle opening is a real hole');
    }
  }
});

test('external glazing remains in front of the cassette inserts when its door opens',()=>{
  const door=panes[0].parent.parent,glass=door.getObjectByName('Clear door glass 5 mm in front of cassette');
  glass.geometry.computeBoundingBox();
  const gap=glass.position.z+glass.geometry.boundingBox.min.z-(panes[0].parent.position.z+.00635);
  assert(Math.abs(gap-.0048)<1e-6);
  const before=new T.Matrix4().copy(door.matrixWorld).invert().multiply(glass.matrixWorld);
  model.transport('eject',0);for(let i=1;i<=120;i++)model.update(i/60);scene.updateMatrixWorld(true);
  const after=new T.Matrix4().copy(door.matrixWorld).invert().multiply(glass.matrixWorld);
  for(let i=0;i<16;i++)assert(Math.abs(before.elements[i]-after.elements[i])<1e-6);
  const sideHits=localRay(glass,new T.Vector3(.08,0,0),new T.Vector3(-1,0,0));
  assert(sideHits.length>0,'the door glass has an actual edge in a side view');
});

test('local reflections capture the room once and restore the recorder, render target and shadow state',()=>{
  const previousTarget=new T.WebGLRenderTarget(8,8),calls=[];
  let target=previousTarget,face=0,mip=0;
  const renderer={
    coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:false},shadowMap:{autoUpdate:false,needsUpdate:true},autoClear:true,
    getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
    setRenderTarget(next,nextFace=0,nextMip=0){target=next;face=nextFace;mip=nextMip;},
    compile(){},
    render(object,camera){if(object===scene){assert.equal(model.hero.visible,false);assert.equal(this.shadowMap.needsUpdate,false);
      const cards=scene.getObjectByName('Optical reflection cards');assert.equal(cards.children.length,3);
      for(const card of cards.children){assert(card.material.color.r>1&&card.material.color.b>1);assert.equal(card.castShadow,false);}
      calls.push(camera.getWorldPosition(new T.Vector3()));}},
  };
  const environment=captureCassetteReflections(renderer,scene,model,createReferenceCamera(config));
  assert.equal(calls.length,6);
  const expected=model.hero.localToWorld(new T.Vector3(0,.085,.035));
  for(const position of calls)assert(position.distanceTo(expected)<1e-8);
  assert(model.hero.visible);assert.equal(renderer.shadowMap.needsUpdate,true);assert.equal(renderer.shadowMap.autoUpdate,false);assert.equal(target,previousTarget);
  assert.equal(scene.getObjectByName('Optical reflection cards'),undefined,'pseudo lights exist only in the optical map');
  for(const pane of panes)assert.equal(pane.material.envMap,environment.texture);
  environment.dispose();previousTarget.dispose();
});
