import * as THREE from 'three';

// After midnight: opaque gouache planes, nocturnal rose/teal colours and
// selective dragged silhouettes. This is independent of both existing styles.
export const dreamPaintShader={
  uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},brushTime:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float pixelRatio,brushTime;varying vec2 vUv;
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
    vec3 dreamPalette(vec3 paint){
      float tone=clamp(pow(max(dreamLuma(paint),0.),.70)*1.12,0.,1.);
      vec4 bands=smoothstep(vec4(.09,.25,.48,.75)-.012,vec4(.09,.25,.48,.75)+.012,vec4(tone));
      vec3 violet=vec3(.055,.047,.13),rose=vec3(.10,.052,.145),teal=vec3(.045,.08,.145);
      violet=mix(violet,vec3(.14,.15,.34),bands.x);rose=mix(rose,vec3(.29,.14,.30),bands.x);teal=mix(teal,vec3(.10,.235,.31),bands.x);
      violet=mix(violet,vec3(.32,.30,.57),bands.y);rose=mix(rose,vec3(.59,.28,.49),bands.y);teal=mix(teal,vec3(.16,.48,.61),bands.y);
      violet=mix(violet,vec3(.61,.56,.81),bands.z);rose=mix(rose,vec3(.89,.49,.68),bands.z);teal=mix(teal,vec3(.45,.72,.73),bands.z);
      violet=mix(violet,vec3(.87,.84,.94),bands.w);rose=mix(rose,vec3(1.,.81,.77),bands.w);teal=mix(teal,vec3(.80,.94,.89),bands.w);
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
      vec3 dragged=paintSample(vUv+stroke*texel*reach)*.50
        +paintSample(vUv+stroke*texel*reach*.62+vec2(0.,texel.y))* .30
        +paintSample(vUv+stroke*texel*reach*.28)*.20;
      float smear=smoothstep(.075,.29,length(dragged-centre))*selected*.82;
      vec2 drift=stroke*texel*(bristles-.5)*smoothstep(.12,.45,edge)*selected*2.;
      vec2 uv=vUv+drift,brush=texel*(1.65+paintPatch*.85);
      vec3 mean,painted=centre;float variance,best=1e5;
      paintRegion(uv,brush,centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,brush*vec2(-1.,1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,brush*vec2(1.,-1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      paintRegion(uv,-brush,centre,mean,variance);if(variance<best){painted=mean;}
      painted=mix(painted,dragged,smear);
      vec3 colour=dreamPalette(painted);
      // Broken violet linework sits inside paint; there is no blanket black outline.
      float line=smoothstep(.24,.75,edge)*(1.-smear)*smoothstep(.30,.68,bristles);
      colour=mix(colour,colour*vec3(.70,.67,.85),line*.25);
      float chalk=smoothstep(.52,.88,dreamLuma(painted))*smoothstep(.16,.55,edge)*selected;
      colour=mix(colour,vec3(.94,.79,.90),chalk*.22);
      // Stable pigment and broad, gently breathing colour washes replace a dot grid.
      float pigment=(paintHash(floor(paper*.72))-.5)*.011;
      colour+=pigment+vec3(.012,-.003,.010)*(paintPatch-.5);
      colour*=1.-.085*smoothstep(.24,.78,length((vUv-.5)*vec2(1.,.85)));
      colour+=vec3(.003,.001,.004)*sin(brushTime*.18+paintPatch*3.);
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};
