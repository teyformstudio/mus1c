import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {canvasTexture} from './materials.js';

// Procedural shells, print, exposed tape and independently rotating reels.
const styles=[
 {name:'Amber chrome C60',shell:0xb96515,ink:'#392512',paper:'#d5b16d',stripe:'#e99625',title:'CHROME',length:'60',hub:0xe8d4a6},
 {name:'Smoke normal C90',shell:0x9e6228,ink:'#3a2b19',paper:'#c5a56f',stripe:'#b97927',title:'NORMAL',length:'90',hub:0xd6dbd7},
 {name:'Underworld black C90',shell:0x20222b,ink:'#ddd9eb',paper:'#33303e',stripe:'#9883b2',title:'UNDERWORLD',length:'90',hub:0xc9c8d3},
 {name:'Moby ivory C60',shell:0xd3d4ca,ink:'#203536',paper:'#f1f1e8',stripe:'#66aaa7',title:'MOBY',length:'60',hub:0xf1ede1},
 {name:'Prodigy graphite C90',shell:0x4b474b,ink:'#242126',paper:'#dedbd5',stripe:'#af5465',title:'THE PRODIGY',length:'90',hub:0xd3d0c4},
];
function freshMaterial(api,variant){
  if(api.cassetteAsset.finishes.has(variant))return api.cassetteAsset.finishes.get(variant);
  const style=styles[variant],m=new THREE.MeshPhysicalMaterial({color:style.shell,roughness:.31,metalness:.015,clearcoat:.55,clearcoatRoughness:.22,side:THREE.DoubleSide});
  if(variant<2){m.emissive.setHex(0xff7b0e);m.emissiveIntensity=.13;}
  m.name='Fresh '+style.name;
  api.cassetteAsset.finishes.set(variant,m);return m;
}
function printedLabel(style,title,side){
  const tex=canvasTexture(1024,254,(c,w,h)=>{
    c.fillStyle=style.paper;c.fillRect(0,0,w,h);
    c.fillStyle=style.stripe;c.fillRect(0,h*.72,w,h*.12);
    c.fillStyle=style.ink;c.textBaseline='middle';c.textAlign='left';c.font='700 66px Arial';c.fillText(side,26,79);
    c.font='600 57px Arial';c.fillText(title||style.title,122,79,718);
    c.textAlign='right';c.font='700 68px Arial';c.fillText(style.length,987,79);
    c.font='500 24px Arial';c.textAlign='left';c.fillText('HIGH FIDELITY  /  '+(style.length==='60'?'TYPE II · C60':'TYPE I · C90'),122,151);
    c.strokeStyle=style.ink;c.globalAlpha=.28;c.lineWidth=2;c.strokeRect(3,3,w-6,h-6);
  });
  return new THREE.MeshStandardMaterial({map:tex,roughness:.62,metalness:0,side:THREE.DoubleSide});
}
export function buildCassette(api,parent,position,{deck=null,reels=[],title=null,variant=deck??0}={}){
  const {V,group,mesh,cylinder,torus,box,label,mat,geometry,cachedMaterial}=api,style=styles[variant],shellMat=freshMaterial(api,variant);
  const mouldMat=shellMat;
  const cassette=group(style.name+' · 100.4 × 63.8 × 12.7 mm',parent,position);
  // Separate shell halves with a genuine through-window and head notches.
  const outline=new THREE.Shape(),w=.0999,h=.0633,c=.002;
  outline.moveTo(-w/2+c,-h/2);outline.lineTo(-.036,-h/2);outline.lineTo(-.036,-h/2+.0036);outline.lineTo(-.027,-h/2+.0036);outline.lineTo(-.027,-h/2);
  outline.lineTo(-.010,-h/2);outline.lineTo(-.010,-h/2+.0040);outline.lineTo(.010,-h/2+.0040);outline.lineTo(.010,-h/2);
  outline.lineTo(.027,-h/2);outline.lineTo(.027,-h/2+.0036);outline.lineTo(.036,-h/2+.0036);outline.lineTo(.036,-h/2);
  outline.lineTo(w/2-c,-h/2);outline.lineTo(w/2,-h/2+c);outline.lineTo(w/2,h/2-c);outline.lineTo(w/2-c,h/2);outline.lineTo(-w/2+c,h/2);outline.lineTo(-w/2,h/2-c);outline.lineTo(-w/2,-h/2+c);outline.closePath();
  const hole=new THREE.Path();hole.moveTo(-.043,-.018);hole.lineTo(-.043,.018);hole.lineTo(.043,.018);hole.lineTo(.043,-.018);hole.closePath();outline.holes.push(hole);
  const half=geometry('cassette-shell',()=>new THREE.ExtrudeGeometry(outline,{depth:.00570,bevelEnabled:true,bevelThickness:.00025,bevelSize:.00025,bevelSegments:2,curveSegments:32}));
  mesh(half,V(0,0,.00040),shellMat,'Front moulded half with open reel window',cassette);
  mesh(half,V(0,0,-.00610),shellMat,'Rear moulded half with open reel window',cassette);
  api.cassetteVariations=[...api.cassetteAsset.finishes.keys()].map(i=>styles[i].name);
  // The centre seam, screws and reinforcing ribs are geometry, not an aged bitmap.
  for(const x of [-.0499,.0499]){
    box(V(x,0,0),[.00045,.057,.0003],mat.rubber,'Join between two cassette shell halves',cassette,.0001);
    for(let k=0;k<5;k++)box(V(x, .009+k*.003,.003),[.0005,.0007,.006],shellMat,'Moulded grip rib',cassette,.0001);
  }
  for(const z of [-.00638,.00638]){
    const side=z>0?'A':'B';
    const print=mesh(new THREE.PlaneGeometry(.084,.009),V(0,.025,z),cachedMaterial('cassette-print:'+variant+':'+title+':'+side,()=>printedLabel(style,title,side)),'New crisp cassette label',cassette,false);
    if(z<0)print.rotation.y=Math.PI;
    for(const x of [-.044,.044])for(const y of [-.026,.026]){
      cylinder(V(x,y,z),.00105,.0006,mat.metal,'Cassette shell fastening screw',cassette,'z');
      box(V(x,y,z+(z>0?.00035:-.00035)),[.0013,.00016,.00012],mat.rubber,'Cassette screw slot',cassette,0);
    }
    const paneShape=new THREE.Shape();paneShape.moveTo(-.0435,-.0185);paneShape.lineTo(.0435,-.0185);paneShape.lineTo(.0435,.0185);paneShape.lineTo(-.0435,.0185);paneShape.closePath();
    for(const x of [-.023,.023]){const spindle=new THREE.Path();spindle.absarc(x,.0005,.0103,0,Math.PI*2,true);paneShape.holes.push(spindle);}
    const paneMat=cachedMaterial('cassette-window:'+(deck===null?'clear':'amber'),()=>new THREE.MeshPhysicalMaterial({color:deck===null?0xc3cdd2:0xe5ad42,transparent:true,opacity:deck===null?.11:.15,roughness:.045,clearcoat:1,depthWrite:false,side:THREE.DoubleSide}));
    mesh(new THREE.ShapeGeometry(paneShape,36),V(0,0,z),paneMat,'Transparent cassette window with open spindle holes',cassette,false);
    label(style.length==='60'?'HIGH BIAS · 70 μs':'NORMAL BIAS · 120 μs',V(0,-.020,z+(z>0?.0001:-.0001)),.066,.004,{color:variant===2?'#c9c1d2':'#7c705f'},cassette);
  }
  for(const [index,x] of [[0,-.023],[1,.023]]){
    const wheel=group('Rotating cassette reel',cassette,V(x,.0005,0));wheel.userData.dynamic=true;
    const windingShape=new THREE.Shape();windingShape.absarc(0,0,.021,0,Math.PI*2);
    const windingHole=new THREE.Path();windingHole.absarc(0,0,.0096,0,Math.PI*2,true);windingShape.holes.push(windingHole);
    const windingGeo=geometry('cassette-tape-winding',()=>{const g=new THREE.ExtrudeGeometry(windingShape,{depth:.0039,bevelEnabled:false,curveSegments:48});g.rotateX(-Math.PI/2);g.translate(0,-.00195,0);return g;});
    const tape=mesh(windingGeo,V(),cachedMaterial('cassette-tape',()=>new THREE.MeshStandardMaterial({color:0x362517,roughness:.43})),'Actual annular magnetic tape winding',wheel);tape.rotation.x=Math.PI/2;
    tape.userData.dynamic=deck!==null;
    const hubMat=cachedMaterial('cassette-hub:'+style.hub,()=>new THREE.MeshStandardMaterial({color:style.hub,roughness:.36,metalness:0}));
    const hubShape=new THREE.Shape();hubShape.absarc(0,0,.0091,0,Math.PI*2);
    const centreHole=new THREE.Path();centreHole.absarc(0,0,.0028,0,Math.PI*2,true);hubShape.holes.push(centreHole);
    // Broad three-sector moulding, with six inward teeth in the drive aperture.
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3,sector=new THREE.Path();sector.absarc(0,0,.0079,a-.70,a+.70,false);sector.lineTo(Math.cos(a+.70)*.0045,Math.sin(a+.70)*.0045);sector.absarc(0,0,.0045,a+.70,a-.70,true);sector.closePath();hubShape.holes.push(sector);}
    const hubGeo=geometry('cassette-open-reel-hub',()=>new THREE.ExtrudeGeometry(hubShape,{depth:.0010,bevelEnabled:false,curveSegments:36}));
    for(const z of [-.0046,.0046]){
      mesh(hubGeo,V(0,0,z-.0005),hubMat,'Three broad open sectors in moulded reel flange',wheel);
      for(let tooth=0;tooth<6;tooth++){const a=tooth*Math.PI/3,m=box(V(Math.cos(a)*.0028,Math.sin(a)*.0028,z),[.0014,.0010,.0014],hubMat,'Six inward cassette spindle drive teeth',wheel,.00012);m.rotation.z=a;}
      torus(V(x,.0005,z+(z>0?.0007:-.0007)),.0105,.00055,mouldMat,'Reinforced spindle opening',cassette);
    }
    // Open cylinders give the aperture walls actual depth.
    const guide=mesh(new THREE.CylinderGeometry(.0103,.0103,.0105,36,1,true),V(x,.0005,0),mouldMat,'Deep spindle guide wall',cassette);guide.rotation.x=Math.PI/2;
    // One index mark makes the physically spinning hub legible from the reference view.
    for(const z of [-.0053,.0053]){const mark=box(V(-.0046,0,z),[.0032,.0026,.00055],cachedMaterial('cassette-mark:'+(variant<2?'amber':'red'),()=>new THREE.MeshStandardMaterial({color:variant<2?0xe17025:0xa94444,roughness:.42})),'Contrasting reel tape clamp rotating with hub',wheel,.00015);mark.castShadow=false;}
    const layers=geometry('cassette-tape-layers',()=>{const parts=[];for(let j=0;j<13;j++){const g=new THREE.TorusGeometry(.0088+j*.00095,.00006,4,48);g.rotateX(Math.PI/2);g.translate(0,.00203,0);parts.push(g);}const g=mergeGeometries(parts);for(const part of parts)part.dispose();return g;});
    mesh(layers,V(),cachedMaterial('cassette-tape-layers',()=>new THREE.MeshStandardMaterial({color:0x8c6133,roughness:.57})),'Visible concentric tape winding layers',tape,false);
    if(deck!==null)wheel.traverse(part=>{if(part.isMesh)part.castShadow=false;});
    if(deck!==null)reels.push({wheel,tape,deck,index});
  }
  // 3.81 mm wide tape reaches the open playback slot and both pinch-roller slots.
  const tapePath=[[-.023,-.019],[-.044,-.023],[-.031,-.0302],[.031,-.0302],[.044,-.023],[.023,-.019]],stripPositions=[],stripIndex=[];
  for(let i=0;i<tapePath.length-1;i++){const [ax,ay]=tapePath[i],[bx,by]=tapePath[i+1],n=stripPositions.length/3;stripPositions.push(ax,ay,-.001905,bx,by,-.001905,bx,by,.001905,ax,ay,.001905);stripIndex.push(n,n+1,n+2,n,n+2,n+3);}
  const strip=new THREE.BufferGeometry();strip.setAttribute('position',new THREE.Float32BufferAttribute(stripPositions,3));strip.setIndex(stripIndex);strip.computeVertexNormals();
  mesh(strip,V(),cachedMaterial('cassette-exposed-tape',()=>new THREE.MeshStandardMaterial({color:0x322018,roughness:.4,side:THREE.DoubleSide})),'Exposed 3.81 mm magnetic tape across the head aperture',cassette,false);
  for(const x of [-.044,.044])cylinder(V(x,-.023,0),.0022,.006,mouldMat,'Tape guide roller',cassette,'z');
  return cassette;
}
