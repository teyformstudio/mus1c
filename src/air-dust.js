import * as THREE from 'three';

// One GPU draw, no simulation textures or per-frame particle buffer uploads.
// Inspired by shader-based particle examples and texture-free WebGL noise:
// https://github.com/pwambach/threejs-particle-shader
// https://github.com/stegu/webgl-noise
// The small value-noise implementation below is original to this scene.
const valueNoise=`
  float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
  float airNoise(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),
                   mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),
                   mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
  }`;

export const airDustVertex=`
  uniform float uTime,uFocus;uniform vec2 uViewport;
  uniform vec3 uOrigin,uRight,uForward,uWarmLight,uCoolLight;
  attribute vec4 aSeed;attribute float aSize;
  varying vec4 vSeed;varying vec3 vRadiance;varying float vDepth,vOpacity;
  ${valueNoise}
  void main(){
    float life=fract(position.y+uTime*mix(.004,.009,aSeed.z));
    vec3 p=vec3(position.x,.045+life*.88,position.z);
    vec3 q=p*3.+vec3(uTime*.065,uTime*.043,-uTime*.051);
    vec3 flow=vec3(airNoise(q),airNoise(q+vec3(13.2,7.1,2.5)),airNoise(q+vec3(3.7,19.4,11.8)))-.5;
    p+=flow*vec3(.085,.030,.085);
    p.x+=.012*sin(uTime*.12+aSeed.x*6.283);
    p.z+=.010*cos(uTime*.10+aSeed.w*6.283);
    vec3 world=uOrigin+uRight*p.x+uForward*p.z+vec3(0,p.y,0);
    vec4 view=modelViewMatrix*vec4(world,1.);vDepth=-view.z;vSeed=aSeed;
    float pixels=aSize*uViewport.y*projectionMatrix[1][1]*.5/max(vDepth,.04);
    float blur=min(max(abs(vDepth-uFocus)-.035,0.)*.007,.004)*uViewport.y*2.;
    float diameter=clamp(pixels,2.5,23.)+blur;
    gl_PointSize=min(diameter,34.);
    gl_Position=projectionMatrix*view;
    float fade=smoothstep(0.,.045,life)*(1.-smoothstep(.94,1.,life));
    float density=.28+.72*airNoise(p*5.+vec3(0,uTime*.03,0));
    vOpacity=fade*density*mix(.08,.34,pow(aSeed.y,1.7))*sqrt(clamp(pixels/diameter,.12,1.));
    vec3 warm=world-uWarmLight,cool=world-uCoolLight;
    float w=exp(-dot(warm,warm)*5.),c=exp(-dot(cool,cool)*6.);
    vRadiance=vec3(.38,.34,.31)+vec3(.55,.28,.10)*w+vec3(.18,.16,.48)*c;
  }`;

export const airDustFragment=`
  #include <packing>
  uniform sampler2D uDepth;uniform vec2 uViewport;uniform float uNear,uFar;
  varying vec4 vSeed;varying vec3 vRadiance;varying float vDepth,vOpacity;
  void main(){
    if(vDepth<=uNear)discard;
    float surface=-perspectiveDepthToViewZ(unpackRGBToDepth(texture2D(uDepth,gl_FragCoord.xy/uViewport).rgb),uNear,uFar);
    float contact=smoothstep(0.,.024,surface-vDepth);
    if(contact<.001)discard;
    vec2 p=(gl_PointCoord-.5)*2.;float angle=vSeed.w*6.283;
    p=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
    p.x*=mix(.70,1.35,vSeed.x);
    float r=dot(p,p)+.09*sin(p.x*5.+vSeed.x*13.)*cos(p.y*6.-vSeed.z*16.);
    float shape=exp(-max(r,0.)*3.8)*(1.-smoothstep(.55,1.,r));
    float opacity=shape*vOpacity*contact;
    if(opacity<.001)discard;
    gl_FragColor=vec4(vRadiance,opacity);
  }`;

export function createAirDust({roomCorner,wallRight,wallNormal,warmLight,coolLight,count=2200}){
  const positions=new Float32Array(count*3),seeds=new Float32Array(count*4),sizes=new Float32Array(count);
  let state=4719;const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
  for(let i=0;i<count;i++){
    positions.set([.075+random()*1.28,random(),.075+random()*1.30],i*3);
    seeds.set([random(),random(),random(),random()],i*4);
    const large=random()<.10;
    sizes[i]=large?.010+random()*.008:.003+random()*.004;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,4));
  geometry.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));
  const uniforms={uTime:{value:0},uFocus:{value:1},uViewport:{value:new THREE.Vector2(1,1)},uDepth:{value:null},uNear:{value:.005},uFar:{value:12},
    uOrigin:{value:roomCorner.clone().setY(0)},uRight:{value:wallRight.clone()},uForward:{value:wallNormal.clone()},uWarmLight:{value:warmLight.clone()},uCoolLight:{value:coolLight.clone()}};
  const material=new THREE.ShaderMaterial({uniforms,vertexShader:airDustVertex,fragmentShader:airDustFragment,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const points=new THREE.Points(geometry,material);points.name='Organic noise-driven airborne dust';points.frustumCulled=false;
  // Kept outside the beauty scene: its dedicated draw samples opaque scene depth.
  const scene=new THREE.Scene();scene.name='Cinematic air layer';scene.add(points);
  let enabled=false;
  return {points,scene,setEnabled(value){enabled=!!value;},update(time){uniforms.uTime.value=time;},
    render(renderer,camera,depth,focus){if(!enabled)return;renderer.getDrawingBufferSize(uniforms.uViewport.value);uniforms.uDepth.value=depth;uniforms.uFocus.value=focus;uniforms.uNear.value=camera.near;uniforms.uFar.value=camera.far;renderer.render(scene,camera);},
    audit:()=>({dustParticles:enabled?count:0,dustGpuAnimation:enabled,dustOverlayDraws:enabled?1:0,dustParticleSize:.007,dustOpacity:.34}),
    dispose(){geometry.dispose();material.dispose();}
  };
}
