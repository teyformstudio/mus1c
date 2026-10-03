import {presetSlug} from './art-presets.js';
// Every video frame and audio sample uses the same timeline. Encoding is local;
// a slow renderer can take longer without dropping frames or stretching sound.
export {audioSlice} from './audio-samples.js';
import {createAudioMeter,clipFadeGain} from './audio-samples.js';
export const VIDEO_DURATIONS=Object.freeze([30,60,90,'full']);
export const VIDEO_FORMATS=Object.freeze({
  landscape:Object.freeze({label:'Landscape',width:1920,height:1080,aspect:16/9}),
  portrait:Object.freeze({label:'Portrait',width:1080,height:1920,aspect:9/16})
});
export function exportDuration(choice,track){
  if(!track||!Number.isFinite(track.duration)||track.duration<=0)throw new Error('Load audio first.');
  if(!VIDEO_DURATIONS.includes(choice))throw new Error('Choose a video duration.');
  return choice==='full'?track.duration:choice;
}
export function videoDimensions(format='landscape'){
  if(typeof format==='string'){
    const dimensions=VIDEO_FORMATS[format];if(!dimensions)throw new Error('Choose a video format.');
    return {width:dimensions.width,height:dimensions.height};
  }
  const aspect=format;if(!Number.isFinite(aspect)||aspect<=0)throw new Error('Choose a video format.');
  const width=aspect>=1?Math.min(1920,1080*aspect):Math.min(1080,1920*aspect),height=width/aspect;
  return {width:Math.max(2,Math.round(width/2)*2),height:Math.max(2,Math.round(height/2)*2)};
}
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
export function createVideoExporter({renderer,cameraRig,loop,sound,model,onState=()=>{},loadBackend=()=>import('./video-encoder.js'),savePicker=globalThis.showSaveFilePicker?.bind(globalThis),urls=URL}){
  let active=false,cancelled=false,downloadUrl=null;
  const emit=value=>onState({active,...value});
  const check=()=>{if(cancelled)throw new DOMException('Export canceled.','AbortError');};
  return {
    get active(){return active;},cancel(){cancelled=true;},
    async start({route,choice,preset=0,frameCount,format='landscape'}){
      if(active)throw new Error('An export is already running.');
      if(frameCount!==4)throw new Error('Save all four frames first.');
      const duration=exportDuration(choice,sound.trackInfo),{width,height}=videoDimensions(format),fps=30;
      const file=sound.trackFile;
      // Unlock Web Audio inside the original export click, before file picking.
      void sound.context?.resume()?.catch(()=>{});
      active=true;cancelled=false;emit({phase:'preparing',progress:0});
      let encoder=null,capture=null,writable=null,restoring=false;const snapshot=cameraRig.snapshot();
      try{
        const filename=`mus1c-${presetSlug(preset)}-${choice==='full'?'full':choice+'s'}${format==='portrait'?'-portrait':''}.mp4`;
        let handle=null;
        if(savePicker)handle=await savePicker({suggestedName:filename,types:[{description:'MP4 video',accept:{'video/mp4':['.mp4']}}]});
        check();const backend=await loadBackend();check();
        const audioPlan=await backend.prepareExportAudio(file,duration,{check,fadeOut:5,onProgress:progress=>emit({phase:'preparing',progress})});check();
        if(file!==sound.trackFile)throw new Error('The audio changed. Start the export again.');
        const music=await sound.analyseTrack?.().catch(()=>null);check();
        let level=audioPlan.level??music?.level;
        // MP3 packets never pass through this decoder. It supplies only the
        // recorder's visual meter; failure cannot change the exported sound.
        if(!level){try{level=createAudioMeter(await sound.decodeTrack());}catch{level=()=>0;}check();}
        if(handle)writable=await handle.createWritable();
        encoder=await backend.createMp4Encoder({canvas:renderer.domElement,width,height,fps,duration,sampleRate:audioPlan.sampleRate,channels:audioPlan.channels,writable,audioPlan});check();
        cameraRig.cancel();capture=loop.beginCapture(width,height);restoring=true;
        const deck=sound.activeDeck??model.state.deck??1;model.transport('play',deck);model.setNowPlaying?.(sound.currentTrack);
        await sound.startLoop();check();
        emit({phase:'encoding',progress:0});
        const count=Math.ceil(duration*fps);let audioPosition=0;
        for(let index=0;index<count;index++){
          check();const seconds=index/fps,frameDuration=Math.min(1/fps,duration-seconds),frame=route.sample(seconds);
          const gain=clipFadeGain(seconds,duration,5),rms=(level.rms?.(seconds)??level(seconds)/12)*gain,vu=level.rms?Math.min(1,rms*12):level(seconds)*gain;
          const features=music?.sample(seconds);
          cameraRig.applyFrame(frame);capture.render(seconds,vu,rms,features?{...features,pulse:features.pulse*gain,strength:features.strength*gain,kickActivity:features.kickActivity*gain,kickPulse:features.kickPulse*gain,kickStrength:features.kickStrength*gain}:undefined);
          // Capture before yielding: WebGL's default buffer may be discarded
          // after the browser composites this task.
          const videoPromise=encoder.addVideo(seconds,frameDuration);
          void videoPromise.catch(()=>{});
          const until=seconds+frameDuration;
          while(audioPosition<audioPlan.packets.length&&(audioPlan.packets[audioPosition].timestamp<until||index===count-1)){await encoder.addAudioPacket(audioPlan.packets[audioPosition++]);check();}
          await videoPromise;check();
          if(index%3===0){emit({phase:'encoding',progress:(index+1)/count});await yieldFrame();}
        }
        emit({phase:'finalizing',progress:1});await encoder.finish();check();
        if(downloadUrl)urls.revokeObjectURL(downloadUrl);downloadUrl=null;
        if(!writable)downloadUrl=urls.createObjectURL(encoder.blob());
        emit({phase:'complete',progress:1,url:downloadUrl,filename,saved:!!writable,duration,width,height,format});
        return {url:downloadUrl,filename,duration,width,height,format};
      }catch(error){
        try{await encoder?.cancel();}catch{}
        try{await writable?.abort();}catch{}
        emit({phase:error.name==='AbortError'?'canceled':'error',progress:0,error:error.name==='AbortError'?'Export canceled.':error.message});
        return null;
      }finally{
        try{if(restoring){sound.stopLoop();model.transport('stop',sound.activeDeck??model.state.deck??1);cameraRig.restore(snapshot);capture.close();}}
        finally{active=false;emit({phase:'idle'});}
      }
    },
    dispose(){cancelled=true;if(downloadUrl)urls.revokeObjectURL(downloadUrl);}
  };
}
