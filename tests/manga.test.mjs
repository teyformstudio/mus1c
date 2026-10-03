import test from 'node:test';import assert from 'node:assert/strict';
import {createMusicResponse} from '../src/manga.js';import {createAudioMeter} from '../src/audio-samples.js';

test('visual analysis retains dynamics above a full VU meter and never changes the original samples',()=>{
  const samples=Float32Array.from({length:96000},(_,index)=>index<48000?.12:.32),before=samples.slice();
  const buffer={sampleRate:48000,numberOfChannels:1,length:samples.length,getChannelData:()=>samples},meter=createAudioMeter(buffer);
  assert.equal(meter(.25),1);assert.equal(meter(1.25),1);assert(Math.abs(meter.rms(.25)-.12)<1e-6);assert(Math.abs(meter.rms(1.25)-.32)<1e-6);assert.equal(meter.rms(3.25),meter.rms(1.25));assert.deepEqual(samples,before);
});

test('musical ink accents have attack and release, remain bounded and repeat on the exported timeline',()=>{
  const samples=Array.from({length:180},(_,frame)=>frame%30<5?.32:.07),take=()=>{
    const response=createMusicResponse();return samples.map((rms,frame)=>response(frame/30,rms,{pulse:frame%30<5?.8*Math.exp(-(frame%30)/3):0}));
  },first=take(),second=take();assert.deepEqual(first,second);
  assert(first.some(frame=>frame.pulse>.3));assert(first.every(frame=>frame.energy>=0&&frame.energy<=1&&frame.pulse>=0&&frame.pulse<=1));
  const response=createMusicResponse();response(0,0);const attack=response(1/30,.25,{pulse:.9});assert(attack.energy>0&&attack.pulse>0);
  let released;for(let frame=2;frame<150;frame++)released=response(frame/30,0);assert(released.energy<1e-8);assert.equal(released.pulse,0);
  assert.deepEqual(response(0,.2),{energy:1-Math.exp(-1),pulse:0},'a fresh capture starts from its own zero-based timeline');
  assert.equal(response(.033,.9).pulse,0,'a loud sound without a detected drum attack creates no visual accent');
});
