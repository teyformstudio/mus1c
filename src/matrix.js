import * as THREE from 'three';
import {ledGlyphFont} from './led-display.js';
import {displayHighlightsGLSL} from './highlights.js';

// Reuse the room's real bitmap alphabet. A tiny immutable atlas has no fonts,
// network requests or per-frame canvas drawing, and works identically in MP4.
export function createMatrixGlyphs(){
  const characters='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-./?',columns=8,cell=8,rows=5,width=columns*cell,height=rows*cell;
  const data=new Uint8Array(width*height);
  for(let glyph=0;glyph<characters.length;glyph++)for(let x=0;x<5;x++)for(let y=0;y<7;y++){
    if(ledGlyphFont[characters[glyph]][x]&(1<<y))data[((Math.floor(glyph/columns)*cell+6-y)*width+glyph%columns*cell+x+1)]=255;
  }
  const texture=new THREE.DataTexture(data,width,height,THREE.RedFormat);texture.needsUpdate=true;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.name='Digital matter alphabet';return texture;
}

export const matrixShader={
  uniforms:{tDiffuse:{value:null},matrixGlyphs:{value:null},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},matrixTime:{value:0},musicEnergy:{value:0},musicPulse:{value:0},rhythmPhase:{value:0},kickActivity:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,matrixGlyphs;uniform vec2 resolution;
    uniform float pixelRatio,matrixTime,musicEnergy,musicPulse,rhythmPhase,kickActivity;varying vec2 vUv;
    ${displayHighlightsGLSL}
    float codeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float codeLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 codeSample(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    void main(){
      vec2 page=gl_FragCoord.xy/pixelRatio,screen=resolution/pixelRatio;
      float scale=clamp(screen.y/1080.,.8,1.3);vec2 cellSize=vec2(22.,30.)*scale;
      vec2 grid=page/cellSize,cell=floor(grid),local=fract(grid),uv=(cell+.5)*cellSize/screen;
      vec3 centre=codeSample(vUv),cellColour=codeSample(uv);float l=codeLuma(centre),tone=codeLuma(cellColour);
      vec2 texel=vec2(pixelRatio)/resolution;
      float edge=length(codeSample(vUv+vec2(texel.x,0.))-codeSample(vUv-vec2(texel.x,0.)))+length(codeSample(vUv+vec2(0.,texel.y))-codeSample(vUv-vec2(0.,texel.y)));
      // Digital matter follows the existing continuous light and silhouette,
      // instead of flattening the scene into a detached curtain of green code.
      float shade=pow(max(l,0.),.55),cellShade=pow(max(tone,0.),.72);
      vec3 muted=mix(vec3(l),centre,.06);
      vec3 matter=muted*.46+shade*vec3(.045,.72,.17);
      float column=codeHash(vec2(cell.x,31.)),travel=matrixTime*(.30+column*.40);
      float clock=floor(matrixTime*2.+column*7.);float glyph=floor(codeHash(cell+vec2(clock,0.))*40.);
      vec2 glyphCell=vec2(mod(glyph,8.),floor(glyph/8.));
      float ink=texture2D(matrixGlyphs,(glyphCell+local)/vec2(8.,5.)).r;
      float stream=fract(cell.y*.075+travel+column),wake=1.-smoothstep(.015,.16,abs(stream-.75));
      float chosen=step(.69,codeHash(cell+vec2(8.,17.)));
      float beatWave=.5+.5*cos((local.y-rhythmPhase)*6.283185);
      float digital=.035+cellShade*(.65+.26*wake)+musicPulse*.30*wake+beatWave*kickActivity*.20*cellShade;
      vec3 code=mix(vec3(.16,.93,.28),vec3(.71,1.,.75),smoothstep(.34,.80,tone));
      matter+=code*ink*digital*chosen;
      // Fine unbroken rim geometry retains antenna, deck, handle and lamp edges.
      matter+=vec3(.07,.38,.12)*smoothstep(.045,.23,edge)*(.18+.50*shade);
      float highlight=smoothstep(.64,.97,l);
      matter=mix(matter,vec3(.77,1.,.82),highlight*(.36+.30*ink*chosen));
      float vignette=smoothstep(.28,.79,length(vUv-.5));matter*=1.-vignette*.09;
      gl_FragColor=vec4(openDisplayHighlights(matter),1.);
    }`
};
