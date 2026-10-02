import test from 'node:test';
import assert from 'node:assert/strict';
import {installDOM} from './support.mjs';
import {labelMaterial} from '../src/materials.js';

test('identical labels share the full-resolution image but retain independent materials',()=>{
  installDOM();const textureCache=new Map();
  const a=labelMaterial('HIGH BIAS',{aspect:16.5,textureCache}),b=labelMaterial('HIGH BIAS',{aspect:16.5,textureCache});
  assert.notEqual(a,b);assert.equal(a.map,b.map);assert.equal(a.map.image.width,1024);assert.equal(a.map.image.height,62);
  a.opacity=.4;assert.equal(b.opacity,1);assert.equal(a.transparent,true);assert.equal(a.depthWrite,false);
  for(const options of [{color:'#ff0000'},{background:'#000000'},{font:'700 66px Arial'},{aspect:8}]){
    const other=labelMaterial('HIGH BIAS',{aspect:16.5,textureCache,...options});assert.notEqual(other.map,a.map);other.dispose();
  }
  const lit=labelMaterial('HIGH BIAS',{aspect:16.5,textureCache,lit:true});assert.equal(lit.map,a.map);assert(lit.isMeshBasicMaterial);assert(b.isMeshStandardMaterial);
  a.dispose();b.dispose();lit.dispose();for(const texture of textureCache.values())texture.dispose();
});
