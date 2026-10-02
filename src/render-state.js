import * as THREE from 'three';

// Reused snapshots keep auxiliary renders from leaking target, viewport or
// scissor state into the main frame. No synchronous GPU queries are needed.
export function createRenderState(renderer){
  const viewport=new THREE.Vector4(),scissor=new THREE.Vector4(),colour=new THREE.Color();
  const state={};
  return {
    save(){
      state.target=renderer.getRenderTarget();state.face=renderer.getActiveCubeFace?.()??0;state.mip=renderer.getActiveMipmapLevel?.()??0;
      state.autoClear=renderer.autoClear;state.xr=renderer.xr?.enabled;
      state.shadowAuto=renderer.shadowMap?.autoUpdate;state.shadowDirty=renderer.shadowMap?.needsUpdate;
      state.scissorTest=renderer.getScissorTest?.();state.alpha=renderer.getClearAlpha?.();
      renderer.getViewport?.(viewport);renderer.getScissor?.(scissor);renderer.getClearColor?.(colour);
      return state;
    },
    restore(shadowDirty=state.shadowDirty){
      renderer.autoClear=state.autoClear;
      if(renderer.xr)renderer.xr.enabled=state.xr;
      if(renderer.shadowMap){renderer.shadowMap.autoUpdate=state.shadowAuto;renderer.shadowMap.needsUpdate=shadowDirty;}
      if(renderer.getClearColor)renderer.setClearColor(colour,state.alpha);
      if(renderer.getViewport)renderer.setViewport(viewport);
      if(renderer.getScissor)renderer.setScissor(scissor);
      if(state.scissorTest!==undefined)renderer.setScissorTest(state.scissorTest);
      // Set the target last: its viewport/scissor may differ from the default canvas.
      renderer.setRenderTarget(state.target,state.face,state.mip);
    }
  };
}
