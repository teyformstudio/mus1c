// A local Blob-backed media element: no upload, normalization, EQ or rate changes.
import {readTrackMetadata} from './track-metadata.js';
import {analyseMusicBuffer,quietMusic} from './music-analysis.js';
export class LocalAudioTrack{
  constructor(context,{createMedia=()=>new Audio(),urls=URL,onChange=()=>{},onEnded=()=>{}}={}){
    this.context=context;this.createMedia=createMedia;this.urls=urls;this.onChange=onChange;this.onEnded=onEnded;
    this.mode='stop';this.generation=0;this.lastTime=null;this.error='';
  }
  async load(file){
    if(!file||!file.size||!(/\.(wav|mp3)$/i.test(file.name)))throw new Error('Choose a WAV or MP3 file.');
    const generation=++this.generation,url=this.urls.createObjectURL(file),media=this.createMedia();
    media.preload='auto';media.volume=1;media.playbackRate=1;media.muted=false;media.loop=false;
    try{
      await new Promise((resolve,reject)=>{
        const clean=()=>{media.removeEventListener('loadedmetadata',ready);media.removeEventListener('error',failed);};
        const ready=()=>{clean();Number.isFinite(media.duration)&&media.duration>0?resolve():reject(new Error('This audio file could not be read.'));};
        const failed=()=>{clean();reject(new Error('This audio file could not be read.'));};
        media.addEventListener('loadedmetadata',ready);media.addEventListener('error',failed);media.src=url;media.load();
      });
      const metadata=await readTrackMetadata(file);
      if(generation!==this.generation){this.release(media,url);return false;}
      const source=this.context.createMediaElementSource(media);
      // Monitor output is direct. The analysis / capture branches cannot process it.
      source.connect(this.context.destination);
      const analyser=this.context.createAnalyser();analyser.fftSize=256;source.connect(analyser);
      if(this.captureDestination)source.connect(this.captureDestination);
      this.clear(false);this.media=media;this.url=url;this.source=source;this.analyser=analyser;this.samples=new Uint8Array(256);this.file=file;this.decoded=null;this.mode='stop';this.lastTime=null;this.error='';
      this.metadata=metadata;
      this.analysis=null;
      if(file.arrayBuffer&&this.context.decodeAudioData)void this.prepareAnalysis().catch(()=>{});
      media.addEventListener('ended',()=>{if(this.media!==media)return;this.mode='stop';this.onChange();this.onEnded();});
      this.onChange();return true;
    }catch(error){this.release(media,url);throw error;}
  }
  release(media,url){media.pause();media.removeAttribute('src');media.load();this.urls.revokeObjectURL(url);}
  clear(invalidate=true){
    if(invalidate)this.generation++;
    this.source?.disconnect();this.analyser?.disconnect();if(this.media)this.release(this.media,this.url);
    this.media=null;this.source=null;this.analyser=null;this.file=null;this.decoded=null;this.analysis=null;this.timeline=null;this.timelineFile=null;this.mode='stop';this.lastTime=null;
  }
  async startLoop(){
    if(!this.media)throw new Error('Load audio first.');
    if(this.file.arrayBuffer&&this.context.decodeAudioData)await this.prepareAnalysis().catch(()=>null);
    const media=this.media;media.pause();media.currentTime=0;media.loop=true;this.lastTime=null;this.error='';
    try{await this.context.resume();await media.play();if(media!==this.media)return false;this.mode='play';this.onChange();return true;}
    catch{media.loop=false;this.mode='stop';this.error='Playback was blocked. Press Play again.';this.onChange();throw new Error(this.error);}
  }
  stopLoop(){if(this.media)this.media.loop=false;this.setMode('pause');}
  async decode(){
    if(!this.file)throw new Error('Load audio first.');
    const file=this.file;
    if(!this.decoded)this.decoded=file.arrayBuffer().then(bytes=>this.context.decodeAudioData(bytes));
    try{const buffer=await this.decoded;if(file!==this.file)throw new Error('The audio changed. Start the export again.');return buffer;}
    catch(error){this.decoded=null;throw error;}
  }
  async prepareAnalysis(){
    const file=this.file;if(!file)throw new Error('Load audio first.');
    if(!this.analysis)this.analysis=this.decode().then(analyseMusicBuffer);
    const timeline=await this.analysis;
    if(file!==this.file)throw new Error('The audio changed. Start the export again.');
    this.timeline=timeline;this.timelineFile=file;this.decoded=null;return timeline;
  }
  get musicFeatures(){return this.mode==='play'&&this.timeline&&this.timelineFile===this.file?this.timeline.sample(this.media.currentTime):quietMusic;}
  setMode(mode){
    if(!this.media)return;
    if(mode===this.mode)return;
    this.mode=mode;this.lastTime=null;this.error='';
    if(mode==='play'){
      if(this.media.currentTime>=this.media.duration)this.media.currentTime=0;
      void this.context.resume().catch(()=>{});
      const generation=this.generation;
      void this.media.play()?.catch(()=>{if(generation!==this.generation||this.mode!=='play')return;this.mode='stop';this.error='Playback was blocked. Press Play again.';this.onChange();this.onEnded();});
    }else this.media.pause();
    this.onChange();
  }
  update(now){
    if(!this.media||!['forward','rewind'].includes(this.mode)){this.lastTime=null;return;}
    const dt=this.lastTime===null?0:Math.min(.25,Math.max(0,(now-this.lastTime)/1000));this.lastTime=now;
    const next=Math.max(0,Math.min(this.media.duration,this.media.currentTime+dt*(this.mode==='rewind'?-8:8)));
    this.media.currentTime=next;
    if((this.mode==='rewind'&&next===0)||(this.mode==='forward'&&next===this.media.duration)){this.setMode('stop');this.onEnded();}
  }
  level(){if(this.mode!=='play'||!this.analyser)return -1;this.analyser.getByteTimeDomainData(this.samples);let sum=0;for(const value of this.samples)sum+=((value-128)/128)**2;this.rawRms=Math.sqrt(sum/this.samples.length);return Math.min(1,this.rawRms*12);}
  get rms(){return this.mode==='play'?this.rawRms??0:0;}
  connectCapture(destination){this.captureDestination=destination;this.source?.connect(destination);}
  get loaded(){return !!this.media;}
  get info(){return this.media?{name:this.file.name,duration:this.media.duration,time:this.media.currentTime,mode:this.mode,error:this.error,local:true,volume:1,playbackRate:1}:null;}
  dispose(){this.clear();}
}
