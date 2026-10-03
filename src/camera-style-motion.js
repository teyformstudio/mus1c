import {artPresets} from './art-presets.js';

// Only time changes: saved poses, collision-safe curves and smooth orientation
// remain shared by live playback and the zero-based MP4 timeline.
export function styleCameraRoute(route,preset){
  const profile=artPresets[preset]?.camera;if(!profile)return route;
  const {speed,easing}=profile,segments=route.segments.map(s=>({...s,start:s.start/speed,duration:s.duration/speed}));
  const duration=route.duration/speed,peak=speed*(1+easing),minimum=speed*(1-easing);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function sample(seconds){
    const local=route.loop?((seconds%duration)+duration)%duration:clamp(seconds,0,duration);
    let index=segments.findIndex(s=>local<s.start+s.duration);if(index<0)index=segments.length-1;
    const segment=segments[index],original=route.segments[index],t=clamp((local-segment.start)/segment.duration,0,1);
    const eased=t-easing*Math.sin(t*Math.PI*2)/(Math.PI*2);
    const frame=route.sample(original.start+eased*original.duration);
    return {...frame,progress:local/duration};
  }
  function audit(){
    const base=route.audit(),timeAcceleration=2*Math.PI*easing*speed*speed/Math.max(.001,Math.min(...route.segments.map(s=>s.duration)));
    return {...base,duration,speed:route.speed*speed,segments:segments.map(({kind,length,duration})=>({kind,length,duration})),constantTranslationSpeed:false,motionPreset:preset,motionStyle:'Ease in / out',speedMultiplier:speed,minimumSpeedMultiplier:minimum,maximumSpeedMultiplier:peak,
      maxAngularSpeed:base.maxAngularSpeed*peak,maxAngularAcceleration:base.maxAngularAcceleration*peak*peak+base.maxAngularSpeed*timeAcceleration,maxTranslationAcceleration:base.maxTranslationAcceleration*peak*peak+base.speed*timeAcceleration};
  }
  return {...route,duration,speed:route.speed*speed,segments,sample,audit};
}
