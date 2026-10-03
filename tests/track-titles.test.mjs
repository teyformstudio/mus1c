import test from 'node:test';import assert from 'node:assert/strict';
import {createTrackTitles,titlePhase} from '../src/track-titles.js';
import {readTrackMetadata} from '../src/track-metadata.js';
import {exportAudioSlice,clipFadeGain} from '../src/audio-samples.js';

test('a cached title atlas accepts real names safely, refreshes only for a new track and repeats on the MP4 clock',()=>{
  const draws=[];let canvases=0;const context={clearRect(){},measureText:text=>({width:text.length*50}),fillText(...args){draws.push(args);}};
  const titles=createTrackTitles({createCanvas(){canvases++;return {getContext:()=>context};}});
  titles.setTrack({artist:'Artist\nName',title:'A <real> & special title'});assert(titles.active);assert.equal(canvases,1);
  assert.equal(draws[0][0],'Artist Name');assert.equal(draws[1][0],'A <real> & special title');
  titles.setTrack({artist:'Artist Name',title:'A <real> & special title'});assert.equal(canvases,1);
  for(const time of [0,4.999,5,10,15,30,90]){const p=titlePhase(time);assert(p.phase>=0&&p.phase<5);assert.equal(p.variation,Math.floor(time/5)%3);}
  assert.deepEqual(titlePhase(5),{phase:0,variation:1});assert.deepEqual(titlePhase(15),{phase:0,variation:0});
  titles.setTrack(null);assert(!titles.active);titles.dispose();
});

test('MP3 ID3 artist and title override the filename locally, while malformed tags fall back safely',async()=>{
  const encoder=new TextEncoder(),frames=[];
  for(const [id,value]of [['TPE1','Real Artist'],['TIT2','Real Song']]){const payload=encoder.encode('\x03'+value),header=new Uint8Array(10);header.set(encoder.encode(id));new DataView(header.buffer).setUint32(4,payload.length);frames.push(header,payload);}
  const size=frames.reduce((n,f)=>n+f.length,0),header=Uint8Array.from([73,68,51,3,0,0,0,0,size>>7,size&127]),file=new Blob([header,...frames]);file.name='wrong-name.mp3';
  assert.deepEqual(await readTrackMetadata(file),{artist:'Real Artist',title:'Real Song'});
  const bad=new Blob([header]);bad.name='Fallback Artist - Fallback Song.mp3';assert.deepEqual(await readTrackMetadata(bad),{artist:'Fallback Artist',title:'Fallback Song'});
});

test('stereo tail gain is confined to selected clip duration, has smooth endpoints and never mutates the recording',()=>{
  const source=[Float32Array.from({length:20},()=>.4),Float32Array.from({length:20},()=>-.2)],buffer={sampleRate:10,numberOfChannels:2,length:20,getChannelData:c=>source[c]};
  for(const duration of [30,60,90,83.137]){
    const before=exportAudioSlice(buffer,Math.round((duration-6)*10),5,duration);assert.deepEqual([...before.data],Array.from({length:5},()=>[source[0][0],source[1][0]]).flat());
    const tail=exportAudioSlice(buffer,Math.round((duration-3)*10),15,duration);for(let i=0;i<15;i++)assert(Math.abs(tail.data[i*2+1]/tail.data[i*2]+.5)<1e-7);
    assert.equal(clipFadeGain(duration-5,duration),1);assert.equal(clipFadeGain(duration,duration),0);
    assert(Math.abs((clipFadeGain(duration-5+.0001,duration)-1)/.0001)<1e-7);assert(clipFadeGain(duration-.0001,duration)/.0001<1e-7);
  }
  assert(source[0].every(x=>x===source[0][0]));assert.equal(clipFadeGain(1,2),.5);
});
