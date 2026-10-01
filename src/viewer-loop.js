export function createViewerLoop({renderer,scene,model,cameraRig,sound,resolution,reflections,getViewState,status}){
  const {camera,controls}=cameraRig,startTime=performance.now();
  let fixedTime=null,lavaPaused=false,lavaPauseTime=0,lavaOffset=0,locked=false,frame=null;
  const simulationTime=()=>fixedTime??(performance.now()-startTime)/1000;
  function render(){model.setCamera(camera.position);if(!locked){scene.updateMatrixWorld();camera.updateMatrixWorld();reflections?.update(camera);renderer.render(scene,camera);}}
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(locked||document.hidden||getViewState().comparing)return;
    controls.enabled=true;resolution.update(now,cameraRig.update(now));
    const time=simulationTime();
    model.state.audioLevel=sound.level();
    if(model.update(time,lavaPaused?lavaPauseTime:time-lavaOffset))renderer.shadowMap.needsUpdate=true;
    render();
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
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();locked=true;status.hidden=false;status.innerHTML='<p>Восстанавливаем 3D-сцену…</p>';});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{locked=false;renderer.shadowMap.needsUpdate=true;reflections?.reset();status.hidden=true;});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelAnimationFrame(frame);frame=null;}
    else if(frame===null)frame=requestAnimationFrame(tick);
  });
  return {render,setLavaPaused,setSimulationTime,start:()=>{if(frame===null)frame=requestAnimationFrame(tick);}};
}
