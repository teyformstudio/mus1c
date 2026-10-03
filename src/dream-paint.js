import * as THREE from 'three';
import {filmGrainUniforms,filmGrainGLSL} from './film-grain.js';

// Four independent paint treatments share one render pass. Style zero retains
// After midnight; the others change both pigment and silhouette deformation.
export const dreamPaintShader={
  uniforms:{...filmGrainUniforms,tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},brushTime:{value:0},paintStyle:{value:0},grain:{value:.014},grainPixel:{value:1.1},musicPulse:{value:0},musicEnergy:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float pixelRatio,brushTime,paintStyle,musicPulse,musicEnergy;varying vec2 vUv;
    ${filmGrainGLSL}
    float dreamLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float paintHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float brushNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(paintHash(i),paintHash(i+vec2(1.,0.)),f.x),mix(paintHash(i+vec2(0.,1.)),paintHash(i+1.),f.x),f.y);
    }
    vec3 paintSample(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    void paintRegion(vec2 uv,vec2 stepUV,vec3 centre,out vec3 mean,out float variance){
      vec3 a=paintSample(uv+stepUV*vec2(.7,.7)),b=paintSample(uv+stepUV*vec2(2.8,.7));
      vec3 c=paintSample(uv+stepUV*vec2(.7,2.8)),d=paintSample(uv+stepUV*vec2(2.8,2.8));
      mean=(centre*2.+a+b+c+d)/6.;
      variance=dot(max((centre*centre*2.+a*a+b*b+c*c+d*d)/6.-mean*mean,vec3(0.)),vec3(1.));
    }
    vec3 colourBands(vec4 bands,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){
      return mix(mix(mix(mix(a,b,bands.x),c,bands.y),d,bands.z),e,bands.w);
    }
    vec3 dreamPalette(vec3 paint){
      float tone=clamp(pow(max(dreamLuma(paint),0.),.70)*1.12,0.,1.);
      if(paintStyle>.5&&paintStyle<1.5)tone=clamp(pow(max(dreamLuma(paint),0.),.68)*1.20,0.,1.);
      if(paintStyle>1.5&&paintStyle<2.5)tone=clamp(pow(max(dreamLuma(paint),0.),.64)*1.08,0.,1.);
      if(paintStyle>2.5)tone=clamp(pow(max(dreamLuma(paint),0.),.59)*1.05,0.,1.);
      vec4 bands=smoothstep(vec4(.09,.25,.48,.75)-.012,vec4(.09,.25,.48,.75)+.012,vec4(tone));
      vec3 violet=vec3(.055,.047,.13),rose=vec3(.10,.052,.145),teal=vec3(.045,.08,.145);
      violet=mix(violet,vec3(.14,.15,.34),bands.x);rose=mix(rose,vec3(.29,.14,.30),bands.x);teal=mix(teal,vec3(.10,.235,.31),bands.x);
      violet=mix(violet,vec3(.32,.30,.57),bands.y);rose=mix(rose,vec3(.59,.28,.49),bands.y);teal=mix(teal,vec3(.16,.48,.61),bands.y);
      violet=mix(violet,vec3(.61,.56,.81),bands.z);rose=mix(rose,vec3(.89,.49,.68),bands.z);teal=mix(teal,vec3(.45,.72,.73),bands.z);
      violet=mix(violet,vec3(.87,.84,.94),bands.w);rose=mix(rose,vec3(1.,.81,.77),bands.w);teal=mix(teal,vec3(.80,.94,.89),bands.w);
      if(paintStyle>.5&&paintStyle<1.5){
        violet=colourBands(bands,vec3(.018,.033,.095),vec3(.035,.13,.30),vec3(.08,.25,.57),vec3(.18,.53,.86),vec3(.55,.86,.98));
        rose=colourBands(bands,vec3(.14,.023,.092),vec3(.46,.04,.23),vec3(.88,.09,.34),vec3(1.,.34,.31),vec3(1.,.79,.53));
        teal=colourBands(bands,vec3(.018,.085,.08),vec3(.025,.26,.22),vec3(.015,.59,.47),vec3(.19,.89,.63),vec3(.77,.99,.73));
      }else if(paintStyle>1.5&&paintStyle<2.5){
        violet=colourBands(bands,vec3(.07,.105,.16),vec3(.18,.275,.31),vec3(.38,.55,.54),vec3(.67,.78,.68),vec3(.94,.93,.79));
        rose=colourBands(bands,vec3(.16,.085,.075),vec3(.36,.205,.13),vec3(.65,.39,.18),vec3(.90,.67,.27),vec3(1.,.90,.64));
        teal=colourBands(bands,vec3(.08,.09,.21),vec3(.205,.19,.36),vec3(.41,.355,.60),vec3(.67,.58,.80),vec3(.89,.85,.96));
      }else if(paintStyle>2.5){
        violet=colourBands(bands,vec3(.145,.04,.17),vec3(.37,.145,.33),vec3(.65,.31,.50),vec3(.91,.58,.71),vec3(1.,.86,.89));
        rose=colourBands(bands,vec3(.16,.08,.10),vec3(.44,.22,.20),vec3(.80,.46,.32),vec3(1.,.75,.47),vec3(1.,.94,.76));
        teal=colourBands(bands,vec3(.05,.12,.14),vec3(.16,.33,.32),vec3(.33,.62,.54),vec3(.60,.84,.64),vec3(.89,.98,.80));
      }
      float warm=smoothstep(.025,.18,paint.r-paint.b)*smoothstep(.08,.58,dreamLuma(paint));
      float aqua=smoothstep(.015,.12,max(paint.b-paint.r,paint.g-paint.r))*(1.-warm);
      vec3 colour=mix(mix(violet,rose,warm),teal,aqua*.90);
      float high=max(paint.r,max(paint.g,paint.b)),low=min(paint.r,min(paint.g,paint.b));
      float neutralWhite=smoothstep(.58,.80,low)*(1.-smoothstep(.12,.32,(high-low)/max(high,.001)));
      return mix(colour,vec3(.97,.96,.95),neutralWhite);
    }
    void main(){
      vec2 texel=vec2(pixelRatio)/resolution,paper=gl_FragCoord.xy/pixelRatio;
      float paintPatch=brushNoise(paper/vec2(95.,67.)),bristles=brushNoise(paper/vec2(4.,31.));
      vec3 centre=paintSample(vUv);
      vec3 left=paintSample(vUv-vec2(texel.x*2.,0.)),right=paintSample(vUv+vec2(texel.x*2.,0.));
      vec3 down=paintSample(vUv-vec2(0.,texel.y*2.)),up=paintSample(vUv+vec2(0.,texel.y*2.));
      float edge=length(right-left)+length(up-down);
      float selected=smoothstep(.38,.76,paintPatch);
      // Coherent brush strokes affect only selected contours, not the whole frame.
      float angle=.34+(paintPatch-.5)*.65;
      vec2 stroke=vec2(cos(angle),sin(angle));
      float reach=mix(4.,13.,selected)*(.8+.2*bristles);
      float smearStrength=.82,driftStrength=2.;vec2 brushShape=vec2(1.);
      if(paintStyle>.5&&paintStyle<1.5){
        selected=smoothstep(.18,.65,paintPatch);
        bristles=brushNoise(paper/vec2(13.,6.));
        stroke=normalize(vec2(sin(paper.y*.018+paintPatch*6.)*.28,1.));
        reach=mix(12.,42.,selected)*(.80+.20*bristles);
        smearStrength=.98;driftStrength=11.;brushShape=vec2(.85,1.65);
      }else if(paintStyle>1.5&&paintStyle<2.5){
        selected=smoothstep(.15,.65,paintPatch);
        angle=floor(paintPatch*4.)*1.570796+.785398;
        stroke=vec2(cos(angle),sin(angle));
        reach=10.+floor(selected*4.)*6.;
        smearStrength=.94;driftStrength=9.;brushShape=vec2(1.30,.75);
      }else if(paintStyle>2.5){
        selected=smoothstep(.13,.59,paintPatch);
        bristles=brushNoise(paper/vec2(20.,20.));
        angle=brushNoise(paper/vec2(73.,73.))*6.283185;
        stroke=vec2(cos(angle),sin(angle));
        reach=mix(12.,28.,selected);
        smearStrength=.96;driftStrength=10.;brushShape=vec2(2.);
      }
      float musicStrength=paintStyle>.5&&paintStyle<1.5?1.:.65;
      reach*=1.+musicPulse*.60*musicStrength;driftStrength*=1.+musicPulse*.80*musicStrength;
      vec3 dragged=paintSample(vUv+stroke*texel*reach)*.50
        +paintSample(vUv+stroke*texel*reach*.62+vec2(0.,texel.y))* .30
        +paintSample(vUv+stroke*texel*reach*.28)*.20;
      float smear=smoothstep(.075,.29,length(dragged-centre))*selected*smearStrength;
      float edgeMask=smoothstep(.12,.45,edge)*selected;
      vec2 drift=stroke*texel*(bristles-.5)*edgeMask*driftStrength;
      if(paintStyle>1.5&&paintStyle<2.5){
        vec2 cut=(floor(paper/vec2(7.,5.))+.5)*vec2(7.,5.)-paper;
        drift+=cut*texel*edgeMask;
      }
      if(paintStyle>2.5)drift=vec2(cos(angle+.8),sin(angle+.8))*texel*selected*driftStrength;
      vec2 uv=vUv+drift,brush=texel*(1.65+paintPatch*.85)*brushShape;
      vec3 filterCentre=paintStyle>2.5?paintSample(uv):centre;
      vec3 mean,painted=centre;float variance,best=1e5;
      paintRegion(uv,brush,filterCentre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,brush*vec2(-1.,1.),filterCentre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,brush*vec2(1.,-1.),filterCentre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,-brush,filterCentre,mean,variance);if(variance<best){painted=mean;}
      painted=mix(painted,dragged,smear);
      vec3 colour=dreamPalette(painted);
      // Broken violet linework sits inside paint; there is no blanket black outline.
      float line=smoothstep(.24,.75,edge)*(1.-smear)*smoothstep(.30,.68,bristles);
      colour=mix(colour,colour*vec3(.70,.67,.85),line*.25);
      float chalk=smoothstep(.52,.88,dreamLuma(painted))*smoothstep(.16,.55,edge)*selected;
      vec3 chalkColour=vec3(.94,.79,.90);float chalkStrength=.22;
      if(paintStyle>.5&&paintStyle<1.5){chalkColour=vec3(.75,1.,.84);chalkStrength=.35;}
      if(paintStyle>1.5&&paintStyle<2.5){chalkColour=vec3(.98,.95,.79);chalkStrength=.48;}
      if(paintStyle>2.5){chalkColour=vec3(1.,.91,.78);chalkStrength=.34;}
      colour=mix(colour,chalkColour,chalk*chalkStrength);
      if(paintStyle>1.5&&paintStyle<2.5){
        // A displaced ink lip makes a torn-paper seam, restricted to contours.
        float seam=smoothstep(.18,.54,length(paintSample(vUv+stroke*texel*4.)-centre))*selected;
        colour=mix(colour,colour*vec3(.62,.67,.77),seam*.32);
      }
      // Broad pigment washes keep their shape; soft film density replaces hash speckles.
      colour+=vec3(.012,-.003,.010)*(paintPatch-.5);
      colour+=vec3(.035,-.010,.025)*musicPulse*musicStrength*selected*(1.-smoothstep(.65,.88,dreamLuma(painted)));
      colour+=vec3(.004,.001,.006)*musicEnergy*paintPatch;
      colour*=1.-.085*smoothstep(.24,.78,length((vUv-.5)*vec2(1.,.85)));
      colour+=vec3(.003,.001,.004)*sin(brushTime*.18+paintPatch*3.);
      colour=addFilmGrain(colour);
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};
