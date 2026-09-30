import * as THREE from 'three';

const vertex=`
  varying vec3 vPoint;
  varying vec3 vNormal;
  varying vec3 vEye;
  void main(){
    vPoint=position;
    vec4 viewPoint=modelViewMatrix*vec4(position,1.);
    vNormal=normalize(normalMatrix*normal);
    vEye=-viewPoint.xyz;
    gl_Position=projectionMatrix*viewPoint;
  }`;

export function lavaMaterials(bottom,top,radius,chrome){
  const centres=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  const wax=new THREE.ShaderMaterial({toneMapped:false,uniforms:{centres:{value:centres},red:{value:new THREE.Color('#ff422b')},orange:{value:new THREE.Color('#ff7936')},yellow:{value:new THREE.Color('#ffc65c')}},vertexShader:vertex,fragmentShader:`
    varying vec3 vPoint; varying vec3 vNormal; varying vec3 vEye;
    uniform vec3 centres[3]; uniform vec3 red,orange,yellow;
    void main(){
      float nearest=100.; vec3 centre=centres[0];
      for(int i=0;i<3;i++){vec3 d=(vPoint-centres[i])*vec3(1.,1.3,1.);float r=dot(d,d);if(r<nearest){nearest=r;centre=centres[i];}}
      float facing=abs(dot(normalize(vNormal),normalize(vEye)));
      float heat=clamp(.49-(vPoint.y-centre.y)*1.7+.12*pow(1.-facing,2.),0.,1.);
      vec3 c=mix(red,orange,smoothstep(0.,.55,heat));
      c=mix(c,yellow,smoothstep(.50,1.,heat));
      float pool=1.-smoothstep(-.88,-.66,vPoint.y);
      c=mix(c,yellow,pool*.80);
      float hotCore=(1.-smoothstep(.05,.65,length(vPoint.xz)))*(1.-smoothstep(-.93,-.66,vPoint.y));
      c=mix(c,vec3(1.,.90,.49),hotCore*.92);
      c*=.94+.06*facing;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const liquid=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.BackSide,toneMapped:false,uniforms:{bottom:{value:bottom},top:{value:top},front:{value:0}},vertexShader:vertex,fragmentShader:`
    varying vec3 vPoint; varying vec3 vNormal; varying vec3 vEye;
    uniform float bottom,top,front;
    void main(){
      float h=clamp((vPoint.y-bottom)/(top-bottom),0.,1.);
      float edge=pow(1.-abs(dot(normalize(vNormal),normalize(vEye))),2.4);
      vec3 wine=vec3(.37,.0015,.105),ruby=vec3(.72,.004,.070),rim=vec3(1.,.018,.070);
      vec3 c=mix(wine,ruby,.28+.40*(1.-h));
      c=mix(c,rim,edge*.78);
      float heat=1.-smoothstep(0.,.12,h);
      c=mix(c,vec3(1.,.17,.007),heat*.85);
      float alpha=mix(.78,.055+edge*.62,front);
      gl_FragColor=vec4(c,alpha);
      #include <colorspace_fragment>
    }`});
  const liquidFront=liquid.clone();liquidFront.side=THREE.FrontSide;liquidFront.uniforms.front.value=1;
  const glass=new THREE.MeshPhysicalMaterial({color:0xffe6fb,transparent:true,opacity:.045,roughness:.035,metalness:0,clearcoat:1,specularIntensity:.6,depthWrite:false,side:THREE.FrontSide});
  const pool=new THREE.ShaderMaterial({toneMapped:false,uniforms:{radius:{value:radius}},vertexShader:vertex,fragmentShader:`
    varying vec3 vPoint; uniform float radius;
    void main(){float r=length(vPoint.xz)/radius;vec3 c=mix(vec3(1.,.90,.49),vec3(1.,.25,.006),smoothstep(.15,1.,r));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const metal=chrome.clone();metal.color.setHex(0xaaa3b1);metal.roughness=.15;metal.envMapIntensity=.55;
  metal.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float phi=atan(ray.x,ray.z);
    float blueStripe=exp(-pow(atan(sin(phi-.08),cos(phi-.08))/.080,2.));
    float pinkStripe=exp(-pow(atan(sin(phi-.48),cos(phi-.48))/.060,2.));
    float warmStripe=exp(-pow(atan(sin(phi-1.22),cos(phi-1.22))/.100,2.));
    totalEmissiveRadiance+=vec3(.02,.065,1.30)*blueStripe+vec3(1.25,.045,.30)*pinkStripe+vec3(1.5,.42,.04)*warmStripe;
  `);};metal.customProgramCacheKey=()=> 'lava-neon-reflections-v1';
  return {wax,centres,liquid,liquidFront,glass,pool,metal};
}
