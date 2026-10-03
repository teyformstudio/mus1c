import test from 'node:test';import assert from 'node:assert/strict';
import {analyseMusicPCM,analyseMusicBuffer} from '../src/music-analysis.js';
const sr=12000;
function recording(duration,{kicks=[],snares=[],tones=true}={}){
  const data=new Float32Array(sr*duration);let seed=42;
  const noise=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2147483648-1;};
  for(let i=0;i<data.length;i++){
    const t=i/sr;data[i]=tones?.055*Math.sin(2*Math.PI*76*t)+.03*Math.sin(2*Math.PI*440*t):0;
    for(const [at,amp=.65,hz=100]of kicks){const age=t-at;if(age>=0&&age<.20)data[i]+=amp*Math.sin(2*Math.PI*(hz*age-140*age*age))*Math.exp(-age/.045)*Math.min(age/.003,1);}
    for(const [at,amp=.28]of snares){const age=t-at;if(age>=0&&age<.10)data[i]+=amp*noise()*Math.exp(-age/.025)*Math.min(age/.001,1);}
  }
  return data;
}
test('low-band attack detection rejects held bass, volume swells and weak kicks while preserving strong off-grid accents',()=>{
  const strong=[.5,1.2,2.05,3.4,4.1,5.25],weak=[.9,1.8,2.6,3.8,4.6];
  const data=recording(7,{kicks:[...strong.map(t=>[t,.70]),...weak.map(t=>[t,.08])]}),before=data.slice(),timeline=analyseMusicPCM([data],sr);
  for(const at of strong)assert(timeline.events.some(e=>Math.abs(e.time-at)<.028),`strong hit ${at} is timed accurately`);
  for(const at of weak)assert(!timeline.events.some(e=>Math.abs(e.time-at)<.06),`weak hit ${at} cannot trigger an effect`);
  assert.equal(timeline.kicks.length,strong.length);assert.deepEqual(data,before);
  const steady=Float32Array.from({length:sr*9},(_,i)=>{const t=i/sr;return (.2+.015*Math.sin(t*1.5))*Math.sin(2*Math.PI*92*t);});
  assert.equal(analyseMusicPCM([steady],sr).events.filter(e=>e.time>.2).length,0);
});
test('very loud snares and midrange notes cannot activate full rhythmic animation without a 60–120 Hz kick',()=>{
  const data=recording(8,{tones:false,kicks:[[1,.80,450],[3,.9,800],[5,.8,300]],snares:[[2,.8],[4,.8],[6,.8]]}),timeline=analyseMusicPCM([data],sr);
  assert(timeline.events.length>=3,'other percussion remains available for visual art');
  assert.equal(timeline.kicks.length,0);for(let t=0;t<8;t+=.03)assert(timeline.sample(t).kickActivity===0);
});
test('a syncopated 174 BPM drum-and-bass break retains kick and snare accents and finds its fast tempo',()=>{
  const beat=60/174,kicks=[],snares=[];
  for(let bar=0;bar<12;bar++){const start=.5+bar*4*beat;for(const p of [0,1.75,2.5,3.25])kicks.push([start+p*beat]);for(const p of [1,3])snares.push([start+p*beat]);}
  const timeline=analyseMusicPCM([recording(20,{kicks,snares})],sr);
  assert(Math.abs(timeline.bpm-174)<2);assert(timeline.confidence>.35);
  for(const [at]of kicks)assert(timeline.events.some(e=>Math.abs(e.time-at)<.035),`syncopated kick ${at} survives`);
  for(const [at]of snares)assert(timeline.events.some(e=>Math.abs(e.time-at)<.035),`snare ${at} survives`);
  assert(timeline.kicks.length>=kicks.length*.95);
  const intervals=timeline.beats.slice(1).map((b,i)=>b.time-timeline.beats[i].time);assert(Math.max(...intervals)-Math.min(...intervals)<1e-9);
  // An absent kick on a grid beat does not stop the predicted rhythm.
  const beatWithoutKick=timeline.beats.find(b=>b.time>1&&b.time<4&&!timeline.kicks.some(k=>Math.abs(k.time-b.time)<.10));
  assert(beatWithoutKick);assert(timeline.sample(beatWithoutKick.time+.001).pulse>.5);
});
test('asynchronous live analysis and deterministic export sampling share one timeline and ignore stereo polarity cancellation',async()=>{
  const left=recording(5,{kicks:[[.5],[1.2],[2.5],[3.8]]}),right=left.map(v=>-v),buffer={numberOfChannels:2,sampleRate:sr,getChannelData:i=>i?right:left};
  const live=await analyseMusicBuffer(buffer),exported=analyseMusicPCM([left,right],sr);
  assert.deepEqual(live.events,exported.events);
  for(let i=0;i<300;i++){const t=i/30;assert.deepEqual(live.sample(t),exported.sample(t));}
  assert.equal(live.sample(5.55).kickId,live.sample(.55).kickId+live.events.length);assert(live.sample(.55).pulse>0);
});

test('rounded, rumbling, distorted and bright 140 BPM techno kicks animate every beat without drift',()=>{
  const bpm=140,period=60/bpm,duration=24,onsets=Array.from({length:54},(_,i)=>.5+i*period);
  for(const [name,decay,distortion,bright]of [['rounded',.35,1,0],['rumble',.60,1,0],['distorted',.60,3,0],['bright mix',.35,2,.40]]){
    const data=new Float32Array(sr*duration);
    for(const at of onsets)for(let j=0;j<sr*Math.min(1.1,decay*5)&&Math.floor(at*sr)+j<data.length;j++){
      const age=j/sr,attack=Math.min(1,age/.012),phase=2*Math.PI*(64*age+36*.026*(1-Math.exp(-age/.026)));
      const kick=.65*attack*Math.sin(phase)*Math.exp(-age/decay);
      data[Math.floor(at*sr)+j]+=Math.tanh(kick*distortion)/distortion+bright*attack*(Math.sin(2*Math.PI*900*age)+Math.sin(2*Math.PI*1700*age))*.5*Math.exp(-age/.055);
    }
    const timeline=analyseMusicPCM([data],sr);
    assert(Math.abs(timeline.bpm-bpm)<.15,`${name}: ${timeline.bpm} BPM`);
    assert(timeline.kicks.length>=onsets.length*.93,`${name}: ${timeline.kicks.length}/${onsets.length} accepted kicks`);
    for(const beat of timeline.beats.filter(b=>b.time>1&&b.time<23.3)){
      assert(timeline.sample(beat.time+.006).pulse>.85,`${name}: full pulse on beat ${beat.id}`);
      assert(Math.abs(beat.time-onsets.reduce((a,b)=>Math.abs(b-beat.time)<Math.abs(a-beat.time)?b:a))<.035,`${name}: grid stays in phase`);
      assert(timeline.sample(beat.time+period*.90).pulse<.05,`${name}: pulse ends before next beat`);
    }
  }
});
