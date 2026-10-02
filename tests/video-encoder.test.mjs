import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {Input,BufferSource,MP4,EncodedPacketSink,EncodedVideoPacketSource,EncodedPacket} from 'mediabunny';
import {createMp4Encoder} from '../src/video-encoder.js';

test('the production MP4 writer and real AAC fallback produce playable, synchronized AVC/AAC tracks in memory and on a seekable file', {timeout:20000},async()=>{
  const temporary=new URL('../.sites-runtime/export-tests/',import.meta.url);fs.mkdirSync(temporary,{recursive:true});
  const directory=fs.mkdtempSync(path.join(temporary.pathname,'take-')),fixture=path.join(directory,'video.mp4');
  try{
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=128x72:rate=30:duration=1','-an','-c:v','libx264','-pix_fmt','yuv420p','-bf','0','-g','1','-y',fixture]);
    const input=new Input({source:new BufferSource(fs.readFileSync(fixture)),formats:[MP4]}),track=await input.getPrimaryVideoTrack(),config=await track.getDecoderConfig(),packets=[];
    for await(const packet of new EncodedPacketSink(track).packets())packets.push(packet);
    class FixtureCanvas extends EncodedVideoPacketSource{
      constructor(){super('avc');this.index=0;}
      add(time,duration){const packet=packets[this.index++];return super.add(new EncodedPacket(packet.data,packet.type,time,duration),{decoderConfig:config});}
    }
    for(const disk of [false,true]){
      const filename=path.join(directory,disk?'disk.mp4':'memory.mp4');let closed=false;
      const fd=disk?fs.openSync(filename,'w+'):null,writable=disk?{async write(chunk){fs.writeSync(fd,chunk.data,0,chunk.data.length,chunk.position);},async close(){fs.closeSync(fd);closed=true;}}:null;
      const encoder=await createMp4Encoder({canvas:{},width:128,height:72,fps:30,duration:1,sampleRate:48000,channels:2,writable},{Canvas:FixtureCanvas,canVideo:async()=>true});
      let audioPosition=0;
      for(let frame=0;frame<30;frame++){
        const video=encoder.addVideo(frame/30,1/30),until=(frame+1)*1600,count=until-audioPosition,data=new Float32Array(count*2);
        for(let i=0;i<count;i++){data[i]=.2*Math.sin(2*Math.PI*440*(audioPosition+i)/48000);data[count+i]=.1*Math.sin(2*Math.PI*660*(audioPosition+i)/48000);}
        await encoder.addAudio({data,format:'f32-planar',numberOfChannels:2,sampleRate:48000,timestamp:audioPosition/48000});audioPosition=until;await video;
      }
      await encoder.finish();if(!disk)fs.writeFileSync(filename,new Uint8Array(await encoder.blob().arrayBuffer()));else assert(closed);
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',filename],{encoding:'utf8'}));
      const video=probe.streams.find(s=>s.codec_type==='video'),audio=probe.streams.find(s=>s.codec_type==='audio');assert.equal(video.codec_name,'h264');assert.equal(audio.codec_name,'aac');assert.equal(audio.channels,2);assert.equal(Number(audio.sample_rate),48000);assert.equal(Number(video.nb_frames),30);assert.equal(Number(video.start_time),0);assert.equal(Number(audio.start_time),0);assert(Math.abs(Number(probe.format.duration)-1)<.03);
      // Decode both tracks: a valid container alone would not catch a broken
      // codec config, AAC worker result or channel layout.
      execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-f','null','-']);
      const pcm=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',filename,'-map','0:a','-f','f32le','-acodec','pcm_f32le','-']);const samples=new Float32Array(pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.byteLength));let left=0,right=0;for(let i=0;i<samples.length;i+=2){left+=samples[i]**2;right+=samples[i+1]**2;}assert(Math.abs(Math.sqrt(left/(samples.length/2))-.2/Math.sqrt(2))<.012);assert(Math.abs(Math.sqrt(right/(samples.length/2))-.1/Math.sqrt(2))<.008);
    }
    input.dispose();
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
