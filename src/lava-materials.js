import * as THREE from 'three';
import {signedGaussianGLSL} from './shader-math.js';

const safeNormals=`vec3 lavaUnit(vec3 value){return value*inversesqrt(max(dot(value,value),1.e-20));}`;

const vertex=`
  varying vec3 vPoint;
  varying vec3 vNormal;
  varying vec3 vEye;
  void main(){
    vPoint=position;
    vec4 viewPoint=modelViewMatrix*vec4(position,1.);
    vNormal=normalMatrix*normal;vNormal*=inversesqrt(max(dot(vNormal,vNormal),1.e-20));
    vEye=-viewPoint.xyz;
    gl_Position=projectionMatrix*viewPoint;
  }`;

export function lavaMaterials(bottom,top,radius,chrome){
  const lampPower={value:1};
  const centres=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  const wax=new THREE.ShaderMaterial({toneMapped:false,uniforms:{lampPower,centres:{value:centres},red:{value:new THREE.Color('#ff422b')},orange:{value:new THREE.Color('#ff7936')},yellow:{value:new THREE.Color('#ffc65c')}},vertexShader:vertex,fragmentShader:`
    ${safeNormals}
    varying vec3 vPoint; varying vec3 vNormal; varying vec3 vEye;
    uniform float lampPower;uniform vec3 centres[3]; uniform vec3 red,orange,yellow;
    void main(){
      vec3 centre=vec3(0.);float weightSum=0.;
      float nearest=100.;for(int i=0;i<3;i++){vec3 d=(vPoint-centres[i])*vec3(1.,1.3,1.);nearest=min(nearest,dot(d,d));}
      for(int i=0;i<3;i++){vec3 d=(vPoint-centres[i])*vec3(1.,1.3,1.);float weight=exp(-(dot(d,d)-nearest)*8.);centre+=centres[i]*weight;weightSum+=weight;}
      centre/=weightSum;
      vec3 N=lavaUnit(vNormal);float facing=clamp(abs(dot(N,lavaUnit(vEye))),0.,1.);
      float below=clamp(.5-(vPoint.y-centre.y)*2.4,0.,1.);
      float internalLight=max(0.,dot(N,normalize(vec3(-.25,-.80,.55))));
      float transmittedRim=pow(1.-facing,1.8)*below;
      float heat=clamp(.28-(vPoint.y-centre.y)*1.9+.26*internalLight+.32*transmittedRim,0.,1.);
      vec3 c=mix(red,orange,smoothstep(0.,.55,heat));
      c=mix(c,yellow,smoothstep(.50,1.,heat));
      float pool=1.-smoothstep(-.88,-.66,vPoint.y);
      c=mix(c,yellow,pool*.80);
      float hotCore=(1.-smoothstep(.05,.65,length(vPoint.xz)))*(1.-smoothstep(-.93,-.66,vPoint.y));
      c=mix(c,vec3(1.,.90,.49),hotCore*.92);
      // Curvature shades the upper shoulders while light travels through the lower rim.
      c*=.67+.27*pow(facing,.65)+.12*internalLight;
      c+=yellow*transmittedRim*.09;
      gl_FragColor=vec4(c*lampPower,1.);
      #include <colorspace_fragment>
    }`});
  const liquid=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.BackSide,toneMapped:false,uniforms:{lampPower,bottom:{value:bottom},top:{value:top},radius:{value:radius-.002},centres:{value:centres},front:{value:0}},vertexShader:vertex,fragmentShader:`
    ${safeNormals}
    varying vec3 vPoint; varying vec3 vNormal; varying vec3 vEye;
    uniform float lampPower;uniform float bottom,top,front,radius;uniform vec3 centres[3];
    void main(){
      float h=clamp((vPoint.y-bottom)/(top-bottom),0.,1.);
      float facing=clamp(abs(dot(lavaUnit(vNormal),lavaUnit(vEye))),0.,1.),edge=pow(1.-facing,2.4);
      vec3 normalizedPoint=vec3(vPoint.x/radius,h*2.-1.,vPoint.z/radius);
      float glow=0.;for(int i=0;i<3;i++){vec3 d=(normalizedPoint-centres[i])*vec3(1.,1.1,1.);glow+=exp(-dot(d,d)*4.2);}
      glow=clamp(glow,0.,1.);
      vec3 wine=vec3(.085,.001,.064),ruby=vec3(.45,.002,.075),rim=vec3(.85,.011,.16);
      vec3 c=mix(wine,ruby,.14+.33*(1.-h)+glow*.28);
      c=mix(c,rim,edge*.73);
      c+=vec3(.18,.003,.028)*glow*(.35+.65*edge);
      float heat=1.-smoothstep(0.,.12,h);
      c=mix(c,vec3(1.,.17,.007),heat*.85);
      float alpha=mix(.87,.032+edge*.53,front);
      gl_FragColor=vec4(c*lampPower,alpha);
      #include <colorspace_fragment>
    }`});
  const liquidFront=liquid.clone();liquidFront.side=THREE.FrontSide;liquidFront.uniforms.front.value=1;liquidFront.uniforms.centres.value=centres;liquidFront.uniforms.lampPower=lampPower;
  const glass=new THREE.MeshPhysicalMaterial({color:0xffe6fb,transparent:true,opacity:.045,roughness:.035,metalness:0,clearcoat:1,specularIntensity:.6,depthWrite:false,side:THREE.FrontSide});
  const pool=new THREE.ShaderMaterial({toneMapped:false,uniforms:{lampPower,radius:{value:radius}},vertexShader:vertex,fragmentShader:`
    varying vec3 vPoint; uniform float lampPower;uniform float radius;
    void main(){float r=length(vPoint.xz)/radius;vec3 c=mix(vec3(1.,.90,.49),vec3(1.,.25,.006),smoothstep(.15,1.,r));gl_FragColor=vec4(c*lampPower,1.);
      #include <colorspace_fragment>
    }`});
  const metal=chrome.clone();metal.color.setHex(0xaaa3b1);metal.roughness=.15;metal.envMapIntensity=.55;
  metal.userData.lampPower=lampPower;
  metal.onBeforeCompile=s=>{s.uniforms.lampPower=lampPower;s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform float lampPower;\n${safeNormals}\n${signedGaussianGLSL}`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    vec3 ray=inverseTransformDirection(reflect(-lavaUnit(vViewPosition),normal),viewMatrix);
    float phi=dot(ray.xz,ray.xz)>1.e-20?atan(ray.x,ray.z):0.;
    float blueStripe=signedGaussian(atan(sin(phi-.08),cos(phi-.08))/.080);
    float pinkStripe=signedGaussian(atan(sin(phi-.48),cos(phi-.48))/.060);
    float warmStripe=signedGaussian(atan(sin(phi-1.22),cos(phi-1.22))/.100);
    totalEmissiveRadiance+=lampPower*(vec3(.02,.065,1.30)*blueStripe+vec3(1.25,.045,.30)*pinkStripe+vec3(1.5,.42,.04)*warmStripe);
  `);};metal.customProgramCacheKey=()=> 'lava-neon-reflections-v2';
  return {wax,centres,liquid,liquidFront,glass,pool,metal};
}
