import * as THREE from 'three';

// Display-space paint over the existing lighting, lens blur and HDR bloom.
export const cartoonShader={
  uniforms:{tDiffuse:{value:null},tDepth:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},focus:{value:.8},focusBand:{value:.08},nearClip:{value:.005},farClip:{value:12}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    #include <packing>
    uniform sampler2D tDiffuse,tDepth;uniform vec2 resolution;
    uniform float pixelRatio,focus,focusBand,nearClip,farClip;varying vec2 vUv;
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
      vec3 c=vec3(.025,.042,.115);
      c=mix(c,vec3(.058,.118,.260),smoothstep(.075-crisp,.075+crisp,l));
      c=mix(c,vec3(.135,.260,.485),smoothstep(.205-crisp,.205+crisp,l));
      c=mix(c,vec3(.285,.475,.705),smoothstep(.37-crisp,.37+crisp,l));
      c=mix(c,vec3(.54,.755,.89),smoothstep(.575-crisp,.575+crisp,l));
      return mix(c,vec3(.84,.94,1.),smoothstep(.805-crisp,.805+crisp,l));
    }
    void main(){
      vec2 texel=vec2(pixelRatio)/resolution;vec3 centre=samplePaint(vUv),painted=centre,mean;float best=1e5,variance;
      region(texel,centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(texel*vec2(-1.,1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(texel*vec2(1.,-1.),centre,mean,variance);if(variance<best){best=variance;painted=mean;}
      region(-texel,centre,mean,variance);if(variance<best){painted=mean;}
      painted=mix(centre,painted,.88);
      float depth=-perspectiveDepthToViewZ(unpackRGBToDepth(texture2D(tDepth,vUv).rgb),nearClip,farClip);
      float defocus=max(abs(depth-focus)-focusBand,0.)/max(depth,.08),sharp=1.-smoothstep(.06,.44,defocus);
      float l=lightness(painted);vec3 colour=nightPalette(l,mix(.055,.010,sharp));
      colour+=vec3(.022,-.010,.035)*smoothstep(.10,.42,painted.b-painted.r);
      float left=lightness(samplePaint(vUv-vec2(texel.x*1.6,0.))),right=lightness(samplePaint(vUv+vec2(texel.x*1.6,0.)));
      float down=lightness(samplePaint(vUv-vec2(0.,texel.y*1.6))),up=lightness(samplePaint(vUv+vec2(0.,texel.y*1.6)));
      float edge=length(vec2(right-left,up-down));vec2 paper=gl_FragCoord.xy/pixelRatio;
      float broken=.7+.3*smoothstep(-.5,.5,sin(paper.x*.12+paper.y*.043));
      float ink=smoothstep(.06,.235,edge)*(.26+.5*sharp)*(1.-smoothstep(.58,.86,l))*broken;
      colour=mix(colour,vec3(.018,.032,.095),ink);
      float strokes=smoothstep(.55,.82,l)*smoothstep(.025,.15,edge)*broken*(.3+.7*sharp);
      colour=mix(colour,vec3(.86,.96,1.),.75*strokes);
      float hatch=1.-smoothstep(.045,.17,abs(sin((paper.x+paper.y*.66)*.60)));
      colour*=1.-hatch*.065*(1.-smoothstep(.2,.42,l))*(.35+.65*sharp);
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};
