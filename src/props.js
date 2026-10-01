import * as THREE from 'three';
import {buildCassetteCase} from './cassette-case.js';
import {buildCoffee} from './coffee.js';
import {buildRoom} from './room.js';
import {posterMaterial,coverMaterial,flyerMaterial} from './materials.js';

export function buildProps(api){
  const {mat,V,mesh,box,tube,torus,cylinder,lathe,label,group,at,contact,assembly,solids}=api;
  const {theta,normal,right,backdrop,corner,wallAt}=buildRoom(api);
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
    const root=buildCassetteCase(api,props,V(tapeCenter.x,i*.0182,tapeCenter.z),{title:tapeTitles[i],variant:i+2});root.rotation.y=-.06+i*.018;
    const baseY=i*.0182,w=.112,h=.0175,d=.071;
    solids.push({name:'cassette '+i,center:V(tapeCenter.x,baseY+h/2,tapeCenter.z),half:V(w/2,h/2,d/2),yaw:root.rotation.y});
  }
  contact(tapeCenter,.083,.063,.26);
  const cdPositions=[at(1120,835,'y',0),at(1385,851,'y',0)];cdPositions[1].x+=.055;
  for(let i=0;i<2;i++){
    const root=group(i===0?'Aphex Twin CD jewel case':'Second CD jewel case',props,cdPositions[i]);root.rotation.y=i===0?-.20:.12;
    root.userData.rigidAssembly=true;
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
  buildCoffee(api,at(1355,755,'y',0).add(V(.050,0,.025)),props);
  const cup=group('Small black container',props,at(15,701,'y',0));lathe([[0,.001],[.022,.001],[.022,.032],[.019,.032],[.019,.003],[0,.003]],V(),mat.black,'Hollow black metal container',cup);torus(V(0,.032,0),.020,.0012,mat.brass,'Container rim',cup,'y');
  solids.push({name:'black container',center:cup.position.clone().add(V(0,.016,0)),half:V(.022,.016,.022),yaw:0});
  return {props};
}
