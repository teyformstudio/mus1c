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

// Reconstruct actual room surfaces from the shared depth pass. World-space
// letters keep their size, occlusion and perspective when the camera moves.
export const matrixShader={
  uniforms:{tDiffuse:{value:null},matrixGlyphs:{value:null},sceneDepth:{value:null},inverseProjection:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},codeOrigin:{value:new THREE.Vector3()},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},matrixTime:{value:0},musicEnergy:{value:0},musicPulse:{value:0},rhythmPhase:{value:0},kickActivity:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    #include <packing>
    uniform sampler2D tDiffuse,matrixGlyphs,sceneDepth;uniform vec2 resolution;
    uniform mat4 inverseProjection,cameraWorld;uniform vec3 codeOrigin;
    uniform float pixelRatio,matrixTime,musicEnergy,musicPulse,rhythmPhase,kickActivity;varying vec2 vUv;
    ${displayHighlightsGLSL}
    float codeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float codeLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 codeSample(vec2 uv){return texture2D(tDiffuse,clamp(uv,vec2(.001),vec2(.999))).rgb;}
    float codeGlyph(vec2 cell,vec2 local,float clock){
      float glyph=floor(codeHash(cell+vec2(clock,17.))*40.);
      vec2 atlas=vec2(mod(glyph,8.),floor(glyph/8.));
      return texture2D(matrixGlyphs,(atlas+clamp(local,vec2(.03),vec2(.97)))/vec2(8.,5.)).r;
    }
    void main(){
      vec3 source=codeSample(vUv);float l=codeLuma(source);
      float depth=unpackRGBToDepth(texture2D(sceneDepth,vUv).rgb);
      vec4 view=inverseProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);view/=max(abs(view.w),.00001);
      vec3 world=(cameraWorld*view).xyz;
      vec3 normal=cross(dFdx(world),dFdy(world));normal/=max(length(normal),.00001);vec3 plane=abs(normal);
      // Planar projection changes at real corners, never with screen position.
      vec2 surface=plane.y>plane.x&&plane.y>plane.z?world.xz:plane.x>plane.z?world.zy:world.xy;
      vec2 grid=surface/vec2(.038,.054);
      float column=codeHash(vec2(floor(grid.x),43.));
      float flow=matrixTime*(1.6+column*3.4);grid.y+=flow;
      vec2 cell=floor(grid),local=fract(grid);
      float ink=codeGlyph(cell,local,floor(matrixTime*.7));
      float footprint=max(length(dFdx(grid)),length(dFdy(grid))),detail=1.-smoothstep(.48,1.8,footprint);
      float stream=mod(cell.y+column*29.,27.);
      float tail=exp(-stream*.18),head=1.-smoothstep(.0,1.5,stream);
      float shade=pow(max(l,0.),.60);
      vec2 texel=vec2(pixelRatio)/resolution;
      float edge=length(codeSample(vUv+vec2(texel.x,0.))-codeSample(vUv-vec2(texel.x,0.)))+length(codeSample(vUv+vec2(0.,texel.y))-codeSample(vUv-vec2(0.,texel.y)));
      // Depth is expressed by the shaded code itself; almost all photographic
      // pigment is replaced, with bright sources retaining a luminous core.
      vec3 matter=shade*vec3(.018,.19,.067)+source*.07;
      float radius=length(world-codeOrigin),scan=exp(-pow((radius-rhythmPhase*1.65)/.095,2.));
      float wave=scan*(.07+.72*kickActivity);
      vec3 green=mix(vec3(.07,.85,.25),vec3(.73,1.,.83),head*.78+wave*.18);
      float run=step(.24,codeHash(vec2(cell.x,floor(cell.y/3.))))*mix(.28,1.,step(.22,column));
      float intensity=(.10+shade*(.85+tail*.55)+wave*.82+musicPulse*tail*.26)*detail*run;
      matter+=green*ink*intensity;
      // Thin contour light and a travelling reconstruction front reveal shape.
      float rim=smoothstep(.06,.32,edge);
      matter+=vec3(.04,.31,.12)*rim*(.24+.75*shade)+vec3(.08,.36,.16)*wave*(.22+.42*rim);
      float highlights=smoothstep(.68,.97,l);
      matter=mix(matter,vec3(.84,1.,.91),highlights*.74);
      float valid=1.-smoothstep(.9997,1.,depth);
      vec3 background=pow(max(l,0.),.58)*vec3(.035,.32,.12);
      matter=mix(background,matter,valid);
      matter*=1.-smoothstep(.30,.80,length(vUv-.5))*.08;
      gl_FragColor=vec4(openDisplayHighlights(matter),1.);
    }`
};
