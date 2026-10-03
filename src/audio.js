import {LocalAudioTrack} from './local-audio.js';
// An original generative ambient loop. No downloaded recording or external requests.
export const DEFAULT_TRACK=Object.freeze({artist:'TAPE ROOM',title:'NIGHT SIGNAL'});
function disconnectWhenEnded(source,...nodes){source.onended=()=>{source.disconnect();for(const node of nodes)node.disconnect();};}
export class SoundDeck{
  constructor(){this.activeDeck=1;this.windingMode=null;this.enabled=false;this.started=false;this.playing=true;this.volume=.55;this.step=0;this.currentTrack=DEFAULT_TRACK;}
  ensureContext(){
    if(!this.context){
      const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return false;
      const c=this.context=new Context();this.master=c.createGain();this.master.gain.value=0;
      this.mechanics=c.createGain();this.mechanics.gain.value=.70;this.mechanics.connect(c.destination);
      this.filter=c.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=6100;this.filter.Q.value=.3;
      this.compressor=c.createDynamicsCompressor();this.compressor.threshold.value=-18;this.compressor.ratio.value=3;
      this.analyser=c.createAnalyser();this.analyser.fftSize=256;this.samples=new Uint8Array(256);
      this.panner=c.createStereoPanner();this.filter.connect(this.compressor);this.compressor.connect(this.master);this.master.connect(this.analyser);this.analyser.connect(this.panner);this.panner.connect(c.destination);
      this.delay=c.createDelay(1);this.delay.delayTime.value=.34;const fb=c.createGain();fb.gain.value=.16;
      this.filter.connect(this.delay);this.delay.connect(fb);fb.connect(this.delay);fb.connect(this.compressor);
      this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const data=this.noise.getChannelData(0);let seed=14;for(let i=0;i<data.length;i++){seed=(seed*1664525+1013904223)>>>0;data[i]=(seed/4294967296-.5)*2;}
      const hiss=c.createBufferSource();hiss.buffer=this.noise;hiss.loop=true;const hg=c.createGain();hg.gain.value=.00065;hiss.connect(hg);hg.connect(this.filter);hiss.start();
      this.next=c.currentTime+.05;this.timer=setInterval(()=>this.schedule(),90);
    }
    return true;
  }
  async start(){
    if(!this.ensureContext())return false;
    await this.context.resume();if(this.localTrack?.loaded){this.started=true;return true;}this.next=this.context.currentTime+.02;this.enabled=true;this.started=true;this.sync(this.playing,this.volume);return true;
  }
  // Mechanical sounds have their own output: a paused tape still has audible controls.
  async mechanical(action,{deck=0,opening=false,closing=false}={}){
    if(!this.ensureContext())return false;
    try{await this.context.resume();}catch{return false;}
    const c=this.context,t=c.currentTime+.005,p=c.createStereoPanner();p.pan.value=deck===0?-.16:.16;p.connect(this.mechanics);
    const noise=(when,duration,amp,freq,q=1.2)=>{
      const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=this.noise;
      filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q;
      gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(amp,when+.0015);gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
      source.connect(filter);filter.connect(gain);gain.connect(p);source.start(when,.38);source.stop(when+duration+.01);
      disconnectWhenEnded(source,filter,gain);
    };
    const body=(when,amp,frequency,duration)=>{
      const source=c.createOscillator(),gain=c.createGain();source.type='triangle';source.frequency.setValueAtTime(frequency,when);source.frequency.exponentialRampToValueAtTime(frequency*.48,when+duration);
      gain.gain.setValueAtTime(amp,when);gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
      source.connect(gain);gain.connect(p);source.start(when);source.stop(when+duration+.01);disconnectWhenEnded(source,gain);
    };
    const rotary=['volume','balance','tuning'].includes(action);
    noise(t,rotary?.017:.032,rotary?.075:.20,rotary?2400:1700);
    if(!rotary){body(t,.065,205,.052);noise(t+.045,.019,.075,3200);}
    if(opening){noise(t+.045,.23,.060,820,.65);body(t+.065,.043,132,.19);noise(t+.34,.031,.10,1250);body(t+.34,.045,104,.070);}
    if(closing){noise(t+.03,.20,.046,960,.65);noise(t+.29,.037,.23,2200);body(t+.29,.11,185,.09);}
    setTimeout(()=>p.disconnect(),800);
    return true;
  }
  sync(playing,volume,balance=0){if(this.localTrack?.loaded)return;this.playing=playing;this.volume=volume;if(this.context){this.master.gain.setTargetAtTime(this.enabled&&playing?volume*.37:0,this.context.currentTime,.04);this.panner.pan.setTargetAtTime(balance,this.context.currentTime,.08);}}
  async load(file){
    if(!this.ensureContext())throw new Error('Audio playback is unavailable in this browser.');
    if(!this.localTrack)this.localTrack=new LocalAudioTrack(this.context,{onChange:()=>this.onTrackChange?.(),onEnded:()=>{this.setWinding(null);this.onTrackEnd?.(this.activeDeck);}});
    if(this.captureDestination&&this.localTrack.captureDestination!==this.captureDestination)this.localTrack.connectCapture(this.captureDestination);
    const loaded=await this.localTrack.load(file);if(!loaded)return false;
    this.enabled=false;this.started=true;this.master.gain.cancelScheduledValues(this.context.currentTime);this.master.gain.value=0;this.setWinding(null);
    this.currentTrack=this.localTrack.metadata;this.onTrackChange?.();return true;
  }
  syncTransport(state,action,deck=state.deck){
    if(!this.localTrack?.loaded){this.sync(state.audioPlaying,state.volume,state.balance);return;}
    if(['volume','balance','tuning'].includes(action))return;
    if(['play','forward','rewind'].includes(action))this.activeDeck=deck;
    const mechanism=state.transports?.[this.activeDeck]??{mode:state.audioPlaying?'play':state.mode,paused:state.paused};
    const mode=mechanism.paused?'pause':mechanism.mode==='record'?'stop':mechanism.mode;
    this.localTrack.setMode(mode);this.setWinding(['forward','rewind'].includes(mode)?mode:null);
  }
  setWinding(mode){
    if(mode===this.windingMode)return;
    for(const source of this.windingSources??[]){source.onended=null;try{source.stop();}catch{}source.disconnect();}
    for(const node of this.windingNodes??[])node.disconnect();this.windingSources=[];this.windingNodes=[];this.windingMode=mode;
    if(!mode||!this.context)return;
    const c=this.context;void c.resume().catch(()=>{});
    const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),motor=c.createOscillator(),motorGain=c.createGain();
    source.buffer=this.noise;source.loop=true;filter.type='bandpass';filter.frequency.value=mode==='rewind'?1650:2050;filter.Q.value=.55;gain.gain.value=.019;
    motor.type='triangle';motor.frequency.value=mode==='rewind'?89:113;motorGain.gain.value=.006;
    source.connect(filter);filter.connect(gain);gain.connect(this.mechanics);motor.connect(motorGain);motorGain.connect(this.mechanics);source.start();motor.start();
    this.windingSources=[source,motor];this.windingNodes=[filter,gain,motorGain];
  }
  update(now){this.localTrack?.update(now);}
  async startLoop(){if(!this.localTrack?.loaded)return false;this.setWinding(null);return this.localTrack.startLoop();}
  stopLoop(){this.localTrack?.stopLoop();this.setWinding(null);}
  decodeTrack(){return this.localTrack?.decode();}
  analyseTrack(){return this.localTrack?.prepareAnalysis();}
  musicFeatures(){return this.localTrack?.musicFeatures;}
  get trackInfo(){return this.localTrack?.info??null;}
  get trackFile(){return this.localTrack?.file??null;}
  getCaptureStream(){
    if(!this.ensureContext())return null;
    if(!this.captureDestination){this.captureDestination=this.context.createMediaStreamDestination();this.captureDestination.channelCount=2;this.panner.connect(this.captureDestination);this.mechanics.connect(this.captureDestination);this.localTrack?.connectCapture(this.captureDestination);}
    return this.captureDestination.stream;
  }
  note(midi,time,duration,amp,type='sine'){
    const c=this.context,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=440*2**((midi-69)/12);
    g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(amp,time+.022);g.gain.exponentialRampToValueAtTime(.0001,time+duration);o.connect(g);g.connect(this.filter);o.start(time);o.stop(time+duration+.05);disconnectWhenEnded(o,g);
  }
  percussion(time,kind){
    const c=this.context,g=c.createGain();
    if(kind==='kick'){const o=c.createOscillator();o.frequency.setValueAtTime(125,time);o.frequency.exponentialRampToValueAtTime(45,time+.17);g.gain.setValueAtTime(.17,time);g.gain.exponentialRampToValueAtTime(.0001,time+.32);o.connect(g);g.connect(this.filter);o.start(time);o.stop(time+.35);disconnectWhenEnded(o,g);}
    else{const n=c.createBufferSource();n.buffer=this.noise;const f=c.createBiquadFilter();f.type=kind==='hat'?'highpass':'bandpass';f.frequency.value=kind==='hat'?7300:1450;g.gain.setValueAtTime(kind==='hat'?.015:.041,time);g.gain.exponentialRampToValueAtTime(.0001,time+(kind==='hat'?.10:.20));n.connect(f);f.connect(g);g.connect(this.filter);n.start(time);n.stop(time+.24);disconnectWhenEnded(n,f,g);}
  }
  schedule(){
    const c=this.context;if(!c||!this.enabled||this.localTrack?.loaded||c.state!=='running')return;
    if(this.next<c.currentTime)this.next=c.currentTime+.04;
    while(this.next<c.currentTime+.20){
      const s=this.step%32,t=this.next,roots=[36,36,43,41],root=roots[Math.floor(s/8)];
      if(this.enabled&&this.playing){
        if(s%8===0){this.note(root,t,1.2,.09,'triangle');for(const n of [root+24,root+27,root+31])this.note(n,t,3.0,.027);}
        if(s%2===0)this.percussion(t,'hat');if(s%8===0||s%8===5)this.percussion(t,'kick');if(s%8===4)this.percussion(t,'snare');
        if(s%4===1)this.note(root+36+[0,7,3,10][Math.floor(s/4)%4],t,.7,.022);
      }
      this.next+=60/88/2;this.step++;
    }
  }
  level(){if(this.localTrack?.loaded)return this.localTrack.level();if(!this.enabled||!this.playing||!this.analyser)return -1;this.analyser.getByteTimeDomainData(this.samples);let sum=0;for(const s of this.samples)sum+=((s-128)/128)**2;this.rawRms=Math.sqrt(sum/this.samples.length);return Math.min(1,this.rawRms*12);}
  visualLevel(){return this.localTrack?.loaded?this.localTrack.rms:this.enabled&&this.playing?this.rawRms??0:0;}
}
