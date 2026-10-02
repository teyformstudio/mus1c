import * as THREE from 'three';

export function recordRenderError(renderer,phase,error){
  const debug=renderer.debug??(renderer.debug={}),errors=debug.sceneErrors??(debug.sceneErrors=[]);
  const message=String(error?.message??error),previous=errors.at(-1);
  if(previous?.phase===phase&&previous.message===message){previous.count++;return;}
  errors.push({phase,message,count:1});if(errors.length>16)errors.shift();
}

export function createRenderer(){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.debug.sceneErrors=[];
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
    const message=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n');
    recordRenderError(renderer,'Shader compilation',message);console.error('Shader compilation:',message);
  };
  renderer.setClearColor(0x090709);return renderer;
}

export function createResolutionController(renderer,viewport,camera,aspect){
  const dock=document.getElementById('controls-dock');
  let width=0,height=0,ratio=0,lastMovement=-Infinity;
  function apply(now,moving){
    if(moving)lastMovement=now;
    const maximum=Math.min(window.devicePixelRatio||1,2,Math.sqrt(3000000/Math.max(1,width*height)));
    const next=Math.round(Math.min(maximum,now-lastMovement<180?1.15:maximum)*100)/100;
    if(next!==ratio){ratio=next;renderer.setPixelRatio(ratio);}
  }
  function resize(){
    const dockHeight=dock?.offsetHeight||0,availableHeight=Math.max(1,window.innerHeight-dockHeight);
    width=Math.min(window.innerWidth,availableHeight*aspect);height=width/aspect;
    viewport.style.bottom=dockHeight+'px';
    document.documentElement?.style.setProperty('--dock-height',dockHeight+'px');
    viewport.style.width=width+'px';viewport.style.height=height+'px';
    apply(performance.now(),false);renderer.setSize(Math.round(width),Math.round(height));
    camera.aspect=aspect;camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize);resize();
  if(typeof ResizeObserver!=='undefined'&&dock)new ResizeObserver(resize).observe(dock);
  return {update:apply,get pixelRatio(){return ratio;},get pixels(){return Math.round(width*height*ratio*ratio);}};
}
