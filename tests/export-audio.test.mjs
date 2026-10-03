import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {Input,BufferSource,MP4,MP3,EncodedPacketSink,EncodedVideoPacketSource,EncodedPacket} from 'mediabunny';
import {prepareExportAudio,decodeOriginalMp3} from '../src/export-audio.js';import {createMp4Encoder} from '../src/video-encoder.js';import {createVideoExporter} from '../src/video-export.js';

function temporary(){const root=new URL('../.sites-runtime/export-tests/',import.meta.url);fs.mkdirSync(root,{recursive:true});return fs.mkdtempSync(path.join(root.pathname,'original-'));}
const ffmpeg=args=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error',...args],{maxBuffer:64*1024*1024});
function pcm(file){const bytes=ffmpeg(['-i',file,'-map','0:a','-f','f32le','-acodec','pcm_f32le','-']);return new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));}
function levels(samples,sampleRate,seconds){let l=0,r=0;const start=Math.round(seconds*sampleRate),length=Math.round(sampleRate*.75);for(let i=start;i<start+length;i++){l+=samples[i*2]**2;r+=samples[i*2+1]**2;}return [Math.sqrt(l/length),Math.sqrt(r/length)];}
async function fixtureCanvas(directory){
  const filename=path.join(directory,'video.mp4');ffmpeg(['-f','lavfi','-i','testsrc2=size=128x72:rate=30:duration=1','-an','-c:v','libx264','-pix_fmt','yuv420p','-bf','0','-g','1','-y',filename]);
  const input=new Input({source:new BufferSource(fs.readFileSync(filename)),formats:[MP4]}),track=await input.getPrimaryVideoTrack(),config=await track.getDecoderConfig(),packets=[];
  for await(const packet of new EncodedPacketSink(track).packets())packets.push(packet);input.dispose();
  return class extends EncodedVideoPacketSource{constructor(){super('avc');this.index=0;}add(time,duration){const packet=packets[this.index++%packets.length];return super.add(new EncodedPacket(packet.data,packet.type,time,duration),{decoderConfig:config});}};
}

test('90-second WAV export preserves original stereo while the camera moves, then fades only its last five seconds', {timeout:45000},async()=>{
  const directory=temporary();try{
    const wav=path.join(directory,'original.wav'),movie=path.join(directory,'export.mp4');
    ffmpeg(['-f','lavfi','-i','aevalsrc=0.2*sin(2*PI*440*t)|0.1*sin(2*PI*660*t):s=44100:d=90','-c:a','pcm_f32le','-y',wav]);
    const file=new Blob([fs.readFileSync(wav)]),Canvas=await fixtureCanvas(directory);let started=false,stopped=false,meterFrames=0,saved,clock=0;
    const sound={trackInfo:{duration:90},trackFile:file,activeDeck:1,decodeTrack(){throw new Error('Export must never decode from the live audio graph.');},async startLoop(){started=true;},stopLoop(){stopped=true;}};
    const exporter=createVideoExporter({renderer:{domElement:{}},cameraRig:{camera:{aspect:16/9},snapshot:()=>({}),cancel(){},applyFrame(frame){clock=frame.time;sound.volume=Math.max(0,1-clock/30);sound.pan=clock/30;},restore(){}},
      sound,model:{state:{},transport(){}},loop:{beginCapture(){return {render(time,level){assert.equal(time,clock);if(time<85)assert(level>.9);if(time>89.9)assert(level<.001);meterFrames++;},close(){}};}},
      savePicker:null,loadBackend:async()=>({prepareExportAudio,createMp4Encoder:options=>createMp4Encoder({...options,width:128,height:72},{Canvas,canVideo:async()=>true})}),
      urls:{createObjectURL(blob){saved=blob;return 'blob:movie';},revokeObjectURL(){}}});
    const result=await exporter.start({route:{sample:time=>({time,position:[Math.sin(time)*3,.3,1+time]})},choice:90,preset:0,frameCount:4});
    assert(result);assert(started&&stopped);assert.equal(meterFrames,2700);fs.writeFileSync(movie,new Uint8Array(await saved.arrayBuffer()));
    const source=pcm(wav),output=pcm(movie);
    for(const time of [.5,19,20,21,45,84]){const a=levels(source,44100,time),b=levels(output,44100,time);for(let channel=0;channel<2;channel++)assert(Math.abs(a[channel]-b[channel])<.003,`channel ${channel} at ${time}s: source=${a[channel]}, export=${b[channel]}`);assert(Math.abs(b[1]/b[0]-.5)<.015);}
    const reference=levels(source,44100,45)[0];let last=reference;
    for(const time of [85,86,87,88,89]){const [l,r]=levels(output,44100,time);assert(l<last);assert(Math.abs(r/l-.5)<.02);last=l;}
    assert(levels(output,44100,87)[0]/reference>.4&&levels(output,44100,87)[0]/reference<.6);assert(levels(output,44100,89)[0]/reference<.04);
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',movie],{encoding:'utf8'}));
    const audio=probe.streams.find(s=>s.codec_type==='audio');assert.equal(audio.channels,2);assert.equal(+audio.sample_rate,44100);assert.equal(+audio.start_time,0);assert(Math.abs(+probe.format.duration-90)<.005);
    // AAC priming must be trimmed: compare its opening waveform with the actual
    // input instead of accepting a delayed but constant-level synthetic tone.
    let error=0,waveformReference=0;for(let i=4410;i<8820;i++){error+=(output[i]-source[i])**2;waveformReference+=source[i]**2;}assert(error/waveformReference<.05,'the MP4 audio starts on the original sample timeline');
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('MP3 fade uses the selected 30-second clip, retains the original sample rate and stereo balance through looping', {timeout:20000},async()=>{
  const directory=temporary();try{
    const filename=path.join(directory,'original.mp3'),movie=path.join(directory,'fade.mp4');
    ffmpeg(['-f','lavfi','-i','aevalsrc=0.2*sin(2*PI*440*t)|0.1*sin(2*PI*660*t):s=48000:d=12','-c:a','libmp3lame','-b:a','192k','-y',filename]);
    const bytes=fs.readFileSync(filename),decoded=pcm(filename),channelData=[0,1].map(channel=>Float32Array.from({length:decoded.length/2},(_,i)=>decoded[i*2+channel]));
    const buffer={sampleRate:48000,numberOfChannels:2,length:decoded.length/2,getChannelData:c=>channelData[c]};
    let decoderArguments;
    class Offline{constructor(...args){decoderArguments=args;}async decodeAudioData(input){assert.deepEqual(new Uint8Array(input),new Uint8Array(bytes));return buffer;}}
    const file=new Blob([bytes]),plan=await prepareExportAudio(file,30,{fadeOut:5,decodeMp3:(blob,config)=>decodeOriginalMp3(blob,config,{Offline})});
    assert.deepEqual(decoderArguments,[2,1,48000]);assert.equal(plan.codec,'aac');assert.equal(plan.sampleRate,48000);assert.equal(plan.channels,2);
    const Canvas=await fixtureCanvas(directory),encoder=await createMp4Encoder({canvas:{},width:128,height:72,fps:30,duration:30,sampleRate:plan.sampleRate,channels:plan.channels,audioPlan:plan},{Canvas,canVideo:async()=>true});let audio=0;
    for(let frame=0;frame<900;frame++){const video=encoder.addVideo(frame/30,1/30);while(audio<plan.packets.length&&plan.packets[audio].timestamp<(frame+1)/30)await encoder.addAudioPacket(plan.packets[audio++]);await video;}
    await encoder.finish();fs.writeFileSync(movie,new Uint8Array(await encoder.blob().arrayBuffer()));
    const output=pcm(movie),reference=levels(decoded,48000,.5)[0];
    for(const time of [.5,10,13,19,24]){const [l,r]=levels(output,48000,time);assert(Math.abs(l-reference)<.004,`unity before clip tail at ${time}`);assert(Math.abs(r/l-.5)<.02);}
    const mid=levels(output,48000,27)[0],end=levels(output,48000,29)[0];assert(mid/reference>.4&&mid/reference<.6);assert(end/reference<.04);
    assert(Math.abs(levels(output,48000,29)[1]/end-.5)<.02);
    assert.deepEqual(channelData[0].subarray(0,100),Float32Array.from({length:100},(_,i)=>decoded[i*2]),'decoding and fading never mutate the source samples');
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('MP3 packet bytes and stereo mode reach MP4 unchanged, including repeated audio beyond the source duration', {timeout:15000},async()=>{
  const directory=temporary();try{
    const filename=path.join(directory,'original.mp3'),movie=path.join(directory,'copy.mp4');
    ffmpeg(['-f','lavfi','-i','aevalsrc=0.2*sin(2*PI*440*t)|0.1*sin(2*PI*660*t):s=48000:d=24','-c:a','libmp3lame','-b:a','192k','-y',filename]);
    const bytes=fs.readFileSync(filename),input=new Input({source:new BufferSource(bytes),formats:[MP3]}),track=await input.getPrimaryAudioTrack(),original=[];
    for await(const packet of new EncodedPacketSink(track).packets())original.push(packet);input.dispose();
    const plan=await prepareExportAudio(new Blob([bytes]),30);assert.equal(plan.codec,'mp3');assert.equal(plan.sampleRate,48000);assert.equal(plan.channels,2);assert(plan.packets.length>original.length);
    for(let i=0;i<plan.packets.length;i++)assert.deepEqual(plan.packets[i].data,original[i%original.length].data);
    const Canvas=await fixtureCanvas(directory),encoder=await createMp4Encoder({canvas:{},width:128,height:72,fps:30,duration:30,sampleRate:plan.sampleRate,channels:plan.channels,audioPlan:plan},{Canvas,canVideo:async()=>true});let audio=0;
    for(let frame=0;frame<900;frame++){const video=encoder.addVideo(frame/30,1/30);while(audio<plan.packets.length&&plan.packets[audio].timestamp<(frame+1)/30)await encoder.addAudioPacket(plan.packets[audio++]);await video;}
    await encoder.finish();fs.writeFileSync(movie,new Uint8Array(await encoder.blob().arrayBuffer()));
    const output=new Input({source:new BufferSource(fs.readFileSync(movie)),formats:[MP4]}),outTrack=await output.getPrimaryAudioTrack();assert.equal(await outTrack.getCodec(),'mp3');let index=0;
    for await(const packet of new EncodedPacketSink(outTrack).packets())assert.deepEqual(packet.data,plan.packets[index++].data);assert.equal(index,plan.packets.length);output.dispose();
    const samples=pcm(movie);for(const time of [.5,19,21,28]){const [l,r]=levels(samples,48000,time);assert(Math.abs(r/l-.5)<.02);assert(l>.12);}
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('canceling original-audio preparation releases its input and does not enter camera rendering',async()=>{
  const directory=temporary();try{const wav=path.join(directory,'cancel.wav');ffmpeg(['-f','lavfi','-i','sine=frequency=440:duration=1','-y',wav]);await assert.rejects(prepareExportAudio(new Blob([fs.readFileSync(wav)]),90,{check(){throw new DOMException('Export canceled.','AbortError');}}),{name:'AbortError'});}finally{fs.rmSync(directory,{recursive:true,force:true});}
});
