import * as THREE from 'three';
import {buildCassette} from './cassette.js';
import {posterMaterial,coverMaterial,flyerMaterial} from './materials.js';

export function buildProps(api){
  const {mat,V,mesh,box,tube,torus,cylinder,lathe,label,group,at,contact,assembly,solids}=api;
  const theta=api.roomYaw,wallZ=api.wallZ;
  const corner=V().fromArray(api.config.roomCorner),normal=V(Math.sin(theta),0,Math.cos(theta)),right=V(Math.cos(theta),0,-Math.sin(theta));
  api.roomCorner=corner;api.wallNormal=normal;api.wallRight=right;api.cornerX=corner.x;
  // The two room planes use the same rotation, so the corner is exactly 90 degrees.
  const backdrop=group('Room backdrop');backdrop.userData.visibilityDependent=true;api.backdrop=backdrop;
  const mainWidth=2.4,wallHeight=2.6,wallDepth=2.0,thickness=.035;
  const rearCenter=corner.clone().addScaledVector(right,mainWidth/2).addScaledVector(normal,-thickness/2);rearCenter.y=.55;
  const rear=box(rearCenter,[mainWidth,wallHeight,thickness],mat.wall,'Main plaster wall',backdrop,0);rear.rotation.y=theta;
  const sideMat=mat.wall.clone();sideMat.color.setHex(0x64556a);
  const sideCenter=corner.clone().addScaledVector(normal,wallDepth/2).addScaledVector(right,-thickness/2);sideCenter.y=.55;
  const side=box(sideCenter,[thickness,wallHeight,wallDepth],sideMat,'Perpendicular left wall behind the lava lamp',backdrop,0);side.rotation.y=theta;
  // A real 160 x 80 x 75 cm desk stays parallel to the room walls.
  // Its position is independent of the camera and the tabletop objects.
  const [tw,td,tableHeight]=api.config.tableSize,tt=.046,gap=.008;
  const tableRight=right,tableNormal=normal,tableYaw=theta;
  const tableOffset=V().fromArray(api.config.tableOffset||[0,0,0]);
  const tableCenter=corner.clone().addScaledVector(right,tw/2+gap+tableOffset.x).addScaledVector(normal,td/2+gap+tableOffset.z).setY(0);
  api.keepOnTable=(p,halfX,halfZ,yaw=0)=>{const delta=p.clone().sub(tableCenter),angle=yaw-tableYaw,rx=Math.abs(Math.cos(angle))*halfX+Math.abs(Math.sin(angle))*halfZ,rz=Math.abs(Math.sin(angle))*halfX+Math.abs(Math.cos(angle))*halfZ,x=THREE.MathUtils.clamp(delta.dot(right),-tw/2+rx+.004,tw/2-rx-.004),z=THREE.MathUtils.clamp(delta.dot(normal),-td/2+rz+.004,td/2-rz-.004);return tableCenter.clone().addScaledVector(right,x).addScaledVector(normal,z).setY(p.y);};
  const table=group('Rectangular varnished cherry desk',assembly,tableCenter);table.rotation.y=tableYaw;
  const tabletop=box(V(0,-tt/2,0),[tw,tt,td],mat.wood,'Rectangular solid tabletop with parallel opposite edges',table,.002);
  const legHeight=tableHeight-tt;
  for(const x of [-tw/2+.065,tw/2-.065])for(const z of [-td/2+.065,td/2-.065])box(V(x,-tt-legHeight/2,z),[.058,legHeight,.058],mat.wood,'Square wooden table leg',table,.002);
  for(const z of [-td/2+.030,td/2-.030])box(V(0,-.083,z),[tw-.07,.075,.030],mat.wood,'Straight front and rear table apron',table,.001);
  for(const x of [-tw/2+.030,tw/2-.030])box(V(x,-.083,0),[.030,.075,td-.09],mat.wood,'Straight side table apron',table,.001);
  const corners=[[-tw/2,-td/2],[tw/2,-td/2],[tw/2,td/2],[-tw/2,td/2]].map(([x,z])=>V(x,0,z).applyAxisAngle(V(0,1,0),tableYaw).add(tableCenter));
  api.tableAudit=()=>{const edges=corners.map((q,i)=>corners[(i+1)%4].clone().sub(q));return {width:tw,depth:td,height:tableHeight,thickness:tt,yaw:tableYaw,wallYaw:theta,wallAlignmentDegrees:THREE.MathUtils.radToDeg(tableYaw-theta),wallClearances:[Math.min(...corners.map(p=>normal.dot(p.clone().sub(corner)))),Math.min(...corners.map(p=>right.dot(p.clone().sub(corner))))],corners:corners.map(p=>p.toArray()),cornerAngles:edges.map((e,i)=>THREE.MathUtils.radToDeg(e.angleTo(edges[(i+1)%4]))),oppositeEdgeDifference:[Math.abs(edges[0].length()-edges[2].length()),Math.abs(edges[1].length()-edges[3].length())],unsupportedObjects:solids.filter(s=>{const p=s.center.clone().sub(tableCenter),a=s.yaw-tableYaw,rx=Math.abs(Math.cos(a))*s.half.x+Math.abs(Math.sin(a))*s.half.z,rz=Math.abs(Math.sin(a))*s.half.x+Math.abs(Math.cos(a))*s.half.z;return Math.abs(p.dot(tableRight))+rx>tw/2+.002||Math.abs(p.dot(tableNormal))+rz>td/2+.002;}).map(s=>s.name)};};
  const wallPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,corner);
  function wallAt(u,v,offset=0){const ray=new THREE.Ray(api.refCamera.position,V(u/api.config.width*2-1,1-v/api.config.height*2,.5).unproject(api.refCamera).sub(api.refCamera.position).normalize());return ray.intersectPlane(wallPlane.clone().translate(normal.clone().multiplyScalar(offset)),V());}
  api.wallAt=wallAt;
  const leftPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(right,corner);
  api.leftWallAt=(u,v,offset=0)=>{const ray=new THREE.Ray(api.refCamera.position,V(u/api.config.width*2-1,1-v/api.config.height*2,.5).unproject(api.refCamera).sub(api.refCamera.position).normalize());return ray.intersectPlane(leftPlane.clone().translate(right.clone().multiplyScalar(offset)),V());};
  box(V(0,-tableHeight-.0175,0),[5,.035,4],new THREE.MeshStandardMaterial({color:0x1a1419,roughness:.94}),'Floor below desk',assembly,.001);
  for(const [name,rect,id]of [['Rave poster',[465,-160,845,365],1],['Future Sound of London poster',[940,-150,1444,370],2]]){
    const a=wallAt(rect[0],rect[1]),b=wallAt(rect[2],rect[3]),p=a.clone().add(b).multiplyScalar(.5),w=Math.abs(a.clone().sub(b).dot(right)),h=Math.abs(a.y-b.y);
    p.addScaledVector(right,Math.max(0,w/2+.005-right.dot(p.clone().sub(corner))));
    const edge=box(p.clone().addScaledVector(normal,.0005),[w,h,.0008],mat.rubber,name+' paper edge',backdrop,.0002);edge.rotation.y=theta;
    const printP=p.clone().addScaledVector(normal,.0012),printGeo=new THREE.PlaneGeometry(w-.001,h-.001,16,16);printGeo.rotateY(theta);
    mesh(printGeo,printP,posterMaterial(id,id===2?api.posterTexture:null),name+' printed artwork',backdrop,false);
  }
  for(const [id,name,along,pY,w,h]of [[0,'Small acid house flyer',.35,.245,.105,.145],[1,'Small ambient flyer',1.18,.15,.095,.13]]){
    const p=id?wallAt(1302,480,.0016):api.leftWallAt(53,372,.0016),angle=theta+(id?0:Math.PI/2);
    const paper=box(p,[w,h,.0007],mat.rubber,name+' paper',backdrop,.0001);paper.rotation.y=angle;
    const g=new THREE.PlaneGeometry(w-.001,h-.001);g.rotateY(angle);mesh(g,p.clone().addScaledVector(id?normal:right,.0006),flyerMaterial(id),name+' ink',backdrop,false);
  }
  const props=group('Separate tabletop props'),tapeCenter=at(303,730,'y',0),tapeTitles=['UNDERWORLD','MOBY','The Prodigy'];
  for(let i=0;i<3;i++){
    const root=group(tapeTitles[i]+' cassette case',props,V(tapeCenter.x,0,tapeCenter.z));root.rotation.y=-.06+i*.018;
    const baseY=i*.0182,w=.112,h=.0175,d=.071;
    box(V(0,baseY+.001,0),[w,.002,d],mat.black,'Cassette case bottom',root,.0004);
    for(const [x,z,ww,dd]of [[0,d/2,w,.001],[0,-d/2,w,.001],[-w/2,0,.001,d],[w/2,0,.001,d]])box(V(x,baseY+h/2,z),[ww,h,dd],mat.clear,'Clear cassette case wall',root,.0003);
    box(V(0,baseY+h,0),[w,.0012,d],mat.clear,'Closed cassette case lid',root,.0004);
    const stored=buildCassette(api,root,V(0,baseY+.0088,0),{title:tapeTitles[i],variant:i+2});stored.rotation.x=-Math.PI/2;
    label(tapeTitles[i],V(0,baseY+.0088,d/2+.0007),w-.004,.012,{color:'#c9b9b4',background:i===1?'#282027':'#221521'},root);
    label(tapeTitles[i],V(0,baseY+.0154,-.020),.090,.008,{color:'#b6a1a3',background:'#261c23'},root,'y');
    for(const x of [-.050,.050]){const hinge=cylinder(V(x,baseY+.010,-d/2),.0022,.010,mat.clear,'Cassette case hinge pin',root);hinge.rotation.z=Math.PI/2;}
    solids.push({name:'cassette '+i,center:V(tapeCenter.x,baseY+h/2,tapeCenter.z),half:V(w/2,h/2,d/2),yaw:root.rotation.y});
  }
  contact(tapeCenter,.083,.063,.26);
  const cdPositions=[at(1120,835,'y',0),at(1385,851,'y',0)];cdPositions[1].x+=.055;
  for(let i=0;i<2;i++){
    const root=group(i===0?'Aphex Twin CD jewel case':'Second CD jewel case',props,cdPositions[i]);root.rotation.y=i===0?-.20:.12;
    const w=.142,d=.125,h=.0128;
    box(V(0,.0014,0),[w,.0028,d],mat.black,'CD bottom tray',root,.0006);
    box(V(-.065,.004,0),[.010,.006,d-.002],mat.plastic,'CD hinge spine',root,.0004);
    const disc=mesh(new THREE.ExtrudeGeometry((()=>{const shape=new THREE.Shape();shape.absarc(0,0,.06,0,Math.PI*2);const hole=new THREE.Path();hole.absarc(0,0,.0075,0,Math.PI*2,true);shape.holes.push(hole);return shape;})(),{depth:.0012,bevelEnabled:false,curveSegments:64}),V(.003,.0031,0),new THREE.MeshPhysicalMaterial({color:0xc3c9cf,metalness:1,roughness:.22,iridescence:1,iridescenceIOR:1.3,iridescenceThicknessRange:[100,400],side:THREE.DoubleSide}),'120 mm optical disc',root);disc.rotation.x=-Math.PI/2;
    cylinder(V(.003,.0033,0),.007,.001,mat.black,'Disc retaining spindle',root);
    box(V(.004,.0109,0),[.122,.0006,.119],new THREE.MeshStandardMaterial({color:0xaba397,roughness:1}),'Paper booklet thickness',root,.0001);
    const cover=mesh(new THREE.PlaneGeometry(.122,.119),V(.004,.01145,0),coverMaterial(i+1),'Printed CD booklet face',root,false);cover.rotation.x=-Math.PI/2;
    for(const x of [-.064,.064])for(const z of [-.045,.045])box(V(x,.0083,z),[.004,.0013,.008],mat.clear,'Booklet retaining tab',root,.0002);
    for(const [x,z,ww,dd]of [[0,d/2,w,.0012],[0,-d/2,w,.0012],[-w/2,0,.0012,d],[w/2,0,.0012,d]])box(V(x,h/2,z),[ww,h,dd],mat.clear,'Clear CD case wall',root,.0003);
    box(V(0,h,0),[w,.001,d],mat.clear,'Closed transparent CD lid',root,.0005);
    for(const z of [-.046,.046])box(V(-w/2,.004,z),[.005,.007,.006],mat.clear,'CD hinge knuckle',root,.0005);
    for(const z of [-.029,.029])box(V(w/2,.005,z),[.0015,.003,.011],mat.clear,'CD lid latch',root,.0002);
    solids.push({name:'CD '+i,center:root.position.clone().add(V(0,h/2,0)),half:V(w/2,h/2,d/2),yaw:root.rotation.y});contact(root.position,.094,.084,.24);
  }
  const ashPos=at(1353,744,'y',0),ash=group('Hollow ashtray with four cigarette rests',props,ashPos),ashMat=new THREE.MeshPhysicalMaterial({color:0x271b17,metalness:.76,roughness:.22,clearcoat:.5});
  ash.scale.setScalar(.75);
  lathe([[0,.001],[.035,.001],[.05,.005],[.056,.014],[.057,.022],[.053,.023],[.049,.016],[.035,.007],[0,.007]],V(),ashMat,'Hollow ashtray bowl',ash);
  for(let i=0;i<4;i++){
    const rim=torus(V(0,.024,0),.055,.0027,mat.brass,'Rim segment between cigarette grooves',ash,'y',Math.PI/2-.14);rim.rotation.z=i*Math.PI/2+.07;
    const a=i*Math.PI/2,rest=cylinder(V(Math.cos(a)*.054,.021,Math.sin(a)*.054),.002,.01,ashMat,'Low cigarette rest',ash,'z');rest.rotation.set(0,-a,Math.PI/2);
  }
  const ashFragmentMat=new THREE.MeshStandardMaterial({color:0x6d6660,roughness:1});
  for(let i=0;i<11;i++){const a=i*2.4,r=.028*(.3+(i%4)/5);mesh(new THREE.IcosahedronGeometry(.0015+(i%3)*.0003,0),V(Math.cos(a)*r,.008,Math.sin(a)*r),ashFragmentMat,'Ash fragment',ash);}
  solids.push({name:'ashtray',center:ashPos.clone().add(V(0,.013,0)),half:V(.044,.013,.044),yaw:0});contact(ashPos,.053,.051,.32);
  const cup=group('Small black container',props,at(15,701,'y',0));lathe([[0,.001],[.022,.001],[.022,.032],[.019,.032],[.019,.003],[0,.003]],V(),mat.black,'Hollow black metal container',cup);torus(V(0,.032,0),.020,.0012,mat.brass,'Container rim',cup,'y');
  solids.push({name:'black container',center:cup.position.clone().add(V(0,.016,0)),half:V(.022,.016,.022),yaw:0});
  return {props};
}
