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

test('cabinet bevels preserve size and ventilation slots pierce the moulded covers',()=>{
  function probe(name,origin,direction){
    const part=model.hero.getObjectByName(name),m=new T.Mesh(part.geometry,part.material);
    m.position.copy(part.position);m.quaternion.copy(part.quaternion);m.updateMatrixWorld();
    return new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...direction)).intersectObject(m);
  }
  const fascia=model.hero.getObjectByName('Bevelled recorder fascia with two open cassette pockets');
  fascia.geometry.computeBoundingBox();const bounds=fascia.geometry.boundingBox;
  assert(Math.abs(bounds.max.x-bounds.min.x-config.radioWidth)<1e-5);
  assert(Math.abs(bounds.max.y-config.radioHeight)<1e-5);assert.equal(fascia.geometry.parameters.options.bevelSegments,3);
  assert.equal(probe(fascia.name,[.055,.085,.03],[0,0,-1]).length,0,'the cassette pocket is open');
  assert(probe(fascia.name,[0,.085,.03],[0,0,-1]).length>0,'the divider between pockets remains solid');
  for(const [name,hole,solid,direction]of [
    ['Rear service cover with deep ventilation apertures',[.003,.142,-config.radioDepth-.02],[.009,.142,-config.radioDepth-.02],[0,0,1]],
    ['Right moulded side cover with open slots',[.32,.072,-.059],[.32,.072,-.064],[-1,0,0]],
    ['Bevelled cabinet roof with through ventilation slots',[-.083,config.radioHeight+.03,-.090],[-.078,config.radioHeight+.03,-.090],[0,-1,0]]
  ]){
    assert.equal(probe(name,hole,direction).length,0,name+' has an actual through aperture');assert(probe(name,solid,direction).length>0,name+' retains solid ribs');
    const geometry=model.hero.getObjectByName(name).geometry;
    assert(Array.from(geometry.attributes.position.array).every(Number.isFinite));assert(Array.from(geometry.attributes.normal.array).every(Number.isFinite));
  }
});

test('internal deck emitters light both cassette faces at lower total power and REC follows transport',()=>{
  const emitters=[];model.hero.traverse(o=>{if(o.isRectAreaLight&&/cassette bay/.test(o.name))emitters.push(o);});assert.equal(emitters.length,4);
  for(const x of [-.055,.055]){
    const front=emitters.find(l=>l.name==='Broad amber cassette bay light'&&l.position.x===x),rear=emitters.find(l=>l.name==='Rear diffuse cassette bay emitter'&&l.position.x===x);
    assert(front.position.z>.0057&&front.position.z<.011);assert(rear.position.z<-.007&&rear.position.z>-.030);
    for(const [light,zSign]of [[front,-1],[rear,1]]){const normal=new T.Vector3(0,0,-1).applyQuaternion(light.quaternion);assert(normal.y<-.9);assert(normal.z*zSign>0);}
    const power=(front.intensity*front.width*front.height+rear.intensity*rear.width*rear.height)/(18*.084*.018);assert(power>.7&&power<.9);
  }
  const rec=model.hero.getObjectByName('Recording indicator');model.transport('record',1);advance(.2);assert(rec.material.emissiveIntensity>.9);
  model.transport('pause',1);advance(.2);assert(rec.material.emissiveIntensity<.03);assert(rec.visible,'the unlit physical lens stays present');
  model.transport('stop',1);advance(.2);assert(rec.material.emissiveIntensity<.03);
});

test('cassette glazing stays separate from the tuner and follows each opening door',()=>{
  const panes=[];model.hero.traverse(o=>{if(o.name==='Clear door glass 5 mm in front of cassette')panes.push(o);});assert.equal(panes.length,2);
  const tuner=model.hero.getObjectByName('Tuner protective glass');
  for(const pane of panes){
    assert.notEqual(pane.material,tuner.material);assert(pane.material.isMeshPhysicalMaterial);
    assert(pane.material.premultipliedAlpha);assert.equal(pane.material.transmission,0,'glass adds no extra scene transmission pass');
    assert.equal(pane.parent.name,'Cassette door lower hinge');pane.geometry.computeBoundingBox();assert(Math.abs(pane.geometry.boundingBox.max.z-pane.geometry.boundingBox.min.z-.0015)<1e-6);
  }
  const pane=panes[0],quaternion=pane.getWorldQuaternion(new T.Quaternion());model.transport('eject',0);advance(1.5);model.hero.updateMatrixWorld(true);
  assert(quaternion.angleTo(pane.getWorldQuaternion(new T.Quaternion()))>.6);
  const material=pane.material;model.setPhoto(false);assert.notEqual(pane.material,material);model.setPhoto(true);assert.equal(pane.material,material);
});
