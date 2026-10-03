import * as THREE from 'three';

function windowAperture(){
  // A projected physical aperture: soft edges and two mullions, not an overlay.
  const n=64,data=new Uint8Array(n*n*4),smooth=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x+.5)/n,v=(y+.5)/n,edge=smooth(Math.min(u,1-u,v,1-v)/.08),bar=smooth((Math.abs(u-.5)-.020)/.016)*smooth((Math.abs(v-.52)-.024)/.016),at=(y*n+x)*4;
    data[at]=data[at+1]=data[at+2]=Math.round(255*edge*bar);data[at+3]=255;
  }
  const texture=new THREE.DataTexture(data,n,n);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;texture.name='Soft projected window aperture and mullions';return texture;
}

// Real emitters and a shadowed window projection change irradiance, reflections
// and occlusion. Presets never tint the whole screen to impersonate daylight.
export function createPresetLighting(scene,focus=new THREE.Vector3(.23,.12,0),config={}){
  const originalLights=[];scene.traverse(o=>{if(o.isDirectionalLight||o.isHemisphereLight)originalLights.push({object:o,base:o.intensity});});
  const corner=new THREE.Vector3().fromArray(config?.roomCorner??[-.315,0,-.4]),yaw=config?.roomYaw??0,right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),normal=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const windowCentre=corner.clone().addScaledVector(right,.012).addScaledVector(normal,1.02).setY(.74),window=new THREE.Group();window.name='Left daylight window';window.visible=false;window.userData.dynamic=true;window.position.copy(windowCentre);window.rotation.y=yaw+Math.PI/2;scene.add(window);
  const pane=new THREE.MeshBasicMaterial({color:0xffd4df,toneMapped:false}),frame=new THREE.MeshStandardMaterial({color:0x332c32,roughness:.55,metalness:.10});
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(.62,.72),pane);glass.name='Luminous left window panes';window.add(glass);
  for(const [x,y,w,h]of [[-.32,0,.025,.77],[.32,0,.025,.77],[0,-.37,.66,.025],[0,.37,.66,.025],[0,0,.020,.74],[0,.015,.64,.021]]){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,.026),frame);mesh.position.set(x,y,.018);mesh.name='Daylight window frame and mullions';mesh.castShadow=true;mesh.receiveShadow=true;window.add(mesh);
  }
  const morning=new THREE.RectAreaLight(0xff96ba,0,.58,.66),evening=new THREE.RectAreaLight(0xffc06c,0,.58,.30),sky=new THREE.HemisphereLight(0xdde7ff,0x94818a,0),sun=new THREE.SpotLight(0xff96ba,0,4,.72,.13,2);
  morning.name='Morning window sunlight';evening.name='Evening window sunlight';sky.name='Daylight from the window';sun.name='Directed sunlight through the left window';sun.map=windowAperture();sun.castShadow=true;sun.visible=false;
  morning.position.copy(windowCentre).addScaledVector(right,.035).setY(.91);morning.lookAt(focus);
  evening.position.copy(windowCentre).addScaledVector(right,.035).setY(.39);evening.lookAt(focus.clone().add(new THREE.Vector3(.14,-.04,0)));
  sun.target.position.copy(focus).add(new THREE.Vector3(.26,-.16,-.12));
  sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=4;sun.shadow.bias=-.00003;sun.shadow.normalBias=.00065;sun.shadow.camera.near=.025;sun.shadow.camera.far=3.6;
  scene.add(morning,evening,sky,sun,sun.target);morning.updateMatrixWorld();evening.updateMatrixWorld();
  const fog=scene.fog?.color.clone(),background=scene.background?.isColor?scene.background.clone():null;
  let active=0,morningPower=0,eveningPower=0,sunPower=0;
  function setPreset(preset){
    active=preset===2?1:preset===5?2:0;morningPower=active===1?36:0;eveningPower=active===2?60:0;sunPower=active===1?3.8:active===2?3.4:0;
    morning.intensity=morningPower;evening.intensity=eveningPower;sky.intensity=active===1?.43:active===2?.27:0;sun.intensity=sunPower;sun.visible=window.visible=!!active;
    sun.position.copy(active===2?evening.position:morning.position);sun.color.copy(active===2?evening.color:morning.color);sun.angle=active===2?.82:.72;
    pane.color.setHex(active===1?0xffd5e5:0xffd18c);sky.color.setHex(active===1?0xdde8ff:0xc5dcff);sky.groundColor.setHex(active===1?0xaf8394:0x80706b);
    for(const {object,base}of originalLights)object.intensity=base*(active===1?.18:active===2?.12:1);
    if(scene.fog&&fog)scene.fog.color.copy(active?new THREE.Color(active===1?0x9d858f:0x75615b):fog);
    if(background)scene.background.copy(active?new THREE.Color(active===1?0x55444b:0x39302d):background);
  }
  function update({pulse=0}={}){
    morning.intensity=morningPower*(1+.12*pulse);evening.intensity=eveningPower*(1+.14*pulse);sun.intensity=sunPower*(1+.055*pulse);
  }
  return {setPreset,update,audit:()=>({windowLight:active===1?'morning':active===2?'evening':null,windowColour:active===1?morning.color.getHex():active===2?evening.color.getHex():null,windowIntensity:morning.intensity+evening.intensity,windowProjection:!!active,windowShadowResolution:2048,windowPosition:windowCentre.toArray()}),dispose(){setPreset(0);scene.remove(morning,evening,sky,sun,sun.target,window);sun.map.dispose();sun.shadow.map?.dispose();window.traverse(o=>o.geometry?.dispose());pane.dispose();frame.dispose();}};
}
