import {Output,Mp4OutputFormat,BufferTarget,StreamTarget,CanvasSource,AudioSampleSource,EncodedAudioPacketSource,AudioSample,Quality,canEncodeVideo,canEncodeAudio} from 'mediabunny';
export {prepareExportAudio} from './export-audio.js';

export async function createMp4Encoder({canvas,width,height,fps,duration,sampleRate,channels,writable,audioPlan},{Canvas=CanvasSource,canVideo=canEncodeVideo}={}){
  const videoQuality=new Quality({bitrate:8_000_000}),audioQuality=new Quality({bitrate:320_000});
  if(!await canVideo('avc',{width,height,frameRate:fps,quality:videoQuality}))throw new Error('MP4 encoding is unavailable in this browser. Try Chrome, Edge or Safari.');
  // Always use the same PCM -> AAC encoder. Native browser AAC implementations
  // differ; the software path is deterministic for levels and channel layout.
  if(!audioPlan){const {registerAacEncoder}=await import('@mediabunny/aac-encoder');registerAacEncoder();if(!await canEncodeAudio('aac',{numberOfChannels:channels,sampleRate,quality:audioQuality}))throw new Error('This audio format cannot be encoded.');}
  // A seekable disk target avoids retaining a full-length movie in memory.
  // BufferTarget is the fallback for browsers without the save picker.
  const target=writable?new StreamTarget(new WritableStream({write:chunk=>writable.write(chunk)}),{chunked:true,chunkSize:2**20}):new BufferTarget();
  const output=new Output({format:new Mp4OutputFormat({fastStart:writable?'reserve':false}),target});
  const video=new Canvas(canvas,{codec:'avc',quality:videoQuality,keyFrameInterval:2});
  const audio=audioPlan?new EncodedAudioPacketSource(audioPlan.codec):new AudioSampleSource({codec:'aac',quality:audioQuality});
  output.addVideoTrack(video,{frameRate:fps,maximumPacketCount:Math.ceil(duration*fps)+8});
  output.addAudioTrack(audio,{maximumPacketCount:audioPlan?.packets.length??Math.ceil(duration*sampleRate/1024)+8});
  try{await output.start();}catch(error){await output.cancel();throw error;}
  return {
    addVideo:(time,duration)=>video.add(time,duration),
    async addAudio(init){const sample=new AudioSample(init);try{await audio.add(sample);}finally{sample.close();}},
    addAudioPacket:packet=>audio.add(packet,{decoderConfig:audioPlan.decoderConfig}),
    async finish(){await output.finalize();await writable?.close();},
    async cancel(){if(output.state!=='finalized'&&output.state!=='canceled')await output.cancel();},
    blob:()=>new Blob([target.buffer],{type:'video/mp4'})
  };
}
