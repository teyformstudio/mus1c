import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createLavaGlow} from '../src/lava-glow.js';
test('lava halo has no billboard rectangle or alpha texture, cannot write opaque depth, and discards its edge',()=>{
  const glow=createLavaGlow(.12,.26),positions=glow.geometry.attributes.position;
  assert(glow.isMesh&&!glow.isSprite);assert.equal(glow.material.blending,THREE.AdditiveBlending);assert.equal(glow.material.depthWrite,false);assert.equal(glow.material.transparent,true);assert(!glow.material.map);
  for(let index=0;index<positions.count;index++)assert(Math.hypot(positions.getX(index),positions.getY(index))<=1.000001);
  assert.equal(glow.scale.x,.06);assert.equal(glow.scale.y,.13);assert(glow.material.fragmentShader.includes('discard'));assert(!glow.material.fragmentShader.includes('texture2D'));glow.geometry.dispose();glow.material.dispose();
});
