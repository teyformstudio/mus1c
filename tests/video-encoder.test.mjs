import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {Input,BufferSource,MP4,EncodedPacketSink,EncodedVideoPacketSource,EncodedPacket} from 'mediabunny';
import {createMp4Encoder} from '../src/video-encoder.js';
import {audioSlice} from '../src/video-export.js';

test('the production MP4 container stores native portrait HD H.264 with synchronized stereo audio', {timeout:15000},async()=>{
  const temporary=new URL('../.sites-runtime/export-tests/',import.meta.url);fs.mkdirSync(temporary,{recursive:true});const directory=fs.mkdtempSync(path.join(temporary.pathname,'portrait-'));let input;
  try{
    const fixture=path.join(directory,'source.mp4'),filename=path.join(directory,'portrait.mp4');
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=1080x1920:rate=30:duration=0.2','-an','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-bf','0','-g','1','-y',fixture]);
    input=new Input({source:new BufferSource(fs.readFileSync(fixture)),formats:[MP4]});const track=await input.getPrimaryVideoTrack(),config=await track.getDecoderConfig(),packets=[];
    for await(const packet of new EncodedPacketSink(track).packets())packets.push(packet);
    class PortraitCanvas extends EncodedVideoPacketSource{constructor(){super('avc');this.index=0;}add(time,duration){const packet=packets[this.index++];return super.add(new EncodedPacket(packet.data,packet.type,time,duration),{decoderConfig:config});}}
    const encoder=await createMp4Encoder({canvas:{width:1080,height:1920},width:1080,height:1920,fps:30,duration:.2,sampleRate:48000,channels:2},{Canvas:PortraitCanvas,canVideo:async(codec,options)=>{assert.equal(options.width,1080);assert.equal(options.height,1920);return true;}});
    const data=[440,660].map(hz=>Float32Array.from({length:9600},(_,i)=>.1*Math.sin(2*Math.PI*hz*i/48000))),buffer={sampleRate:48000,numberOfChannels:2,length:9600,getChannelData:c=>data[c]};
    for(let i=0;i<6;i++)await encoder.addVideo(i/30,1/30);for(let i=0;i<9600;i+=1024)await encoder.addAudio(audioSlice(buffer,i,Math.min(1024,9600-i)));await encoder.finish();
    fs.writeFileSync(filename,new Uint8Array(await encoder.blob().arrayBuffer()));const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',filename],{encoding:'utf8'}));
    const video=probe.streams.find(s=>s.codec_type==='video'),audio=probe.streams.find(s=>s.codec_type==='audio');assert.equal(video.codec_name,'h264');assert.equal(video.width,1080);assert.equal(video.height,1920);assert.equal(Number(video.nb_frames),6);assert.equal(video.avg_frame_rate,'30/1');assert.equal(audio.channels,2);assert.equal(Number(video.start_time),0);assert.equal(Number(audio.start_time),0);assert.equal(Number(video.duration),.2);
    // AAC final padding is bounded by two codec frames, even for a six-frame clip.
    assert(Math.abs(Number(probe.format.duration)-.2)<=2048/48000);
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-f','null','-']);
  }finally{input?.dispose();fs.rmSync(directory,{recursive:true,force:true});}
});

test('the production MP4 writer and real AAC encoder maintain synchronized tracks and stereo levels through 90 seconds', {timeout:30000},async()=>{
  const temporary=new URL('../.sites-runtime/export-tests/',import.meta.url);fs.mkdirSync(temporary,{recursive:true});
  const directory=fs.mkdtempSync(path.join(temporary.pathname,'take-')),fixture=path.join(directory,'video.mp4');
  try{
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=128x72:rate=30:duration=1','-an','-c:v','libx264','-pix_fmt','yuv420p','-bf','0','-g','1','-y',fixture]);
    const input=new Input({source:new BufferSource(fs.readFileSync(fixture)),formats:[MP4]}),track=await input.getPrimaryVideoTrack(),config=await track.getDecoderConfig(),packets=[];
    for await(const packet of new EncodedPacketSink(track).packets())packets.push(packet);
    class FixtureCanvas extends EncodedVideoPacketSource{
      constructor(){super('avc');this.index=0;}
      add(time,duration){const packet=packets[this.index++%packets.length];return super.add(new EncodedPacket(packet.data,packet.type,time,duration),{decoderConfig:config});}
    }
    for(const {disk,duration,sampleRate} of [{disk:false,duration:1,sampleRate:48000},{disk:true,duration:1,sampleRate:48000},{disk:false,duration:90,sampleRate:44100}]){
      const filename=path.join(directory,disk?'disk.mp4':duration===90?'long.mp4':'memory.mp4');let closed=false;
      const fd=disk?fs.openSync(filename,'w+'):null,writable=disk?{async write(chunk){fs.writeSync(fd,chunk.data,0,chunk.data.length,chunk.position);},async close(){fs.closeSync(fd);closed=true;}}:null;
      const encoder=await createMp4Encoder({canvas:{},width:128,height:72,fps:30,duration,sampleRate,channels:2,writable},{Canvas:FixtureCanvas,canVideo:async()=>true});
      const channelData=[440,660].map((frequency,channel)=>Float32Array.from({length:sampleRate*8},(_,i)=>(channel?.1:.2)*Math.sin(2*Math.PI*frequency*i/sampleRate)));
      const buffer={sampleRate,numberOfChannels:2,length:sampleRate*8,getChannelData:channel=>channelData[channel]};
      let audioPosition=0;
      for(let frame=0;frame<30*duration;frame++){
        const video=encoder.addVideo(frame/30,1/30),until=Math.round((frame+1)*sampleRate/30);
        while(until-audioPosition>=1024||(frame===30*duration-1&&audioPosition<until)){
          const count=Math.min(1024,until-audioPosition);
          await encoder.addAudio(audioSlice(buffer,audioPosition,count));audioPosition+=count;
        }
        await video;
      }
      await encoder.finish();if(!disk)fs.writeFileSync(filename,new Uint8Array(await encoder.blob().arrayBuffer()));else assert(closed);
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',filename],{encoding:'utf8'}));
      const video=probe.streams.find(s=>s.codec_type==='video'),audio=probe.streams.find(s=>s.codec_type==='audio');assert.equal(video.codec_name,'h264');assert.equal(audio.codec_name,'aac');assert.equal(audio.channels,2);assert.equal(Number(audio.sample_rate),sampleRate);assert.equal(Number(video.nb_frames),30*duration);assert.equal(Number(video.start_time),0);assert.equal(Number(audio.start_time),0);assert(Math.abs(Number(probe.format.duration)-duration)<.03);
      // Decode both tracks: a valid container alone would not catch a broken
      // codec config, AAC worker result or channel layout.
      execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-f','null','-']);
      const pcm=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-map','0:a','-f','f32le','-acodec','pcm_f32le','-'],{maxBuffer:64*1024*1024});const samples=new Float32Array(pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.byteLength));let left=0,right=0;for(let i=0;i<samples.length;i+=2){left+=samples[i]**2;right+=samples[i+1]**2;}assert(Math.abs(Math.sqrt(left/(samples.length/2))-.2/Math.sqrt(2))<.012);assert(Math.abs(Math.sqrt(right/(samples.length/2))-.1/Math.sqrt(2))<.008);
      if(duration===90)for(const seconds of [.5,19,20,21,45,89]){
        const begin=Math.round(seconds*sampleRate),count=Math.round(sampleRate*.75);let l=0,r=0;
        for(let i=begin;i<begin+count;i++){l+=samples[i*2]**2;r+=samples[i*2+1]**2;}
        const leftRms=Math.sqrt(l/count),rightRms=Math.sqrt(r/count);
        assert(Math.abs(leftRms-.2/Math.sqrt(2))<.004,`left level at ${seconds}s`);
        assert(Math.abs(rightRms-.1/Math.sqrt(2))<.003,`right level at ${seconds}s`);
        assert(Math.abs(rightRms/leftRms-.5)<.015,`stereo balance at ${seconds}s`);
      }

    }
    input.dispose();
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
