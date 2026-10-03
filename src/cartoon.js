import * as THREE from 'three';

// Flat display-space paint over the existing lights and HDR bloom.
export const cartoonShader={
  uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},musicPulse:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution;
    uniform float pixelRatio,musicPulse;varying vec2 vUv;
    float lightness(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 samplePaint(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    void addPaint(vec2 offset,inout vec3 sum,inout vec3 square){vec3 c=samplePaint(vUv+offset);sum+=c;square+=c*c;}
    void region(vec2 stepUV,vec3 centre,out vec3 mean,out float variance){
      vec3 sum=centre*2.,square=centre*centre*2.;
      addPaint(stepUV*vec2(.8,.8),sum,square);addPaint(stepUV*vec2(2.8,.8),sum,square);
      addPaint(stepUV*vec2(.8,2.8),sum,square);addPaint(stepUV*vec2(2.8,2.8),sum,square);
      addPaint(stepUV*vec2(4.,1.5),sum,square);addPaint(stepUV*vec2(1.5,4.),sum,square);
      mean=sum/8.;variance=dot(max(square/8.-mean*mean,vec3(0.)),vec3(1.));
    }
    vec3 nightPalette(float l,float crisp){
      vec3 c=vec3(.045,.072,.160);
      c=mix(c,vec3(.095,.175,.340),smoothstep(.075-crisp,.075+crisp,l));
      c=mix(c,vec3(.185,.335,.570),smoothstep(.205-crisp,.205+crisp,l));
      c=mix(c,vec3(.350,.560,.790),smoothstep(.37-crisp,.37+crisp,l));
      c=mix(c,vec3(.60,.80,.93),smoothstep(.575-crisp,.575+crisp,l));
      return mix(c,vec3(.84,.94,1.),smoothstep(.805-crisp,.805+crisp,l));
    }
    vec3 orangePalette(float l,float crisp){
      vec3 c=vec3(.090,.045,.032);
      c=mix(c,vec3(.32,.105,.038),smoothstep(.075-crisp,.075+crisp,l));
      c=mix(c,vec3(.60,.220,.055),smoothstep(.205-crisp,.205+crisp,l));
      c=mix(c,vec3(.93,.425,.085),smoothstep(.37-crisp,.37+crisp,l));
      c=mix(c,vec3(1.,.69,.22),smoothstep(.575-crisp,.575+crisp,l));
      return mix(c,vec3(1.,.90,.61),smoothstep(.805-crisp,.805+crisp,l));
    }
    void main(){
      vec2 texel=vec2(pixelRatio)/resolution,brush=texel*1.45*(1.+musicPulse*.22);vec3 centre=samplePaint(vUv),painted=centre,mean;float best=1e5,variance;
      region(brush,centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(brush*vec2(-1.,1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(brush*vec2(1.,-1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(-brush,centre,mean,variance);if(variance<best){painted=mean;}
      painted=mix(centre,painted,.97);
      float l=lightness(painted),warm=smoothstep(.012,.060,painted.r-painted.b);
      // Open the shadows and midtones inside this preset; keep the brightest band bounded.
      l=clamp(pow(max(l,0.),.78)*1.13+.020*(1.-smoothstep(.12,.65,l)),0.,1.);
      vec3 colour=mix(nightPalette(l,.007),orangePalette(l,.007),warm);
      float left=lightness(samplePaint(vUv-vec2(texel.x*1.6,0.))),right=lightness(samplePaint(vUv+vec2(texel.x*1.6,0.)));
      float down=lightness(samplePaint(vUv-vec2(0.,texel.y*1.6))),up=lightness(samplePaint(vUv+vec2(0.,texel.y*1.6)));
      float edge=length(vec2(right-left,up-down));vec2 paper=gl_FragCoord.xy/pixelRatio;
      float broken=.7+.3*smoothstep(-.5,.5,sin(paper.x*.12+paper.y*.043));
      float ink=smoothstep(.045,.19,edge)*.84*(1.-smoothstep(.58,.86,l))*broken;
      colour=mix(colour,vec3(.018,.032,.095),ink);
      float strokes=smoothstep(.48,.79,l)*smoothstep(.025,.13,edge)*broken;
      colour=mix(colour,mix(vec3(.86,.96,1.),vec3(1.,.94,.70),warm),(.85+.12*musicPulse)*strokes);
      float hatch=1.-smoothstep(.045,.17,abs(sin((paper.x+paper.y*.66)*.60)));
      colour*=1.-hatch*.08*(1.-smoothstep(.2,.42,l));
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};
