import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {cartoonShader} from './cartoon.js';
import {createCartoonShapes} from './cartoon-shapes.js';
import {dreamPaintShader} from './dream-paint.js';
import {createRenderState} from './render-state.js';

// Fixed camera-space focus plane, in metres. Every object obeys the same DOF.
export const cinematicFocus=Object.freeze({distance:.8,halfRange:.08});
const isPhotographic=preset=>preset===0||preset===6||preset===7;
const isPaint=preset=>preset>=2&&preset<=5;
const filmPresets=Object.freeze({
  0:Object.freeze({name:'main',saturation:.88,gradeMode:0,grain:.021,grainPixel:1.25}),
  1:Object.freeze({name:'cartoon',saturation:1,gradeMode:0,grain:.021,grainPixel:1.25}),
  6:Object.freeze({name:'black-and-white',saturation:.88,gradeMode:1,grain:.060,grainPixel:1.5}),
  7:Object.freeze({name:'teal-and-orange',saturation:.88,gradeMode:2,grain:.021,grainPixel:1.25})
});

export const cinematicFinishShader={
  uniforms:{tDiffuse:{value:null},time:{value:0},grain:{value:.021},grainPixel:{value:1.25},vignette:{value:.055},saturation:{value:.88},gradeMode:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform float time,grain,grainPixel,vignette,saturation,gradeMode;varying vec2 vUv;
    float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float filmLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 tealOrange(vec3 c){
      float l=filmLuma(c);
      // Hue-selective dye separation retains the original practical light sources.
      float whites=1.-smoothstep(.68,.96,l);
      float cool=smoothstep(.018,.18,c.b-c.r)*whites;
      float warm=smoothstep(.025,.20,c.r-c.b)*whites;
      c=mix(c,l*vec3(.38,1.15,1.38),cool*.75);
      c=mix(c,l*vec3(1.50,.88,.54),warm*.46);
      float shadows=(1.-smoothstep(.14,.58,l))*smoothstep(0.,.11,l);
      float lights=smoothstep(.32,.72,l)*(1.-smoothstep(.78,.98,l));
      c+=vec3(-.042,.022,.026)*shadows+vec3(.036,.008,-.027)*lights;
      // Film contrast leaves black black and rolls the brightest whites to neutral.
      c+=c*(1.-c)*(c-.5)*.32;
      return c;
    }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      float l=dot(c,vec3(.2126,.7152,.0722));
      // A tiny shaped midtone curve retains the existing saturated wall lighting.
      c+=c*(1.-c)*(c-.5)*.055;
      float shadow=(1.-smoothstep(.03,.35,l))*smoothstep(0.,.06,l);
      float middle=smoothstep(.1,.4,l)*(1.-smoothstep(.6,.9,l));
      c+=vec3(.0005,-.0003,.0015)*shadow+vec3(.0015,.0005,-.0005)*middle;
      c=mix(vec3(filmLuma(c)),c,saturation);
      if(gradeMode>.5&&gradeMode<1.5)c=vec3(filmLuma(c));
      else if(gradeMode>1.5)c=tealOrange(c);
      l=filmLuma(c);
      float edge=smoothstep(.23,.69,length((vUv-.5)*vec2(1.,.88)));
      c*=1.-vignette*edge;
      float frame=floor(time*24.);
      vec2 filmPoint=floor(gl_FragCoord.xy/grainPixel);
      float n=(noise(filmPoint+vec2(frame*19.7,frame*7.3))+noise(filmPoint.yx+vec2(41.,frame*11.1))-1.);
      c+=n*grain*(.45+.55*(1.-l));
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
    }`
};

const focusKernel=Array.from({length:24},(_,i)=>{
  const index=i+.5,angle=index*2.399963,radius=Math.sqrt(index/24);
  return `vec3(${(Math.cos(angle)*radius).toFixed(9)},${(Math.sin(angle)*radius).toFixed(9)},${Math.exp(-index/16).toFixed(9)})`;
}).join(',');
export const cinematicBokehFragment=`
  #include <common>
  #include <packing>
  varying vec2 vUv;uniform sampler2D tColor,tDepth;
  uniform float focus,focusHalfRange,aperture,maxblur,nearClip,farClip,aspect;
  const vec3 focusKernel[24]=vec3[24](${focusKernel});
  float depthAt(vec2 uv){return -perspectiveDepthToViewZ(unpackRGBToDepth(texture2D(tDepth,uv).rgb),nearClip,farClip);}
  void main(){
    vec4 centre=texture2D(tColor,vUv);float depth=depthAt(vUv);
    float separation=max(abs(depth-focus)-focusHalfRange,0.);
    // Reciprocal depth makes nearby defocus stronger, as in a thin lens.
    float radius=min(separation*aperture/max(depth,.08),maxblur);
    if(radius<.00025){gl_FragColor=centre;return;}
    vec3 color=centre.rgb*2.;float weight=2.;
    for(int i=0;i<24;i++){
      vec3 sampleKernel=focusKernel[i];
      vec2 offset=sampleKernel.xy*vec2(1.,aspect)*radius;
      vec2 uv=clamp(vUv+offset,vec2(.001),vec2(.999));float other=depthAt(uv);
      // Preserve depth boundaries around any object that is actually in focus.
      float sharp=1.-smoothstep(focusHalfRange,focusHalfRange+.025,abs(other-focus));
      float valid=1.-sharp*smoothstep(.018,.065,abs(other-depth));
      float sampleWeight=valid*sampleKernel.z;
      color+=texture2D(tColor,uv).rgb*sampleWeight;weight+=sampleWeight;
    }
    gl_FragColor=vec4(color/weight,centre.a);
  }`;

export function createCinematicRenderer({renderer,scene,camera,model,config,onStyleChange}){
  const size=new THREE.Vector2();
  const shapes=createCartoonShapes(model,config);
  let preset=0,pipeline=null,width=0,height=0;
  function makePipeline(){
    const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(2,renderer.capabilities.maxSamples)});
    const composer=new EffectComposer(renderer,target);composer.setPixelRatio(1);
    const bokeh=new BokehPass(scene,camera,{focus:cinematicFocus.distance,aperture:.010,maxblur:.004});
    bokeh.enabled=isPhotographic(preset);
    bokeh._materialDepth.dispose();
    const depthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBDepthPacking,side:THREE.DoubleSide,blending:THREE.NoBlending});
    bokeh._materialDepth=depthMaterial;
    bokeh.uniforms.focusHalfRange={value:cinematicFocus.halfRange};bokeh.materialBokeh.fragmentShader=cinematicBokehFragment;
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.085,.33,.68);
    const finish=new ShaderPass(cinematicFinishShader);finish.material.toneMapped=false;finish.enabled=isPhotographic(preset)||preset===1;
    const cartoon=new ShaderPass(cartoonShader);cartoon.material.toneMapped=false;cartoon.enabled=preset===1;
    const dreamPaint=new ShaderPass(dreamPaintShader);dreamPaint.material.toneMapped=false;dreamPaint.enabled=isPaint(preset);
    const translucent=[];
    scene.traverse(object=>{
      if(!object.material)return;
      const materials=Array.isArray(object.material)?object.material:[object.material];
      if(object.isPoints||object.isSprite||materials.every(material=>material.transparent&&!material.depthWrite))translucent.push(object);
    });
    const hidden=[],depthRenderState=createRenderState(renderer);
    bokeh.render=(renderer,writeBuffer,readBuffer)=>{
      const override=scene.overrideMaterial;hidden.length=0;
      for(const object of translucent)if(object.visible){object.visible=false;hidden.push(object);}
      depthRenderState.save();
      try{
        // Only opaque surfaces enter the depth pass; all share one focus plane.
        scene.overrideMaterial=depthMaterial;renderer.autoClear=false;renderer.setClearColor(0xffffff,0);
        renderer.setRenderTarget(bokeh._renderTargetDepth);renderer.clear();renderer.render(scene,camera);
        scene.overrideMaterial=override;depthRenderState.restore();renderer.autoClear=false;
        bokeh.uniforms.tColor.value=readBuffer.texture;bokeh.uniforms.nearClip.value=camera.near;bokeh.uniforms.farClip.value=camera.far;
        renderer.setRenderTarget(bokeh.renderToScreen?null:writeBuffer);renderer.clear();bokeh._fsQuad.render(renderer);
      }finally{
        scene.overrideMaterial=override;for(const object of hidden)object.visible=true;
        depthRenderState.restore();
      }
    };
    composer.addPass(new RenderPass(scene,camera));composer.addPass(bokeh);composer.addPass(bloom);composer.addPass(new OutputPass());composer.addPass(cartoon);composer.addPass(dreamPaint);composer.addPass(finish);
    return {composer,bokeh,bloom,cartoon,dreamPaint,finish};
  }
  function setPreset(value){
    preset=Number.isInteger(value)&&value>=0&&value<=7?value:0;
    if(shapes.setEnabled(preset===1)){if(renderer.shadowMap)renderer.shadowMap.needsUpdate=true;onStyleChange?.();}
    if(pipeline){pipeline.cartoon.enabled=preset===1;pipeline.dreamPaint.enabled=isPaint(preset);pipeline.bokeh.enabled=isPhotographic(preset);pipeline.finish.enabled=isPhotographic(preset)||preset===1;}
  }
  function render(now=performance.now()){
    if(!pipeline)pipeline=makePipeline();
    renderer.getDrawingBufferSize(size);
    if(width!==size.x||height!==size.y){width=size.x;height=size.y;pipeline.composer.setSize(width,height);}
    if(pipeline.finish.enabled){const settings=filmPresets[preset],uniforms=pipeline.finish.uniforms;uniforms.time.value=now/1000;uniforms.grainPixel.value=settings.grainPixel*renderer.getPixelRatio();uniforms.grain.value=settings.grain;uniforms.saturation.value=settings.saturation;uniforms.gradeMode.value=settings.gradeMode;}
    if(preset===1){pipeline.cartoon.uniforms.resolution.value.set(width,height);pipeline.cartoon.uniforms.pixelRatio.value=renderer.getPixelRatio();}
    if(isPaint(preset)){pipeline.dreamPaint.uniforms.resolution.value.set(width,height);pipeline.dreamPaint.uniforms.pixelRatio.value=renderer.getPixelRatio();pipeline.dreamPaint.uniforms.brushTime.value=now/1000;pipeline.dreamPaint.uniforms.paintStyle.value=preset-2;}
    pipeline.composer.render(0);
  }
  return {setPreset,render,get preset(){return preset;},audit:()=>({visualPreset:preset,cinematic:true,cartoon:preset===1,dreamPaint:isPaint(preset),paintStyle:isPaint(preset)?preset-2:null,depthOfField:isPhotographic(preset),filmGrade:isPhotographic(preset)?filmPresets[preset].name:null,filmSaturation:filmPresets[preset]?.saturation??null,filmGrain:filmPresets[preset]?.grain??null,focusMode:'fixed',focusDistance:cinematicFocus.distance,focusHalfRange:cinematicFocus.halfRange,recorderSharpMask:false,postProcessingPixels:width*height,bloomStrength:pipeline?.bloom.strength??.085,...shapes.audit()}),dispose(){shapes.dispose();if(pipeline){for(const pass of pipeline.composer.passes)pass.dispose?.();pipeline.composer.dispose();}pipeline=null;}};
}
