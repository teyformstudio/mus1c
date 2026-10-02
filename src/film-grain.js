import * as THREE from 'three';

export const filmGrainUniforms={grainMap:{value:null},grainOffset:{value:new THREE.Vector4()},grainBlend:{value:0},grainNorm:{value:1}};
export const filmGrainGLSL=`
  uniform sampler2D grainMap;
  uniform vec4 grainOffset;uniform float grainBlend,grainNorm,grain,grainPixel;
  vec3 addFilmGrain(vec3 colour){
    vec2 uv=gl_FragCoord.xy/(grainPixel*256.);
    vec2 a=texture2D(grainMap,uv+grainOffset.xy).rg;
    vec2 b=texture2D(grainMap,uv+grainOffset.zw).rg;
    float density=dot(mix(a,b,grainBlend)-vec2(128./255.),vec2(.87,.13))*2.2*grainNorm;
    float brightness=clamp(dot(colour,vec3(.2126,.7152,.0722)),0.,1.);
    // Exposure-dependent density has strongest texture in midtones; no grey snow in black.
    float response=sqrt(4.*brightness*(1.-brightness));
    return colour+vec3(density*grain*response);
  }
`;

// Two correlated density scales, generated once. Bilinear sampling rounds grains
// instead of exposing square hash cells; the whole reusable tile occupies 128 KiB.
export function createFilmGrainTexture(){
  const side=256,raw=new Float32Array(side*side),data=new Uint8Array(side*side*2);
  let seed=0x6d2b79f5;
  function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;}
  for(let i=0;i<raw.length;i++){let gaussian=-3;for(let j=0;j<6;j++)gaussian+=random();raw[i]=gaussian*1.41421356;}
  const at=(x,y)=>raw[((y+side)%side)*side+(x+side)%side];
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const centre=at(x,y),cross=at(x-1,y)+at(x+1,y)+at(x,y-1)+at(x,y+1);
    const diagonal=at(x-1,y-1)+at(x+1,y-1)+at(x-1,y+1)+at(x+1,y+1);
    const fine=centre*.76+cross*.06,cluster=centre*.40+cross*.10+diagonal*.05;
    const i=(y*side+x)*2;
    data[i]=Math.round(THREE.MathUtils.clamp(128+fine*38,0,255));
    data[i+1]=Math.round(THREE.MathUtils.clamp(128+cluster*55,0,255));
  }
  const texture=new THREE.DataTexture(data,side,side,THREE.RGFormat,THREE.UnsignedByteType);
  texture.name='Soft film density';texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  return texture;
}

export function updateFilmGrain(uniforms,seconds){
  const phase=seconds*18,frame=Math.floor(phase),fraction=phase-frame;
  const blend=fraction*fraction*(3-2*fraction);
  uniforms.grainOffset.value.set((frame*73%256)/256,(frame*151%256)/256,((frame+1)*73%256)/256,((frame+1)*151%256)/256);
  uniforms.grainBlend.value=blend;
  // Crossfading independent exposures avoids popping without pulsing the grain strength.
  uniforms.grainNorm.value=1/Math.sqrt((1-blend)**2+blend**2);
}
