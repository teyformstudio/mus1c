import * as THREE from 'three';
import {musicDotsShader} from './music-art.js';

// One short wave per grille, evaluated directly from the frozen beat clock.
// No event queue, long trail or missed-frame accumulation can create a tunnel.
export const speakerWaveShader={
  uniforms:{colour:{value:new THREE.Color()},waveAlpha:{value:0},waveStyle:{value:0},wavePhase:{value:0}},
  vertexShader:`varying vec2 ringPoint;uniform float waveStyle,wavePhase;
    void main(){vec3 p=position;float a=atan(p.y,p.x),r=length(p.xy);
      float hand=(sin(a*7.+wavePhase*3.)*.010+sin(a*13.-wavePhase*2.)*.005);
      float petals=waveStyle>2.5&&waveStyle<3.5?.055*cos(a*5.+wavePhase):0.;
      p.xy*=1.+hand*(waveStyle>3.5?1.:.25)+petals;ringPoint=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform vec3 colour;uniform float waveAlpha,waveStyle,wavePhase;varying vec2 ringPoint;
    void main(){float r=length(ringPoint),a=atan(ringPoint.y,ringPoint.x);
      float edge=smoothstep(.93,.952,r)*(1.-smoothstep(.985,1.,r));float detail=1.;
      if(waveStyle>6.5&&waveStyle<7.5)detail=.32+.68*step(.24,fract(a/6.283185*16.+wavePhase*.10));
      if(waveStyle>9.5)detail=.30+.70*step(.34,fract(a/6.283185*20.-wavePhase*.15));
      if(waveStyle>7.5&&waveStyle<8.5)detail=.38+.62*pow(.5+.5*cos(a*10.),4.);
      if(waveStyle>1.5&&waveStyle<2.5)detail=.65+.35*sin(a*3.+wavePhase*2.);
      float alpha=waveAlpha*edge*detail;if(alpha<.003)discard;
      gl_FragColor=vec4(colour*(.86+.14*sin(a*2.+wavePhase)),alpha);
      #include <colorspace_fragment>
    }`
};
const profiles={0:[.46,1.],1:[.94,1.3],2:[.54,.8],3:[.98,1.35],4:[.95,1.25],5:[.60,.9],6:[.73,1.],7:[.87,1.15],8:[.94,1.3],9:[.97,1.3],10:[.93,1.15]};
const smooth=n=>{n=THREE.MathUtils.clamp(n,0,1);return n*n*(3-2*n);};
export function speakerBeatWave({beatAge=Infinity,beatPeriod=.5,strength=0,kickActivity=0}={}){
  const progress=beatAge/(beatPeriod*.78),active=progress>=0&&progress<1&&kickActivity>.01;
  return {progress:active?progress:1,alpha:active?Math.min(strength,1)*(1-smooth(progress)):.0,radius:1+Math.pow(Math.min(1,Math.max(0,progress)),.72)*.48,travel:active?.028*smooth(progress):0};
}
export function createSpeakerRhythm({parent,speakers=[],lava,extras=[]}={}){
  const group=new THREE.Group();group.name='Short beat waves and living rhythm accents';group.userData.dynamic=true;parent?.add(group);
  const geometry=new THREE.RingGeometry(.93,1,96),rings=speakers.map(emitter=>{
    const material=new THREE.ShaderMaterial({...speakerWaveShader,uniforms:THREE.UniformsUtils.clone(speakerWaveShader.uniforms),transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.Mesh(geometry,material);mesh.name='Short expanding wave along the loudspeaker profile';mesh.position.copy(emitter.position);mesh.visible=false;group.add(mesh);return {mesh,emitter};
  });
  const anchors=speakers.map(e=>({...e,kind:'speaker'}));
  if(lava?.parent&&parent){parent.updateWorldMatrix(true,false);lava.parent.updateWorldMatrix(true,false);anchors.push({position:parent.worldToLocal(lava.parent.localToWorld(lava.position.clone())),radius:lava.radius,kind:'lava'});}
  for(const extra of extras)if(extra.parent&&parent){extra.parent.updateWorldMatrix(true,false);anchors.push({...extra,position:parent.worldToLocal(extra.parent.localToWorld(extra.position.clone()))});}
  const count=18,p=new Float32Array(count*3),sizes=new Float32Array(count),alphas=new Float32Array(count),seeds=Float32Array.from({length:count},(_,i)=>i*1.618),spins=new Float32Array(count),dotsGeometry=new THREE.BufferGeometry();
  for(const [name,array,n]of [['position',p,3],['inkSize',sizes,1],['inkAlpha',alphas,1],['inkSeed',seeds,1],['inkRotation',spins,1]])dotsGeometry.setAttribute(name,new THREE.BufferAttribute(array,n).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.ShaderMaterial({...musicDotsShader,uniforms:THREE.UniformsUtils.clone(musicDotsShader.uniforms),transparent:true,depthWrite:false,depthTest:true,toneMapped:false}),dots=new THREE.Points(dotsGeometry,material);dots.name='Small continuous music marks close to their sources';dots.frustumCulled=false;group.add(dots);
  let preset=0,enabled=false,power=.46,micro=1.,wave={alpha:0},continuous=0;
  function setStyle(style,id=0){
    preset=id;enabled=!!parent&&speakers.length>0&&!!style;[power,micro]=profiles[id]??profiles[0];
    const colour=new THREE.Color().setRGB(...(style?.accent??[1,.7,.35]),THREE.SRGBColorSpace);
    for(const {mesh}of rings){mesh.material.uniforms.colour.value.copy(colour);mesh.material.uniforms.waveStyle.value=id;mesh.visible=false;}
    material.uniforms.accentColour.value.copy(colour);material.uniforms.inkBorder.value=id===0||[2,5,6,7,10].includes(id)?0:.6;
    material.uniforms.inkShape.value=({0:7,1:1,2:11,3:3,4:4,5:11,6:6,7:9,8:6,9:0,10:10})[id];group.visible=false;
  }
  function update(seconds,response={},screenHeight=1080){
    if(!enabled)return;wave=speakerBeatWave(response);
    for(const {mesh,emitter}of rings){mesh.visible=wave.alpha>.008;mesh.position.copy(emitter.position);mesh.position.z+=.003+wave.travel;mesh.scale.setScalar(emitter.radius*wave.radius);const u=mesh.material.uniforms;u.waveAlpha.value=power*wave.alpha;u.wavePhase.value=wave.progress;}
    const audible=THREE.MathUtils.clamp((response.energy??0)*3,0,1),phase=response.rhythmPhase??0,pulse=response.pulse??0;
    continuous=audible>.01?count:0;
    for(let i=0;i<count;i++){
      const kind=({0:'display',2:'coffee',3:'lava',4:'lava',5:'desk',7:'display',8:'lava',10:'lava'})[preset],special=anchors.findIndex(e=>e.kind===kind);
      const e=anchors[special>=0?special:i%anchors.length],theta=i*2.39996+seconds*([2,5].includes(preset)?.14:.26),r=e.radius*(.91+.06*Math.sin(phase*Math.PI*2+i));
      let x=Math.cos(theta)*r,y=Math.sin(theta)*r,z=.002+.006*pulse;
      if(e.kind==='coffee'||e.kind==='desk'){y=.006+.003*Math.sin(theta+phase*6.283185);z=Math.sin(theta)*r;}
      if(e.kind==='lava'){y=.008+(i%4)*.005+.004*Math.sin(seconds*.8+i);z=Math.sin(theta)*r;}
      p[i*3]=e.position.x+x;p[i*3+1]=e.position.y+y;p[i*3+2]=e.position.z+z;
      sizes[i]=(.0010+.0006*(i%3))*micro*(1+.25*pulse);alphas[i]=audible*(.14+.18*(.5+.5*Math.sin(theta*1.7+phase*6.283185)))*(1+.3*pulse);spins[i]=theta;
    }
    for(const name of ['position','inkSize','inkAlpha','inkRotation'])dotsGeometry.attributes[name].needsUpdate=true;
    material.uniforms.screenHeight.value=screenHeight;dots.visible=continuous>0;group.visible=wave.alpha>.008||continuous>0;
  }
  return {group,rings,dots,setStyle,update,audit:()=>({speakerBeatRings:rings.length,speakerWaveDurationBeats:.78,speakerWaveAlpha:wave.alpha,speakerWaveTravelMetres:.028,continuousMusicMarks:continuous,speakerWaveStyle:preset}),dispose(){parent?.remove(group);geometry.dispose();for(const {mesh}of rings)mesh.material.dispose();dotsGeometry.dispose();material.dispose();}};
}
