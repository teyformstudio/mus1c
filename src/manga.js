import * as THREE from 'three';
import {artPresets} from './art-presets.js';
import {displayHighlightsGLSL} from './highlights.js';

// Printed tones, cel fills and ink contours share one display-space pass.
// The patterns stay fixed on the page; only musical accents breathe.
export const mangaShader={
  uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},mangaStyle:{value:9},musicTime:{value:0},musicEnergy:{value:0},musicPulse:{value:0},subject:{value:new THREE.Vector2(.5,.5)},coolPlates:{value:artPresets[9].cool.map(p=>new THREE.Vector3(...p))},warmPlates:{value:artPresets[9].warm.map(p=>new THREE.Vector3(...p))},accentColour:{value:new THREE.Vector3(...artPresets[9].accent)},screenSpacing:{value:6.8},hatchAngle:{value:.64},motionGain:{value:1}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution,subject;
    uniform float pixelRatio,mangaStyle,musicTime,musicEnergy,musicPulse,screenSpacing,hatchAngle,motionGain;
    uniform vec3 coolPlates[4],warmPlates[4],accentColour;varying vec2 vUv;
    ${displayHighlightsGLSL}
    float mangaLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float mangaHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    vec3 printSample(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    float screenDots(vec2 point,float spacing,float density,float angle){
      float s=sin(angle),c=cos(angle);vec2 grid=mat2(c,-s,s,c)*point/spacing;
      float distance=length(fract(grid)-.5),radius=sqrt(clamp(density,0.,.78)/3.141593);
      float aa=max(fwidth(distance),.014);
      return 1.-smoothstep(radius-aa,radius+aa,distance);
    }
    float hatch(vec2 point,float angle,float spacing){
      float line=abs(fract(dot(point,vec2(cos(angle),sin(angle)))/spacing)-.5);
      float aa=max(fwidth(line),.012);return 1.-smoothstep(.045-aa,.045+aa,line);
    }
    vec3 celPalette(float tone,vec3 a,vec3 b,vec3 c,vec3 d){
      vec3 colour=mix(a,b,smoothstep(.19,.21,tone));
      colour=mix(colour,c,smoothstep(.42,.44,tone));
      return mix(colour,d,smoothstep(.73,.75,tone));
    }
    void main(){
      vec2 texel=vec2(pixelRatio)/resolution,page=gl_FragCoord.xy/pixelRatio;
      vec3 centre=printSample(vUv),left=printSample(vUv-vec2(texel.x*1.3,0.)),right=printSample(vUv+vec2(texel.x*1.3,0.));
      vec3 down=printSample(vUv-vec2(0.,texel.y*1.3)),up=printSample(vUv+vec2(0.,texel.y*1.3));
      vec3 colourField=(centre*4.+left+right+down+up)/8.;
      float light=mangaLuma(colourField),tone=clamp(pow(max(light,0.),.65)*1.08,0.,1.);
      float warm=smoothstep(.025,.20,colourField.r-colourField.b);
      float edge=length(right-left)+length(up-down);
      float pulse=clamp(musicPulse*motionGain,0.,1.);
      float ink=smoothstep(.12-pulse*.010,.42-pulse*.045,edge);
      float paperGrain=mangaHash(floor(page*.72));
      vec3 paper=vec3(.975,.953,.903)*(1.-paperGrain*.014),colour;
      float stroke=hatch(page,hatchAngle,7.2)*(1.-smoothstep(.24,.49,tone));
        // Four pigment plates make hard cel shadows in every artistic variant.
        vec3 cool=celPalette(tone,coolPlates[0],coolPlates[1],coolPlates[2],coolPlates[3]);
        vec3 rose=celPalette(tone,warmPlates[0],warmPlates[1],warmPlates[2],warmPlates[3]);
        colour=mix(cool,rose,warm);
        float neutralWhite=smoothstep(.62,.84,min(centre.r,min(centre.g,centre.b)))*(1.-smoothstep(.12,.30,max(centre.r,max(centre.g,centre.b))-min(centre.r,min(centre.g,centre.b))));
        colour=mix(colour,paper,neutralWhite);
        float plate=screenDots(page+vec2(2.1,-1.4),screenSpacing,(1.-tone)*(.36+.025*pulse),-.26);
        colour=mix(colour,colour*vec3(.52,.40,.66),plate*.37*(1.-smoothstep(.72,.89,tone)));
        vec3 outline=mangaStyle>8.5?vec3(.024,.025,.095):mix(coolPlates[0],warmPlates[0],warm)*.35;
        float inkWeight=mangaStyle>8.5?.91:mangaStyle>3.5&&mangaStyle<4.5?.69:.88;
        colour=mix(colour,outline,ink*inkWeight);
        // A narrow cyan / pink registration lip follows actual drawn edges.
        float lip=smoothstep(.13,.44,length(printSample(vUv+texel*vec2(2.6,-.8))-centre))*(1.-ink);
        colour=mix(colour,mix(coolPlates[2]*1.22,accentColour,warm),lip*(.23+.12*musicEnergy+.07*pulse));
        colour=mix(colour,paper,smoothstep(.73,.91,tone)*smoothstep(.26,.57,edge)*.65);
        colour=mix(colour,colour*vec3(.67,.64,.85),stroke*.14);
      vec2 radial=(vUv-subject)*vec2(resolution.x/resolution.y,1.);
      float radius=length(radial),angle=dot(radial,radial)>1.e-10?atan(radial.y,radial.x):0.;
      float ray=angle*72.,sector=floor(ray),random=mangaHash(vec2(sector,19.));
      float rayDistance=abs(fract(ray)-.5),rayAA=max(fwidth(rayDistance),.008);
      float rayWidth=.014+.028*pulse;
      float rayLine=1.-smoothstep(rayWidth-rayAA,rayWidth+rayAA,rayDistance);
      float border=smoothstep(.24,.66,radius),travel=.68+.32*sin(radius*22.-musicTime*2.2+random*6.);
      float lines=rayLine*step(.67,random)*border*travel*pulse*(1.-smoothstep(.66,.89,tone));
      colour=mix(colour,accentColour,lines*.48);
      // A beat changes ink weight and the local neon plate, never full-screen exposure.
      colour+=(accentColour-.35)*.055*pulse*warm*(1.-ink);
      gl_FragColor=vec4(openDisplayHighlights(colour),1.);
    }`
};

// Loudness controls only a subtle envelope. The phase-locked clock supplies the
// musical pulse, with a separate kick-presence gate, in playback and MP4 alike.
export function createMusicResponse(){
  let last=null,energy=0;
  return (seconds,rms,features={})=>{
    const target=1-Math.exp(-Math.max(0,Number(rms)||0)*5);
    const dt=last===null?0:seconds-last;
    if(last===null||dt<0||dt>.5){energy=target;}
    else{energy+=(target-energy)*(1-Math.exp(-dt/(target>energy ? .045 : .22)));}
    last=seconds;
    return {...features,energy,pulse:THREE.MathUtils.clamp(features.pulse??0,0,1)};
  };
}
