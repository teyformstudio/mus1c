import {artPresets} from './art-presets.js';

// Only time changes: saved poses, collision-safe curves and smooth orientation
// remain shared by live playback and the zero-based MP4 timeline.
export function styleCameraRoute(route,preset){
  const profile=artPresets[preset]?.camera;if(!profile)return route;
  const {speed}=profile,segments=route.segments.map(s=>({...s,start:s.start/speed,duration:s.duration/speed}));
  const duration=route.duration/speed;
  const sample=seconds=>route.sample(seconds*speed);
  function audit(){
    const base=route.audit();
    return {...base,duration,speed:route.speed*speed,segments:segments.map(({kind,length,duration})=>({kind,length,duration})),motionPreset:preset,motionStyle:'Constant speed',speedMultiplier:speed,minimumSpeedMultiplier:speed,maximumSpeedMultiplier:speed,cameraImpact:!!profile.impact,
      maxAngularSpeed:base.maxAngularSpeed*speed,maxAngularAcceleration:base.maxAngularAcceleration*speed*speed,maxTranslationAcceleration:base.maxTranslationAcceleration*speed*speed};
  }
  return {...route,duration,speed:route.speed*speed,segments,sample,audit};
}
