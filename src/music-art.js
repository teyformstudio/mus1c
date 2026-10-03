import * as THREE from 'three';
import {inkForms,inkStrokePoint,inkParticleOffset,inkHash as hash,inkEase as smooth} from './music-art-forms.js';

const CAPACITY=160,STROKES=6,SEGMENTS=64;
export const musicDotsShader={
  uniforms:{accentColour:{value:new THREE.Color(0xff498e)},screenHeight:{value:1080},inkShape:{value:0},inkBorder:{value:1}},
  vertexShader:`
    attribute float inkSize,inkAlpha,inkSeed,inkRotation;uniform float screenHeight;
    varying float vAlpha,vSeed,vRotation;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);vAlpha=inkAlpha;vSeed=inkSeed;vRotation=inkRotation;
      gl_PointSize=clamp(inkSize*screenHeight*projectionMatrix[1][1]/max(.04,-view.z),1.,96.);
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:`
    uniform vec3 accentColour;uniform float inkShape,inkBorder;varying float vAlpha,vSeed,vRotation;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;p=mat2(cos(vRotation),-sin(vRotation),sin(vRotation),cos(vRotation))*p;float radius=length(p);
      float angle=dot(p,p)>1.e-10?atan(p.y,p.x):0.;
      float distance;
      if(inkShape<.5){radius+=sin(angle*3.+vSeed*9.)*.055+sin(angle*5.-vSeed*7.)*.025;distance=radius-.95;}
      else if(inkShape<1.5)distance=radius-(.24+.66*pow(abs(cos(angle*2.)),5.));
      else if(inkShape<2.5){float ring=abs(radius-.61)-.07;if(p.x>.08&&p.y>.06)ring=1.;float crossMark=max(min(abs(p.x)-.06,abs(p.y)-.055),radius-.72);distance=min(ring,crossMark);}
      else if(inkShape<3.5)distance=length(vec2(p.x/.53,p.y/.92))-.90;
      else if(inkShape<4.5){vec2 h=p*1.22;float q=dot(h,h)-.70;vec2 gradient=vec2(6.*h.x*q*q-2.*h.x*h.y*h.y*h.y,6.*h.y*q*q-3.*h.x*h.x*h.y*h.y);distance=(q*q*q-h.x*h.x*h.y*h.y*h.y)/max(length(gradient),.15)*.8;}
      else if(inkShape<5.5)distance=max(radius-.84,.65-length(p-vec2(.30,.12)));
      else if(inkShape<6.5)distance=abs(p.x)+abs(p.y)-.86;
      else if(inkShape<7.5)distance=abs(radius-.68)-.08;
      else if(inkShape<8.5)distance=max(abs(p.x)-.78,abs(p.y-p.x*.33)-.14);
      else if(inkShape<9.5)distance=min(abs(radius-.72)-.048,max(min(abs(p.x)-.032,abs(p.y)-.032),radius-.58));
      else if(inkShape<10.5){float digit=mod(floor(vSeed),3.);distance=digit<.5?abs(max(abs(p.x)*1.4,abs(p.y))-.70)-.12:digit<1.5?max(abs(p.x)-.11,abs(p.y)-.72):min(max(abs(p.x)-.69,abs(abs(p.y)-.55)-.1),max(abs(p.x+p.y*.65)-.10,abs(p.y)-.58));}
      else distance=max(abs(p.x)+abs(p.y)*.55-.63,abs(p.y)-.85);
      if(distance>0.||vAlpha<.005)discard;
      float aa=max(fwidth(distance),.018),edge=1.-smoothstep(-aa,0.,distance);
      float border=(inkShape>1.5&&inkShape<2.5||inkShape>4.5&&inkShape<5.5)?.055:.22;
      vec3 ink=vec3(.012,.008,.025),colour=mix(accentColour,ink,smoothstep(-border,-border*.36,distance)*inkBorder);
      if(inkShape>2.5&&inkShape<3.5)colour=mix(colour,ink,(1.-smoothstep(.014,.055,abs(p.x)))*.45*(1.-smoothstep(.6,.85,abs(p.y))));
      float fleck=1.-smoothstep(.07,.15,length(p-vec2(-.25,.25)));
      colour=mix(colour,vec3(.91,.83,.86),fleck*.55);
      gl_FragColor=vec4(colour,vAlpha*edge);
      #include <colorspace_fragment>
    }`
};
export const musicStrokeShader={
  uniforms:{accentColour:{value:new THREE.Color(0xff498e)},inkWidth:{value:.002},inkStart:{value:0},inkEnd:{value:0},inkAlpha:{value:0},inkTaper:{value:1},inkBorder:{value:1}},
  vertexShader:`
    attribute vec3 inkTangent;attribute float inkSide,inkAlong;uniform float inkWidth,inkTaper;
    varying float vSide,vAlong;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      vec3 tangent=mat3(modelViewMatrix)*inkTangent;
      vec2 normal=vec2(-tangent.y,tangent.x);normal/=max(length(normal),.00001);
      float taper=mix(1.,.25+.75*sin(inkAlong*3.141593),inkTaper);
      view.xy+=normal*inkSide*inkWidth*taper;
      vSide=inkSide;vAlong=inkAlong;gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:`
    uniform vec3 accentColour;uniform float inkStart,inkEnd,inkAlpha,inkBorder;
    varying float vSide,vAlong;
    void main(){
      float reveal=smoothstep(inkStart-.035,inkStart+.015,vAlong)*(1.-smoothstep(inkEnd-.035,inkEnd+.015,vAlong));
      float side=abs(vSide),aa=max(fwidth(side),.035);
      float alpha=inkAlpha*reveal*(1.-smoothstep(1.-aa,1.,side));
      if(alpha<.005)discard;
      vec3 colour=mix(accentColour,vec3(.012,.008,.025),smoothstep(.64,.83,side)*inkBorder);
      gl_FragColor=vec4(colour,alpha);
      #include <colorspace_fragment>
    }`
};

// A bounded pool of marks, anchored to real speaker grilles and the lava cap.
// Explicit seconds and seeded marks make exports repeatable without touching audio.
export function createMusicArt({parent,speakers=[],lava,extras=[]}={}){
  const group=new THREE.Group();group.name='Music art from recorder and lava lamp';group.userData.dynamic=true;group.visible=false;parent?.add(group);
  const emitters=speakers.map(e=>({...e,kind:'speaker'}));let lavaIndex=-1;
  if(parent&&lava?.parent){
    parent.updateWorldMatrix(true,false);lava.parent.updateWorldMatrix(true,false);
    const position=lava.position.clone().applyMatrix4(lava.parent.matrixWorld).applyMatrix4(parent.matrixWorld.clone().invert());
    lavaIndex=emitters.length;emitters.push({position,radius:lava.radius,kind:'lava'});
  }
  for(const extra of extras)if(parent&&extra.parent){extra.parent.updateWorldMatrix(true,false);const position=extra.position.clone().applyMatrix4(extra.parent.matrixWorld).applyMatrix4(parent.matrixWorld.clone().invert());emitters.push({...extra,position});}
  const positions=new Float32Array(CAPACITY*3),sizes=new Float32Array(CAPACITY),alphas=new Float32Array(CAPACITY),seeds=new Float32Array(CAPACITY),spins=new Float32Array(CAPACITY);
  const births=new Float64Array(CAPACITY).fill(-Infinity),powers=new Float32Array(CAPACITY),origins=new Float32Array(CAPACITY*3),destinations=new Float32Array(CAPACITY*3),sourceIds=new Int16Array(CAPACITY);
  const geometry=new THREE.BufferGeometry();
  for(const [name,array,size]of [['position',positions,3],['inkSize',sizes,1],['inkAlpha',alphas,1],['inkSeed',seeds,1],['inkRotation',spins,1]])geometry.setAttribute(name,new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage));
  // Emitters span the desk; the tiny bounded point pool is cheaper than a dynamic bounds walk.
  const dotsMaterial=new THREE.ShaderMaterial({...musicDotsShader,uniforms:THREE.UniformsUtils.clone(musicDotsShader.uniforms),transparent:true,depthWrite:false,depthTest:true,toneMapped:false});
  const dots=new THREE.Points(geometry,dotsMaterial);dots.name='Music pigment marks';dots.frustumCulled=false;group.add(dots);
  const strokes=[];
  for(let i=0;i<STROKES;i++){
    const shape=new THREE.BufferGeometry(),p=new Float32Array((SEGMENTS+1)*6),tangent=new Float32Array(p.length),side=[],along=[],indices=[];
    for(let j=0;j<=SEGMENTS;j++){side.push(-1,1);along.push(j/SEGMENTS,j/SEGMENTS);if(j<SEGMENTS){const a=j*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}}
    shape.setAttribute('position',new THREE.BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));shape.setAttribute('inkTangent',new THREE.BufferAttribute(tangent,3).setUsage(THREE.DynamicDrawUsage));
    shape.setAttribute('inkSide',new THREE.Float32BufferAttribute(side,1));shape.setAttribute('inkAlong',new THREE.Float32BufferAttribute(along,1));shape.setIndex(indices);
    const material=new THREE.ShaderMaterial({...musicStrokeShader,uniforms:THREE.UniformsUtils.clone(musicStrokeShader.uniforms),transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.Mesh(shape,material);mesh.name='Musical drawn form';mesh.frustumCulled=false;mesh.visible=false;group.add(mesh);
    strokes.push({mesh,p,tangent,birth:-Infinity,power:0,source:0,origin:new THREE.Vector3()});
  }
  let beatPeriod=null,enabled=false,last=null,serial=0,cursor=0,strokeCursor=0,lastBeatId=0,lastActivationId=0,previousPulse=0,lastBeat=-Infinity,activeDots=0,activeStrokes=0,lavaMarks=0,gain=1,kind='ink-trails',form=inkForms[kind];
  const point=new Float64Array(3),offset=new Float64Array(3),target=new Float64Array(3);
  function reset(){
    births.fill(-Infinity);alphas.fill(0);positions.fill(0);sizes.fill(0);spins.fill(0);seeds.fill(0);geometry.attributes.inkAlpha.needsUpdate=true;
    for(const s of strokes){s.birth=-Infinity;s.mesh.visible=false;s.mesh.scale.setScalar(1);s.mesh.rotation.set(0,0,0);}
    last=null;serial=cursor=strokeCursor=lastBeatId=lastActivationId=previousPulse=activeDots=activeStrokes=lavaMarks=0;lastBeat=-Infinity;group.visible=false;
  }
  function setStyle(style){
    const next=style?.animation??'ink-trails';if(next!==kind)reset();kind=next;form=inkForms[kind]??inkForms['ink-trails'];
    enabled=!!inkForms[next]&&!!style&&!!parent&&emitters.length>0;gain=style?.gain??1;
    if(!enabled){reset();return;}
    const accent=style.accent;
    if(kind==='ink-trails')dotsMaterial.uniforms.accentColour.value.setRGB(1.,.25+accent[1]*.10,.59+accent[2]*.12,THREE.SRGBColorSpace);
    else dotsMaterial.uniforms.accentColour.value.setRGB(...accent,THREE.SRGBColorSpace);
    dotsMaterial.uniforms.inkShape.value=form.shape;
    dotsMaterial.uniforms.inkBorder.value=form.ink??1;
    for(const s of strokes){s.mesh.material.uniforms.accentColour.value.setRGB(...accent,THREE.SRGBColorSpace);s.mesh.material.uniforms.inkTaper.value=form.taper;s.mesh.material.uniforms.inkBorder.value=form.ink??1;}
  }
  function sourceFor(seed,source=form.source){
    const special=emitters.findIndex(e=>e.kind===source);if(special>=0)return special;
    if(lavaIndex>=0&&(source==='lava'||source==='mixed'&&seed%3===0))return lavaIndex;
    return speakers.length?seed%speakers.length:Math.max(0,lavaIndex);
  }
  function spawnDot(seconds,power,forced=-1,destination=null){
    const slot=cursor++%CAPACITY,seed=++serial,source=forced<0?sourceFor(seed):forced,emitter=emitters[source],a=hash(seed+1)*Math.PI*2,r=Math.sqrt(hash(seed+2))*emitter.radius*.87;
    origins[slot*3]=emitter.position.x+Math.cos(a)*r;origins[slot*3+1]=emitter.position.y+(emitter.kind==='lava'?0:Math.sin(a)*r);origins[slot*3+2]=emitter.position.z+(emitter.kind==='lava'?Math.sin(a)*r:0);
    if(destination)destinations.set(destination,slot*3);
    births[slot]=seconds;powers[slot]=power;seeds[slot]=seed;sourceIds[slot]=source;
  }
  function spawnStroke(seconds,power){
    const s=strokes[strokeCursor++%STROKES],seed=++serial,source=sourceFor(strokeCursor,kind==='ripple-hearts'?'speakers':form.source),emitter=emitters[source];
    s.birth=seconds;s.power=power;s.source=source;s.origin.copy(emitter.position);s.mesh.position.copy(s.origin);s.mesh.scale.setScalar(1);s.mesh.rotation.set(0,0,0);
    for(let j=0;j<=SEGMENTS;j++){
      inkStrokePoint(kind,seed,power,j/SEGMENTS,point);
      for(let k=0;k<2;k++)s.p.set(point,(j*2+k)*3);
    }
    for(let j=0;j<=SEGMENTS;j++){const a=Math.max(0,j-1)*6,b=Math.min(SEGMENTS,j+1)*6;for(let k=0;k<2;k++)for(let axis=0;axis<3;axis++)s.tangent[(j*2+k)*3+axis]=s.p[b+axis]-s.p[a+axis];}
    s.mesh.geometry.attributes.position.needsUpdate=s.mesh.geometry.attributes.inkTangent.needsUpdate=true;
    s.mesh.material.uniforms.inkWidth.value=(.0018+power*.0015)*form.width;
    if(kind==='chrome-constellation')for(let n=0;n<5;n++){
      inkStrokePoint(kind,seed,power,n/5,point);for(let axis=0;axis<3;axis++)target[axis]=point[axis]+s.origin.getComponent(axis);
      spawnDot(seconds,power,source,target);
    }
  }
  function update(seconds,{energy=0,pulse=0,beatId=0,beatAge=0,strength=0,activationId=0,activationAge=Infinity,kickStrength=0,beatPeriod:period}={},screenHeight=1080){
    if(!enabled)return;
    if(last!==null&&(seconds<last||seconds-last>.5))reset();
    last=seconds;beatPeriod=period??null;
    const beat=THREE.MathUtils.clamp(pulse*gain,0,1);
    const kickoff=activationId!==lastActivationId&&activationAge<.12;
    const fresh=kickoff||(beatId?beatId!==lastBeatId&&beatAge<Math.min(.25,(beatPeriod??.5)*.65):beat>.55&&beat>previousPulse+.06);
    if(fresh&&Math.max(strength,beat,kickoff?kickStrength:0)>.015&&seconds-lastBeat>.07){
      const birth=seconds-Math.max(0,kickoff?activationAge:beatAge),power=Math.max(.03,strength,beat,kickoff?kickStrength:0);lastBeat=seconds;lastBeatId=beatId;lastActivationId=activationId;
      for(let i=0;i<Math.max(1,Math.round((2+power*30)*form.burst));i++)spawnDot(birth,power);
      const strokeCount=form.strokes??(power<.3?1:['sonic-rays','ink-bloom'].includes(kind)?3:['ribbon-orbit','chrome-constellation','sun-prisms','holo-scan'].includes(kind)?1:2);
      for(let i=0;i<strokeCount;i++)spawnStroke(birth,power);
    }
    previousPulse=beat;activeDots=activeStrokes=lavaMarks=0;
    for(let i=0;i<CAPACITY;i++){
      const age=seconds-births[i],seed=seeds[i],life=beatPeriod?beatPeriod*(.70+hash(seed+4)*.15):(.95+hash(seed+4)*.85)*form.life;if(age<0||age>=life){alphas[i]=0;continue;}
      const power=powers[i];inkParticleOffset(kind,seed,age,power,offset);
      for(let axis=0;axis<3;axis++){
        const origin=origins[i*3+axis],travel=kind==='chrome-constellation'?(destinations[i*3+axis]-origin)*smooth(age/.48):0;
        positions[i*3+axis]=origin+travel+offset[axis];
      }
      sizes[i]=(.0038+.0047*hash(seed+7))*(.55+.45*power)*(1.-age/life*.32)*form.size;
      spins[i]=['ink-trails','code-orbit'].includes(kind)?0:hash(seed)*Math.PI*2+age*(kind==='ripple-hearts'?.25:.75)*(hash(seed+3)<.5?-1:1);
      alphas[i]=smooth(age/.065)*(1.-smooth((age/life-.55)/.45))*(.06+.85*power);activeDots++;if(sourceIds[i]===lavaIndex)lavaMarks++;
    }
    for(const s of strokes){
      const age=seconds-s.birth,life=beatPeriod?beatPeriod*.84:(1.5+s.power*.45)*form.life;s.mesh.visible=age>=0&&age<life;if(!s.mesh.visible)continue;
      const u=s.mesh.material.uniforms;
      u.inkStart.value=THREE.MathUtils.clamp((age-life*.40)/(life*.54),0,1);u.inkEnd.value=THREE.MathUtils.clamp(age/(life*.30),0,1);u.inkAlpha.value=(.06+s.power*.86)*(1.-smooth((age/life-.68)/.32));
      if(kind==='ripple-hearts'||kind==='speaker-rings'){s.mesh.scale.setScalar(1.+age*(kind==='speaker-rings'?1.6:.95));s.mesh.position.copy(s.origin);s.mesh.position.z+=age*.060;}
      else if(kind==='ink-bloom'){s.mesh.scale.setScalar(.42+.88*smooth(age/.7));s.mesh.position.copy(s.origin);s.mesh.position.y+=age*.025;s.mesh.rotation.z=age*.12;}
      else if(kind==='orbital-glyphs'||kind==='ribbon-orbit'){s.mesh.position.copy(s.origin);s.mesh.position.y+=age*.028;s.mesh.rotation.y=age*(kind==='ribbon-orbit'?.23:.60);}
      else if(kind==='chrome-constellation'){s.mesh.position.copy(s.origin);s.mesh.position.y+=age*.034;}
      activeStrokes++;if(s.source===lavaIndex)lavaMarks++;
    }
    for(const name of ['position','inkSize','inkAlpha','inkSeed','inkRotation'])geometry.attributes[name].needsUpdate=true;
    dotsMaterial.uniforms.screenHeight.value=screenHeight;group.visible=activeDots+activeStrokes>0;
  }
  return {group,dots,strokes,setStyle,update,reset,emitters,audit:()=>({speakerInk:enabled,musicArtStyle:enabled?kind:null,musicInkDots:activeDots,musicInkStrokes:activeStrokes,musicInkLavaMarks:lavaMarks,musicInkCapacity:CAPACITY,musicInkEmitterCount:emitters.length,musicInkOcclusion:true}),dispose(){parent?.remove(group);geometry.dispose();dotsMaterial.dispose();for(const s of strokes){s.mesh.geometry.dispose();s.mesh.material.dispose();}}};
}
