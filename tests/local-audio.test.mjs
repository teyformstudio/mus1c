import test from 'node:test';import assert from 'node:assert/strict';
import {LocalAudioTrack} from '../src/local-audio.js';import {SoundDeck} from '../src/audio.js';
class Media{
  constructor(){this.listeners=new Map();this.duration=120;this.currentTime=0;this.paused=true;}
  addEventListener(type,callback){this.listeners.set(type,callback);}removeEventListener(type){this.listeners.delete(type);}
  load(){if(this.src)queueMicrotask(()=>this.listeners.get('loadedmetadata')?.());}
  removeAttribute(){this.src='';}pause(){this.paused=true;}play(){this.paused=false;return Promise.resolve();}
}
function fixture(){
  const nodes=[],urls=[],revoked=[],param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(){}});
  const node=()=>{const n={connections:[],gain:param(),frequency:param(),Q:param(),connect(other){this.connections.push(other);},disconnect(){this.connections=[];},start(){},stop(){this.stopped=true;},getByteTimeDomainData(data){data.fill(128);}};nodes.push(n);return n;};
  const context={destination:node(),currentTime:0,resume:async()=>{},createMediaElementSource(media){const n=node();n.media=media;return n;},createAnalyser:node,createGain:node,createBiquadFilter:node,createBufferSource:node,createOscillator:node,createMediaStreamDestination(){const n=node();n.stream={id:'audio-stream'};return n;}};
  const track=new LocalAudioTrack(context,{createMedia:()=>new Media(),urls:{createObjectURL(file){const url=`blob:${file.name}`;urls.push(url);return url;},revokeObjectURL(url){revoked.push(url);}}});
  return {track,context,node,nodes,urls,revoked};
}
const file=name=>({name,size:100});
test('local playback reads the same cached percussion timeline as export, without inserting any audio processing',async()=>{
  const {track,context}=fixture(),sr=12000,pcm=Float32Array.from({length:sr*3},(_,i)=>{const t=i/sr,age=t-.5;return age>=0&&age<.2?.7*Math.sin(2*Math.PI*96*age)*Math.exp(-age/.05):0;});let decodes=0;
  context.decodeAudioData=async()=>{decodes++;return {numberOfChannels:1,sampleRate:sr,getChannelData:()=>pcm};};
  await track.load({...file('Artist - Track.wav'),arrayBuffer:async()=>new ArrayBuffer(16)});
  const timeline=await track.prepareAnalysis();assert.equal(decodes,1);assert.equal(track.decoded,null,'large decoded PCM can be released after making the small timeline');
  await track.startLoop();track.media.currentTime=.56;assert.deepEqual(track.musicFeatures,timeline.sample(.56));assert(track.musicFeatures.pulse>0);assert.equal(decodes,1);
  assert.equal(track.source.connections[0],context.destination);assert.equal(track.source.connections.length,2);assert.equal(track.media.volume,1);assert.equal(track.media.playbackRate,1);
  track.stopLoop();assert.equal(track.musicFeatures.pulse,0);track.dispose();
});
test('starting a camera loop restarts loaded audio at unity level and original rate, while stopping releases audio looping',async()=>{
  const {track}=fixture();await track.load(file('Song.wav'));track.media.currentTime=43;assert(await track.startLoop());assert.equal(track.media.currentTime,0);assert(track.media.loop);assert(!track.media.paused);assert.equal(track.mode,'play');assert.equal(track.media.volume,1);assert.equal(track.media.playbackRate,1);track.stopLoop();assert(!track.media.loop);assert(track.media.paused);track.dispose();
});
test('local files play at unity volume and original rate through a direct output, with isolated capture and analysis branches',async()=>{
  const f=fixture(),{track,context}=f;await track.load(file('Artist - Song.mp3'));
  assert.deepEqual(track.metadata,{artist:'Artist',title:'Song'});assert.equal(track.media.volume,1);assert.equal(track.media.playbackRate,1);assert.equal(track.media.muted,false);
  assert.equal(track.source.connections[0],context.destination);assert.equal(track.source.connections[1],track.analyser);assert.equal(track.analyser.connections.length,0);
  const source=track.source,destination=context.createMediaStreamDestination();track.connectCapture(destination);assert.deepEqual(source.connections,[context.destination,track.analyser,destination]);
  track.setMode('play');assert(!track.media.paused);track.media.currentTime=37;track.setMode('pause');track.setMode('play');assert.equal(track.media.currentTime,37);
  assert.equal(track.media.volume,1);assert.equal(track.media.playbackRate,1);assert.equal(track.level(),0);
  const old=track.media;await track.load(file('New.wav'));assert(old.paused);assert(f.revoked.includes('blob:Artist - Song.mp3'));assert.equal(source.connections.length,0);assert.equal(track.info.mode,'stop');assert(track.media.paused);track.dispose();assert.equal(f.revoked.length,2);
});
test('winding seeks in both directions while the original recording is silent, and ends cleanly at each boundary',async()=>{
  const {track}=fixture();let ends=0;track.onEnded=()=>ends++;await track.load(file('Song.wav'));track.media.currentTime=40;
  track.setMode('forward');track.update(0);track.update(125);assert.equal(track.media.currentTime,41);assert(track.media.paused);
  track.setMode('rewind');track.update(200);track.update(325);assert.equal(track.media.currentTime,40);assert.equal(track.media.playbackRate,1);
  track.media.currentTime=.5;track.update(450);assert.equal(track.media.currentTime,0);assert.equal(track.mode,'stop');assert.equal(ends,1);
  track.setMode('forward');track.media.currentTime=119.5;track.update(500);track.update(625);assert.equal(track.mode,'stop');assert.equal(ends,2);
  await assert.rejects(track.load(file('Wrong.txt')),/WAV or MP3/);assert(track.loaded);track.dispose();
});
test('both real deck states control one copy of the track, while volume and balance never alter its signal',async()=>{
  const f=fixture(),sound=new SoundDeck();sound.context=f.context;sound.master=f.node();sound.panner=f.node();sound.mechanics=f.node();sound.noise={};sound.localTrack=f.track;
  await sound.load(file('Song.mp3'));
  const state={deck:0,volume:0,balance:1,transports:[{mode:'play',paused:false},{mode:'stop',paused:false}]};
  sound.syncTransport(state,'play',0);assert.equal(sound.activeDeck,0);assert.equal(f.track.mode,'play');assert.equal(f.track.media.volume,1);
  sound.sync(false,0,-1);sound.syncTransport(state,'volume',0);sound.syncTransport(state,'balance',0);assert.equal(f.track.mode,'play');assert.equal(f.track.media.playbackRate,1);assert.equal(f.track.media.volume,1);
  state.transports[1].mode='play';sound.syncTransport(state,'play',1);assert.equal(sound.activeDeck,1);assert.equal(f.track.mode,'play');
  state.transports[1].mode='rewind';sound.syncTransport(state,'rewind',1);assert.equal(f.track.mode,'rewind');assert.equal(sound.windingMode,'rewind');assert.equal(sound.windingSources.length,2);
  state.transports[1].mode='play';sound.syncTransport(state,'play',1);assert.equal(sound.windingSources.length,0);assert.equal(f.track.mode,'play');
  const stream=sound.getCaptureStream();assert.equal(stream.id,'audio-stream');assert(f.track.source.connections.includes(sound.captureDestination));assert(sound.mechanics.connections.includes(sound.captureDestination));
  assert.equal(sound.getCaptureStream(),stream);assert.equal(f.track.source.connections.filter(n=>n===sound.captureDestination).length,1);
  state.transports[1].paused=true;sound.syncTransport(state,'pause',1);assert.equal(f.track.mode,'pause');sound.localTrack.dispose();
});

const emptyDecoded=()=>({numberOfChannels:1,sampleRate:12000,getChannelData:()=>new Float32Array(36000)});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('loading awaits the single offline analysis; deck Play waits and an intervening Pause cancels deferred playback',async()=>{
  const {track,context}=fixture();let resolveDecode,decodes=0;
  context.decodeAudioData=()=>{decodes++;return new Promise(resolve=>{resolveDecode=resolve;});};
  let ready=false;const loading=track.load({...file('Pending.wav'),arrayBuffer:async()=>new ArrayBuffer(16)}).then(value=>{ready=true;return value;});
  await flush();assert(!ready);assert(track.info.analysing);assert(track.media.paused);
  track.setMode('play');assert(track.media.paused,'no playback before BPM/phase are available');track.setMode('pause');
  resolveDecode(emptyDecoded());assert(await loading);assert.equal(track.info.analysing,false);assert(track.media.paused,'cancelled Play cannot run later');
  await track.startLoop();track.stopLoop();await track.startLoop();assert.equal(decodes,1,'loops and deck actions reuse the same precomputed clock');assert(!track.media.paused);track.dispose();
});
test('replacing a track during analysis cancels both its pending load and camera-loop playback without starting the replacement',async()=>{
  const {track,context,revoked}=fixture();let resolveDecode;
  context.decodeAudioData=()=>new Promise(resolve=>{resolveDecode=resolve;});
  const loading=track.load({...file('Old.wav'),arrayBuffer:async()=>new ArrayBuffer(16)});await flush();
  const old=track.media,looping=track.startLoop();await track.load(file('New.mp3'));assert(track.media.paused);
  resolveDecode(emptyDecoded());assert.equal(await loading,false);assert.equal(await looping,false);assert(track.media.paused);assert(!track.media.loop);assert(old.paused);assert.equal(revoked.filter(u=>u==='blob:Old.wav').length,1);track.dispose();
});
