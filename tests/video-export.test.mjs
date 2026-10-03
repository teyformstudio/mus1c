import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createVideoExporter,exportDuration,audioSlice,videoDimensions} from '../src/video-export.js';
import {bindSceneUI} from '../src/scene-ui.js';import {createCameraController} from '../src/camera.js';import {installDOM,Element} from './support.mjs';
const buffer={numberOfChannels:2,length:8,sampleRate:8,getChannelData:c=>Float32Array.from({length:8},(_,i)=>(c?-.5:.25)+i*.01)};
test('duration presets preserve full audio length, sample copying preserves levels and channels across loops, and dimensions stay even',()=>{
  for(const value of [30,60,90])assert.equal(exportDuration(value,{duration:12}),value);assert.equal(exportDuration('full',{duration:83.137}),83.137);assert.throws(()=>exportDuration(10,{duration:12}));assert.throws(()=>exportDuration(30,null));
  const slice=audioSlice(buffer,6,5);assert.deepEqual([...slice.data],[6,7,0,1,2].flatMap(index=>[buffer.getChannelData(0)[index],buffer.getChannelData(1)[index]]));assert.equal(slice.format,'f32');assert.equal(slice.timestamp,.75);
  for(const aspect of [16/9,4/3,9/16,32/9]){const {width,height}=videoDimensions(aspect);assert(Math.max(width,height)<=1920&&Math.min(width,height)<=1080);assert.equal(width%2,0);assert.equal(height%2,0);assert(Math.abs(width/height-aspect)<.004);}
  assert.deepEqual(videoDimensions('landscape'),{width:1920,height:1080});assert.deepEqual(videoDimensions('portrait'),{width:1080,height:1920});assert.deepEqual(videoDimensions(9/16),{width:1080,height:1920});
  for(const invalid of ['square',0,-1,NaN,Infinity])assert.throws(()=>videoDimensions(invalid));
});
function fixture({fail=false}={}){
  const calls=[],states=[],cameraRig={camera:{aspect:16/9},snapshot:()=>({saved:true}),cancel:()=>calls.push('cancel-camera'),applyFrame:value=>calls.push(['pose',value.time]),restore:value=>calls.push(['restore',value.saved])};
  const sound={trackInfo:{duration:.12},trackFile:new Blob(['recording']),activeDeck:1,decodeTrack:async()=>buffer,startLoop:async()=>calls.push('audio-start'),stopLoop:()=>calls.push('audio-stop')};
  const model={state:{deck:0},transport:(action,deck)=>calls.push([action,deck])};
  const encoder={addVideo:async(time,duration)=>{calls.push(['video',time,duration]);if(fail)throw new Error('encoder failed');},addAudioPacket:async value=>calls.push(['audio',value.timestamp,value.data.length]),finish:async()=>calls.push('finish'),cancel:async()=>calls.push('cancel-encoder'),blob:()=>new Blob(['mp4'])};
  const exporter=createVideoExporter({renderer:{domElement:{}},cameraRig,sound,model,loop:{beginCapture:(w,h)=>{calls.push(['capture',w,h]);return {render:(time,level,rms,features)=>calls.push(['render',time,level,features]),close:()=>calls.push('close-capture')};}},savePicker:null,loadBackend:async()=>({prepareExportAudio:async file=>{assert.equal(file,sound.trackFile);calls.push('prepare-original');return {sampleRate:8,channels:2,packets:[{timestamp:0,data:new Uint8Array(8)}],level:()=>.3};},createMp4Encoder:async()=>encoder}),urls:{createObjectURL:()=> 'blob:mp4',revokeObjectURL(){}},onState:state=>states.push(state)});
  return {calls,states,sound,exporter,route:{sample:time=>({time})}};
}
test('export emits every frame on the same zero-based audio timeline, waits for encoding, then restores the camera and render ownership',async()=>{
  const f=fixture(),result=await f.exporter.start({route:f.route,choice:'full',preset:7,frameCount:4});assert.equal(result.filename,'mus1c-sci-fi-full.mp4');assert.equal(result.url,'blob:mp4');
  assert.deepEqual(f.calls.filter(v=>Array.isArray(v)&&v[0]==='video').map(v=>v[1]),[0,1/30,2/30,3/30]);assert.equal(f.calls.filter(v=>Array.isArray(v)&&v[0]==='audio')[0][1],0);
  assert(f.calls.indexOf('audio-start')<f.calls.findIndex(v=>v[0]==='video'));assert(f.calls.includes('finish'));assert(f.calls.includes('audio-stop'));assert.deepEqual(f.calls.at(-2),['restore',true]);assert.equal(f.calls.at(-1),'close-capture');assert(!f.exporter.active);assert.equal(f.states.at(-1).active,false);
  assert(f.calls.indexOf('prepare-original')<f.calls.indexOf('cancel-camera'));
});
test('canceling or a failed encoder does not download an incomplete movie, and always releases the renderer',async()=>{
  for(const fail of [true,false]){const f=fixture({fail});const pending=f.exporter.start({route:f.route,choice:30,preset:0,frameCount:4});if(!fail)f.exporter.cancel();const result=await pending;assert.equal(result,null);assert(!f.exporter.active);assert(!f.states.some(value=>value.phase==='complete'));if(fail){assert(f.calls.includes('cancel-encoder'));assert(f.calls.includes('close-capture'));assert.deepEqual(f.calls.at(-2),['restore',true]);}}
});

test('export samples the cached strong-beat timeline by media time, preserving precise event identity through the clip fade',async()=>{
  const f=fixture(),samples=[];f.sound.analyseTrack=async()=>({sample(time){samples.push(time);return {pulse:.9,strength:.95,kickActivity:1,kickPulse:.9,kickStrength:1,rhythmPhase:.25,beatId:7,kickId:7,beatAge:time,kickAge:time};}});
  const result=await f.exporter.start({route:f.route,choice:'full',preset:1,frameCount:4});assert(result);
  assert.deepEqual(samples,[0,1/30,2/30,3/30]);const frames=f.calls.filter(c=>c[0]==='render');
  for(let i=0;i<frames.length;i++){const features=frames[i][3];assert.equal(features.beatId,7);assert.equal(features.kickId,7);assert.equal(features.beatAge,samples[i]);assert.equal(features.rhythmPhase,.25);if(i)assert(features.kickActivity<frames[i-1][3].kickActivity);}
});

test('all artistic and cinema styles retain their identity in the MP4 export',async()=>{
  for(const [preset,name]of [[1,'manga-electric-tangerine'],[2,'cinema-rose-daylight'],[3,'manga-acid-bloom'],[4,'manga-coral-daydream'],[5,'cinema-golden-hour'],[8,'manga-violet-starlight'],[9,'manga-neon-tokyo']]){const f=fixture(),result=await f.exporter.start({route:f.route,choice:'full',preset,frameCount:4});assert.equal(result.filename,`mus1c-${name}-full.mp4`);assert(f.calls.includes('finish'));}
});
test('portrait export renders every frame at native 1080 × 1920 and preserves the chosen style and audio timeline',async()=>{
  const f=fixture(),result=await f.exporter.start({route:f.route,choice:'full',preset:10,frameCount:4,format:'portrait'});
  assert.equal(result.filename,'mus1c-matrix-full-portrait.mp4');assert.equal(result.format,'portrait');
  assert.deepEqual([result.width,result.height],[1080,1920]);assert.deepEqual(f.calls.find(c=>Array.isArray(c)&&c[0]==='capture'),['capture',1080,1920]);
  assert.deepEqual(f.calls.filter(c=>Array.isArray(c)&&c[0]==='render').map(c=>c[1]),[0,1/30,2/30,3/30]);assert(f.calls.includes('prepare-original'));assert(f.calls.includes('finish'));
});
test('export menu requires all four slots plus local audio and passes the current style and chosen duration',async()=>{
  installDOM();const camera=new THREE.PerspectiveCamera(35,16/9);camera.position.set(.4,.3,1);camera.lookAt(0,.1,0);const rig=createCameraController(camera,new Element());
  const sound={trackInfo:null},model={state:{deck:1,lids:[false,false]},focus:new THREE.Vector3(0,.1,0),interactive:[]};let argumentsPassed=null;const previews=[];
  const ui=bindSceneUI({renderer:{domElement:rig.controls.domElement},cameraRig:rig,refCamera:camera,model,sound,cinematic:{preset:7,audit:()=>({})},render(){},viewerLoop:{setPreviewAspect:aspect=>previews.push(aspect)},exportFactory:()=>({active:false,start:async value=>{argumentsPassed=value;}})});
  window.dispatch('keydown',{code:'Escape'});assert(document.getElementById('export-menu').disabled);document.getElementById('frames-menu').onclick();
  for(let slot=0;slot<4;slot++){rig.inspect([.3+slot*.1,.3,1],[0,.1,0]);document.getElementById(`frame-${slot}-save`).onclick();}
  assert(document.getElementById('export-menu').disabled);sound.trackInfo={duration:83};sound.onTrackChange();assert(!document.getElementById('export-menu').disabled);
  document.getElementById('menu-back').onclick();document.getElementById('export-menu').onclick();assert.equal(ui.getState().menuPage,'export');assert(document.getElementById('frames-page').hidden);
  const saved=ui.getCapturePlan().frames;document.getElementById('export-portrait').onclick();assert.equal(previews.at(-1),9/16);assert.equal(ui.getState().videoFormat,'portrait');assert.equal(ui.getCapturePlan().video.height,1920);assert.deepEqual(ui.getCapturePlan().frames,saved);assert(document.getElementById('export-details').textContent.includes('1080 × 1920'));
  document.getElementById('export-90').onclick();await document.getElementById('export-start').onclick();assert.equal(argumentsPassed.choice,90);assert.equal(argumentsPassed.preset,7);assert.equal(argumentsPassed.frameCount,4);assert.equal(argumentsPassed.format,'portrait');assert(argumentsPassed.route.loop);
  document.getElementById('export-landscape').onclick();assert.equal(previews.at(-1),16/9);assert(document.getElementById('export-details').textContent.includes('1920 × 1080'));rig.dispose();
});

test('root Camera motion and MP4 export use the same constant-speed route for both Dynamic styles',async()=>{
  for(const preset of [1,3]){
    installDOM();const camera=new THREE.PerspectiveCamera(35,16/9);camera.position.set(.4,.3,1);camera.lookAt(0,.1,0);const rig=createCameraController(camera,new Element());
    const sound={trackInfo:{duration:83}},model={state:{deck:1,lids:[false,false]},focus:new THREE.Vector3(0,.1,0),interactive:[]};let exported=null;
    bindSceneUI({renderer:{domElement:rig.controls.domElement},cameraRig:rig,refCamera:camera,model,sound,cinematic:{preset},render(){},viewerLoop:{},exportFactory:()=>({active:false,start:async value=>{exported=value;}})});
    window.dispatch('keydown',{code:'Escape'});document.getElementById('frames-menu').onclick();
    for(let slot=0;slot<4;slot++){rig.inspect([.25+slot*.14,.3+slot*.01,1-slot*.06],[0,.1,0]);document.getElementById(`frame-${slot}-save`).onclick();}
    document.getElementById('menu-back').onclick();document.getElementById('motion-menu').onclick();await document.getElementById('tour-play').onclick();const live=rig.tour.route;
    assert.equal(live.audit().motionPreset,preset);assert.equal(live.audit().speedMultiplier,1.2);assert(document.getElementById('tour-summary').textContent.includes('Constant speed'));assert(!document.getElementById('tour-summary').textContent.includes('shake'));assert(!Object.hasOwn(live.audit(),'cameraImpact'));
    window.dispatch('keydown',{code:'Escape'});document.getElementById('menu-back').onclick();document.getElementById('export-menu').onclick();await document.getElementById('export-start').onclick();
    assert.equal(exported.preset,preset);assert.equal(exported.route.duration,live.duration);assert.equal(exported.route.audit().motionStyle,'Constant speed');assert(!Object.hasOwn(exported.route.audit(),'cameraImpact'));
    for(const t of [0,.2,1.1,4.2])assert.deepEqual(exported.route.sample(t),live.sample(t));rig.dispose();
  }
});
