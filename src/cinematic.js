import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {createRenderState} from './render-state.js';
import {filmGrainUniforms,filmGrainGLSL,createFilmGrainTexture,updateFilmGrain} from './film-grain.js';
import {finiteHDRGLSL,withFiniteHDRInput} from './shader-math.js';
import {mangaShader,createMusicResponse} from './manga.js';
import {artPresets,musicStyles,isMangaPreset,isCinemaPreset,PRESET_IDS} from './art-presets.js';
import {createMusicArt} from './music-art.js';
import {createTrackTitles,trackTitleShader} from './track-titles.js';
import {createMatrixGlyphs,matrixShader} from './matrix.js';
import {createSurfaceColour} from './surface-colour.js';
import {displayHighlightsGLSL,highlightSettings} from './highlights.js';
import {createPresetLighting} from './preset-lighting.js';
import {createPracticalMusic} from './practical-music.js';
import {createSpeakerRhythm} from './speaker-rhythm.js';

// Fixed camera-space focus plane, in metres. Every object obeys the same DOF.
export const cinematicFocus=Object.freeze({distance:.8,halfRange:.08});
const isPhotographic=preset=>preset===0||preset===6||preset===7||isCinemaPreset(preset);

const filmPresets=Object.freeze({
  0:Object.freeze({name:'main',saturation:1,gradeMode:0,grain:.021,grainPixel:1.1}),
  2:Object.freeze({name:'rose-daylight',saturation:1,gradeMode:3,grain:.021,grainPixel:1.1}),
  5:Object.freeze({name:'golden-hour',saturation:1,gradeMode:4,grain:.024,grainPixel:1.2}),
  6:Object.freeze({name:'black-and-white',saturation:.76,gradeMode:1,grain:.060,grainPixel:1.25}),
  7:Object.freeze({name:'teal-and-orange',saturation:.88,gradeMode:2,grain:.021,grainPixel:1.1})
});

export const cinematicFinishShader={
  uniforms:{...filmGrainUniforms,tDiffuse:{value:null},time:{value:0},grain:{value:.021},grainPixel:{value:1.1},vignette:{value:.055},saturation:{value:.76},gradeMode:{value:0},musicPulse:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform float time,vignette,saturation,gradeMode,musicPulse;varying vec2 vUv;
    ${filmGrainGLSL}
    ${displayHighlightsGLSL}
    float filmLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 tealOrange(vec3 c){
      float l=filmLuma(c);
      // Hue-selective dye separation retains the original practical light sources.
      float whites=1.-smoothstep(.68,.96,l);
      float cool=smoothstep(.008,.13,c.b-c.r)*whites;
      float warm=smoothstep(.012,.16,c.r-c.b)*whites;
      c=mix(c,l*vec3(.20,1.20,1.40),cool*.92);
      c=mix(c,l*vec3(1.68,.84,.40),warm*.68);
      float shadows=(1.-smoothstep(.20,.64,l))*smoothstep(0.,.09,l);
      float lights=smoothstep(.32,.72,l)*(1.-smoothstep(.78,.98,l));
      c+=vec3(-.064,.038,.042)*shadows+vec3(.065,.013,-.045)*lights;
      // Film contrast leaves black black and rolls the brightest whites to neutral.
      c+=c*(1.-c)*(c-.5)*.32;
      return c;
    }
    vec3 genreGrade(vec3 c,bool morning){
      float l=filmLuma(c),whites=1.-smoothstep(.80,.98,l);
      float highlights=smoothstep(.23,.67,l)*whites;
      float shadows=(1.-smoothstep(.13,.45,l))*smoothstep(0.,.065,l);
      float warm=smoothstep(.0,.16,c.r-c.b);
      // The physical window provides the colour. Grade only its highlights;
      // blue walls, green foliage, paper and material colours retain their hue.
      if(morning){
        c+=vec3(.045,-.008,.026)*highlights;
        c+=vec3(.006,.015,.027)*shadows;
      }else{
        c+=vec3(.062,.027,-.013)*highlights*warm;
        c+=vec3(-.004,.011,.031)*shadows;
      }
      c=1.-pow(max(vec3(0.),1.-c),vec3(morning?1.075:1.04));
      return max(c,vec3(0.));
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
      else if(gradeMode>1.5&&gradeMode<2.5)c=tealOrange(c);
      else if(gradeMode>2.5)c=genreGrade(c,gradeMode<3.5);
      l=filmLuma(c);
      c+=c*(1.-c)*smoothstep(.35,.85,l)*musicPulse*.065;
      float edge=smoothstep(.23,.69,length((vUv-.5)*vec2(1.,.88)));
      c*=1.-vignette*edge;
      c=addFilmGrain(c);
      gl_FragColor=vec4(openDisplayHighlights(c),1.);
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
  ${finiteHDRGLSL}
  float depthAt(vec2 uv){return -perspectiveDepthToViewZ(unpackRGBToDepth(texture2D(tDepth,uv).rgb),nearClip,farClip);}
  void main(){
    vec4 centre=finiteHDR(texture2D(tColor,vUv));float depth=depthAt(vUv);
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
      color+=finiteHDR(texture2D(tColor,uv)).rgb*sampleWeight;weight+=sampleWeight;
    }
    gl_FragColor=vec4(color/weight,centre.a);
  }`;

export function createCinematicRenderer({renderer,scene,camera,model,config,onStyleChange}){
  const size=new THREE.Vector2();
  const titles=createTrackTitles(),surfaces=createSurfaceColour(scene,[model?.lacquer?.reflectionPassMaterial]);
  const ink=createMusicArt({parent:model?.hero,speakers:model?.musicEmitters,lava:model?.organic?.musicEmitter,extras:model?.musicExtras});
  const rhythm=createSpeakerRhythm({parent:model?.hero,speakers:model?.musicEmitters,lava:model?.organic?.musicEmitter,extras:model?.musicExtras});
  const lighting=createPresetLighting(scene,model?.focus,config);
  const practicals=createPracticalMusic(scene);
  const musicResponse=createMusicResponse(),subject=new THREE.Vector3();
  let preset=0,pipeline=null,width=0,height=0,preparedNow=null,preparedRms=null,response={energy:0,pulse:0};
  ink.setStyle(musicStyles[0]);rhythm.setStyle(musicStyles[0],0);
  function makePipeline(){
    const grainTexture=createFilmGrainTexture();
    const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(2,renderer.capabilities.maxSamples)});
    const composer=new EffectComposer(renderer,target);composer.setPixelRatio(1);
    const bokeh=new BokehPass(scene,camera,{focus:cinematicFocus.distance,aperture:.010,maxblur:.004});
    bokeh.enabled=isPhotographic(preset);
    bokeh._materialDepth.dispose();
    const depthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBDepthPacking,side:THREE.DoubleSide,blending:THREE.NoBlending});
    bokeh._materialDepth=depthMaterial;
    bokeh.uniforms.focusHalfRange={value:cinematicFocus.halfRange};bokeh.materialBokeh.fragmentShader=cinematicBokehFragment;
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.085,.33,.68);
    bloom.materialHighPassFilter.fragmentShader=withFiniteHDRInput(bloom.materialHighPassFilter.fragmentShader);
    const output=new OutputPass();
    output.material.fragmentShader=withFiniteHDRInput(output.material.fragmentShader);
    const finish=new ShaderPass(cinematicFinishShader);finish.material.toneMapped=false;finish.enabled=isPhotographic(preset);
    const manga=new ShaderPass(mangaShader);manga.material.toneMapped=false;manga.enabled=isMangaPreset(preset);
    const glyphTexture=createMatrixGlyphs(),matrix=new ShaderPass(matrixShader);matrix.material.toneMapped=false;matrix.enabled=preset===10;matrix.uniforms.matrixGlyphs.value=glyphTexture;
    const titlePass=new ShaderPass(trackTitleShader);titlePass.material.toneMapped=false;titlePass.enabled=titles.active;
    finish.uniforms.grainMap.value=grainTexture;
    const translucent=[];
    scene.traverse(object=>{
      if(!object.material)return;
      const materials=Array.isArray(object.material)?object.material:[object.material];
      if(object.isPoints||object.isSprite||materials.every(material=>material.transparent&&!material.depthWrite))translucent.push(object);
    });
    const hidden=[],depthRenderState=createRenderState(renderer);
    function renderDepth(){
      const override=scene.overrideMaterial;hidden.length=0;
      for(const object of translucent)if(object.visible){object.visible=false;hidden.push(object);}
      depthRenderState.save();
      try{
        // Only opaque surfaces enter the depth pass; all share one focus plane.
        scene.overrideMaterial=depthMaterial;renderer.autoClear=false;renderer.setClearColor(0xffffff,0);
        renderer.setRenderTarget(bokeh._renderTargetDepth);renderer.clear();renderer.render(scene,camera);
      }finally{
        scene.overrideMaterial=override;for(const object of hidden)object.visible=true;
        depthRenderState.restore();
      }
    }
    bokeh.render=(renderer,writeBuffer,readBuffer)=>{
      renderDepth();depthRenderState.save();
      try{
        renderer.autoClear=false;bokeh.uniforms.tColor.value=readBuffer.texture;bokeh.uniforms.nearClip.value=camera.near;bokeh.uniforms.farClip.value=camera.far;
        renderer.setRenderTarget(bokeh.renderToScreen?null:writeBuffer);renderer.clear();bokeh._fsQuad.render(renderer);
      }finally{depthRenderState.restore();}
    };
    matrix.uniforms.sceneDepth.value=bokeh._renderTargetDepth.texture;
    composer.addPass(new RenderPass(scene,camera));composer.addPass(bokeh);composer.addPass(bloom);composer.addPass(output);composer.addPass(manga);composer.addPass(finish);composer.addPass(matrix);composer.addPass(titlePass);
    return {composer,bokeh,bloom,manga,finish,matrix,titlePass,grainTexture,glyphTexture,renderDepth};
  }
  function setArtUniforms(){
    const style=artPresets[preset];if(!pipeline||!isMangaPreset(preset))return;
    const u=pipeline.manga.uniforms;
    for(let i=0;i<4;i++){u.coolPlates.value[i].fromArray(style.cool[i]);u.warmPlates.value[i].fromArray(style.warm[i]);}
    u.accentColour.value.fromArray(style.accent);u.screenSpacing.value=style.spacing;u.hatchAngle.value=style.angle;u.motionGain.value=style.gain;u.mangaStyle.value=preset;
  }
  function setPreset(value){
    const next=PRESET_IDS.includes(value)?value:0,changed=next!==preset;preset=next;surfaces.setPreset(preset);
    ink.setStyle(musicStyles[preset]);rhythm.setStyle(musicStyles[preset],preset);lighting.setPreset(preset);practicals.setPreset(preset);preparedNow=null;
    if(pipeline){pipeline.matrix.enabled=preset===10;pipeline.manga.enabled=isMangaPreset(preset);pipeline.bokeh.enabled=pipeline.finish.enabled=isPhotographic(preset);setArtUniforms();}
    if(changed)onStyleChange?.();
  }
  function prepare(now=performance.now()){
    const rms=model?.state?.musicEnergy??0;
    if(preparedNow===now&&preparedRms===rms)return;
    const seconds=model?.state?.musicFeatures?.time??now/1000;
    preparedNow=now;preparedRms=rms;response=musicResponse(seconds,rms,model?.state?.musicFeatures);
    lighting.update(response);practicals.update(response);
    renderer.getDrawingBufferSize(size);ink.update(seconds,response,size.y);rhythm.update(seconds,response,size.y);
  }
  function render(now=performance.now()){
    prepare(now);
    if(!pipeline){pipeline=makePipeline();setArtUniforms();}
    if(width!==size.x||height!==size.y){width=size.x;height=size.y;pipeline.composer.setSize(width,height);}
    pipeline.bloom.strength=.085*(1.+response.energy*.12+response.pulse*(isPhotographic(preset)?.45:.80));
    if(pipeline.finish.enabled){const settings=filmPresets[preset],uniforms=pipeline.finish.uniforms;uniforms.time.value=now/1000;uniforms.grainPixel.value=settings.grainPixel*renderer.getPixelRatio();uniforms.grain.value=settings.grain;uniforms.saturation.value=settings.saturation;uniforms.gradeMode.value=settings.gradeMode;uniforms.musicPulse.value=response.pulse;updateFilmGrain(uniforms,now/1000);}
    if(isMangaPreset(preset)){
      const uniforms=pipeline.manga.uniforms;
      uniforms.resolution.value.set(width,height);uniforms.pixelRatio.value=renderer.getPixelRatio();
      uniforms.musicTime.value=response.time??now/1000;uniforms.musicEnergy.value=response.energy;uniforms.musicPulse.value=response.pulse;
      if(model?.focus){subject.copy(model.focus).project(camera);if(Number.isFinite(subject.x)&&Number.isFinite(subject.y))uniforms.subject.value.set(THREE.MathUtils.clamp(subject.x*.5+.5,-.5,1.5),THREE.MathUtils.clamp(subject.y*.5+.5,-.5,1.5));}
    }
    if(preset===10){
      pipeline.renderDepth();const u=pipeline.matrix.uniforms;u.resolution.value.set(width,height);u.pixelRatio.value=renderer.getPixelRatio();u.matrixTime.value=response.time??now/1000;u.musicEnergy.value=response.energy;u.musicPulse.value=response.pulse;u.rhythmPhase.value=response.rhythmPhase??0;u.kickActivity.value=response.kickActivity??0;
      u.inverseProjection.value.copy(camera.projectionMatrixInverse);u.cameraWorld.value.copy(camera.matrixWorld);u.codeOrigin.value.copy(model?.focus??scene.position);
    }
    pipeline.titlePass.enabled=titles.active;
    if(titles.active)titles.update(pipeline.titlePass.uniforms,response.time??now/1000,size,renderer.getPixelRatio(),preset,musicStyles[preset]?.accent,response,musicStyles[preset]?.typography);
    pipeline.composer.render(0);
  }
  return {setPreset,setTrack(track){return titles.setTrack(track);},prepare,render,get preset(){return preset;},audit:()=>({visualPreset:preset,cinematic:true,cartoon:false,cartoonShapes:false,dreamPaint:false,paintStyle:null,matrix:preset===10,manga:isMangaPreset(preset),mangaStyle:isMangaPreset(preset)?artPresets[preset].slug:null,musicReactive:true,...lighting.audit(),...ink.audit(),...practicals.audit(),...rhythm.audit(),...surfaces.audit(),...titles.audit(),highlightCurve:'open-whites',highlightKnee:highlightSettings.knee,highlightStrength:highlightSettings.strength,depthOfField:isPhotographic(preset),filmGrade:isPhotographic(preset)?filmPresets[preset].name:null,filmSaturation:filmPresets[preset]?.saturation??null,filmGrain:filmPresets[preset]?.grain??0,grainTextureBytes:pipeline?.grainTexture.image.data.byteLength??0,focusMode:'fixed',focusDistance:cinematicFocus.distance,focusHalfRange:cinematicFocus.halfRange,recorderSharpMask:false,postProcessingPixels:width*height,bloomStrength:pipeline?.bloom.strength??.085}),dispose(){practicals.dispose();rhythm.dispose();ink.dispose();lighting.dispose();titles.dispose();surfaces.dispose();if(pipeline){for(const pass of pipeline.composer.passes)pass.dispose?.();pipeline.composer.dispose();pipeline.grainTexture.dispose();pipeline.glyphTexture.dispose();}pipeline=null;}};
}
