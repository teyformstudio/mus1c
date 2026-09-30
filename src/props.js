import * as THREE from 'three';
import {posterMaterial,coverMaterial} from './materials.js';

export function buildProps(api){
  const {mat,V,mesh,box,tube,torus,cylinder,lathe,label,group,at,contact,assembly,solids}=api;
  const table=group('Solid rectangular walnut desk');
  box(V(0,-.026,-.025),[2.6,.052,1.81],mat.wood,'Rounded solid tabletop',table,.004);
  for(const x of [-1.02,1.02])for(const z of [-.71,.66])box(V(x,-.37,z),[.058,.688,.058],mat.wood,'Square wooden table leg',table,.002);
  box(V(0,-.081,.73),[2.2,.085,.035],mat.wood,'Front wooden apron',table,.001);
  const wallZ=-.938;
  const backdrop=group('Room backdrop');backdrop.userData.visibilityDependent=true;api.backdrop=backdrop;
  box(V(0,.45,wallZ-.02),[5,2.3,.04],mat.wall,'Continuous plaster wall',backdrop,0);
  box(V(0,-.728,0),[5,.035,4],new THREE.MeshStandardMaterial({color:0x1a1419,roughness:.94}),'Floor below desk',assembly,.001);
  for(const [name,rect,id]of [['Rave poster',[465,-160,845,365],1],['Future Sound of London poster',[940,-150,1444,370],2]]){
    const a=at(rect[0],rect[1],'z',wallZ+.001),b=at(rect[2],rect[3],'z',wallZ+.001),p=a.clone().add(b).multiplyScalar(.5),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
    box(p.clone().add(V(0,0,-.0004)),[w,h,.0008],mat.rubber,name+' paper edge',backdrop,.0002);
    mesh(new THREE.PlaneGeometry(w-.001,h-.001),p.clone().add(V(0,0,.0006)),posterMaterial(id),name+' printed artwork',backdrop,false);
  }
  const props=group('Separate tabletop props'),tapeCenter=at(303,730,'y',0),tapeTitles=['UNDERWORLD','MOBY','The Prodigy'];
  for(let i=0;i<3;i++){
    const root=group(tapeTitles[i]+' cassette case',props,V(tapeCenter.x,0,tapeCenter.z));root.rotation.y=-.06+i*.018;
    const baseY=i*.0166,w=.115,h=.016,d=.072;
    box(V(0,baseY+.001,0),[w,.002,d],mat.black,'Cassette case bottom',root,.0004);
    for(const [x,z,ww,dd]of [[0,d/2,w,.001],[0,-d/2,w,.001],[-w/2,0,.001,d],[w/2,0,.001,d]])box(V(x,baseY+h/2,z),[ww,h,dd],mat.clear,'Clear cassette case wall',root,.0003);
    box(V(0,baseY+h,0),[w,.0012,d],mat.clear,'Closed cassette case lid',root,.0004);
    const shellShape=new THREE.Shape();shellShape.moveTo(-.0485,-.032);shellShape.lineTo(.0485,-.032);shellShape.lineTo(.0505,-.030);shellShape.lineTo(.0505,.030);shellShape.lineTo(.0485,.032);shellShape.lineTo(-.0485,.032);shellShape.lineTo(-.0505,.030);shellShape.lineTo(-.0505,-.030);shellShape.closePath();
    for(const x of [-.026,.026]){const hole=new THREE.Path();hole.absarc(x,0,.0112,0,Math.PI*2,true);shellShape.holes.push(hole);}
    for(const x of [-.039,-.019,0,.019,.039]){const hole=new THREE.Path();hole.absarc(x,-.025,.0015,0,Math.PI*2,true);shellShape.holes.push(hole);}
    const storedShell=mesh(new THREE.ExtrudeGeometry(shellShape,{depth:.009,bevelEnabled:false,curveSegments:32}),V(0,baseY+.0035,0),mat.plastic,'Stored cassette shell with reel openings',root);storedShell.rotation.x=-Math.PI/2;
    for(const x of [-.026,.026]){cylinder(V(x,baseY+.013,0),.011,.0008,mat.rubber,'Stored magnetic tape',root);torus(V(x,baseY+.0136,0),.0057,.0014,mat.brass,'Stored cassette hub',root,'y');}
    label(tapeTitles[i],V(0,baseY+.008,d/2+.0006),w-.005,.009,{color:'#c9b9b4',background:i===1?'#282027':'#221521'},root);
    label(tapeTitles[i],V(0,baseY+.0127,-.020),.090,.008,{color:'#b6a1a3',background:'#261c23'},root,'y');
    for(const x of [-.046,.046]){const hinge=cylinder(V(x,baseY+.008,-d/2),.0018,.010,mat.clear,'Cassette case hinge pin',root);hinge.rotation.z=Math.PI/2;}
    solids.push({name:'cassette '+i,center:V(tapeCenter.x,baseY+h/2,tapeCenter.z),half:V(w/2,h/2,d/2),yaw:root.rotation.y});
  }
  contact(tapeCenter,.083,.063,.26);
  const cdPositions=[at(1120,835,'y',0),at(1385,851,'y',0)];cdPositions[1].x+=.035;cdPositions[1].z+=.008;
  for(let i=0;i<2;i++){
    const root=group(i===0?'Aphex Twin CD jewel case':'Second CD jewel case',props,cdPositions[i]);root.rotation.y=i===0?-.20:.12;
    const w=.142,d=.125,h=.0104;
    box(V(0,.0014,0),[w,.0028,d],mat.black,'CD bottom tray',root,.0006);
    box(V(-.065,.004,0),[.010,.006,d-.002],mat.plastic,'CD hinge spine',root,.0004);
    const disc=mesh(new THREE.RingGeometry(.0075,.0595,96),V(.003,.0031,0),new THREE.MeshPhysicalMaterial({color:0xc3c9cf,metalness:1,roughness:.22,iridescence:1,iridescenceIOR:1.3,iridescenceThicknessRange:[100,400],side:THREE.DoubleSide}),'120 mm optical disc',root);disc.rotation.x=-Math.PI/2;
    cylinder(V(.003,.0033,0),.007,.001,mat.black,'Disc retaining spindle',root);
    box(V(.004,.0087,0),[.122,.0006,.119],new THREE.MeshStandardMaterial({color:0xaba397,roughness:1}),'Paper booklet thickness',root,.0001);
    const cover=mesh(new THREE.PlaneGeometry(.122,.119),V(.004,.00925,0),coverMaterial(i+1),'Printed CD booklet face',root,false);cover.rotation.x=-Math.PI/2;
    for(const x of [-.064,.064])for(const z of [-.045,.045])box(V(x,.0083,z),[.004,.0013,.008],mat.clear,'Booklet retaining tab',root,.0002);
    for(const [x,z,ww,dd]of [[0,d/2,w,.0012],[0,-d/2,w,.0012],[-w/2,0,.0012,d],[w/2,0,.0012,d]])box(V(x,h/2,z),[ww,h,dd],mat.clear,'Clear CD case wall',root,.0003);
    box(V(0,h,0),[w,.001,d],mat.clear,'Closed transparent CD lid',root,.0005);
    for(const z of [-.046,.046])box(V(-w/2,.004,z),[.005,.007,.006],mat.clear,'CD hinge knuckle',root,.0005);
    for(const z of [-.029,.029])box(V(w/2,.005,z),[.0015,.003,.011],mat.clear,'CD lid latch',root,.0002);
    solids.push({name:'CD '+i,center:root.position.clone().add(V(0,h/2,0)),half:V(w/2,h/2,d/2),yaw:root.rotation.y});contact(root.position,.094,.084,.24);
  }
  const ashPos=at(1353,744,'y',0),ash=group('Hollow ashtray with four cigarette rests',props,ashPos),ashMat=new THREE.MeshPhysicalMaterial({color:0x271b17,metalness:.76,roughness:.22,clearcoat:.5});
  lathe([[0,.001],[.035,.001],[.05,.005],[.056,.014],[.057,.022],[.053,.023],[.049,.016],[.035,.007],[0,.007]],V(),ashMat,'Hollow ashtray bowl',ash);
  for(let i=0;i<4;i++){
    const rim=torus(V(0,.024,0),.055,.0027,mat.brass,'Rim segment between cigarette grooves',ash,'y',Math.PI/2-.14);rim.rotation.z=i*Math.PI/2+.07;
    const a=i*Math.PI/2,rest=cylinder(V(Math.cos(a)*.054,.021,Math.sin(a)*.054),.002,.01,ashMat,'Low cigarette rest',ash,'z');rest.rotation.set(0,-a,Math.PI/2);
  }
  const ashFragmentMat=new THREE.MeshStandardMaterial({color:0x6d6660,roughness:1});
  for(let i=0;i<11;i++){const a=i*2.4,r=.028*(.3+(i%4)/5);mesh(new THREE.IcosahedronGeometry(.0015+(i%3)*.0003,0),V(Math.cos(a)*r,.008,Math.sin(a)*r),ashFragmentMat,'Ash fragment',ash);}
  solids.push({name:'ashtray',center:ashPos.clone().add(V(0,.013,0)),half:V(.058,.013,.058),yaw:0});contact(ashPos,.069,.067,.32);
  const cup=group('Small black container',props,V(-.739,0,-.041));lathe([[0,.001],[.022,.001],[.022,.032],[.019,.032],[.019,.003],[0,.003]],V(),mat.black,'Hollow black metal container',cup);torus(V(0,.032,0),.020,.0012,mat.brass,'Container rim',cup,'y');
  return {props};
}
