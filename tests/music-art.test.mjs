import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createMusicArt} from '../src/music-art.js';import {artPresets} from '../src/art-presets.js';

function fixture(){const parent=new T.Group();parent.position.set(.8,.12,-.2);parent.rotation.y=-.13;const speakers=[-.207,.207].map(x=>({position:new T.Vector3(x,.078,.020),radius:.060}));const art=createMusicArt({parent,speakers});art.setStyle(artPresets[9]);return {parent,speakers,art};}
function snapshot(art){return {dots:Array.from(art.dots.geometry.attributes.position.array),alphas:Array.from(art.dots.geometry.attributes.inkAlpha.array),strokes:art.strokes.map(s=>({visible:s.mesh.visible,positions:Array.from(s.p),start:s.mesh.material.uniforms.inkStart.value,end:s.mesh.material.uniforms.inkEnd.value})),audit:art.audit()};}
function play(art){for(let frame=0;frame<=90;frame++){const seconds=frame/30;art.update(seconds,{energy:.65,pulse:frame%15===2?.8:.06},1080);}return snapshot(art);}

test('ink emerges from both real grilles, inherits recorder transforms and obeys scene depth',()=>{
  const {parent,speakers,art}=fixture();art.update(0,{energy:0,pulse:0});art.update(.033,{energy:.65,pulse:.8});art.update(.10,{energy:.65,pulse:.06});parent.updateMatrixWorld(true);
  assert(art.audit().musicInkDots>12);assert(art.audit().musicInkStrokes>=2);assert(art.group.visible);assert.equal(art.group.parent,parent);
  const positions=art.dots.geometry.attributes.position.array,alphas=art.dots.geometry.attributes.inkAlpha.array,used=new Set();
  for(let i=0;i<alphas.length;i++)if(alphas[i]>0){const p=new T.Vector3().fromArray(positions,i*3),s=speakers[p.x<0?0:1];used.add(s.position.x);assert(Math.abs(p.x-s.position.x)<.075);assert(p.z>s.position.z);assert(p.y>.015&&p.y<.16);}
  assert.equal(used.size,2);assert(art.dots.material.depthTest);assert(!art.dots.material.depthWrite);
  for(const s of art.strokes)if(s.mesh.visible){assert(s.mesh.material.depthTest);assert(!s.mesh.material.depthWrite);assert(s.mesh.material.uniforms.inkEnd.value>0);assert(s.p.every(Number.isFinite));}
  assert(art.group.matrixWorld.equals(parent.matrixWorld));art.dispose();assert.equal(parent.children.length,0);
});

test('music marks replay exactly on the export timeline and remain bounded through long music',()=>{
  const {art}=fixture(),first=play(art);assert(first.audit.musicInkDots>0);assert(first.audit.musicInkStrokes>0);
  const geometry=art.dots.geometry,strokeGeometry=art.strokes.map(s=>s.mesh.geometry);art.update(0,{energy:0,pulse:0});const replay=play(art);assert.deepEqual(replay,first);
  for(let frame=91;frame<2700;frame++){art.update(frame/30,{energy:.92,pulse:frame%9===1?.95:.03});assert(art.audit().musicInkDots<=160);assert(art.audit().musicInkStrokes<=6);}
  assert.equal(art.dots.geometry,geometry);assert.deepEqual(art.strokes.map(s=>s.mesh.geometry),strokeGeometry);assert(art.dots.geometry.attributes.position.array.every(Number.isFinite));art.dispose();
});

test('quiet music clears the ink naturally and photographic styles release every mark',()=>{
  const {art}=fixture();for(let i=0;i<10;i++)art.update(i/30,{energy:.65,pulse:i===2?.8:.06});assert(art.group.visible);
  for(let i=10;i<100;i++)art.update(i/30,{energy:0,pulse:0});assert(!art.group.visible);assert.equal(art.audit().musicInkDots,0);assert.equal(art.audit().musicInkStrokes,0);
  art.setStyle(undefined);art.update(4,{energy:1,pulse:1});assert(!art.audit().speakerInk);assert(!art.group.visible);
  for(const style of Object.values(artPresets)){art.setStyle(style);art.update(0,{energy:.7,pulse:0});art.update(.033,{energy:.7,pulse:.8});assert(art.audit().speakerInk);assert(art.group.visible);}
  art.dispose();
});
