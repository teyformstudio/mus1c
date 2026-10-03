import {recordRenderError} from './rendering.js';

export function createViewerLoop({renderer,scene,model,cameraRig,sound,resolution,reflections,cinematic,status}){
  const {camera}=cameraRig,startTime=performance.now();
  let fixedTime=null,timeOffset=0,capturing=false,lavaPaused=false,lavaPauseTime=0,lavaOffset=0,locked=false,frame=null;
  const simulationTime=(now=performance.now())=>fixedTime??((now-startTime)/1000+timeOffset);
  function render(now=performance.now()){
    if(locked)return;
    if(!capturing&&model.state&&sound?.musicFeatures)model.state.musicFeatures=sound.musicFeatures();
    cinematic?.prepare?.(now);
    try{
      cinematic?.applyCameraImpact?.();
      model.setView?.(camera);model.setCamera(camera.position);scene.updateMatrixWorld();camera.updateMatrixWorld();
      try{reflections?.update(camera,now);}catch(error){recordRenderError(renderer,'Planar reflection',error);reflections?.reset();}
      if(cinematic)cinematic.render(now);else renderer.render(scene,camera);
    }finally{cinematic?.restoreCameraImpact?.();}
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(locked||capturing||document.hidden)return;
    resolution.update(now,cameraRig.update(now));
    const time=simulationTime(now);
    model.setView?.(camera);
    sound.update?.(now);model.state.audioLevel=sound.level();model.state.musicEnergy=sound.visualLevel?.()??Math.max(0,model.state.audioLevel)/12;
    model.state.musicFeatures=sound.musicFeatures?.();
    if(model.update(time,lavaPaused?lavaPauseTime:time-lavaOffset))renderer.shadowMap.needsUpdate=true;
    render(now);
  }
  function setLavaPaused(paused){
    if(paused===lavaPaused)return;
    const time=simulationTime();lavaPaused=paused;
    if(paused)lavaPauseTime=time-lavaOffset;else lavaOffset=time-lavaPauseTime;
  }
  function setSimulationTime(time){
    fixedTime=time;
    model.setView?.(camera);
    if(model.update(time,lavaPaused?lavaPauseTime:time-lavaOffset))renderer.shadowMap.needsUpdate=true;
    render();
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();cameraRig.fly.stop();locked=true;status.hidden=false;status.innerHTML='<p>Restoring the 3D scene…</p>';});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{locked=false;renderer.shadowMap.needsUpdate=true;reflections?.reset();status.hidden=true;});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelAnimationFrame(frame);frame=null;}
    else if(frame===null)frame=requestAnimationFrame(tick);
  });
  function beginCapture(width,height){
    if(capturing)throw new Error('An export is already running.');
    const base=simulationTime(),previousAspect=camera.aspect;let last=0;capturing=true;
    try{
      if(camera.aspect!==width/height){camera.aspect=width/height;camera.updateProjectionMatrix();}
      resolution.beginCapture(width,height);reflections?.reset();
    }catch(error){capturing=false;camera.aspect=previousAspect;camera.updateProjectionMatrix();resolution.endCapture();throw error;}
    return {
      render(seconds,level,rms=Math.max(0,level)/12,features){if(locked||renderer.getContext?.().isContextLost())throw new Error('The 3D context was lost. Start the export again.');last=seconds;model.setView?.(camera);model.state.audioLevel=level;model.state.musicEnergy=rms;model.state.musicFeatures=features;if(model.update(base+seconds,lavaPaused?lavaPauseTime:base+seconds-lavaOffset))renderer.shadowMap.needsUpdate=true;render(seconds*1000);},
      close(){if(!capturing)return;capturing=false;if(fixedTime===null)timeOffset=base+last-(performance.now()-startTime)/1000;camera.aspect=previousAspect;camera.updateProjectionMatrix();resolution.endCapture();reflections?.reset();render();}
    };
  }
  return {render,setLavaPaused,setSimulationTime,beginCapture,setPreviewAspect(aspect){if(capturing)return false;resolution.setPreviewAspect(aspect);reflections?.reset();render();return true;},start:()=>{if(frame===null)frame=requestAnimationFrame(tick);}};
}
