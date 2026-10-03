import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createMusicArt} from '../src/music-art.js';import {artPresets,musicStyles} from '../src/art-presets.js';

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

test('all eleven styles have different music forms, appear only on strong attacks and use their own real object emitters',()=>{
  const scene=new T.Scene(),parent=new T.Group(),lamp=new T.Group(),coffee=new T.Group(),display=new T.Group(),desk=new T.Group();scene.add(parent,lamp,coffee,display,desk);
  parent.position.x=.3;coffee.position.set(.8,0,.15);display.position.set(.8,.1,-.2);desk.position.set(.3,0,.25);
  const extras=[{kind:'coffee',parent:coffee,position:new T.Vector3(0,.08,0),radius:.027},{kind:'display',parent:display,position:new T.Vector3(),radius:.1},{kind:'desk',parent:desk,position:new T.Vector3(),radius:.06}];
  const art=createMusicArt({parent,speakers:[{position:new T.Vector3(-.2,.08,.02),radius:.06},{position:new T.Vector3(.2,.08,.02),radius:.06}],lava:{parent:lamp,position:new T.Vector3(0,.35,0),radius:.02},extras});
  const shapes=new Set(),paths=new Set();
  for(const [id,style]of Object.entries(musicStyles)){
    art.setStyle(style);for(let i=0;i<30;i++)art.update(i/30,{energy:1,pulse:.12});assert(!art.group.visible,'held loudness has no drawn emissions');
    art.update(1,{energy:.8,pulse:.9,beatId:1,beatAge:.01,strength:.95});art.update(1.1,{energy:.8,pulse:.25,beatId:1,beatAge:.11,strength:.95});assert(art.group.visible,`style ${id} has a visible beat animation`);
    const stroke=art.strokes.find(s=>s.mesh.visible);assert(stroke);shapes.add(art.dots.material.uniforms.inkShape.value);paths.add(JSON.stringify([...stroke.p]));
    if(id==='2')assert.equal(art.emitters[stroke.source].kind,'coffee');if(id==='6')assert.equal(art.emitters[stroke.source].kind,'desk');if(id==='7')assert.equal(art.emitters[stroke.source].kind,'display');
    art.reset();
  }
  assert.equal(shapes.size,11);assert.equal(paths.size,11);art.dispose();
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

test('seven styles have distinct mark shapes, trajectories and forms, and lamp effects follow the real cap',()=>{
  const scene=new T.Scene(),parent=new T.Group(),lamp=new T.Group();parent.position.set(.23,0,0);parent.rotation.y=.19;lamp.position.set(-.22,0,-.15);scene.add(parent,lamp);scene.updateMatrixWorld(true);
  const speakers=[-.207,.207].map(x=>({position:new T.Vector3(x,.078,.020),radius:.060})),lava={parent:lamp,position:new T.Vector3(0,.35,.005),radius:.018},art=createMusicArt({parent,speakers,lava});
  const expected=parent.worldToLocal(lamp.localToWorld(lava.position.clone()));assert(art.emitters[2].position.distanceTo(expected)<1e-12);
  const shapes=new Set(),paths=new Set();
  for(const style of Object.values(artPresets)){
    art.setStyle(style);art.update(0,{energy:0,pulse:0});for(let f=1;f<=15;f++)art.update(f/30,{energy:.72,pulse:f===2?.85:.04});
    const a=art.audit();assert.equal(a.musicArtStyle,style.animation);assert(a.musicInkDots>0&&a.musicInkStrokes>0);shapes.add(art.dots.material.uniforms.inkShape.value);
    paths.add(JSON.stringify(Array.from(art.strokes.find(s=>s.mesh.visible).p).map(x=>Math.round(x*10000))));
    if([3,4,5,8].includes(Number(Object.keys(artPresets).find(id=>artPresets[id]===style))))assert(a.musicInkLavaMarks>0);
    const original=Array.from(art.dots.geometry.attributes.position.array);art.update(.7,{energy:.72,pulse:.04});assert.notDeepEqual(Array.from(art.dots.geometry.attributes.position.array),original);
    assert(art.dots.geometry.attributes.position.array.every(Number.isFinite));assert(art.strokes.every(s=>s.p.every(Number.isFinite)));
  }
  assert.equal(shapes.size,7);assert.equal(paths.size,7);
  art.setStyle(artPresets[9]);art.update(0,{energy:.72,pulse:0});art.update(.2,{energy:.72,pulse:.8});for(const s of art.strokes)assert.equal(s.mesh.rotation.x+s.mesh.rotation.y+s.mesh.rotation.z,0,'switching styles clears orbital transforms');art.dispose();
});
