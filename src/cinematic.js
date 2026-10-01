import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

// Camera-space depth, rather than Euclidean distance, is what the depth texture stores.
// Protect the entire main cabinet, including side-on and close inspection views.
export function createRecorderFocus(model,config){
  const point=new THREE.Vector3(),transform=new THREE.Matrix4();
  const corners=[];
  for(const x of [-config.radioWidth/2,config.radioWidth/2])for(const y of [0,config.radioHeight])for(const z of [-config.radioDepth,.024])corners.push(new THREE.Vector3(x,y,z));
  const state={distance:1,halfRange:.12,near:1,far:1};
  return {state,update(camera){
    const distance=Math.max(camera.near*2,-point.copy(model.focus).applyMatrix4(camera.matrixWorldInverse).z);
    transform.multiplyMatrices(camera.matrixWorldInverse,model.hero.matrixWorld);
    let near=Infinity,far=-Infinity;
    for(const corner of corners){const depth=-point.copy(corner).applyMatrix4(transform).z;near=Math.min(near,depth);far=Math.max(far,depth);}
    state.distance=distance;state.near=near;state.far=far;
    state.halfRange=Math.max(distance-near,far-distance,0)+.018;
    return state;
  }};
}

export const cinematicFinishShader={
  uniforms:{tDiffuse:{value:null},time:{value:0},grain:{value:.021},grainPixel:{value:1.25},vignette:{value:.055}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform float time,grain,grainPixel,vignette;varying vec2 vUv;
    float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      float l=dot(c,vec3(.2126,.7152,.0722));
      // A tiny shaped midtone curve retains the existing saturated wall lighting.
      c+=c*(1.-c)*(c-.5)*.055;
      float shadow=(1.-smoothstep(.03,.35,l))*smoothstep(0.,.06,l);
      float middle=smoothstep(.1,.4,l)*(1.-smoothstep(.6,.9,l));
      c+=vec3(.0005,-.0003,.0015)*shadow+vec3(.0015,.0005,-.0005)*middle;
      float edge=smoothstep(.23,.69,length((vUv-.5)*vec2(1.,.88)));
      c*=1.-vignette*edge;
      float frame=floor(time*24.);
      vec2 filmPoint=floor(gl_FragCoord.xy/grainPixel);
      float n=(noise(filmPoint+vec2(frame*19.7,frame*7.3))+noise(filmPoint.yx+vec2(41.,frame*11.1))-1.);
      c+=n*grain*(.45+.55*(1.-l));
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
    }`
};

export const recorderBokehFragment=`
  #include <common>
  #include <packing>
  varying vec2 vUv;uniform sampler2D tColor,tDepth;
  uniform float focus,focusHalfRange,aperture,maxblur,nearClip,farClip,aspect;
  float depthAt(vec2 uv){return -perspectiveDepthToViewZ(unpackRGBToDepth(texture2D(tDepth,uv).rgb),nearClip,farClip);}
  void main(){
    vec4 centre=texture2D(tColor,vUv);float depth=depthAt(vUv);
    if(texture2D(tDepth,vUv).a>.5){gl_FragColor=centre;return;}
    float separation=max(abs(depth-focus)-focusHalfRange,0.);
    float radius=min(separation*aperture,maxblur);
    if(radius<.00025){gl_FragColor=centre;return;}
    vec3 color=centre.rgb*2.;float weight=2.;
    for(int i=0;i<24;i++){
      float sampleIndex=float(i)+.5,angle=sampleIndex*2.399963;
      vec2 offset=vec2(cos(angle),sin(angle)*aspect)*sqrt(sampleIndex/24.)*radius;
      vec2 uv=clamp(vUv+offset,vec2(.001),vec2(.999));float other=depthAt(uv);
      // Do not pull the sharp cabinet into blurred pixels along its silhouette.
      float sharp=max(texture2D(tDepth,uv).a,1.-smoothstep(focusHalfRange,focusHalfRange+.025,abs(other-focus)));
      float valid=1.-sharp*smoothstep(.018,.065,abs(other-depth));
      float sampleWeight=valid*exp(-sampleIndex/16.);
      color+=texture2D(tColor,uv).rgb*sampleWeight;weight+=sampleWeight;
    }
    gl_FragColor=vec4(color/weight,centre.a);
  }`;

export function createRecorderDepthMaterial(hero){
  const uniforms=THREE.UniformsUtils.clone(THREE.ShaderLib.depth.uniforms);uniforms.recorderPart={value:0};
  const material=new THREE.ShaderMaterial({uniforms,defines:{DEPTH_PACKING:THREE.RGBDepthPacking},vertexShader:THREE.ShaderLib.depth.vertexShader,fragmentShader:'uniform float recorderPart;\n'+THREE.ShaderLib.depth.fragmentShader.replace('vec4( packDepthToRGB( fragCoordZ ), 1.0 )','vec4( packDepthToRGB( fragCoordZ ), recorderPart )'),side:THREE.DoubleSide,blending:THREE.NoBlending});
  const parts=new WeakSet();hero.traverse(object=>parts.add(object));
  material.onBeforeRender=(_renderer,_scene,_camera,_geometry,object)=>{uniforms.recorderPart.value=parts.has(object)||parts.has(object.parent)?1:0;material.uniformsNeedUpdate=true;};
  return material;
}

export function createCinematicRenderer({renderer,scene,model,camera,config}){
  const focus=createRecorderFocus(model,config),size=new THREE.Vector2();
  let preset=0,pipeline=null,width=0,height=0;
  function makePipeline(){
    const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(2,renderer.capabilities.maxSamples)});
    const composer=new EffectComposer(renderer,target);composer.setPixelRatio(1);
    const bokeh=new BokehPass(scene,camera,{focus:1,aperture:.010,maxblur:.004});
    bokeh._materialDepth.dispose();
    const depthMaterial=createRecorderDepthMaterial(model.hero);
    bokeh._materialDepth=depthMaterial;
    bokeh.uniforms.focusHalfRange={value:.12};bokeh.materialBokeh.fragmentShader=recorderBokehFragment;
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.085,.33,.68);
    const finish=new ShaderPass(cinematicFinishShader);finish.material.toneMapped=false;
    const translucent=[];
    scene.traverse(object=>{
      if(!object.material)return;
      const materials=Array.isArray(object.material)?object.material:[object.material];
      if(object.isPoints||object.isSprite||materials.every(material=>material.transparent&&!material.depthWrite))translucent.push(object);
    });
    const hidden=[],oldColour=new THREE.Color();
    bokeh.render=(renderer,writeBuffer,readBuffer)=>{
      const override=scene.overrideMaterial;hidden.length=0;
      for(const object of translucent)if(object.visible){object.visible=false;hidden.push(object);}
      const oldAlpha=renderer.getClearAlpha(),oldAutoClear=renderer.autoClear,currentTarget=renderer.getRenderTarget();renderer.getClearColor(oldColour);
      try{
        // RGB carries depth; alpha identifies recorder parts. Empty pixels are unmasked.
        scene.overrideMaterial=depthMaterial;renderer.autoClear=false;renderer.setClearColor(0xffffff,0);
        renderer.setRenderTarget(bokeh._renderTargetDepth);renderer.clear();renderer.render(scene,camera);
        scene.overrideMaterial=override;renderer.setClearColor(oldColour,oldAlpha);
        bokeh.uniforms.tColor.value=readBuffer.texture;bokeh.uniforms.nearClip.value=camera.near;bokeh.uniforms.farClip.value=camera.far;
        renderer.setRenderTarget(bokeh.renderToScreen?null:writeBuffer);renderer.clear();bokeh._fsQuad.render(renderer);
        // Dust has its own depth and defocus. Blurring it using the wall behind
        // each mote would erase the air layer and smear it across the recorder.
        model.organic.cinematicDust?.render(renderer,camera,bokeh._renderTargetDepth.texture,bokeh.uniforms.focus.value);
      }finally{
        scene.overrideMaterial=override;for(const object of hidden)object.visible=true;
        renderer.setClearColor(oldColour,oldAlpha);renderer.autoClear=oldAutoClear;renderer.setRenderTarget(currentTarget);
      }
    };
    composer.addPass(new RenderPass(scene,camera));composer.addPass(bokeh);composer.addPass(bloom);composer.addPass(new OutputPass());composer.addPass(finish);
    return {composer,bokeh,bloom,finish};
  }
  function setPreset(value){
    preset=value===1?1:0;
    model.organic.setCinematicDust(preset===1);
    if(preset&&!pipeline)pipeline=makePipeline();
  }
  function render(now=performance.now()){
    if(!preset){renderer.render(scene,camera);return;}
    renderer.getDrawingBufferSize(size);
    if(width!==size.x||height!==size.y){width=size.x;height=size.y;pipeline.composer.setSize(width,height);}
    const focal=focus.update(camera);
    pipeline.bokeh.uniforms.focus.value=focal.distance;pipeline.bokeh.uniforms.focusHalfRange.value=THREE.MathUtils.clamp(focal.distance*.035,.022,.060);
    pipeline.finish.uniforms.time.value=now/1000;
    pipeline.finish.uniforms.grainPixel.value=1.25*renderer.getPixelRatio();
    pipeline.composer.render(0);
  }
  return {setPreset,render,get preset(){return preset;},audit:()=>({visualPreset:preset,cinematic:!!preset,focusDistance:focus.state.distance,focusProtectedRange:pipeline?.bokeh.uniforms.focusHalfRange.value??0,recorderDepthExtent:focus.state.halfRange,recorderSharpMask:!!preset,postProcessingPixels:preset?width*height:0,bloomStrength:pipeline?.bloom.strength??.085}),dispose(){if(pipeline){for(const pass of pipeline.composer.passes)pass.dispose?.();pipeline.composer.dispose();}pipeline=null;}};
}
