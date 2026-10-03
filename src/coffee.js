import * as THREE from 'three';

export function buildCoffee(api,position,parent){
  const {V,group,lathe,mesh,torus,cylinder,solids,contact}=api;
  const cup=group('Hot coffee in a glazed ceramic cup',parent,position);
  const ceramic=new THREE.MeshPhysicalMaterial({color:0x9d8267,roughness:.32,metalness:0,clearcoat:.55,clearcoatRoughness:.21});
  lathe([[0,0],[.028,0],[.052,.004],[.064,.008],[.064,.010],[.059,.011],[.040,.007],[.030,.007],[0,.007]],V(),ceramic,'Ceramic coffee saucer',cup);
  lathe([[0,.007],[.027,.007],[.030,.011],[.037,.020],[.042,.067],[.042,.071],[.039,.073],[.038,.068],[.033,.023],[.026,.014],[0,.014]],V(),ceramic,'Hollow thick walled ceramic cup',cup);
  torus(V(0,.071,0),.040,.0015,ceramic,'Rounded glazed cup rim',cup,'y');
  const handle=new THREE.CatmullRomCurve3([V(.037,.058,0),V(.058,.064,0),V(.072,.050,0),V(.073,.033,0),V(.059,.019,0),V(.037,.023,0)]);
  mesh(new THREE.TubeGeometry(handle,48,.0040,10,false),V(),ceramic,'Ceramic handle attached at both ends',cup);
  const coffee=new THREE.MeshPhysicalMaterial({color:0x190b05,roughness:.075,metalness:0,ior:1.333,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:1.4});
  const coffeeRhythm={value:0},coffeePhase={value:0};coffee.userData.musicRipple={pulse:coffeeRhythm,phase:coffeePhase};
  coffee.onBeforeCompile=shader=>{
    shader.uniforms.coffeeRhythm=coffeeRhythm;shader.uniforms.coffeePhase=coffeePhase;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 coffeePoint;varying vec3 coffeeX,coffeeZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncoffeePoint=position.xz;coffeeX=normalMatrix*vec3(1.,0.,0.);coffeeZ=normalMatrix*vec3(0.,0.,1.);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float coffeeRhythm,coffeePhase;varying vec2 coffeePoint;varying vec3 coffeeX,coffeeZ;')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat rippleRadius=length(coffeePoint);vec2 rippleDirection=coffeePoint/max(rippleRadius,.00001);float rippleSlope=sin(rippleRadius*680.-coffeePhase*6.283185)*.038*coffeeRhythm;normal=normalize(normal+rippleSlope*(coffeeX*rippleDirection.x+coffeeZ*rippleDirection.y));');
  };
  coffee.customProgramCacheKey=()=> 'physical-coffee-rhythm-v1';
  cylinder(V(0,.063,0),.037,.0015,coffee,'Dark coffee surface recessed below the rim',cup);
  torus(V(0,.0638,0),.0358,.0006,new THREE.MeshStandardMaterial({color:0x875132,roughness:.6}),'Fine crema at the coffee meniscus',cup,'y');
  api.coffeeSteamMaterials=[];api.coffeeSteamMeshes=[];
  for(let i=0;i<3;i++){
    const steam=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,uniforms:{uTime:{value:0},uPhase:{value:i*2.7},uMusic:{value:0}},
      vertexShader:'varying vec2 vSteam;void main(){vSteam=position.xy/vec2(.072,.17)+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vSteam;uniform float uTime,uPhase,uMusic;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
        void main(){float y=vSteam.y,t=uTime*.34+uPhase;float curl=(.12*sin(y*10.-t)+.07*sin(y*19.-t*.7+uPhase))*(1.+.18*uMusic);float x=vSteam.x-.5-curl;float width=.065+.18*y;float column=exp(-x*x/(width*width));float cloud=noise(vec2(x*18.+uPhase,y*9.-t))*noise(vec2(x*9.+3.,y*17.-t*.8));float fade=smoothstep(0.,.09,y)*(1.-smoothstep(.55,1.,y));float alpha=column*fade*(.075+.25*cloud)*(1.+.20*uMusic);gl_FragColor=vec4(.80,.74,.67,alpha);}`});
    const veil=mesh(new THREE.PlaneGeometry(.072,.17),V((i-1)*.004,.150,(i-1)*.009),steam,'Slow curled steam rising from the coffee',cup,false);veil.userData.dynamic=true;veil.renderOrder=6;
    api.coffeeSteamMaterials.push(steam);api.coffeeSteamMeshes.push(veil);
  }
  solids.push({name:'coffee cup and saucer',center:position.clone().add(V(.006,.038,0)),half:V(.071,.038,.064),yaw:0});contact(position,.072,.068,.28);
  api.coffeeAudit=()=>({coffeeCup:true,ashtray:false,coffeeSteamPlumes:3,coffeeSteamTime:api.coffeeSteamMaterials[0].uniforms.uTime.value,coffeeCupHeight:.073,coffeeSurfaceBelowRim:.008});
  return cup;
}
