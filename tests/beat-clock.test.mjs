import test from 'node:test';
import assert from 'node:assert/strict';
import {trackBeatClock} from '../src/beat-clock.js';
import {createMusicTimeline} from '../src/music-analysis.js';

function pattern(bpm,duration=180){
  const beat=60/bpm,events=[];
  for(let bar=0;.37+bar*4*beat<duration;bar++)for(const p of [0,1,1.75,2.5,3,3.25]){
    const time=.37+(bar*4+p)*beat;if(time<duration)events.push({time,strength:1,id:events.length+1});
  }
  return events;
}

test('fractional tempi and broken kick/snare patterns get a steady clock with no accumulated drift over three minutes',()=>{
  for(const bpm of [80,97,123.456,128,174,188]){
    const events=pattern(bpm),clock=trackBeatClock(events,{bpm:bpm*.995,confidence:.8},180);
    assert(Math.abs(clock.bpm-bpm)<.015,`tempo ${bpm}: ${clock.bpm}`);assert(clock.confidence>.4);
    assert(clock.beats.length>150);assert(clock.steady);
    for(const b of clock.beats){const phase=(b.time-.37)/(60/bpm);assert(Math.abs(phase-Math.round(phase))<.008,`no phase drift at ${b.time}`);}
    assert.equal(trackBeatClock([],{},10).beats.length,0);
  }
});

test('the beat clock survives missing kicks, starts full motion at the first kick, and settles into subdued rhythm in a breakdown',()=>{
  const events=pattern(120,20),clock=trackBeatClock(events,{bpm:120,confidence:.9,anchor:1},20);
  const kicks=[1,1.75,2.5,3.25,4,4.75].map((time,i)=>({time,strength:1,id:i+1}));
  const timeline=createMusicTimeline({duration:20,rate:100,rms:new Float32Array(2000).fill(.12),events,kicks,clock});
  for(let t=0;t<1;t+=1/120){const sample=timeline.sample(t);assert.equal(sample.kickActivity,0);assert(sample.pulse<=.071);}
  assert(timeline.sample(1.04).pulse>.5,'one-time anchoring starts the rhythmic animation at the first kick');
  const missingBeat=clock.beats.find(b=>b.time>2&&b.time<4&&!kicks.some(k=>Math.abs(k.time-b.time)<.15));
  assert(missingBeat);assert(timeline.sample(missingBeat.time+.001).pulse>.8,'the next rhythmic pulse needs no new sound attack');
  assert(timeline.sample(9).kickActivity<.001);assert(timeline.sample(9).strength<.072,'snare and overall loudness cannot keep full animation alive');
  const quietPeak=clock.beats.find(b=>b.time>10);assert(timeline.sample(quietPeak.time+.001).pulse>.06,'subdued movement still follows tempo');
  const withoutKick=createMusicTimeline({duration:20,rate:100,rms:new Float32Array(2000).fill(.9),events,kicks:[],clock});
  for(let t=0;t<20;t+=.03)assert(withoutKick.sample(t).pulse<=.071,'a loud track without kick remains subdued');
  const repeat=timeline.sample(21.04),original=timeline.sample(1.04);
  assert.equal(repeat.beatId,original.beatId+timeline.beats.length);assert.equal(repeat.kickId,original.kickId+events.length);
  for(const key of ['pulse','clockPulse','strength','kickActivity','kickPulse','rhythmPhase'])assert(Math.abs(repeat[key]-original[key])<1e-10);

});

test('a mistaken preliminary tempo cannot exclude the right hypothesis, and later off-grid kicks never change the frozen clock',()=>{
  const bpm=132.72,period=60/bpm,duration=240,events=Array.from({length:Math.floor(duration/period)},(_,i)=>({time:.29+i*period,strength:1,id:i+1}));
  const clock=trackBeatClock(events,{bpm:90,confidence:.5,anchor:.29},duration);
  assert(Math.abs(clock.bpm-bpm)<.005);assert.equal(clock.anchor,.29);assert(Object.isFrozen(clock));assert(Object.isFrozen(clock.beats));
  const kicks=[.29,.29+period,52.073,78.13,139.279].map((time,i)=>({time,strength:1,id:i+1}));
  const timeline=createMusicTimeline({duration,rate:100,rms:new Float32Array(duration*100).fill(.12),events,kicks,clock});
  for(const t of [51,52.12,78.13,78.17,140,239]){
    const expected=((t-.29)/period)%1,s=timeline.sample(t);assert(Math.abs(s.rhythmPhase-expected)<1e-9);
    assert.equal(s.activationId,kicks[0].id,'later kicks adjust intensity only');
    assert(Math.abs(s.pulse-s.clockPulse*s.strength)<1e-12,'no extra off-grid visual pulse');
  }
  for(let i=1;i<clock.beats.length;i++)assert(Math.abs(clock.beats[i].time-clock.beats[i-1].time-period)<1e-12);
});
