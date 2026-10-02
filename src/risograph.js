import * as THREE from 'three';

// A procedural dark two-plate print. Bright neutral source surfaces remain
// white while the paper, ink screens and engraving marks are inverted.
export const risographShader={
  uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},paperTime:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float pixelRatio,paperTime;varying vec2 vUv;
    float risoLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    vec3 sampleInk(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    vec3 softInk(vec2 uv,vec2 texel){
      return sampleInk(uv)*.5+(sampleInk(uv+vec2(texel.x,0.))+sampleInk(uv-vec2(texel.x,0.))
        +sampleInk(uv+vec2(0.,texel.y))+sampleInk(uv-vec2(0.,texel.y)))*.125;
    }
    float screenInk(vec2 p,float angle,float spacing,float coverage){
      float c=cos(angle),s=sin(angle);vec2 cell=fract(mat2(c,-s,s,c)*p/spacing)-.5;
      float distance=length(cell),radius=sqrt(clamp(coverage,0.,1.))*.56,aa=max(fwidth(distance),.015);
      return mix(1.-smoothstep(radius-aa,radius+aa,distance),1.,smoothstep(.82,.98,coverage));
    }
    void main(){
      vec2 texel=vec2(pixelRatio)/resolution,paperPoint=gl_FragCoord.xy/pixelRatio;
      float frame=floor(paperTime*8.);
      vec2 jitter=(vec2(hash(vec2(frame,17.)),hash(vec2(91.,frame)))-.5)*.32;
      vec2 cyanShift=vec2(-.65,.30)+jitter,roseShift=vec2(1.15,-.55)-jitter;
      vec3 cyanSource=softInk(vUv+cyanShift*texel,texel*1.2),roseSource=softInk(vUv+roseShift*texel,texel*1.2);
      float cyanShade=pow(1.-clamp(pow(risoLuma(cyanSource),.65),0.,1.),1.15);
      float roseShade=pow(1.-clamp(pow(risoLuma(roseSource),.65),0.,1.),1.15);
      float cyanCoverage=clamp(cyanShade*.72+max(cyanSource.b-cyanSource.r,0.)*.72,.0,.93);
      float roseCoverage=clamp(roseShade*.50+max(roseSource.r-roseSource.b,0.)*1.08-max(roseSource.b-roseSource.r,0.)*.44,.0,.94);
      // Restrained screens sit over broad ink washes, keeping the forms readable.
      float cyan=mix(floor(cyanCoverage*5.+.5)/5.,screenInk(paperPoint+cyanShift,.30,3.8,cyanCoverage),.28);
      float rose=mix(floor(roseCoverage*5.+.5)/5.,screenInk(paperPoint+roseShift,-.52,4.5,roseCoverage),.28);
      float fibre=hash(floor(paperPoint*.72)),grain=hash(floor(paperPoint*1.5));
      vec3 paper=vec3(.96,.935,.865)*(1.-.033*fibre-.013*grain);
      vec3 colour=paper*mix(vec3(1.),vec3(.065,.53,.61),cyan*.78)*mix(vec3(1.),vec3(.97,.19,.42),rose*.72);
      float left=risoLuma(sampleInk(vUv-vec2(texel.x*1.1,0.))),right=risoLuma(sampleInk(vUv+vec2(texel.x*1.1,0.)));
      float down=risoLuma(sampleInk(vUv-vec2(0.,texel.y*1.1))),up=risoLuma(sampleInk(vUv+vec2(0.,texel.y*1.1)));
      float edge=length(vec2(right-left,up-down)),ink=smoothstep(.035,.19,edge);
      float broken=.78+.22*smoothstep(-.5,.5,sin(paperPoint.x*.15+paperPoint.y*.047));
      colour=mix(colour,vec3(.045,.19,.235),ink*broken*.82);
      float shade=(cyanShade+roseShade)*.5;
      float hatch=1.-smoothstep(.09,.22,abs(sin((paperPoint.x+paperPoint.y*.72)*.40)));
      float cross=1.-smoothstep(.07,.19,abs(sin((paperPoint.x-paperPoint.y*.65)*.32)));
      colour*=1.-hatch*.12*smoothstep(.35,.8,shade)-cross*.07*smoothstep(.68,.95,shade);
      float scuff=smoothstep(.986,.999,hash(floor(paperPoint*.55)+vec2(8.,21.)));
      colour=mix(colour,paper,scuff*.32);
      // Invert the finished print, including both halftone screens and hatch marks.
      // A darker magenta bias keeps the plate contours luminous on dark paper.
      colour=pow(1.-clamp(colour,0.,1.),vec3(1.35,1.55,1.35))*vec3(.82,.72,.94);
      vec3 source=sampleInk(vUv);
      float high=max(source.r,max(source.g,source.b)),low=min(source.r,min(source.g,source.b));
      float saturation=(high-low)/max(high,.001);
      float preserveWhite=smoothstep(.52,.78,low)*(1.-smoothstep(.14,.36,saturation));
      colour=mix(colour,vec3(.97,.97,.96)*(1.-fibre*.009),preserveWhite);
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};
