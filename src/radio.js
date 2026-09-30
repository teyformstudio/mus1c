import * as THREE from 'three';
import {perforatedGrille} from './geometry.js';

export function buildRadio(api){
  const {hero,config,mat,V,mesh,box,tube,torus,cylinder,label,screw,group,at,contact,interactive,solids}=api;
  const RH=config.radioHeight,D=.133,reels=[],doors=[],meters=[],knobs=[];
  const state={playing:true,mode:'play',deck:1,lids:[false,false],time:0,volume:.55,balance:0,tape:.36,frequency:96};
  box(V(0,(RH+.008)/2,-D/2),[.782,RH-.008,D],mat.black,'Moulded recorder cabinet',hero,.003);
  box(V(0,(RH+.009)/2,.001),[.774,RH-.012,.007],mat.plastic,'Front cabinet fascia',hero,.0016);
  box(V(0,RH/2,-D-.001),[.754,RH-.015,.007],mat.black,'Screwed rear service panel',hero,.002);
  box(V(0,.052,-D-.005),[.274,.081,.002],mat.plastic,'Removable battery compartment',hero,.001);
  for(const x of [-.331,.331])for(const y of [.026,RH-.027])screw(V(x,y,-D-.005));
  for(let i=0;i<24;i++)box(V(-.139+i*.012,.17,-D-.005),[.007,.028,.002],mat.rubber,'Rear vent opening',hero,0);
  for(const x of [-.302,.302]){box(V(x,.004,-.056),[.061,.008,.046],mat.rubber,'Rubber supporting foot',hero,.001);contact(V(x,0,-.056),.048,.04,.22);}
  for(const x of [-.188,.188])box(V(x,RH/2,.005),[.0012,RH-.018,.002],mat.rubber,'Fascia assembly seam',hero,0);
  const grilleGeo=perforatedGrille(.085),speakerY=.100;
  for(const x of [-.285,.285]){
    cylinder(V(x,speakerY,.009),.092,.009,mat.rubber,'Speaker recess',hero,'z');
    torus(V(x,speakerY,.016),.0905,.0032,mat.chrome,'Chromed speaker surround');
    torus(V(x,speakerY,.018),.0857,.0017,mat.metal,'Speaker retaining ring');
    const cone=mesh(new THREE.SphereGeometry(.079,40,24),V(x,speakerY,.005),mat.rubber,'Loudspeaker cone behind grille');cone.scale.z=.09;
    const dust=mesh(new THREE.SphereGeometry(.017,32,20),V(x,speakerY,.012),mat.black,'Central dust cap');dust.scale.z=.25;
    mesh(grilleGeo,V(x,speakerY,.014),mat.grille,'Convex metal grille with actual holes');
    for(const a of [Math.PI*.25,Math.PI*.75,Math.PI*1.25,Math.PI*1.75])screw(V(x+Math.cos(a)*.094,speakerY+Math.sin(a)*.094,.013));
    box(V(x,RH-.018,.011),[.057,.032,.012],mat.chrome,'Tweeter metal frame');
    box(V(x,RH-.018,.018),[.051,.026,.003],mat.rubber,'Tweeter cavity');
    for(let j=0;j<3;j++)box(V(x,RH-.027+j*.009,.021),[.048,.002,.003],mat.metal,'Tweeter grille bar',hero,.0003);
  }
  label('SHARP',V(-.348,RH-.028,.006),.05,.012,{color:'#c7cbd1'});
  label('QT88',V(.349,RH-.033,.006),.053,.022,{color:'#c2b8ab',font:'400 74px Arial'});
  label('PORTABLE STEREO SYSTEM',V(.35,RH-.049,.006),.056,.004,{color:'#999493'});
  box(V(0,RH-.025,.01),[.342,.041,.012],mat.rubber,'Radio dial recess');
  box(V(0,RH-.025,.017),[.326,.027,.002],new THREE.MeshStandardMaterial({color:0x201111,emissive:0x7a2707,emissiveIntensity:.25,roughness:.67}),'Backlit tuner background');
  label('FM    88     92     96    100    104    108   MHz',V(0,RH-.018,.020),.309,.010,{color:'#edb668',lit:true});
  label('AM   530     600     800     1000     1400    1600 kHz',V(0,RH-.035,.020),.31,.005,{color:'#bd7437',lit:true});
  for(let i=0;i<51;i++)box(V(-.134+i*.0054,RH-.029,.020),[.00035,i%5===0?.004:.002,.00035],mat.amber,'Frequency division',hero,0);
  const needle=box(V(0,RH-.025,.021),[.001,.022,.0007],mat.warm,'Moving tuning needle',hero,.0001);needle.userData.dynamic=true;
  box(V(0,RH-.025,.022),[.33,.032,.0013],mat.glass,'Tuner protective glass',hero,.0004);
  box(V(0,.173,.009),[.318,.019,.005],mat.black,'Graphic equalizer panel');
  for(let i=0;i<8;i++){
    const x=-.123+i*.035;box(V(x,.1725,.013),[.0013,.014,.001],mat.rubber,'Equalizer track',hero,0);
    box(V(x,.173+Math.sin(i*1.5)*.003,.016),[.011,.0035,.006],mat.metal,'Equalizer fader',hero,.0005);
    label(['60','150','400','1k','2.4k','6k','10k','16k'][i],V(x,.181,.014),.021,.0025,{color:'#aaa298'});
  }
  const deckNames=['A · RECORD / PLAY','B · PLAYBACK'];
  for(let d=0;d<2;d++){
    const cx=d===0?-.084:.084,deck=group('Cassette deck '+(d===0?'A':'B'),hero);
    box(V(cx,.109,.009),[.151,.107,.009],mat.rubber,'Cassette bay',deck,.001);
    const pivot=group('Cassette door lower hinge',deck,V(cx,.058,.012));pivot.userData.dynamic=true;doors.push(pivot);
    tube(V(-.066,.002,.003),V(.066,.002,.003),.0022,mat.metal,'Cassette door hinge pin',pivot);
    box(V(0,.051,.003),[.142,.098,.006],mat.black,'Cassette door perimeter',pivot,.0018);
    box(V(0,.052,.007),[.125,.072,.002],mat.rubber,'Cassette viewing cavity',pivot,.001);
    const shellMat=new THREE.MeshPhysicalMaterial({color:0xd39a59,emissive:0xc05d19,emissiveIntensity:.55,roughness:.26,metalness:.04,transparent:true,opacity:.88,clearcoat:.55});
    const shape=new THREE.Shape(),sw=.112,sh=.060;shape.moveTo(-sw/2,-sh/2);shape.lineTo(sw/2,-sh/2);shape.lineTo(sw/2,sh/2);shape.lineTo(-sw/2,sh/2);shape.closePath();
    for(const x of [-.028,.028]){const hole=new THREE.Path();hole.absarc(x,0,.0135,0,Math.PI*2,true);shape.holes.push(hole);}
    const shell=mesh(new THREE.ExtrudeGeometry(shape,{depth:.002,bevelEnabled:false,curveSegments:40}),V(0,.052,.010),shellMat,'Cassette shell with reel apertures',pivot);shell.castShadow=false;
    label(d===0?'C60  /  CHROME':'C90  /  NORMAL',V(0,.074,.013),.087,.006,{color:'#341f14',background:'#c6ac83'},pivot);
    label('SIDE  A',V(0,.029,.013),.023,.004,{color:'#49291a'},pivot);
    for(const [i,x]of [[0,-.028],[1,.028]]){
      const wheel=group('Rotating cassette reel',pivot,V(x,.052,.011));
      const tape=cylinder(V(0,0,-.001),.023,.0015,new THREE.MeshStandardMaterial({color:0x3d2013,roughness:.62}),'Wound magnetic tape',wheel,'z');
      cylinder(V(0,0,.001),.0062,.002,mat.brass,'Reel hub',wheel,'z');
      cylinder(V(0,0,.0021),.002,.001,mat.rubber,'Spindle hole',wheel,'z');
      for(let tooth=0;tooth<6;tooth++){const a=tooth/6*Math.PI*2,part=box(V(Math.cos(a)*.005,Math.sin(a)*.005,.0025),[.002,.0015,.001],mat.plastic,'Reel drive tooth',wheel,.0002);part.rotation.z=a;}
      torus(V(x,.052,.013),.0129,.00065,mat.brass,'Reel opening guide',pivot);
      reels.push({wheel,tape,deck:d,index:i});
    }
    for(const x of [-.035,0,.035])cylinder(V(x,.027,.013),.0022,.0006,mat.rubber,'Cassette guide aperture',pivot,'z');
    box(V(0,.052,.017),[.12,.072,.0009],mat.glass,'Clear cassette window',pivot,.0005);
    label(deckNames[d],V(0,.093,.010),.119,.005,{color:'#b4a99d'},pivot);
    label('SOFT TOUCH',V(0,.009,.010),.087,.004,{color:'#9a8e85'},pivot);
    const led=mesh(new THREE.SphereGeometry(.0019,12,8),V(cx+.063,.152,.018),mat.amber,'Deck status light',deck,false);led.userData.dynamic=true;meters.push({mesh:led,deck:d,status:true});
    const actions=['pause','stop','rewind','forward','play','eject'],glyphs=['Ⅱ','■','◀◀','▶▶','▶','⏏'];
    for(let i=0;i<6;i++){
      const key=box(V(cx-.0575+i*.023,.035,.018),[.0205,.014,.025],i===4?mat.metal:mat.black,actions[i]+' transport key',deck,.0015);
      key.userData.action=actions[i];key.userData.deck=d;key.userData.restZ=key.position.z;key.userData.dynamic=true;interactive.push(key);
      label(glyphs[i],V(0,0,.013),.013,.006,{color:i===4?'#d5b66e':'#aaa19b'},key);
    }
  }
  label('Double Cassette',V(.099,.012,.006),.143,.009,{color:'#bab0a3',font:'italic 400 70px Arial'});
  label('STEREO RADIO / AUTO STOP',V(-.086,.012,.006),.147,.004,{color:'#918780'});
  for(let side=0;side<2;side++)for(let j=0;j<8;j++){const m=box(V(-.158+side*.315,.074+j*.008,.014),[.004,.0045,.001],mat.amber.clone(),'Active level meter',hero,.0004);m.castShadow=false;m.userData.dynamic=true;meters.push({mesh:m,level:j,side});}
  const handle=group('Carrying handle',hero);
  for(const x of [-.149,.149]){box(V(x,RH+.027,-.042),[.009,.057,.015],mat.metal,'Handle hinged support',handle,.001);cylinder(V(x,RH+.003,-.04),.008,.012,mat.metal,'Handle pivot',handle,'z');}
  box(V(0,RH+.054,-.042),[.305,.014,.019],mat.black,'Carrying grip',handle,.002);
  for(let i=0;i<12;i++)box(V(-.133+i*.024,RH+.061,-.042),[.002,.001,.017],mat.rubber,'Grip rib',handle,.0003);
  const a=at(1049,439,'z',-.08),b=at(840,249,'z',-.125);a.y=RH+.007;
  cylinder(a.clone().add(V(0,-.003,0)),.006,.009,mat.metal,'Aerial socket');
  for(let i=0;i<5;i++){const start=a.clone().lerp(b,i/5),end=a.clone().lerp(b,(i+1)/5);tube(start,end,.0016-i*.00022,mat.chrome,'Telescoping aerial segment');mesh(new THREE.SphereGeometry(.0019-i*.0002,12,8),start,mat.metal,'Aerial sliding joint');}
  mesh(new THREE.SphereGeometry(.0022,16,10),b,mat.chrome,'Aerial tip');
  for(const [x,name]of [[-.283,'Volume'],[-.246,'Balance'],[.242,'Tuning']]){const m=cylinder(V(x,RH+.004,-.054),.009,.007,mat.black,name+' control');m.userData.action=name.toLowerCase();m.userData.dynamic=true;interactive.push(m);knobs.push(m);box(V(0,.004,-.005),[.0007,.0005,.006],mat.chrome,'Control index mark',m,.0001);for(let i=0;i<12;i++){const t=i/12*Math.PI*2;tube(V(Math.cos(t)*.009,-.003,Math.sin(t)*.009),V(Math.cos(t)*.009,.003,Math.sin(t)*.009),.0004,mat.metal,'Knurled control ridge',m);}}
  for(const [x,name]of [[-.195,'Tape / radio'],[.179,'Band FM / AM']]){box(V(x,RH+.003,-.052),[.03,.006,.014],mat.rubber,name+' recess');box(V(x,RH+.007,-.052),[.012,.008,.011],mat.metal,name+' selector');}
  label('VOLUME     BALANCE',V(-.26,RH+.009,-.081),.091,.006,{color:'#b9afa8'},hero,'y');label('TUNING',V(.242,RH+.009,-.081),.056,.006,{color:'#b9afa8'},hero,'y');
  solids.push({name:'recorder',center:V(0,RH/2,-D/2),half:V(.394,RH/2,D/2),yaw:0});
  let lastTime=0;
  function transport(action,deck=state.deck){
    state.deck=deck;
    if(action==='play'){state.lids[deck]=false;state.playing=true;state.mode='play';}
    else if(action==='pause'){state.playing=!state.playing;state.mode='play';}
    else if(action==='stop'){state.playing=false;state.mode='stop';}
    else if(action==='forward'||action==='rewind'){state.lids[deck]=false;state.playing=true;state.mode=action;}
    else if(action==='eject'){state.playing=false;state.mode='stop';state.lids[deck]=!state.lids[deck];}
    else if(action==='volume')state.volume=state.volume>.85?.2:Math.min(1,state.volume+.15);
    else if(action==='balance')state.balance=state.balance>.4?-.6:state.balance+.6;
    else if(action==='tuning'){state.frequency+=.4;if(state.frequency>108)state.frequency=88;}
    return {...state};
  }
  function update(time){
    const dt=Math.min(.1,Math.max(0,time-lastTime));lastTime=time;state.time=time;
    if(state.playing){const direction=state.mode==='rewind'?-1:1,speed=state.mode==='play'?1:6;state.tape=THREE.MathUtils.clamp(state.tape+dt*direction*speed*.00038,.05,.95);for(const r of reels)if(r.deck===state.deck){const fill=r.index===0?1-state.tape:state.tape,scale=.68+fill*.3;r.wheel.rotation.z+=dt*direction*speed*.0476/(.023*scale);r.tape.scale.x=r.tape.scale.y=scale;}}
    for(let d=0;d<doors.length;d++)doors[d].rotation.x=THREE.MathUtils.damp(doors[d].rotation.x,state.lids[d]?1.05:0,7,dt);
    for(const item of meters){const active=state.playing&&(item.deck===undefined||item.deck===state.deck);if(item.status)item.mesh.visible=active;else{const level=state.audioLevel>=0?Math.floor(state.audioLevel*8):Math.floor(3+3*Math.sin(time*3.1+item.side*.9)**2+Math.sin(time*8.4));item.mesh.material.emissiveIntensity=active&&item.level<level?1.8:.06;}}
    for(const key of interactive)if(key.userData.restZ!==undefined)key.position.z=THREE.MathUtils.damp(key.position.z,key.userData.action==='play'&&key.userData.deck===state.deck&&state.playing?key.userData.restZ-.002:key.userData.restZ,12,dt);
    needle.position.x=(state.frequency-98)/10*.131;
    for(const knob of knobs)knob.rotation.y=knob.userData.action==='volume'?state.volume*Math.PI*1.5:knob.userData.action==='balance'?state.balance*Math.PI*.7:(state.frequency-88)/20*Math.PI*2;
  }
  function audit(){return {reelAngles:reels.map(r=>r.wheel.rotation.z),doorAngles:doors.map(d=>d.rotation.x)};}
  return {state,update,transport,reels,doors,audit};
}
