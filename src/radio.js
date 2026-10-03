import * as THREE from 'three';
import {signedGaussianGLSL} from './shader-math.js';
import {perforatedGrille} from './geometry.js';
import {buildCassette} from './cassette.js';
import {buildRecorderCabinet} from './radio-cabinet.js';

export function buildRadio(api){
  const {hero,config,mat,V,mesh,box,tube,torus,cylinder,label,screw,group,at,contact,interactive,solids}=api;
  const RH=config.radioHeight,D=config.radioDepth,W=config.radioWidth,reels=[],doors=[],meters=[],knobs=[],indicators=[];
  hero.rotation.y=config.heroYaw;hero.updateMatrixWorld(true);
  const state={playing:true,mode:'play',paused:false,audioPlaying:true,audioDeck:1,deck:1,lids:[false,false],time:0,volume:.55,balance:0,tape:.36,frequency:96};
  const deckTransports=[{mode:'stop',paused:false,tape:.36},{mode:'play',paused:false,tape:.36}],keyPresses=new Map();
  state.transports=deckTransports;
  const transportRows=[['play','rewind','forward','stop-eject','pause'],['record','play','rewind','forward','stop-eject','pause']];
  const deckLightIntensity=54;
  function statusIndicator(p,r,color,name,active,parent=hero,axis='z'){
    cylinder(p.clone().add(axis==='y'?V(0,-.0007,0):V(0,0,-.0007)),r*1.5,.0014,mat.rubber,'Recessed indicator mounting collar',parent,axis);
    const lens=mesh(new THREE.SphereGeometry(r,16,10),p,new THREE.MeshStandardMaterial({color:new THREE.Color(color).multiplyScalar(.65),emissive:color,emissiveIntensity:.035,roughness:.18,metalness:.05}),name,parent,false);
    lens.scale[axis==='y'?'y':'z']=.6;lens.userData.dynamic=true;indicators.push({mesh:lens,active});return lens;
  }
  const keyDepth=.004,glyphs={record:'●',play:'▶',rewind:'◀◀',forward:'▶▶','stop-eject':'■ / ⏏',pause:'Ⅱ'};
  const keyMaterial=new THREE.MeshStandardMaterial({color:0xa9aba5,metalness:.48,roughness:.35});
  const cabinet=buildRecorderCabinet(api);
  for(const x of [-.201,.201]){box(V(x,.004,-.050),[.041,.008,.037],mat.rubber,'Rubber supporting foot');const q=hero.localToWorld(V(x,0,-.050));contact(q,.037,.03,.26);}
  const grilleGeo=perforatedGrille(.069),speakerY=.078,speakers=[];
  for(const x of [-.207,.207]){
    speakers.push({position:V(x,speakerY,.020),radius:.060});
    cylinder(V(x,speakerY,.005),.075,.005,mat.rubber,'Speaker recess',hero,'z');
    torus(V(x,speakerY,.010),.0737,.0025,mat.chrome,'Chromed speaker surround');
    torus(V(x,speakerY,.011),.0697,.0012,mat.metal,'Speaker retaining ring');
    const cone=mesh(new THREE.SphereGeometry(.066,36,20),V(x,speakerY,.003),mat.rubber,'Loudspeaker cone behind grille');cone.scale.z=.09;cone.userData.dynamic=true;
    const dust=mesh(new THREE.SphereGeometry(.013,24,16),V(x,speakerY,.008),mat.black,'Central dust cap');dust.scale.z=.25;dust.userData.dynamic=true;
    mesh(grilleGeo,V(x,speakerY,.008),mat.grille,'Convex metal grille with actual holes');
    for(const a of [Math.PI*.25,Math.PI*.75,Math.PI*1.25,Math.PI*1.75])screw(V(x+Math.cos(a)*.077,speakerY+Math.sin(a)*.077,.007));
    box(V(x,RH-.019,.003),[.045,.022,.004],mat.chrome,'Tweeter metal frame');
    box(V(x,RH-.019,.006),[.041,.019,.002],mat.rubber,'Tweeter cavity');
    for(let j=0;j<3;j++)box(V(x,RH-.025+j*.006,.007),[.037,.0014,.001],mat.metal,'Tweeter grille bar',hero,.0002);
  }
  label('SHARP',V(-.269,RH-.027,.004),.031,.008,{color:'#9d9ba7',lit:true});
  label('QT88',V(.263,RH-.026,.004),.034,.014,{color:'#9d9290',lit:true,font:'400 74px Arial'});
  label('STEREO',V(.263,RH-.036,.004),.035,.003,{color:'#999493'});
  const dy=RH-.020;
  box(V(0,dy,.002),[.254,.032,.004],mat.rubber,'Radio dial recess');
  const dialMaterial=new THREE.MeshStandardMaterial({color:0x080504,emissive:0xff8109,emissiveIntensity:.16,roughness:.7});
  dialMaterial.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDialPoint;').replace('#include <begin_vertex>','#include <begin_vertex>\nvDialPoint=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vDialPoint;\n${signedGaussianGLSL}`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=.20+.65*signedGaussian((vDialPoint.x+.060)/.035)+.95*signedGaussian((vDialPoint.x-.060)/.055);\n totalEmissiveRadiance+=vec3(.32,.008,.003)*signedGaussian((vDialPoint.x+.089)/.023);');};
  dialMaterial.customProgramCacheKey=()=> 'lit-analog-tuner-red-v4';
  box(V(0,dy,.0043),[.244,.026,.001],dialMaterial,'Warm graduated tuner backlight');
  label('FM   88   92   96   100   104   108  MHz',V(.025,dy+.005,.0054),.190,.0105,{color:'#ffc749',lit:true,font:'700 66px Arial'});
  label('AM  530   600   800   1000   1400   1600 kHz',V(.024,dy-.007,.0054),.193,.0045,{color:'#dba558',lit:true});
  for(let i=0;i<51;i++)box(V(-.068+i*.0036,dy-.001,.0054),[.00025,i%5===0?.003:.0015,.0003],mat.amber,'Frequency division',hero,0);
  for(const [i,band]of ['FM','AM','TAPE'].entries()){label(band,V(-.106,dy+.007-i*.007,.0055),.018,.0032,{color:'#e18147',lit:true});box(V(-.088,dy+.007-i*.007,.0055),[.006,.001,.0004],i===0?new THREE.MeshBasicMaterial({color:0xff8a14,toneMapped:false}):mat.rubber,'Radio band indicator',hero,.0001);}
  const needle=box(V(0,dy,.006),[.0007,.018,.0005],mat.warm,'Moving tuning needle',hero,.0001);needle.userData.dynamic=true;
  box(V(-.090,dy-.002,.0055),[.019,.0012,.0005],new THREE.MeshBasicMaterial({color:0xff3921,toneMapped:false}),'Red tuner backlight diffuser',hero,.0001);
  box(V(0,dy,.007),[.247,.028,.001],mat.glass,'Tuner protective glass',hero,.0003);
  box(V(0,.1335,.002),[.227,.0105,.003],mat.black,'Graphic equalizer panel');
  for(let i=0;i<8;i++){const x=-.095+i*.027;box(V(x,.133,.004),[.001,.009,.001],mat.rubber,'Equalizer track',hero,0);box(V(x,.133+Math.sin(i*1.5)*.002,.005),[.008,.0025,.003],mat.metal,'Low profile equalizer fader',hero,.0003);label(['60','150','400','1k','2.4k','6k','10k','16k'][i],V(x,.138,.0045),.017,.002,{color:'#aaa298'});}
  for(let d=0;d<2;d++){
    const cx=d===0?-.055:.055,deck=group('Cassette deck '+(d===0?'A':'B'),hero);
    box(V(cx,.085,-.031),[.102,.078,.002],mat.metal,'Recessed cassette bay back plate',deck,.0004);
    const deckGlow=new THREE.MeshStandardMaterial({color:0xf3ac64,emissive:0xff9b36,emissiveIntensity:.58,roughness:.55,side:THREE.DoubleSide});
    const upperDiffuser=box(V(cx,.122,.008),[.084,.0014,.002],deckGlow,'Recessed amber deck lamp diffuser',deck,.0003);upperDiffuser.castShadow=false;
    const lowerDiffuser=box(V(cx,.049,-.006),[.085,.0010,.001],deckGlow,'Soft lower deck light diffuser',deck,.0002);lowerDiffuser.castShadow=false;
    for(const x of [-.051,.051])box(V(cx+x,.085,-.015),[.001,.078,.030],mat.rubber,'Cassette bay inner side wall',deck,.0002);
    for(const y of [.046,.125])box(V(cx,y,-.015),[.102,.001,.030],mat.rubber,'Cassette bay inner top and floor',deck,.0002);
    for(const x of [-.023,.023]){cylinder(V(cx+x,.085,-.024),.0048,.010,mat.black,'Stationary reel drive socket',deck,'z');cylinder(V(cx+x,.085,-.017),.0021,.008,mat.chrome,'Reel drive spindle',deck,'z');}
    for(const x of [-.044,.044]){cylinder(V(cx+x,.054,-.020),.0034,.005,mat.rubber,'Pressure roller',deck,'z');cylinder(V(cx+x*.82,.054,-.018),.0013,.005,mat.chrome,'Steel capstan',deck,'z');}
    const pivot=group('Cassette door lower hinge',deck,V(cx,.044,.003));pivot.userData.dynamic=true;doors.push(pivot);
    tube(V(-.051,.002,.002),V(.051,.002,.002),.0015,mat.metal,'Cassette door hinge pin',pivot);
    for(const x of [-.052,.052])box(V(x,.042,.003),[.006,.084,.010],mat.black,'Cassette door side frame',pivot,.0008);
    for(const y of [.004,.081])box(V(0,y,.003),[.11,.007,.010],mat.black,'Cassette door horizontal frame',pivot,.0008);
    for(const x of [-.047,.047])box(V(x,.014,-.0065),[.005,.015,.008],mat.metal,'Cradle holding cassette behind the door',pivot,.0005);
    buildCassette(api,pivot,V(0,.041,-.00365),{deck:d,reels,variant:d});
    // A closed acrylic plate: its rear, bevel and exposed edge also exist when
    // viewed from the side or with the cassette door open. Keep its local
    // coordinates and transparent sorting independent of the door frame.
    const glazing=box(V(0,.042,.00825),[.101,.072,.0015],mat.deckGlass,'Clear door glass 5 mm in front of cassette',pivot,.0002);
    glazing.userData.keepSeparate=true;
    label(d===0?'A · PLAYBACK':'B · RECORD / PLAY',V(0,.081,.009),.094,.0032,{color:'#b4a99d'},pivot);
    label('SOFT TOUCH',V(0,.004,.009),.077,.0025,{color:'#9a8e85'},pivot);
    statusIndicator(V(.050,.081,.009),.00135,0xffb35d,'Deck status light',()=>deckTransports[d].mode!=='stop'&&!deckTransports[d].paused,pivot);
    const backlight=new THREE.RectAreaLight(0xffb85b,deckLightIntensity,.084,.004);backlight.name='Broad amber cassette bay light';backlight.position.set(cx,.122,.008);backlight.lookAt(V(cx,.080,-.003));hero.add(backlight);
    const rearLight=new THREE.RectAreaLight(0xffb85b,8,.084,.004);rearLight.name='Rear diffuse cassette bay emitter';rearLight.position.set(cx,.120,-.020);rearLight.lookAt(V(cx,.080,-.013));hero.add(rearLight);
    const actions=transportRows[d],weights=actions.map(a=>a==='stop-eject'?1.5:a==='play'?1.3:a==='pause'?.8:1),unit=.106/weights.reduce((a,b)=>a+b,0);
    box(V(cx,.027,-.002),[.108,.012,.006],mat.rubber,'Deep black transport key recess',deck,.0005);
    let edge=cx-.053;
    for(let i=0;i<actions.length;i++){
      const action=actions[i],width=weights[i]*unit,key=box(V(edge+width/2,.027,.002),[width-.001,.009,.009],keyMaterial,action+' transport key',deck,.0006);edge+=width;
      key.userData.action=action;key.userData.deck=d;key.userData.restZ=key.position.z;key.userData.dynamic=true;interactive.push(key);
      label(glyphs[action],V(0,0,.0046),Math.min(width-.003,.014),.0034,{color:action==='record'?'#b73425':'#34332f'},key);
    }
  }
  label('Double Cassette',V(.055,.014,.003),.104,.006,{color:'#bab0a3',font:'italic 400 70px Arial'});
  label('STEREO RADIO / AUTO STOP',V(-.055,.014,.003),.104,.003,{color:'#918780'});
  for(let side=0;side<2;side++)for(let j=0;j<8;j++){const m=box(V(-.116+side*.232,.064+j*.006,.005),[.0025,.0035,.001],mat.amber.clone(),'Active level meter',hero,.0002);m.castShadow=false;m.userData.dynamic=true;meters.push({mesh:m,level:j,side});}
  const handle=group('Carrying handle',hero);
  for(const x of [-.10,.10]){box(V(x,RH+.019,-.037),[.007,.038,.012],mat.metal,'Handle hinged support',handle,.0008);cylinder(V(x,RH+.003,-.036),.006,.009,mat.metal,'Handle pivot',handle,'z');}
  box(V(0,RH+.037,-.037),[.207,.010,.014],mat.black,'Carrying grip',handle,.0014);
  for(let i=0;i<12;i++)box(V(-.093+i*.017,RH+.042,-.037),[.001,.001,.012],mat.rubber,'Grip rib',handle,.0002);
  const a=hero.worldToLocal(at(1049,439,'z',-.070)),b=hero.worldToLocal(at(840,249,'z',-.23));a.y=RH+.005;
  cylinder(a.clone().add(V(0,-.003,0)),.005,.007,mat.metal,'Aerial socket');
  for(let i=0;i<5;i++){const start=a.clone().lerp(b,i/5),end=a.clone().lerp(b,(i+1)/5);tube(start,end,.0020-i*.00023,mat.chrome,'Telescoping aerial segment');mesh(new THREE.SphereGeometry(.0022-i*.0002,12,8),start,mat.metal,'Aerial sliding joint');}
  mesh(new THREE.SphereGeometry(.0024,16,10),b,mat.chrome,'Aerial tip');
  for(const [x,name]of [[-.193,'Volume'],[-.161,'Balance'],[.170,'Tuning']]){const m=cylinder(V(x,RH+.003,-.052),.0065,.006,mat.black,name+' control');m.userData.action=name.toLowerCase();m.userData.dynamic=true;interactive.push(m);knobs.push(m);box(V(0,.0032,-.003),[.0005,.0003,.004],mat.chrome,'Control index mark',m,.0001);for(let i=0;i<12;i++){const t=i/12*Math.PI*2;tube(V(Math.cos(t)*.0065,-.002,Math.sin(t)*.0065),V(Math.cos(t)*.0065,.002,Math.sin(t)*.0065),.0003,mat.metal,'Knurled control ridge',m);}}
  for(const [x,name]of [[-.125,'Tape / radio'],[.125,'Band FM / AM']]){box(V(x,RH+.002,-.052),[.024,.004,.011],mat.rubber,name+' recess');box(V(x,RH+.005,-.052),[.009,.005,.009],mat.metal,name+' selector');}
  for(const [x,color,name,active]of [
    [-.022,0x68c65d,'Top power indicator',()=>true],
    [.022,0xffa23c,'Top tape transport indicator',()=>deckTransports.some(d=>d.mode!=='stop'&&!d.paused)],
    [-.063,0x56b9d8,'Stereo signal indicator',()=>deckTransports.some(d=>d.mode==='play'&&!d.paused)],
    [.063,0xff392b,'Recording indicator',()=>deckTransports[1].mode==='record'&&!deckTransports[1].paused]
  ])statusIndicator(V(x,RH+.0014,-.024),.0018,color,name,active,hero,'y');
  label('STEREO',V(-.063,RH+.0006,-.032),.025,.003,{color:'#9e9d98'},hero,'y');
  label('REC',V(.063,RH+.0006,-.032),.013,.003,{color:'#b4a399'},hero,'y');
  const dialLight=new THREE.RectAreaLight(0xffa51c,1.1,.239,.019);dialLight.name='Amber tuner light';dialLight.position.set(0,dy,.011);dialLight.rotation.y=Math.PI;hero.add(dialLight);
  const redDialLight=new THREE.RectAreaLight(0xff3018,2.5,.027,.009);redDialLight.name='Red tuner light';redDialLight.position.set(-.086,dy,.011);redDialLight.rotation.y=Math.PI;hero.add(redDialLight);
  solids.push({name:'recorder',center:hero.localToWorld(V(0,RH/2,-D/2)),half:V(W/2,RH/2,D/2),yaw:config.heroYaw});
  let lastTime=0;
  const doorVelocities=[0,0],doorResponse=6.5;
  function transport(action,deck=state.deck){
    state.deck=deck;
    const mechanism=deckTransports[deck];keyPresses.set(deck+':'+action,state.time+.18);
    if(action==='play'||action==='forward'||action==='rewind'||(action==='record'&&deck===1)){state.lids[deck]=false;mechanism.mode=action;mechanism.paused=false;}
    else if(action==='pause')mechanism.paused=!mechanism.paused;
    else if(action==='stop'){mechanism.mode='stop';mechanism.paused=false;}
    else if(action==='eject'||action==='stop-eject'){
      const stopped=mechanism.mode==='stop';mechanism.mode='stop';mechanism.paused=false;
      if(action==='eject'||stopped)state.lids[deck]=!state.lids[deck];
    }
    else if(action==='volume')state.volume=state.volume>.85?.2:Math.min(1,state.volume+.15);
    else if(action==='balance')state.balance=state.balance>.4?-.6:state.balance+.6;
    else if(action==='tuning'){state.frequency+=.4;if(state.frequency>108)state.frequency=88;}
    state.mode=mechanism.mode;state.paused=mechanism.paused;state.playing=mechanism.mode!=='stop'&&!mechanism.paused;state.tape=mechanism.tape;
    const audibleDeck=deckTransports.findIndex(d=>d.mode==='play'&&!d.paused);state.audioPlaying=audibleDeck!==-1;state.audioDeck=audibleDeck===-1?deck:audibleDeck;
    return {...state};
  }
  function update(time){
    let shadowsChanged=false;
    const dt=Math.min(.1,Math.max(0,time-lastTime));lastTime=time;state.time=time;
    for(let d=0;d<2;d++){
      const mechanism=deckTransports[d];if(mechanism.mode==='stop'||mechanism.paused)continue;
      const direction=mechanism.mode==='rewind'?-1:1,speed=['play','record'].includes(mechanism.mode)?1:6;
      mechanism.tape=THREE.MathUtils.clamp(mechanism.tape+dt*direction*speed*.00038,.05,.95);
      for(const r of reels)if(r.deck===d){const fill=r.index===0?1-mechanism.tape:mechanism.tape,scale=.68+fill*.3;r.wheel.rotation.z+=dt*direction*speed*.0476/(.022*scale);r.tape.scale.x=r.tape.scale.z=scale;}
    }
    state.tape=deckTransports[state.deck].tape;
    for(let d=0;d<doors.length;d++){
      // Analytic critically damped spring: gentle acceleration, no overshoot,
      // and continuous velocity even when the user reverses a moving door.
      const angle=doors[d].rotation.x,target=state.lids[d]?.72:0,offset=angle-target;
      const decay=Math.exp(-doorResponse*dt),motion=doorVelocities[d]+doorResponse*offset;
      let next=target+(offset+motion*dt)*decay;
      doorVelocities[d]=(doorVelocities[d]-doorResponse*motion*dt)*decay;
      if(Math.abs(next-target)<1e-5&&Math.abs(doorVelocities[d])<1e-4){next=target;doorVelocities[d]=0;}
      doors[d].rotation.x=next;shadowsChanged||=Math.abs(angle-next)>1e-6;
    }
    for(const item of meters){const mechanism=deckTransports[state.deck],active=mechanism.mode!=='stop'&&!mechanism.paused;const level=state.audioLevel>=0?Math.floor(state.audioLevel*8):Math.floor(3+3*Math.sin(time*3.1+item.side*.9)**2+Math.sin(time*8.4));item.mesh.material.emissiveIntensity=active&&item.level<level?1.8:.06;}
    for(const indicator of indicators)indicator.mesh.material.emissiveIntensity=indicator.active()?.95:.025;
    for(const key of interactive)if(key.userData.restZ!==undefined){
      const z=key.position.z,{action,deck,restZ}=key.userData,mechanism=deckTransports[deck];
      const latched=action===mechanism.mode||(action==='play'&&mechanism.mode==='record')||(action==='pause'&&mechanism.paused),momentary=(keyPresses.get(deck+':'+action)||0)>time;
      key.position.z=THREE.MathUtils.damp(z,restZ-(latched||momentary?keyDepth:0),12,dt);shadowsChanged||=Math.abs(z-key.position.z)>1e-6;
    }
    needle.position.x=.022+(state.frequency-98)/10*.090;
    for(const knob of knobs){const angle=knob.rotation.y;knob.rotation.y=knob.userData.action==='volume'?state.volume*Math.PI*1.5:knob.userData.action==='balance'?state.balance*Math.PI*.7:(state.frequency-88)/20*Math.PI*2;shadowsChanged||=Math.abs(angle-knob.rotation.y)>1e-6;}
    return shadowsChanged;
  }
  function audit(){return {...cabinet,reelAngles:reels.map(r=>r.wheel.rotation.z),doorAngles:doors.map(d=>d.rotation.x),doorMaximumAngleDegrees:THREE.MathUtils.radToDeg(.72),looseDoorLatch:false,internalCassetteThickness:.0127,cassetteBehindGlassGap:.0053,cassetteBackInsideDoor:.010,transportButtonProjection:.0065,transportButtonPressedDepth:keyDepth,transportRows,deckTransportStates:deckTransports.map(d=>({...d})),radioWidth:W,radioHeight:RH,topIndicatorLights:4,antennaLeansBack:true,deckLightType:'paired internal area',deckLightIntensity,deckEmitterArea:.084*.004,deckRearLightIntensity:8,tunerLightIntensity:dialLight.intensity,tunerRedLightIntensity:redDialLight.intensity,recorderExternalLightSpots:0,reelHubSolidDepth:.0094,reelHubSolidSectors:3,reelHubPerforations:0,reelHubDriveTeeth:6};}
  return {state,update,transport,reels,doors,speakers,audit};
}
