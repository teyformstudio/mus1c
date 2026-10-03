import TempoInduction from 'music-tempo/dist/node/TempoInduction.js';
import BeatTracking from 'music-tempo/dist/node/BeatTracking.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const median=a=>{const sorted=a.slice().sort((x,y)=>x-y);return sorted.length?sorted[sorted.length>>1]:0;};

// BeatRoot evaluates competing tempo/phase agents. A robust regression then
// removes frame quantization: a constant-tempo recording gets one exact clock,
// rather than accumulating the rounded FFT hop error on every beat.
export function trackBeatClock(events,seed,duration){
  const empty={beats:[],bpm:0,confidence:0,phase:0,period:0,method:'BeatRoot'};
  if(events.length<5||!seed.bpm)return empty;
  const period=60/seed.bpm;
  let densest=[];
  for(let i=0,j=0;i<events.length;i++){
    while(j<events.length&&events[j].time-events[i].time<32)j++;
    if(j-i>densest.length)densest=events.slice(i,j);
  }
  const start=densest[0].time,times=densest.map(e=>e.time-start),scores=densest.map(e=>Math.sqrt(Math.min(2,e.strength??e.score)));
  let hypotheses=[period];
  try{
    const parameters={widthTreshold:.014,maxTempos:8,minBeatInterval:60/210,maxBeatInterval:60/65};
    const clusters=TempoInduction.mergeClusters(TempoInduction.processRhythmicEvents(times,parameters),parameters);
    const ranked=TempoInduction.calculateScore(clusters,parameters);
    hypotheses.push(...TempoInduction.createTempoList({...clusters,...ranked},parameters));
  }catch{/* The independent spectral autocorrelation remains a valid hypothesis. */}
  hypotheses=hypotheses.filter((p,i,list)=>Math.abs(Math.log(p/period))<.15&&!list.slice(0,i).some(q=>Math.abs(p-q)<.001));
  let agents=[];
  try{agents=BeatTracking.trackBeat(times,scores,hypotheses,{initPeriod:Math.min(5,times.at(-1)),expiryTime:40,toleranceWndInner:.025,toleranceWndPre:.12,toleranceWndPost:.16,maxChange:.07});}catch{return empty;}
  const ranked=agents.filter(a=>a.score>0&&a.events.length>=5).sort((a,b)=>
    (b.score/(1+Math.abs(Math.log(b.beatInterval/period))*2))-(a.score/(1+Math.abs(Math.log(a.beatInterval/period))*2)));
  const winner=ranked[0];if(!winner)return empty;
  let step=winner.beatInterval,origin=winner.events[0]+start;
  // A dense break can give an off-beat agent a high score. Compare phase
  // alignment over the whole window instead of trusting its first accepted hit.
  let phaseScore=-1;
  for(const candidate of densest.slice(0,64)){
    let score=0;
    for(const e of densest){const cycles=(e.time-candidate.time)/step,distance=Math.abs(cycles-Math.round(cycles));score+=Math.sqrt(e.strength??1)*Math.max(0,1-distance/.13);}
    if(score>phaseScore){phaseScore=score;origin=candidate.time;}
  }
  function fit(list,phase,interval){
    const pairs=list.map(e=>({time:e.time,n:Math.round((e.time-phase)/interval),w:Math.sqrt(e.strength??1)})).filter(p=>Math.abs(p.time-phase-p.n*interval)<interval*.145);
    if(pairs.length<5)return null;
    let weight=0,x=0,y=0;for(const p of pairs){weight+=p.w;x+=p.n*p.w;y+=p.time*p.w;}x/=weight;y/=weight;
    let xy=0,xx=0;for(const p of pairs){xy+=p.w*(p.n-x)*(p.time-y);xx+=p.w*(p.n-x)**2;}
    const slope=xy/xx;if(!Number.isFinite(slope)||Math.abs(slope/interval-1)>.06)return null;
    const offset=y-slope*x,residual=median(pairs.map(p=>Math.abs(p.time-offset-p.n*slope)));
    return {phase:offset,period:slope,count:pairs.length,residual};
  }
  let fitted;
  for(let i=0;i<4;i++){fitted=fit(densest,origin,step);if(!fitted)break;origin=fitted.phase;step=fitted.period;}
  // Refining on the entire track prevents drift over long electronic mixes.
  const full=fit(events,origin,step),steady=full&&full.count>=events.length*(fitted?.count??0)/densest.length*.75&&full.residual<Math.max(.009,step*.035);
  if(steady){origin=full.phase;step=full.period;}
  const confidence=clamp((fitted?.count??0)/Math.max(1,densest.length)*1.6,0,1)*(1-clamp((fitted?.residual??step)/(step*.14),0,.8));
  if(confidence<.28)return {...empty,confidence};
  const beats=[];
  if(steady){
    const first=origin+Math.ceil(-origin/step)*step;
    for(let t=first;t<duration+step;t=first+beats.length*step)beats.push({time:t,id:beats.length+1});
  }else{
    // For live timing or tempo changes, track every section and interpolate the
    // missing beats. A short median filter removes onset jitter, not the rhythm.
    try{
      const allTimes=events.map(e=>e.time),allScores=events.map(e=>Math.sqrt(e.strength??1));
      const tracked=BeatTracking.trackBeat(allTimes,allScores,[step],{initPeriod:5,expiryTime:duration+1,toleranceWndInner:.025,toleranceWndPre:.13,toleranceWndPost:.20,maxChange:.18});
      const best=tracked.filter(a=>a.score>0).sort((a,b)=>b.score-a.score)[0];best?.fillBeats();
      const grid=best?.events??[];
      for(let i=0;i<grid.length;i++){const t=grid[i],neighbours=grid.slice(Math.max(0,i-2),Math.min(grid.length,i+3));
        const corrections=neighbours.map((value,j)=>value+(i-(Math.max(0,i-2)+j))*step);
        beats.push({time:median(corrections),id:beats.length+1});}
      if(beats.length){while(beats[0].time-step>=0)beats.unshift({time:beats[0].time-step});while(beats.at(-1).time<duration)beats.push({time:beats.at(-1).time+step});beats.forEach((b,i)=>b.id=i+1);}
    }catch{/* A phase-locked uniform fallback is preferable to random accents. */}
    if(!beats.length)for(let t=origin+Math.ceil(-origin/step)*step;t<duration+step;t+=step)beats.push({time:t,id:beats.length+1});
  }
  return {beats,bpm:60/step,confidence,phase:beats[0]?.time??origin,period:step,method:'BeatRoot',steady:!!steady};
}
