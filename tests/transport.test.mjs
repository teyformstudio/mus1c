import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';
import {installDOM} from './support.mjs';import {buildScene} from '../src/objects.js';import {createReferenceCamera} from '../src/camera.js';
installDOM();const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url))),scene=new T.Scene(),model=buildScene({scene,refCamera:createReferenceCamera(config),config,posterTexture:new T.Texture(),batching:false});
let time=0;const advance=seconds=>{for(let i=0;i<Math.ceil(seconds*60);i++){time+=1/60;model.update(time,0);}};
const keys=deck=>model.interactive.filter(k=>k.userData.deck===deck),key=(deck,action)=>keys(deck).find(k=>k.userData.action===action);

test('QT88 controls latch below the fascia, pause holds play and STOP/EJECT stops before opening',()=>{
  assert.deepEqual(keys(0).map(k=>k.userData.action),['play','rewind','forward','stop-eject','pause']);
  assert.deepEqual(keys(1).map(k=>k.userData.action),['record','play','rewind','forward','stop-eject','pause']);
  advance(1);const play=key(1,'play');assert(play.userData.restZ-play.position.z>.0039);
  const before=model.audit().reelAngles;model.transport('pause',1);advance(.6);
  assert.deepEqual(model.audit().reelAngles,before);assert(key(1,'pause').userData.restZ-key(1,'pause').position.z>.0039);assert(play.userData.restZ-play.position.z>.0039);
  model.transport('pause',1);advance(.3);assert(model.audit().reelAngles[2]>before[2]);
  model.transport('stop-eject',1);assert.equal(model.state.lids[1],false);advance(.7);assert(Math.abs(play.position.z-play.userData.restZ)<.00001);
  model.transport('stop-eject',1);advance(1);assert(model.audit().doorAngles[1]>.70);
  model.transport('play',1);advance(1.5);assert(model.audit().doorAngles[1]<.001);
  model.transport('forward',0);advance(.4);const angles=model.audit().reelAngles;
  model.transport('stop-eject',1);advance(.3);const stopped=model.audit().reelAngles;
  assert(stopped[0]>angles[0],'the other deck keeps winding');assert.equal(stopped[2],angles[2]);
  model.transport('rewind',0);advance(.3);assert(model.audit().reelAngles[0]<stopped[0]);
  model.transport('record',1);advance(.8);assert(key(1,'record').userData.restZ-key(1,'record').position.z>.0039);assert(play.userData.restZ-play.position.z>.0039);
});

test('each reel has one solid bobbin, three broad faces and no perforations outside the spindle',()=>{
  const wheels=[];model.hero.traverse(part=>{if(part.name==='Rotating cassette reel')wheels.push(part);});assert.equal(wheels.length,4);
  for(const wheel of wheels){
    const hubs=wheel.children.filter(part=>part.name==='Continuous moulded reel hub with integral drive teeth');assert.equal(hubs.length,1);
    const hub=hubs[0],g=hub.geometry;g.computeBoundingBox();assert(Math.abs(g.boundingBox.max.z-g.boundingBox.min.z-.0094)<1e-6);
    assert(Array.from(g.attributes.position.array).every(Number.isFinite));assert(Array.from(g.attributes.normal.array).every(Number.isFinite));
  }
  const source=wheels[0].children.find(part=>part.name==='Continuous moulded reel hub with integral drive teeth'),hub=new T.Mesh(source.geometry,source.material);
  hub.updateMatrixWorld();const ray=new T.Raycaster();
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;ray.set(new T.Vector3(Math.cos(a)*.003,Math.sin(a)*.003,.02),new T.Vector3(0,0,-1));assert(ray.intersectObject(hub).length>0,'solid plastic forms each drive tooth');
    const b=a+Math.PI/6;ray.set(new T.Vector3(Math.cos(b)*.003,Math.sin(b)*.003,.02),new T.Vector3(0,0,-1));assert.equal(ray.intersectObject(hub).length,0,'spaces between drive teeth stay open');
  }
  // Every point in the former perforated ring now hits solid plastic, including
  // the shallow joins between the three large moulded sections.
  for(let i=0;i<72;i++)for(const r of [.0055,.0075,.0085]){
    const a=i/72*Math.PI*2;ray.set(new T.Vector3(Math.cos(a)*r,Math.sin(a)*r,.02),new T.Vector3(0,0,-1));assert(ray.intersectObject(hub).length>0);
  }
  const frontDepth=a=>{ray.set(new T.Vector3(Math.cos(a)*.006,Math.sin(a)*.006,.02),new T.Vector3(0,0,-1));return ray.intersectObject(hub)[0].point.z;};
  for(let i=0;i<3;i++)assert(frontDepth(i*Math.PI*2/3)-frontDepth(i*Math.PI*2/3+Math.PI/3)>.0008,'three wide sections are separated by shallow moulded relief');
  const shells=[];model.hero.traverse(part=>{if(part.name==='Front moulded half with open reel window')shells.push(part);});
  assert.notEqual(shells[0].geometry,shells[1].geometry);assert(shells[0].material.color.getHex()!==shells[1].material.color.getHex());
});
