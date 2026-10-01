import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {installDOM} from './support.mjs';
import {buildScene} from '../src/objects.js';
import {createReferenceCamera,inspectionViews} from '../src/camera.js';
import {SoundDeck} from '../src/audio.js';

installDOM();
const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url)));
const scene=new T.Scene(),model=buildScene({scene,refCamera:createReferenceCamera(config),config,posterTexture:new T.Texture()});
const display=model.ledDisplay;

test('a real dot matrix stands behind the cup and notebooks with no object collisions',()=>{
  const audit=model.audit();assert.deepEqual(audit.collisions,[]);assert.deepEqual(audit.tableShape.unsupportedObjects,[]);
  assert.equal(display.dots.count,96*9);assert(display.dots.isInstancedMesh);
  assert(model.all.includes(display.dots));assert.equal(display.power.count,96*9);
  scene.updateMatrixWorld(true);
  const cup=scene.getObjectByName('Hot coffee in a glazed ceramic cup'),notebook=scene.getObjectByName('Indigo exercise notebook on top of the stack');
  assert(display.root.position.z<cup.getWorldPosition(new T.Vector3()).z-.08);
  assert(display.root.position.z<notebook.getWorldPosition(new T.Vector3()).z-.20);
  assert.equal(audit.ledDisplay.artist,new SoundDeck().currentTrack.artist);assert.equal(audit.ledDisplay.title,new SoundDeck().currentTrack.title);
  const view=inspectionViews['view-screen'],camera=new T.PerspectiveCamera(view.fov,4/3,.005,12);camera.position.fromArray(view.position);camera.lookAt(new T.Vector3().fromArray(view.target));camera.updateMatrixWorld(true);
  const corners=display.dots.geometry.boundingBox;
  display.dots.computeBoundingBox();
  for(const x of [display.dots.boundingBox.min.x,display.dots.boundingBox.max.x])for(const y of [display.dots.boundingBox.min.y,display.dots.boundingBox.max.y]){
    const projected=display.dots.localToWorld(new T.Vector3(x,y,corners.max.z)).project(camera);assert(Math.abs(projected.x)<1&&Math.abs(projected.y)<1,'the inspection view contains the complete text');
  }
});

test('scrolling shifts actual lit columns, remains deterministic and skips unchanged uploads',()=>{
  const initial=display.power.array.slice(),version=display.power.version;
  model.update(.04);assert.equal(display.power.version,version);
  model.update(1.1);assert.equal(model.audit().ledDisplay.scrollColumn,1);
  for(let row=0;row<9;row++)for(let x=0;x<95;x++)assert.equal(display.power.array[row*96+x],initial[row*96+x+1]);
  model.update(10);const directly=display.power.array.slice();
  for(let i=0;i<=600;i++)model.update(i/60);
  assert.deepEqual(display.power.array,directly);
  assert(display.power.array.some(value=>value===1));assert(display.power.array.some(value=>value===0));
  for(let x=0;x<96;x++){assert.equal(display.power.array[x],0);assert.equal(display.power.array[8*96+x],0);}
});

test('changing track metadata restarts the ticker and restores the LED material after clay view',()=>{
  model.setNowPlaying({artist:'New Artist',title:'Another Song'});
  assert.equal(model.audit().ledDisplay.artist,'NEW ARTIST');assert.equal(model.audit().ledDisplay.title,'ANOTHER SONG');assert.equal(model.audit().ledDisplay.scrollColumn,0);
  const material=display.dots.material;model.setPhoto(false);assert.notEqual(display.dots.material,material);model.setPhoto(true);assert.equal(display.dots.material,material);
});
