// Every video frame and audio sample uses the same timeline. Encoding is local;
// a slow renderer can take longer without dropping frames or stretching sound.
export const VIDEO_DURATIONS=Object.freeze([30,60,90,'full']);
export function exportDuration(choice,track){
  if(!track||!Number.isFinite(track.duration)||track.duration<=0)throw new Error('Load audio first.');
  if(!VIDEO_DURATIONS.includes(choice))throw new Error('Choose a video duration.');
  return choice==='full'?track.duration:choice;
}
export function videoDimensions(aspect){
  const width=Math.min(1920,1080*aspect),height=width/aspect;
  return {width:Math.max(2,Math.round(width/2)*2),height:Math.max(2,Math.round(height/2)*2)};
}
export function audioSlice(buffer,start,count){
  const channels=buffer.numberOfChannels,data=new Float32Array(count*channels);
  for(let channel=0;channel<channels;channel++){
    const source=buffer.getChannelData(channel);let copied=0;
    while(copied<count){const offset=(start+copied)%buffer.length,length=Math.min(count-copied,buffer.length-offset);data.set(source.subarray(offset,offset+length),channel*count+copied);copied+=length;}
  }
  return {data,numberOfChannels:channels,sampleRate:buffer.sampleRate,format:'f32-planar',timestamp:start/buffer.sampleRate};
}
function audioLevel(buffer,time){
  const source=buffer.getChannelData(0),start=Math.floor(time*buffer.sampleRate)%buffer.length;let sum=0;
  for(let index=0;index<512;index++)sum+=source[(start+index)%source.length]**2;
  return Math.min(1,Math.sqrt(sum/512)*12);
}
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
const presetNames=['main','blue-orange','after-midnight','neon-drips','moon-collage','venus-dream','black-white','sci-fi'];
export function createVideoExporter({renderer,cameraRig,loop,sound,model,onState=()=>{},loadBackend=()=>import('./video-encoder.js'),savePicker=globalThis.showSaveFilePicker?.bind(globalThis),urls=URL}){
  let active=false,cancelled=false,downloadUrl=null;
  const emit=value=>onState({active,...value});
  const check=()=>{if(cancelled)throw new DOMException('Export canceled.','AbortError');};
  return {
    get active(){return active;},cancel(){cancelled=true;},
    async start({route,choice,preset=0,frameCount}){
      if(active)throw new Error('An export is already running.');
      if(frameCount!==4)throw new Error('Save all four frames first.');
      const duration=exportDuration(choice,sound.trackInfo),{width,height}=videoDimensions(cameraRig.camera.aspect),fps=30;
      // Unlock Web Audio inside the original export click, before file picking.
      void sound.context?.resume()?.catch(()=>{});
      active=true;cancelled=false;emit({phase:'preparing',progress:0});
      let encoder=null,capture=null,writable=null,restoring=false;const snapshot=cameraRig.snapshot();
      try{
        const filename=`mus1c-${presetNames[preset]??'main'}-${choice==='full'?'full':choice+'s'}.mp4`;
        let handle=null;
        if(savePicker)handle=await savePicker({suggestedName:filename,types:[{description:'MP4 video',accept:{'video/mp4':['.mp4']}}]});
        check();const backend=await loadBackend();check();
        const buffer=await sound.decodeTrack();check();
        if(!buffer?.length)throw new Error('This audio file could not be decoded.');
        if(handle)writable=await handle.createWritable();
        encoder=await backend.createMp4Encoder({canvas:renderer.domElement,width,height,fps,duration,sampleRate:buffer.sampleRate,channels:buffer.numberOfChannels,writable});check();
        cameraRig.cancel();capture=loop.beginCapture(width,height);restoring=true;
        const deck=sound.activeDeck??model.state.deck??1;model.transport('play',deck);model.setNowPlaying?.(sound.currentTrack);
        await sound.startLoop();check();
        emit({phase:'encoding',progress:0});
        const count=Math.ceil(duration*fps),audioFrames=Math.round(duration*buffer.sampleRate);let audioPosition=0;
        for(let index=0;index<count;index++){
          check();const seconds=index/fps,frameDuration=Math.min(1/fps,duration-seconds),frame=route.sample(seconds);
          cameraRig.applyFrame(frame);capture.render(seconds,audioLevel(buffer,seconds));
          // Capture before yielding: WebGL's default buffer may be discarded
          // after the browser composites this task.
          const videoPromise=encoder.addVideo(seconds,frameDuration);
          void videoPromise.catch(()=>{});
          const until=Math.min(audioFrames,Math.round((seconds+frameDuration)*buffer.sampleRate));
          while(audioPosition<until){const length=Math.min(4096,until-audioPosition);await encoder.addAudio(audioSlice(buffer,audioPosition,length));audioPosition+=length;check();}
          await videoPromise;check();
          if(index%3===0){emit({phase:'encoding',progress:(index+1)/count});await yieldFrame();}
        }
        emit({phase:'finalizing',progress:1});await encoder.finish();check();
        if(downloadUrl)urls.revokeObjectURL(downloadUrl);downloadUrl=null;
        if(!writable)downloadUrl=urls.createObjectURL(encoder.blob());
        emit({phase:'complete',progress:1,url:downloadUrl,filename,saved:!!writable,duration,width,height});
        return {url:downloadUrl,filename,duration,width,height};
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
