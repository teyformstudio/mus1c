import * as THREE from 'three';

// Printed tones, cel fills and ink contours share one display-space pass.
// The patterns stay fixed on the page; only musical accents breathe.
export const mangaShader={
  uniforms:{tDiffuse:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},mangaStyle:{value:0},musicTime:{value:0},musicEnergy:{value:0},musicPulse:{value:0},subject:{value:new THREE.Vector2(.5,.5)}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform vec2 resolution,subject;
    uniform float pixelRatio,mangaStyle,musicTime,musicEnergy,musicPulse;varying vec2 vUv;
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
      float ink=smoothstep(.12-musicPulse*.010,.42-musicPulse*.045,edge);
      float paperGrain=mangaHash(floor(page*.72));
      vec3 paper=vec3(.975,.953,.903)*(1.-paperGrain*.014),inkColour=vec3(.055,.043,.085),colour;
      float midtone=smoothstep(.18,.40,tone)*(1.-smoothstep(.72,.88,tone));
      float dots=screenDots(page,5.6,clamp((1.-tone)*.55+musicPulse*.035*midtone,0.,.65),.785398);
      float stroke=hatch(page,.64,7.2)*(1.-smoothstep(.24,.49,tone));
      if(mangaStyle<.5){
        // Screentone carries midtones; solid black carries the deepest shadows.
        float solid=1.-smoothstep(.11,.20,tone);
        float pigment=max(solid,max(dots*.77*(1.-smoothstep(.66,.87,tone)),stroke*.72));
        colour=mix(paper,inkColour,pigment);
        float accent=warm*smoothstep(.46,.83,max(centre.r,max(centre.g,centre.b)));
        vec3 vermilion=vec3(.92,.12,.30);
        colour=mix(colour,mix(vermilion,paper,tone*.42),accent*.88);
        colour=mix(colour,inkColour,ink*.94);
        float whiteMark=smoothstep(.60,.84,tone)*smoothstep(.24,.55,edge);
        colour=mix(colour,paper,whiteMark*.62);
      }else{
        // Four pigment plates make hard cel shadows rather than a blue filter.
        vec3 cool=celPalette(tone,vec3(.045,.066,.16),vec3(.11,.32,.48),vec3(.31,.76,.78),vec3(.83,.98,.93));
        vec3 rose=celPalette(tone,vec3(.12,.038,.20),vec3(.43,.12,.40),vec3(.97,.27,.50),vec3(1.,.79,.64));
        colour=mix(cool,rose,warm);
        float neutralWhite=smoothstep(.62,.84,min(centre.r,min(centre.g,centre.b)))*(1.-smoothstep(.12,.30,max(centre.r,max(centre.g,centre.b))-min(centre.r,min(centre.g,centre.b))));
        colour=mix(colour,paper,neutralWhite);
        float plate=screenDots(page+vec2(2.1,-1.4),6.8,(1.-tone)*.36,-.26);
        colour=mix(colour,colour*vec3(.52,.40,.66),plate*.37*(1.-smoothstep(.72,.89,tone)));
        colour=mix(colour,vec3(.024,.025,.095),ink*.91);
        // A narrow cyan / pink registration lip follows actual drawn edges.
        float lip=smoothstep(.13,.44,length(printSample(vUv+texel*vec2(2.6,-.8))-centre))*(1.-ink);
        colour=mix(colour,mix(vec3(.30,.98,.94),vec3(1.,.37,.64),warm),lip*(.23+.12*musicEnergy));
        colour=mix(colour,paper,smoothstep(.73,.91,tone)*smoothstep(.26,.57,edge)*.65);
        colour=mix(colour,colour*vec3(.67,.64,.85),stroke*.14);
      }
      vec2 radial=(vUv-subject)*vec2(resolution.x/resolution.y,1.);
      float radius=length(radial),angle=dot(radial,radial)>1.e-10?atan(radial.y,radial.x):0.;
      float ray=angle*72.,sector=floor(ray),random=mangaHash(vec2(sector,19.));
      float rayDistance=abs(fract(ray)-.5),rayAA=max(fwidth(rayDistance),.008);
      float rayWidth=.014+.028*musicPulse;
      float rayLine=1.-smoothstep(rayWidth-rayAA,rayWidth+rayAA,rayDistance);
      float border=smoothstep(.24,.66,radius),travel=.68+.32*sin(radius*22.-musicTime*2.2+random*6.);
      float lines=rayLine*step(.67,random)*border*travel*musicPulse*(1.-smoothstep(.66,.89,tone));
      colour=mix(colour,mangaStyle<.5?inkColour:vec3(.97,.32,.64),lines*.40);
      // A beat changes ink weight and the local neon plate, never full-screen exposure.
      if(mangaStyle>.5)colour+=vec3(.035,-.006,.023)*musicPulse*warm*(1.-ink);
      gl_FragColor=vec4(clamp(colour,0.,1.),1.);
    }`
};

// Attack/release and a slow reference separate musical accents from loudness.
// Explicit timestamps keep the response identical at a given export frame.
export function createMusicResponse(){
  let last=null,energy=0,reference=0;
  return (seconds,rms)=>{
    const target=1-Math.exp(-Math.max(0,Number(rms)||0)*5);
    const dt=last===null?0:seconds-last;
    if(last===null||dt<0||dt>.5){energy=reference=target;}
    else{energy+=(target-energy)*(1-Math.exp(-dt/(target>energy ? .045 : .22)));reference+=(target-reference)*(1-Math.exp(-dt/.65));}
    last=seconds;
    return {energy,pulse:THREE.MathUtils.clamp((energy-reference)*5,0,1)};
  };
}
