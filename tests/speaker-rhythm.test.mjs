import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {speakerBeatWave,createSpeakerRhythm} from '../src/speaker-rhythm.js';
import {musicStyles} from '../src/art-presets.js';

test('each 140 BPM beat produces one short ring per real speaker, fades before the next beat and never builds a tunnel',()=>{
  const parent=new T.Group(),speakers=[-.207,.207].map(x=>({position:new T.Vector3(x,.078,.020),radius:.060})),rhythm=createSpeakerRhythm({parent,speakers}),period=60/140,geometry=rhythm.rings[0].mesh.geometry;
  for(let id=0;id<11;id++){
    rhythm.setStyle(musicStyles[id],id);
    for(let b=0;b<100;b++)for(const phase of [0,.12,.45,.70,.80,.99]){
      const age=phase*period,response={beatAge:age,beatPeriod:period,beatId:b+1,kickActivity:1,strength:1,pulse:Math.exp(-age/.105),energy:.5,rhythmPhase:phase};
      rhythm.update(b*period+age,response);const w=speakerBeatWave(response);
      assert.equal(rhythm.rings.filter(r=>r.mesh.visible).length,phase<.75?2:0);assert.equal(rhythm.rings.length,2);
      if(phase<.78){assert(w.travel<=.028);assert(rhythm.rings.every(r=>r.mesh.scale.x<=r.emitter.radius*1.48));assert(rhythm.rings.every(r=>r.mesh.material.depthTest&&!r.mesh.material.depthWrite));}
      assert.equal(rhythm.rings[0].mesh.geometry,geometry);assert.equal(rhythm.audit().continuousMusicMarks,18);assert(rhythm.dots.geometry.attributes.position.array.every(Number.isFinite));
    }
    const response={beatAge:.071,beatPeriod:period,kickActivity:1,strength:1,energy:.3,pulse:.6,rhythmPhase:.071/period};rhythm.update(20,response);
    const snapshot=Array.from(rhythm.dots.geometry.attributes.position.array);rhythm.update(1,{});rhythm.update(20,response);assert.deepEqual(Array.from(rhythm.dots.geometry.attributes.position.array),snapshot,'seek and MP4 use the same analytic motion');
  }
  rhythm.update(21,{});assert(!rhythm.group.visible);assert.equal(rhythm.audit().continuousMusicMarks,0);rhythm.dispose();assert.equal(parent.children.length,0);
});
