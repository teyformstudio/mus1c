import TempoInduction from 'music-tempo/dist/node/TempoInduction.js';
import BeatTracking from 'music-tempo/dist/node/BeatTracking.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const median=a=>{const sorted=a.slice().sort((x,y)=>x-y);return sorted.length?sorted[sorted.length>>1]:0;};
const weight=e=>Math.sqrt(Math.min(2,e.strength??e.score??1));

function fit(events,phase,period){
  const pairs=events.map(e=>({time:e.time,n:Math.round((e.time-phase)/period),w:weight(e)})).filter(p=>Math.abs(p.time-phase-p.n*period)<period*.145);
  if(pairs.length<5)return null;
  let sum=0,x=0,y=0;for(const p of pairs){sum+=p.w;x+=p.n*p.w;y+=p.time*p.w;}x/=sum;y/=sum;
  let xy=0,xx=0;for(const p of pairs){xy+=p.w*(p.n-x)*(p.time-y);xx+=p.w*(p.n-x)**2;}
  const step=xy/xx;if(!Number.isFinite(step)||Math.abs(step/period-1)>.06)return null;
  const origin=y-step*x,residual=median(pairs.map(p=>Math.abs(p.time-origin-p.n*step)));
  return {phase:origin,period:step,count:pairs.length,residual};
}
function alignment(events,phase,period){
  let aligned=0,total=0;const occupied=new Set();
  for(const e of events){const n=Math.round((e.time-phase)/period),distance=Math.abs(e.time-phase-n*period)/period,w=weight(e);total+=w;
    aligned+=w*Math.max(0,1-distance/.145);if(distance<.10)occupied.add(n);}
  const coverage=aligned/Math.max(1,total),span=(events.at(-1).time-events[0].time)/period+1,occupancy=Math.min(1,occupied.size/span);
  // Both the fraction of explained onsets and the fraction of occupied beats
  // matter: a double-time grid cannot win just by adding empty subdivisions.
  return {score:2*coverage*occupancy/Math.max(.001,coverage+occupancy),coverage};
}

// Entirely offline: evaluate separated sections, refine on the whole recording,
// then freeze ONE period and ONE anchor. Playback never invokes BeatRoot again.
export function trackBeatClock(events,seed,duration){
  const empty={beats:[],bpm:0,confidence:0,phase:0,period:0,method:'BeatRoot fixed clock',steady:true};
  if(events.length<5)return empty;
  const prior=seed.bpm?60/seed.bpm:0,windows=[];
  for(let section=0;section<3;section++){
    let densest=[];
    for(let i=0,j=0;i<events.length;i++){
      if(events[i].time<section*duration/3||events[i].time>=(section+1)*duration/3)continue;
      j=Math.max(i,j);while(j<events.length&&events[j].time-events[i].time<32)j++;
      if(j-i>densest.length)densest=events.slice(i,j);
    }
    if(densest.length>=5&&!windows.some(w=>w[0].time===densest[0].time))windows.push(densest);
  }
  const hypotheses=prior?[prior,prior/2,prior*2]:[];
  for(const window of windows){
    const times=window.map(e=>e.time-window[0].time);
    try{
      const parameters={widthTreshold:.014,maxTempos:8,minBeatInterval:60/210,maxBeatInterval:60/65};
      const clusters=TempoInduction.mergeClusters(TempoInduction.processRhythmicEvents(times,parameters),parameters),ranked=TempoInduction.calculateScore(clusters,parameters);
      hypotheses.push(...TempoInduction.createTempoList({...clusters,...ranked},parameters));
    }catch{/* Other windows and the spectral prior still supply hypotheses. */}
  }
  const unique=hypotheses.filter((p,i,a)=>p>=60/210&&p<=60/65&&!a.slice(0,i).some(q=>Math.abs(p-q)<.0015));
  const candidates=[];
  for(const window of windows){
    const start=window[0].time,times=window.map(e=>e.time-start);let agents=[];
    try{agents=BeatTracking.trackBeat(times,window.map(weight),unique,{initPeriod:Math.min(5,times.at(-1)),expiryTime:40,toleranceWndInner:.025,toleranceWndPre:.12,toleranceWndPost:.16,maxChange:.07});}catch{/* Direct comb fits remain available. */}
    const steps=[...unique,...agents.filter(a=>a.score>0&&a.events.length>=5).sort((a,b)=>b.score-a.score).slice(0,8).map(a=>a.beatInterval)];
    for(const step of steps){
      let origin=start,best=-1;
      for(const e of window.slice(0,64)){const score=alignment(window,e.time,step).score;if(score>best){best=score;origin=e.time;}}
      let candidate={phase:origin,period:step};
      for(let i=0;i<4;i++){const refined=fit(window,candidate.phase,candidate.period);if(!refined)break;candidate=refined;}
      for(let i=0;i<3;i++){const refined=fit(events,candidate.phase,candidate.period);if(!refined)break;candidate=refined;}
      const matches=windows.map(w=>alignment(w,candidate.phase,candidate.period));
      const consensus=median(matches.map(m=>m.score)),global=alignment(events,candidate.phase,candidate.period);
      const priorBonus=prior ? .018*Math.exp(-Math.abs(Math.log(candidate.period/prior))/.05):0;
      candidate.score=global.score*.60+consensus*.40+priorBonus;
      candidate.confidence=clamp(global.coverage*1.8,0,1)*(1-clamp((candidate.residual??candidate.period)/(candidate.period*.14),0,.8));
      candidates.push(candidate);
    }
  }
  const winner=candidates.sort((a,b)=>b.score-a.score)[0];if(!winner||winner.confidence<.28)return {...empty,confidence:winner?.confidence??0};
  const period=winner.period,anchor=Number.isFinite(seed.anchor)?seed.anchor:winner.phase;
  const first=anchor+Math.ceil(-anchor/period)*period,beats=[];
  for(let i=0;first+i*period<duration+period;i++)beats.push(Object.freeze({time:first+i*period,id:i+1}));
  return Object.freeze({beats:Object.freeze(beats),bpm:60/period,confidence:winner.confidence,phase:first,anchor,period,method:'BeatRoot fixed clock',steady:true});
}
