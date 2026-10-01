import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createAirDust} from '../src/air-dust.js';

test('air particles have varied sizes and remain on the interior side of both walls throughout the bounded drift',()=>{
  const air=createAirDust({roomCorner:new T.Vector3(-.315,0,-.4),wallRight:new T.Vector3(1,0,0),wallNormal:new T.Vector3(0,0,1),warmLight:new T.Vector3(1,.4,0),coolLight:new T.Vector3(0,.2,0)});
  const p=air.points.geometry.attributes.position,s=air.points.geometry.attributes.aSize;
  let small=0,large=0;
  for(let i=0;i<p.count;i++){
    assert(p.getX(i)-.085/2-.012>0);assert(p.getZ(i)-.085/2-.010>0);
    assert(p.getY(i)>=0&&p.getY(i)<1);
    if(s.getX(i)<.008)small++;else large++;
  }
  assert(small>1800&&large>150);assert(large<350);
  assert.equal(air.points.material.depthWrite,false);assert.equal(air.points.frustumCulled,false);
  air.dispose();
});

test('the optional air draw uses the current camera, depth target and framebuffer dimensions',()=>{
  const air=createAirDust({roomCorner:new T.Vector3(),wallRight:new T.Vector3(1,0,0),wallNormal:new T.Vector3(0,0,1),warmLight:new T.Vector3(),coolLight:new T.Vector3()});
  const depth=new T.Texture(),camera=new T.PerspectiveCamera(30,4/3,.01,8),draws=[];
  const renderer={getDrawingBufferSize:v=>v.set(900,675),render:(scene,camera)=>draws.push({scene,camera})};
  air.render(renderer,camera,depth,1.1);assert.equal(draws.length,0);
  air.setEnabled(true);air.render(renderer,camera,depth,1.1);
  assert.equal(draws.length,1);assert.equal(draws[0].camera,camera);assert.equal(draws[0].scene,air.scene);
  const u=air.points.material.uniforms;
  assert.equal(u.uDepth.value,depth);assert.equal(u.uFocus.value,1.1);assert.deepEqual(u.uViewport.value.toArray(),[900,675]);assert.equal(u.uNear.value,.01);assert.equal(u.uFar.value,8);
  air.setEnabled(false);air.render(renderer,camera,depth,2);assert.equal(draws.length,1);
  air.dispose();depth.dispose();
});
