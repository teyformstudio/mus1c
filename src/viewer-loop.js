import {recordRenderError} from './rendering.js';

export function createViewerLoop({renderer,scene,model,cameraRig,sound,resolution,reflections,cinematic,status}){
  const {camera}=cameraRig,startTime=performance.now();
  let fixedTime=null,lavaPaused=false,lavaPauseTime=0,lavaOffset=0,locked=false,frame=null;
  const simulationTime=(now=performance.now())=>fixedTime??(now-startTime)/1000;
  function render(now=performance.now()){
    if(locked)return;
    model.setCamera(camera.position);scene.updateMatrixWorld();camera.updateMatrixWorld();
    try{reflections?.update(camera,now);}catch(error){recordRenderError(renderer,'Planar reflection',error);reflections?.reset();}
    if(cinematic)cinematic.render(now);else renderer.render(scene,camera);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(locked||document.hidden)return;
    resolution.update(now,cameraRig.update(now));
    const time=simulationTime(now);
    sound.update?.(now);model.state.audioLevel=sound.level();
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
    if(model.update(time,lavaPaused?lavaPauseTime:time-lavaOffset))renderer.shadowMap.needsUpdate=true;
    render();
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();cameraRig.fly.stop();locked=true;status.hidden=false;status.innerHTML='<p>Restoring the 3D scene…</p>';});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{locked=false;renderer.shadowMap.needsUpdate=true;reflections?.reset();status.hidden=true;});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelAnimationFrame(frame);frame=null;}
    else if(frame===null)frame=requestAnimationFrame(tick);
  });
  return {render,setLavaPaused,setSimulationTime,start:()=>{if(frame===null)frame=requestAnimationFrame(tick);}};
}
