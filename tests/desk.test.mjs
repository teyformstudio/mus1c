import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';
import {installDOM} from './support.mjs';import {buildScene} from '../src/objects.js';import {createReferenceCamera} from '../src/camera.js';import {createLacquerReflectionPass} from '../src/light-effects.js';
installDOM();const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url))),scene=new T.Scene(),camera=createReferenceCamera(config),model=buildScene({scene,refCamera:camera,config,posterTexture:new T.Texture()});

test('stationery has physical dimensions, stays on the desk and extends beyond the photograph',()=>{
  scene.updateMatrixWorld();const audit=model.audit();assert.equal(audit.deskClutter.length,14);
  assert(audit.deskClutter.every(item=>item.insideTable));assert(audit.deskClutter.filter(item=>item.outsidePhoto).length>=6);
  assert.deepEqual(audit.stationery,{markers:2,pens:1,pencils:1});assert.equal(audit.drawingFormat,'A4');
  const lower=audit.deskClutter.find(x=>x.name.startsWith('Turquoise')),upper=audit.deskClutter.find(x=>x.name.startsWith('Terracotta')),top=audit.deskClutter.find(x=>x.name.startsWith('Indigo'));
  assert.equal(upper.position[1],.0087);assert(upper.yaw!==lower.yaw);assert(upper.position[1]>.0085);
  assert.equal(top.position[1],.0174);assert(Math.hypot(top.position[0]-lower.position[0],top.position[2]-lower.position[2])<.025);
  assert.equal(audit.turboCarInserts,3);assert.equal(audit.donaldDuckInserts,2);assert.equal(audit.exerciseNotebooks,3);assert.equal(audit.ufoBooks,1);
  assert(scene.getObjectByName('Soft desk lamp shadow').shadow.mapSize.x>=2048);
});

test('wall emitters stay wholly inside the room and the shadow cone covers the desk lamp light',()=>{
  scene.updateMatrixWorld();scene.traverse(light=>{
    if(light.isLight&&(/wash|wall|behind/.test(light.name))){
      assert(light.isPointLight,'wall fills must not introduce a one-sided emitter boundary');assert.equal(light.castShadow,false);
      assert(light.position.x>config.roomCorner[0]);assert(light.position.z>config.roomCorner[2]);
    }
    if(!light.isRectAreaLight||!light.name.includes('light')&&!light.name.includes('wash'))return;
    for(const x of [-.5,.5])for(const y of [-.5,.5]){
      const p=new T.Vector3(x*light.width,y*light.height,0).applyMatrix4(light.matrixWorld);
      assert(p.x>config.roomCorner[0]+.002,light.name+' crosses the left wall');assert(p.z>config.roomCorner[2]+.002,light.name+' crosses the rear wall');assert(p.y>0,light.name+' crosses the tabletop');
    }
  });
  const spot=scene.getObjectByName('Soft desk lamp shadow');assert.equal(spot.shadow.focus,1);
  const bulb=scene.getObjectByName('Extended warm desk lamp emitter'),normal=new T.Vector3(0,0,-1).transformDirection(bulb.matrixWorld);
  assert(normal.dot(new T.Vector3(0,-1,0))>.9999,'the open lamp shade shines downward across the whole tabletop');
  const fixture=model.organic.lamp;fixture.traverse(part=>{if(part.isMesh)assert.equal(part.castShadow,false);});
});

test('deck spring accelerates gently, settles without overshoot and can reverse continuously',()=>{
  model.transport('eject',0);const angles=[];for(let i=0;i<=120;i++){model.update(i/120,0);angles.push(model.audit().doorAngles[0]);}
  assert(angles[1]<.002,'the door starts gently');assert(angles[12]>.05&&angles[12]<.14);assert(angles[120]>.70);
  assert(angles.every((a,i)=>a>=0&&a<=.72&&(i===0||a>=angles[i-1])));
  model.transport('eject',0);model.update(1+1/120,0);assert(model.audit().doorAngles[0]>.69,'reversal does not snap');
  for(let i=122;i<=480;i++)model.update(i/120,0);assert.equal(model.audit().doorAngles[0],0);
});

test('planar reflections mirror real geometry, avoid target feedback and cache between updates',()=>{
  const target={name:'main'},seen=[],wood=model.all.filter(m=>m.material===model.lacquer.material);
  const renderer={target,xr:{enabled:false},shadowMap:{autoUpdate:false,needsUpdate:true},state:{buffers:{depth:{setMask(){}}}},autoClear:true,
    getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},render(s,c){
      assert(wood.every(m=>m.material===model.lacquer.reflectionPassMaterial));assert(this.target!==target);seen.push(c.clone());this.shadowMap.needsUpdate=false;
    }};
  const pass=createLacquerReflectionPass({scene,model,renderer});camera.updateMatrixWorld();pass.update(camera,0,true);
  assert.equal(seen.length,1);assert(Math.abs(seen[0].position.y+camera.position.y-.00016)<1e-9);
  assert.equal(renderer.target,target);assert(wood.every(m=>m.material===model.lacquer.material));assert.equal(renderer.shadowMap.needsUpdate,false);
  const world=new T.Vector4(.25,0,.19,1),mapped=world.clone().applyMatrix4(model.lacquer.uniforms.lacquerProjector.value);
  assert(mapped.w>0);assert(mapped.x/mapped.w>=0&&mapped.x/mapped.w<=1);assert(mapped.y/mapped.w>=0&&mapped.y/mapped.w<=1);
  pass.update(camera,20);assert.equal(seen.length,1);pass.update(camera,55);assert.equal(seen.length,2);
  model.setPhoto(false);pass.update(camera,120);assert.equal(seen.length,2);assert(wood.every(m=>m.material!==model.lacquer.material));
  model.setPhoto(true);pass.reset();pass.update(camera,121);assert.equal(seen.length,3);pass.dispose();
});

test('offscreen wood skips the reflection pass and updates immediately when it returns',()=>{
  const c=camera.clone(),renderer={xr:{enabled:false},shadowMap:{autoUpdate:false,needsUpdate:false},state:{buffers:{depth:{setMask(){}}}},autoClear:true,getRenderTarget(){return null;},setRenderTarget(){},render(){this.calls=(this.calls||0)+1;}};
  const pass=createLacquerReflectionPass({scene,model,renderer});
  c.lookAt(c.position.clone().add(new T.Vector3(0,10,0)));c.updateMatrixWorld();pass.update(c,0,true);
  assert.equal(renderer.calls||0,0);assert.equal(model.lacquer.uniforms.lacquerReady.value,0);
  c.copy(camera);c.updateMatrixWorld();pass.update(c,1);assert.equal(renderer.calls,1);assert.equal(model.lacquer.uniforms.lacquerReady.value,1);pass.dispose();
});
