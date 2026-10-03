import {Input,BlobSource,MP3,WAVE,EncodedPacketSink,EncodedPacket,AudioSampleSink,Output,AdtsOutputFormat,NullTarget,AudioSampleSource,AudioSample,Quality} from 'mediabunny';
import {exportAudioSlice,createAudioMeter} from './audio-samples.js';

// The original File is the only input to this module. No AudioContext, media
// element, scene, camera, pan, resampling or normalization enters here. The
// optional tail envelope is applied only to copied PCM, never the local player.
export async function prepareExportAudio(file,duration,{check=()=>{},onProgress=()=>{},fadeOut=0,decodeMp3=decodeOriginalMp3}={}){
  if(!(file instanceof Blob))throw new Error('Load a WAV or MP3 file first.');
  const input=new Input({source:new BlobSource(file),formats:[MP3,WAVE]});
  try{
    const track=await input.getPrimaryAudioTrack();check();
    if(!track)throw new Error('This file has no audio track.');
    const decoderConfig=await track.getDecoderConfig(),codec=await track.getCodec();
    if(!decoderConfig)throw new Error('This audio file could not be read.');
    const {sampleRate,numberOfChannels:channels}=decoderConfig;
    if(codec==='mp3'&&fadeOut<=0){
      const original=[];
      for await(const packet of new EncodedPacketSink(track).packets()){check();original.push(packet);}
      if(!original.length)throw new Error('This audio file is empty.');
      const packets=[];let samples=0;
      while(samples/sampleRate<duration){
        for(const packet of original){
          const time=samples/sampleRate;if(time>=duration)break;
          const frames=Math.round(packet.duration*sampleRate);
          if(frames<=0)throw new Error('This audio file has invalid timing.');
          packets.push(new EncodedPacket(packet.data,packet.type,time,Math.min(frames/sampleRate,duration-time)));
          samples+=frames;
        }
        check();
      }
      // Packet bytes are copied into MP4 verbatim, including their stereo mode.
      return {codec,decoderConfig,packets,sampleRate,channels};
    }
    if(codec==='mp3'){
      const buffer=await decodeMp3(file,{sampleRate,channels});check();
      if(buffer.sampleRate!==sampleRate||buffer.numberOfChannels!==channels)throw new Error('The original audio format could not be preserved.');
      const plan=await encodeRecording(buffer,duration,{check,onProgress,fadeOut});
      return {...plan,level:createAudioMeter(buffer),fadeOut};
    }
    // WAVE's PCM decoder is library-owned and preserves the original sample
    // rate and channels, independently of the computer's audio device.
    const length=Math.round((await track.computeDuration())*sampleRate);
    if(length<=0)throw new Error('This audio file is empty.');
    const data=Array.from({length:channels},()=>new Float32Array(length));
    for await(const sample of new AudioSampleSink(track).samples()){
      try{
        check();const start=Math.max(0,Math.round(sample.timestamp*sampleRate)),count=Math.min(sample.numberOfFrames,length-start);
        if(count>0)for(let channel=0;channel<channels;channel++)sample.copyTo(data[channel].subarray(start,start+count),{format:'f32-planar',planeIndex:channel,frameCount:count});
      }finally{sample.close();}
    }
    const buffer={sampleRate,numberOfChannels:channels,length,getChannelData:channel=>data[channel]};
    const plan=await encodeRecording(buffer,duration,{check,onProgress,fadeOut});
    return {...plan,level:createAudioMeter(buffer),fadeOut};
  }finally{input.dispose();}
}

export async function decodeOriginalMp3(file,{sampleRate,channels},{Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext}={}){
  if(!Offline)throw new Error('Audio decoding is unavailable in this browser.');
  // This isolated offline decoder uses the FILE's own sample rate and channels;
  // the live AudioContext, speakers, balance and camera cannot affect the MP4.
  const context=new Offline(channels,1,sampleRate);return context.decodeAudioData(await file.arrayBuffer());
}

async function encodeRecording(buffer,duration,{check,onProgress,fadeOut}){
  const {registerAacEncoder}=await import('@mediabunny/aac-encoder');check();
  registerAacEncoder();
  const packets=[];let decoderConfig;
  const audio=new AudioSampleSource({codec:'aac',quality:new Quality({bitrate:160_000*buffer.numberOfChannels}),onEncodedPacket(packet,meta){
    decoderConfig??=meta?.decoderConfig;
    // This libavcodec AAC encoder has one 1024-sample priming frame. Negative
    // packet time lets MP4 store that delay as a trim, rather than a late start.
    const timestamp=packet.timestamp-1024/buffer.sampleRate;
    if(timestamp<duration)packets.push(new EncodedPacket(packet.data,packet.type,timestamp,Math.min(packet.duration,duration-timestamp)));
  }});
  const output=new Output({format:new AdtsOutputFormat(),target:new NullTarget()});output.addAudioTrack(audio);
  try{
    await output.start();const total=Math.round(duration*buffer.sampleRate);
    for(let start=0;start<total;start+=8192){
      check();const sample=new AudioSample(exportAudioSlice(buffer,start,Math.min(8192,total-start),duration,fadeOut));
      try{await audio.add(sample);}finally{sample.close();}
      onProgress(Math.min(1,(start+8192)/total));
    }
    await output.finalize();check();
    return {codec:'aac',decoderConfig,packets,sampleRate:buffer.sampleRate,channels:buffer.numberOfChannels};
  }catch(error){if(output.state!=='finalized'&&output.state!=='canceled')await output.cancel();throw error;}
}
