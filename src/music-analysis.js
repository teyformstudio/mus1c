// Read-only, local analysis. Frequency-max filtering follows the SuperFlux
// principle (Böck / Widmer). BeatRoot evaluates tempo and phase hypotheses;
// the animation clock is independent from the actual, possibly off-grid kicks.
import {trackBeatClock} from './beat-clock.js';
const RATE=12000,FFT=1024,HOP=128;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const percentile=(values,q)=>{const a=Array.from(values).sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(q*(a.length-1)))]:0;};
export const quietMusic=Object.freeze({pulse:0,beatId:0,beatAge:Infinity,strength:0,kickId:0,kickAge:Infinity,kickPulse:0,kickActivity:0,activationId:0,activationAge:Infinity,rhythmPhase:0,clockPulse:0,bpm:0,confidence:0});

function spectrumReader(){
  const real=new Float64Array(FFT),imag=new Float64Array(FFT),window=Float64Array.from({length:FFT},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(FFT-1)));
  const reversed=Uint16Array.from({length:FFT},(_,i)=>{let v=i,r=0;for(let b=0;b<10;b++){r=r*2+(v&1);v>>=1;}return r;});
  const cos=Float64Array.from({length:FFT/2},(_,i)=>Math.cos(-2*Math.PI*i/FFT)),sin=Float64Array.from({length:FFT/2},(_,i)=>Math.sin(-2*Math.PI*i/FFT));
  return (pcm,centre,out)=>{
    let sum=0;
    for(let i=0;i<FFT;i++){const sample=pcm[centre+i-FFT/2]??0;real[reversed[i]]=sample*window[i];imag[reversed[i]]=0;sum+=sample*sample;}
    for(let size=2;size<=FFT;size*=2){const half=size/2,step=FFT/size;
      for(let start=0;start<FFT;start+=size)for(let j=0;j<half;j++){
        const k=j*step,a=start+j,b=a+half,tr=real[b]*cos[k]-imag[b]*sin[k],ti=real[b]*sin[k]+imag[b]*cos[k];
        real[b]=real[a]-tr;imag[b]=imag[a]-ti;real[a]+=tr;imag[a]+=ti;
      }
    }
    for(let i=0;i<out.length;i++)out[i]=Math.hypot(real[i],imag[i])*4/FFT;
    return Math.sqrt(sum/FFT);
  };
}

// Box downsampling rejects ultrasonic content; a dominant channel also avoids
// cancelling a stereo bass line in recordings with opposite channel polarity.
function downsample(channels,sampleRate){
  let selected=channels[0],power=0;
  for(const channel of channels){let sum=0;for(let i=0;i<channel.length;i+=97)sum+=channel[i]**2;if(sum>power){power=sum;selected=channel;}}
  const pcm=new Float32Array(Math.ceil(selected.length*RATE/sampleRate)),step=sampleRate/RATE;
  for(let i=0;i<pcm.length;i++){const start=i*step,end=Math.min(selected.length,start+step);let sum=0;
    for(let j=Math.floor(start);j<Math.ceil(end);j++)sum+=(selected[j]??0)*(Math.min(j+1,end)-Math.max(j,start));
    pcm[i]=sum/Math.max(end-start,1e-9);
  }
  return pcm;
}

function tempoFromOnsets(envelope){
  if(envelope.length<200||!envelope.some(v=>v>0))return {bpm:0,confidence:0};
  const rate=RATE/HOP,min=Math.floor(rate*60/200),max=Math.ceil(rate*60/75),corr=new Float64Array(max*2+2);
  for(let lag=1;lag<corr.length;lag++){let cross=0,left=0,right=0;for(let i=lag;i<envelope.length;i++){const a=envelope[i],b=envelope[i-lag];cross+=a*b;left+=a*a;right+=b*b;}corr[lag]=cross/Math.sqrt(Math.max(1e-20,left*right));}
  let best=0,bestLag=0;
  for(let lag=min;lag<=max;lag++){
    // The full-period correlation must be present; subdivisions alone cannot
    // promote a fast hi-hat pattern into the dominant beat.
    const score=corr[lag]+.32*corr[lag*2]+.10*corr[Math.round(lag/2)];
    if(score>best){best=score;bestLag=lag;}
  }
  const delta=bestLag?clamp(.5*(corr[bestLag-1]-corr[bestLag+1])/(corr[bestLag-1]-2*corr[bestLag]+corr[bestLag+1]||1),-.5,.5):0;
  return {bpm:bestLag?60*rate/(bestLag+delta):0,confidence:clamp((best-.10)/.65)};
}

function* analyse(channels,sampleRate){
  const duration=channels[0].length/sampleRate,pcm=downsample(channels,sampleRate),frames=Math.ceil(pcm.length/HOP);
  const rms=new Float32Array(frames),bass=new Float32Array(frames),body=new Float32Array(frames),bassFlux=new Float32Array(frames),snareFlux=new Float32Array(frames);
  const read=spectrumReader(),mag=new Float64Array(FFT/2),previous=new Float64Array(FFT/2),older=new Float64Array(FFT/2),logs=new Float64Array(FFT/2);
  for(let frame=0;frame<frames;frame++){
    rms[frame]=read(pcm,frame*HOP,mag);let low=0,mid=0,lf=0,mf=0;
    for(let k=2;k<mag.length;k++){
      const hz=k*RATE/FFT;logs[k]=Math.log1p(mag[k]*120);
      const reference=Math.max(older[k-1],older[k],older[k+1]??0),rise=Math.max(0,logs[k]-reference);
      if(hz>=60&&hz<=120){low+=mag[k]**2;lf+=rise;}
      if(hz>=180&&hz<=3500){mid+=mag[k]**2;mf+=rise;}
    }
    bass[frame]=Math.sqrt(low);body[frame]=Math.sqrt(mid);bassFlux[frame]=lf/5;snareFlux[frame]=mf/280;
    older.set(previous);previous.set(logs);
    if(frame%192===191)yield;
  }
  // Independent normalization keeps a snare attack detectable beside a large
  // sub-bass line; loud low frequencies must not mask the broken drum pattern.
  const kickNovel=bassFlux.map((v,i)=>v*Math.sqrt(bass[i])),snareNovel=snareFlux.map((v,i)=>v*Math.sqrt(body[i]));
  const kickScale=Math.max(.0005,percentile(kickNovel,.97)),snareScale=Math.max(.0005,percentile(snareNovel,.97));
  for(let i=0;i<frames;i++){bassFlux[i]=kickNovel[i]/kickScale;snareFlux[i]=snareNovel[i]/snareScale;}
  // Pick each band independently: a bright hat/snare must never erase the
  // simultaneous low-frequency attack. Do not require a short kick tail.
  const radius=Math.round(RATE/HOP*.8),candidates=[];
  for(const [envelope,lowBand]of [[bassFlux,true],[snareFlux,false]]){
    const peaks=[];
    for(let i=3;i<frames-3;i++){
      if(envelope[i]<.035||rms[i]<.0005||envelope[i]<=envelope[i-1]||envelope[i]<envelope[i+1]||envelope[i]<envelope[i-2]||envelope[i]<envelope[i+2])continue;
      const local=envelope.subarray(Math.max(0,i-radius),Math.min(frames,i+radius)),median=percentile(local,.5),mad=percentile(Array.from(local,v=>Math.abs(v-median)),.5);
      if(envelope[i]<median+Math.max(.025,mad*3.0))continue;
      const before=Math.max(0,i-4),lowRise=(bass[i]-bass[before])/Math.max(bass[i],.0001),midRise=(body[i]-body[before])/Math.max(body[i],.0001);
      if(lowBand?lowRise<.16:midRise<.20)continue;
      let peak=i;for(let j=i+1;j<=Math.min(frames-1,i+6);j++)if(bass[j]>bass[peak])peak=j;
      const event={time:Math.max(0,i*HOP/RATE+.010),score:envelope[i],kickScore:lowBand?envelope[i]:0,kickPeak:bass[peak],kickBandShare:bass[peak]**2/Math.max(1e-12,bass[peak]**2+body[peak]**2),lowRise,bass:lowBand?1:0,frame:i};
      const last=peaks.at(-1);
      if(last&&event.time-last.time<(lowBand?.135:.072)){if(event.score>last.score)peaks[peaks.length-1]=event;}else peaks.push(event);
    }
    const top=percentile(peaks.map(e=>e.score),.90),floor=Math.max(top*.34,percentile(peaks.map(e=>e.score),.65)*.55);
    candidates.push(...peaks.filter(e=>e.score>=floor).map(e=>({...e,strength:clamp(Math.pow(e.score/Math.max(top,1e-9),.65))})));
    yield;
  }
  candidates.sort((a,b)=>a.time-b.time);
  const merged=[];
  for(const event of candidates){
    const last=merged.at(-1);
    if(last&&event.time-last.time<.055){
      // Preserve the low-band timing and evidence when a simultaneous snare wins.
      const kick=last.kickScore>=event.kickScore?last:event,score=Math.max(last.score,event.score),strength=Math.max(last.strength,event.strength);
      merged[merged.length-1]={...kick,score,strength,bass:Math.max(last.bass,event.bass)};
    }else merged.push(event);
  }
  const events=merged.map((e,index)=>({...e,id:index+1})),kicks=events.filter(e=>e.kickScore>0&&e.lowRise>.16&&e.kickBandShare>.055);
  const bassCandidates=candidates.filter(e=>e.bass),snareCandidates=candidates.filter(e=>!e.bass);
  const envelope=new Float32Array(frames);for(const e of candidates)for(let j=-1;j<=1;j++)if(envelope[e.frame+j]!==undefined)envelope[e.frame+j]+=e.strength*(j===0?1:.45);
  const tempo=tempoFromOnsets(envelope);tempo.halfTimeBpm=tempo.bpm;
  const activeSpan=candidates.length?Math.max(1,candidates.at(-1).time-candidates[0].time):duration;
  if(tempo.bpm>=75&&tempo.bpm<100&&bassCandidates.length/activeSpan>2.2&&snareCandidates.length/activeSpan>1.05){tempo.bpm*=2;tempo.confidence*=.84;}
  // Four-on-the-floor is best timed from the kick band, independently of hats.
  // Broken rhythms retain the multi-band BeatRoot hypotheses and fixed clock.
  const gaps=kicks.slice(1).map((e,i)=>e.time-kicks[i].time),step=percentile(gaps,.50);
  const steady=kicks.length>=6&&step>=60/210&&step<=60/65&&gaps.filter(g=>Math.abs(g-step)<step*.09).length>=gaps.length*.72;
  const clock=trackBeatClock(steady?kicks:events,{...tempo,bpm:steady?60/step:tempo.bpm,anchor:kicks[0]?.time},duration);
  return {duration,rate:RATE/HOP,rms,events,kicks,...tempo,clock};
}

export function analyseMusicPCM(channels,sampleRate){const generator=analyse(channels,sampleRate);let step;do{step=generator.next();}while(!step.done);return createMusicTimeline(step.value);}
export async function analyseMusicBuffer(buffer){
  const generator=analyse(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate);
  let step;do{step=generator.next();if(!step.done)await new Promise(resolve=>setTimeout(resolve,0));}while(!step.done);
  return createMusicTimeline(step.value);
}
export function createMusicTimeline(data){
  const {duration,rate,rms,events,kicks=[],halfTimeBpm}=data,clock=data.clock??{beats:[],bpm:0,confidence:0,period:0};
  const bpm=clock.bpm||data.bpm,confidence=clock.confidence,beats=clock.beats.filter(b=>b.time<duration),period=clock.period||(bpm?60/bpm:.5);
  // The first kick activates the visual intensity, never a new phase clock.
  const activations=kicks.slice(0,1);
  function lastBefore(list,time){let lo=0,hi=list.length;while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].time<=time)lo=mid+1;else hi=mid;}return list[lo-1];}
  const readRms=seconds=>{const phase=(Math.max(0,seconds)%duration)*rate,index=Math.min(rms.length-1,Math.floor(phase)),next=Math.min(rms.length-1,index+1);return rms[index]+(rms[next]-rms[index])*(phase-Math.floor(phase));};
  const level=seconds=>Math.min(1,readRms(seconds)*12);level.rms=readRms;
  return {events,kicks,beats,bpm,confidence,duration,level,halfTimeBpm,
    sample(seconds){
      const time=Math.max(0,seconds),cycle=Math.floor(time/duration),phase=time%duration;
      const beat=lastBefore(beats,phase),kick=lastBefore(kicks,phase),activation=lastBefore(activations,phase);
      const age=beat?phase-beat.time:Infinity,kickAge=kick?phase-kick.time:Infinity;
      const rhythmPhase=Number.isFinite(age)?clamp(age/period):0;
      const clockPulse=beat?Math.exp(-age/Math.min(.105,period*.24)):0;
      const kickActivity=kick?Math.exp(-Math.max(0,kickAge-period*2.2)/(period*.72)):0;
      const audible=readRms(seconds)>.0005,quiet=audible?.07:0,strength=quiet+(1-quiet)*kickActivity;
      const kickPulse=kick?kick.strength*Math.exp(-kickAge/.14):0;
      const activationAge=activation?phase-activation.time:Infinity;
      const pulse=beats.length?clockPulse*strength:kickPulse*kickActivity;
      return {time:phase,rms:readRms(seconds),pulse,clockPulse,beatId:beat?cycle*beats.length+beat.id:0,beatAge:age,strength,rhythmPhase,kickActivity,beatPeriod:period,
        kickId:kick?cycle*events.length+kick.id:0,kickAge,kickPulse,kickStrength:kick?.strength??0,
        activationId:activation?cycle*events.length+activation.id:0,activationAge,bpm,confidence};
    },audit:()=>({musicAnalysis:'BeatRoot fixed clock',strongAccents:events.length,kickAccents:kicks.length,clockBeats:beats.length,tempoBpm:bpm,tempoConfidence:confidence,tempoAnchor:clock.anchor??clock.phase,tempoFixed:true})
  };
}
