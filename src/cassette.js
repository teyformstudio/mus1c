import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {canvasTexture} from './materials.js';
import {createDeckGlassMaterial} from './deck-glass.js';

// Procedural shells, print, exposed tape and independently rotating reels.
const styles=[
 {name:'TDK D60 black normal bias',shell:0x202125,ink:'#262829',paper:'#e2decf',stripe:'#c15036',title:'TDK  D',length:'60',type:'I',hub:0xe6e3d7,splitWindow:true},
 {name:'Maxell UD II 90 light grey high bias',shell:0xbbbbb3,ink:'#323432',paper:'#f2efdd',stripe:'#b42932',title:'maxell  UD II',length:'90',type:'II',hub:0xf1efde},
 {name:'Underworld black C90',shell:0x20222b,ink:'#ddd9eb',paper:'#33303e',stripe:'#9883b2',title:'UNDERWORLD',length:'90',type:'I',hub:0xc9c8d3},
 {name:'Moby ivory C60',shell:0xd3d4ca,ink:'#203536',paper:'#f1f1e8',stripe:'#66aaa7',title:'MOBY',length:'60',type:'II',hub:0xf1ede1},
 {name:'Prodigy graphite C90',shell:0x4b474b,ink:'#242126',paper:'#dedbd5',stripe:'#af5465',title:'THE PRODIGY',length:'90',type:'I',hub:0xd3d0c4},
];
function freshMaterial(api,variant){
  if(api.cassetteAsset.finishes.has(variant))return api.cassetteAsset.finishes.get(variant);
  const style=styles[variant],m=new THREE.MeshPhysicalMaterial({color:style.shell,roughness:.31,metalness:.015,clearcoat:.55,clearcoatRoughness:.22,side:THREE.DoubleSide});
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
    c.font='500 24px Arial';c.textAlign='left';c.fillText('HIGH FIDELITY  /  TYPE '+style.type+' · C'+style.length,122,151);
    c.strokeStyle=style.ink;c.globalAlpha=.28;c.lineWidth=2;c.strokeRect(3,3,w-6,h-6);
  });
  return new THREE.MeshStandardMaterial({map:tex,roughness:.62,metalness:0,side:THREE.DoubleSide});
}

// A closed moulding with three large solid faces. The shallow radial seams
// change its surface relief; they never cut holes through the plastic.
function solidReelHub(){
  const count=96,rings=7,positions=[],colors=[],uvs=[],indices=[],smooth=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  for(const side of [1,-1])for(let ring=0;ring<rings;ring++)for(let i=0;i<count;i++){
    const angle=i/count*Math.PI*2,tooth=Math.abs(Math.atan2(Math.sin(angle*6),Math.cos(angle*6))/6);
    const inner=.00265+.0008*smooth((tooth-.13)/.045),r=[inner,.00385,.00445,.00770,.00835,.00900,.00910][ring];
    const seam=Math.abs(Math.atan2(Math.sin(3*(angle-Math.PI/3)),Math.cos(3*(angle-Math.PI/3)))/3);
    const radial=smooth((r-.00385)/.00060)*(1-smooth((r-.00770)/.00065));
    const recess=.0010*(1-smooth((seam-.035)/.13))*radial,bevel=ring===rings-1?.00015:0;
    positions.push(Math.cos(angle)*r,Math.sin(angle)*r,side*(.00470-recess-bevel));
    const index=r>.0083&&Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.08;
    colors.push(...(index?[.48,.20,.075]:[1,1,1]));uvs.push(.5+Math.cos(angle)*r/.0182,.5+Math.sin(angle)*r/.0182);
  }
  const face=count*rings;
  for(let side=0;side<2;side++)for(let ring=0;ring<rings-1;ring++)for(let i=0;i<count;i++){
    const a=side*face+ring*count+i,b=side*face+ring*count+(i+1)%count,c=a+count,d=b+count;
    if(side===0)indices.push(a,c,b,b,c,d);else indices.push(a,b,c,b,d,c);
  }
  for(const ring of [0,rings-1])for(let i=0;i<count;i++){
    const a=ring*count+i,b=ring*count+(i+1)%count,c=a+face,d=b+face;
    if(ring===0)indices.push(a,b,c,b,d,c);else indices.push(a,c,b,b,c,d);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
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
  if(style.splitWindow){
    for(const x of [-.023,.023]){const hole=new THREE.Path();hole.absarc(x,.0005,.0163,0,Math.PI*2,true);outline.holes.push(hole);}
    const gauge=new THREE.Path();gauge.moveTo(-.0057,-.008);gauge.lineTo(-.0057,.008);gauge.lineTo(.0057,.008);gauge.lineTo(.0057,-.008);gauge.closePath();outline.holes.push(gauge);
  }else{
    const hole=new THREE.Path();hole.moveTo(-.043,-.018);hole.lineTo(-.043,.018);hole.lineTo(.043,.018);hole.lineTo(.043,-.018);hole.closePath();outline.holes.push(hole);
  }
  const half=geometry('cassette-shell:'+(style.splitWindow?'split':'wide'),()=>new THREE.ExtrudeGeometry(outline,{depth:.00570,bevelEnabled:true,bevelThickness:.00025,bevelSize:.00025,bevelSegments:2,curveSegments:32}));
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
    // Real 0.9 mm moulded inserts, recessed into both shell halves. Their
    // spindle apertures stay open; the transparent areas around them have a
    // front, a back and polished bevels instead of being empty holes.
    const paneGeometry=geometry('cassette-volume-window:'+(style.splitWindow?'split':'wide'),()=>{
      const shapes=[];
      if(style.splitWindow){
        for(const x of [-.023,.023]){
          const lens=new THREE.Shape();lens.absarc(x,.0005,.01665,0,Math.PI*2);
          const spindle=new THREE.Path();spindle.absarc(x,.0005,.01035,0,Math.PI*2,true);lens.holes.push(spindle);shapes.push(lens);
        }
        const gauge=new THREE.Shape();gauge.moveTo(-.00605,-.00835);gauge.lineTo(.00605,-.00835);gauge.lineTo(.00605,.00835);gauge.lineTo(-.00605,.00835);gauge.closePath();shapes.push(gauge);
      }else{
        const pane=new THREE.Shape();pane.moveTo(-.04335,-.01835);pane.lineTo(.04335,-.01835);pane.lineTo(.04335,.01835);pane.lineTo(-.04335,.01835);pane.closePath();
        for(const x of [-.023,.023]){const spindle=new THREE.Path();spindle.absarc(x,.0005,.01035,0,Math.PI*2,true);pane.holes.push(spindle);}
        shapes.push(pane);
      }
      const g=new THREE.ExtrudeGeometry(shapes,{depth:.00070,bevelEnabled:true,bevelThickness:.00010,bevelSize:.00010,bevelSegments:2,curveSegments:48});
      g.translate(0,0,-.00035);return g;
    });
    const paneMat=cachedMaterial('cassette-window:'+variant,()=>createDeckGlassMaterial({cassette:true}));
    const pane=mesh(paneGeometry,V(0,0,z>0?.00585:-.00585),paneMat,'Solid transparent cassette window · side '+side,cassette,false);
    pane.userData.keepSeparate=true;
    label(style.type==='II'?'HIGH BIAS · 70 μs':'NORMAL BIAS · 120 μs',V(0,-.020,z+(z>0?.0001:-.0001)),.066,.004,{color:[0,2].includes(variant)?'#cbc6b6':'#59584f'},cassette);
  }
  for(const [index,x] of [[0,-.023],[1,.023]]){
    const wheel=group('Rotating cassette reel',cassette,V(x,.0005,0));wheel.userData.dynamic=true;
    const windingShape=new THREE.Shape();windingShape.absarc(0,0,.021,0,Math.PI*2);
    const windingHole=new THREE.Path();windingHole.absarc(0,0,.0096,0,Math.PI*2,true);windingShape.holes.push(windingHole);
    const windingGeo=geometry('cassette-tape-winding',()=>{const g=new THREE.ExtrudeGeometry(windingShape,{depth:.0039,bevelEnabled:false,curveSegments:48});g.rotateX(-Math.PI/2);g.translate(0,-.00195,0);return g;});
    const tape=mesh(windingGeo,V(),cachedMaterial('cassette-tape',()=>new THREE.MeshStandardMaterial({color:0x362517,roughness:.43})),'Actual annular magnetic tape winding',wheel);tape.rotation.x=Math.PI/2;
    tape.userData.dynamic=deck!==null;
    const hubMat=cachedMaterial('cassette-hub:'+style.hub,()=>new THREE.MeshStandardMaterial({color:style.hub,roughness:.36,metalness:0,vertexColors:true}));
    const hubGeo=geometry('cassette-solid-reel-hub',solidReelHub);
    mesh(hubGeo,V(),hubMat,'Continuous moulded reel hub with integral drive teeth',wheel);
    for(const z of [-.0046,.0046]){
      torus(V(x,.0005,z+(z>0?.0007:-.0007)),.0105,.00055,mouldMat,'Reinforced spindle opening',cassette);
    }
    // Open cylinders give the aperture walls actual depth.
    const guide=mesh(new THREE.CylinderGeometry(.0103,.0103,.0105,36,1,true),V(x,.0005,0),mouldMat,'Deep spindle guide wall',cassette);guide.rotation.x=Math.PI/2;
    // A printed rim index is part of the hub's colour, with no floating insert.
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
