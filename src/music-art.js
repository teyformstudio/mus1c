import * as THREE from 'three';

const CAPACITY=160,STROKES=6,SEGMENTS=36;
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const smooth=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
export const musicDotsShader={
  uniforms:{accentColour:{value:new THREE.Color(0xff498e)},screenHeight:{value:1080}},
  vertexShader:`
    attribute float inkSize,inkAlpha,inkSeed;uniform float screenHeight;
    varying float vAlpha,vSeed;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);vAlpha=inkAlpha;vSeed=inkSeed;
      gl_PointSize=clamp(inkSize*screenHeight*projectionMatrix[1][1]/max(.04,-view.z),1.,96.);
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:`
    uniform vec3 accentColour;varying float vAlpha,vSeed;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;float radius=length(p);
      float angle=dot(p,p)>1.e-10?atan(p.y,p.x):0.;
      radius+=sin(angle*3.+vSeed*9.)*.055+sin(angle*5.-vSeed*7.)*.025;
      if(radius>.95||vAlpha<.005)discard;
      float aa=max(fwidth(radius),.045),edge=1.-smoothstep(.95-aa,.95,radius);
      vec3 ink=vec3(.012,.008,.025),colour=mix(accentColour,ink,smoothstep(.73,.87,radius));
      float fleck=1.-smoothstep(.07,.15,length(p-vec2(-.25,.25)));
      colour=mix(colour,vec3(.91,.83,.86),fleck*.55);
      gl_FragColor=vec4(colour,vAlpha*edge);
      #include <colorspace_fragment>
    }`
};
export const musicStrokeShader={
  uniforms:{accentColour:{value:new THREE.Color(0xff498e)},inkWidth:{value:.002},inkStart:{value:0},inkEnd:{value:0},inkAlpha:{value:0}},
  vertexShader:`
    attribute vec3 inkTangent;attribute float inkSide,inkAlong;uniform float inkWidth;
    varying float vSide,vAlong;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      vec3 tangent=mat3(modelViewMatrix)*inkTangent;
      vec2 normal=vec2(-tangent.y,tangent.x);normal/=max(length(normal),.00001);
      float taper=.25+.75*sin(inkAlong*3.141593);
      view.xy+=normal*inkSide*inkWidth*taper;
      vSide=inkSide;vAlong=inkAlong;gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:`
    uniform vec3 accentColour;uniform float inkStart,inkEnd,inkAlpha;
    varying float vSide,vAlong;
    void main(){
      float reveal=smoothstep(inkStart-.035,inkStart+.015,vAlong)*(1.-smoothstep(inkEnd-.035,inkEnd+.015,vAlong));
      float side=abs(vSide),aa=max(fwidth(side),.035);
      float alpha=inkAlpha*reveal*(1.-smoothstep(1.-aa,1.,side));
      if(alpha<.005)discard;
      vec3 colour=mix(accentColour,vec3(.012,.008,.025),smoothstep(.64,.83,side));
      gl_FragColor=vec4(colour,alpha);
      #include <colorspace_fragment>
    }`
};

// A bounded pool of ink marks, anchored to the actual grilles in recorder space.
// Explicit seconds and seeded marks make exports repeatable without touching audio.
export function createMusicArt({parent,speakers=[]}={}){
  const group=new THREE.Group();group.name='Music ink from speaker grilles';group.userData.dynamic=true;group.visible=false;parent?.add(group);
  const positions=new Float32Array(CAPACITY*3),sizes=new Float32Array(CAPACITY),alphas=new Float32Array(CAPACITY),seeds=new Float32Array(CAPACITY);
  const births=new Float64Array(CAPACITY).fill(-Infinity),powers=new Float32Array(CAPACITY),origins=new Float32Array(CAPACITY*3);
  const geometry=new THREE.BufferGeometry();
  for(const [name,array,size]of [['position',positions,3],['inkSize',sizes,1],['inkAlpha',alphas,1],['inkSeed',seeds,1]])geometry.setAttribute(name,new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage));
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.20,.16),.60);
  const dotsMaterial=new THREE.ShaderMaterial({...musicDotsShader,uniforms:THREE.UniformsUtils.clone(musicDotsShader.uniforms),transparent:true,depthWrite:false,depthTest:true,toneMapped:false});
  const dots=new THREE.Points(geometry,dotsMaterial);dots.name='Speaker ink dots';group.add(dots);
  const strokes=[];
  for(let i=0;i<STROKES;i++){
    const shape=new THREE.BufferGeometry(),p=new Float32Array((SEGMENTS+1)*6),tangent=new Float32Array(p.length),side=[],along=[],indices=[];
    for(let j=0;j<=SEGMENTS;j++){side.push(-1,1);along.push(j/SEGMENTS,j/SEGMENTS);if(j<SEGMENTS){const a=j*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}}
    shape.setAttribute('position',new THREE.BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));shape.setAttribute('inkTangent',new THREE.BufferAttribute(tangent,3).setUsage(THREE.DynamicDrawUsage));
    shape.setAttribute('inkSide',new THREE.Float32BufferAttribute(side,1));shape.setAttribute('inkAlong',new THREE.Float32BufferAttribute(along,1));shape.setIndex(indices);
    const material=new THREE.ShaderMaterial({...musicStrokeShader,uniforms:THREE.UniformsUtils.clone(musicStrokeShader.uniforms),transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.Mesh(shape,material);mesh.name='Drawn speaker arc';mesh.frustumCulled=false;mesh.visible=false;group.add(mesh);strokes.push({mesh,p,tangent,birth:-Infinity,power:0});
  }
  let enabled=false,last=null,serial=0,cursor=0,strokeCursor=0,credit=0,previousPulse=0,lastBeat=-Infinity,activeDots=0,activeStrokes=0,gain=1;
  function reset(){births.fill(-Infinity);alphas.fill(0);geometry.attributes.inkAlpha.needsUpdate=true;for(const s of strokes){s.birth=-Infinity;s.mesh.visible=false;}last=null;serial=cursor=strokeCursor=credit=previousPulse=activeDots=activeStrokes=0;lastBeat=-Infinity;group.visible=false;}
  function setStyle(style){
    enabled=!!style&&!!parent&&speakers.length>0;gain=style?.gain??1;
    if(!enabled){reset();return;}
    // Pink is the signature pigment; the drawn strokes use each palette's accent.
    const accent=style.accent;dotsMaterial.uniforms.accentColour.value.setRGB(1.,.25+accent[1]*.10,.59+accent[2]*.12,THREE.SRGBColorSpace);
    for(const s of strokes)s.mesh.material.uniforms.accentColour.value.setRGB(...accent,THREE.SRGBColorSpace);
  }
  function spawnDot(seconds,power){
    const slot=cursor++%CAPACITY,seed=++serial,emitter=speakers[seed%speakers.length],a=hash(seed+1)*Math.PI*2,r=Math.sqrt(hash(seed+2))*emitter.radius*.87;
    origins[slot*3]=emitter.position.x+Math.cos(a)*r;origins[slot*3+1]=emitter.position.y+Math.sin(a)*r;origins[slot*3+2]=emitter.position.z;
    births[slot]=seconds;powers[slot]=power;seeds[slot]=seed;
  }
  function spawnStroke(seconds,power){
    const s=strokes[strokeCursor++%STROKES],seed=++serial,emitter=speakers[strokeCursor%speakers.length],hand=emitter.position.x<0?-1:1;s.birth=seconds;s.power=power;
    const bend=(hash(seed)+.35)*hand,phase=hash(seed+1)*Math.PI*2;
    for(let j=0;j<=SEGMENTS;j++){
      const u=j/SEGMENTS,spiral=u*Math.PI*(2.4+hash(seed+3)*1.7),radius=(.016+.045*power)*Math.sin(u*Math.PI);
      const x=emitter.position.x+bend*u*.19+Math.sin(spiral+phase)*radius,y=emitter.position.y+.035+u*(.11+.13*power)+Math.cos(spiral+phase)*radius,z=emitter.position.z+.013+u*(.13+.11*power)+Math.sin(u*Math.PI*2+phase)*.012;
      for(let k=0;k<2;k++){const at=(j*2+k)*3;s.p[at]=x;s.p[at+1]=y;s.p[at+2]=z;}
    }
    for(let j=0;j<=SEGMENTS;j++){const a=Math.max(0,j-1)*6,b=Math.min(SEGMENTS,j+1)*6;for(let k=0;k<2;k++)for(let axis=0;axis<3;axis++)s.tangent[(j*2+k)*3+axis]=s.p[b+axis]-s.p[a+axis];}
    s.mesh.geometry.attributes.position.needsUpdate=s.mesh.geometry.attributes.inkTangent.needsUpdate=true;s.mesh.material.uniforms.inkWidth.value=.0018+power*.0015;
  }
  function update(seconds,{energy=0,pulse=0}={},screenHeight=1080){
    if(!enabled)return;
    if(last!==null&&(seconds<last||seconds-last>.5))reset();
    const dt=last===null?0:Math.max(0,seconds-last);last=seconds;
    const level=THREE.MathUtils.clamp(energy*gain,0,1),beat=THREE.MathUtils.clamp(pulse*gain,0,1);
    if(level>.025){
      const rate=(6+level*46)*level;credit+=dt*rate;const count=Math.min(12,Math.floor(credit));credit-=count;
      for(let i=0;i<count;i++)spawnDot(seconds-(i/count)*dt,level);
      if(beat>.12&&beat>previousPulse+.018&&seconds-lastBeat>.24){lastBeat=seconds;for(let i=0;i<Math.round(8+beat*18);i++)spawnDot(seconds,Math.max(level,beat));spawnStroke(seconds,Math.max(level,beat));spawnStroke(seconds,Math.max(level,beat));}
      else if(level>.18&&seconds-lastBeat>1.15){lastBeat=seconds;spawnStroke(seconds,level);}
    }
    previousPulse=beat;activeDots=activeStrokes=0;
    for(let i=0;i<CAPACITY;i++){
      const age=seconds-births[i],seed=seeds[i],life=.95+hash(seed+4)*.85;if(age<0||age>=life){alphas[i]=0;continue;}
      const power=powers[i],a=hash(seed+5)*Math.PI*2,sway=Math.sin(age*2.8+seed)*age;
      positions[i*3]=origins[i*3]+Math.cos(a)*age*(.026+.050*power)+sway*.013;positions[i*3+1]=origins[i*3+1]+age*(.052+.072*power)+age*age*.019;positions[i*3+2]=origins[i*3+2]+age*(.065+.11*hash(seed+6))+.011*sway;
      sizes[i]=(.0038+.0047*hash(seed+7))*(.55+.45*power)*(1.-age/life*.32);alphas[i]=smooth(age/.065)*(1.-smooth((age/life-.55)/.45))*.91;activeDots++;
    }
    for(const s of strokes){const age=seconds-s.birth,life=1.5+s.power*.45;s.mesh.visible=age>=0&&age<life;if(!s.mesh.visible)continue;const u=s.mesh.material.uniforms;u.inkStart.value=THREE.MathUtils.clamp((age-.75)/.85,0,1);u.inkEnd.value=THREE.MathUtils.clamp(age/.55,0,1);u.inkAlpha.value=(.52+s.power*.40)*(1.-smooth((age/life-.68)/.32));activeStrokes++;}
    for(const name of ['position','inkSize','inkAlpha','inkSeed'])geometry.attributes[name].needsUpdate=true;dotsMaterial.uniforms.screenHeight.value=screenHeight;group.visible=activeDots+activeStrokes>0;
  }
  return {group,dots,strokes,setStyle,update,reset,audit:()=>({speakerInk:enabled,musicInkDots:activeDots,musicInkStrokes:activeStrokes,musicInkCapacity:CAPACITY,musicInkEmitterCount:speakers.length,musicInkOcclusion:true}),dispose(){parent?.remove(group);geometry.dispose();dotsMaterial.dispose();for(const s of strokes){s.mesh.geometry.dispose();s.mesh.material.dispose();}}};
}
