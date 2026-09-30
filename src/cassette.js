import * as THREE from 'three';
import {canvasTexture} from './materials.js';

// CC0 moulded contour by Oday Abuzaeed / Poly Haven. Fresh surface finishes,
// print, spindle apertures, guides and independently rotating reels are authored here.
export function prepareCassette(source){
  let original;source.traverse(m=>{if(m.isMesh)original=m;});
  const geo=original.geometry.clone();geo.rotateX(-Math.PI/2);geo.computeBoundingBox();
  const center=geo.boundingBox.getCenter(new THREE.Vector3()),size=geo.boundingBox.getSize(new THREE.Vector3());
  geo.translate(-center.x,-center.y,-center.z);geo.scale(.1004/size.x,.0638/size.y,.0127/size.z);
  return {geo,material:original.material,finishes:new Map()};
}
const styles=[
 {name:'Amber chrome C60',shell:0xb96515,ink:'#392512',paper:'#eddbc1',stripe:'#e99625',title:'CHROME',length:'60',hub:0xe8d4a6},
 {name:'Smoke normal C90',shell:0x343b43,ink:'#202938',paper:'#e6e7df',stripe:'#dc8c35',title:'NORMAL',length:'90',hub:0xd6dbd7},
 {name:'Underworld black C90',shell:0x20222b,ink:'#ddd9eb',paper:'#33303e',stripe:'#9883b2',title:'UNDERWORLD',length:'90',hub:0xc9c8d3},
 {name:'Moby ivory C60',shell:0xd3d4ca,ink:'#203536',paper:'#f1f1e8',stripe:'#66aaa7',title:'MOBY',length:'60',hub:0xf1ede1},
 {name:'Prodigy graphite C90',shell:0x4b474b,ink:'#242126',paper:'#dedbd5',stripe:'#af5465',title:'THE PRODIGY',length:'90',hub:0xd3d0c4},
];
function freshMaterial(api,variant){
  if(api.cassetteAsset.finishes.has(variant))return api.cassetteAsset.finishes.get(variant);
  const style=styles[variant],m=new THREE.MeshPhysicalMaterial({color:style.shell,roughness:.31,metalness:.015,clearcoat:.55,clearcoatRoughness:.22,side:THREE.DoubleSide});
  m.name='Fresh '+style.name;
  // Cut the spindle and inspection apertures through both faces of the donor mesh.
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCassettePos;').replace('#include <begin_vertex>','#include <begin_vertex>\nvCassettePos=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCassettePos;').replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vCassettePos.xy-vec2(0.,.0005);
      if(length(p-vec2(-.023,0.))<.00735||length(p-vec2(.023,0.))<.00735||(abs(p.x)<.0115&&abs(p.y)<.0045))discard;
    `);
  };
  m.customProgramCacheKey=()=> 'fresh-cassette-through-apertures-v2';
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
  const {V,group,mesh,cylinder,torus,box,label,mat}=api,style=styles[variant],shellMat=freshMaterial(api,variant);
  const mouldMat=shellMat.clone();mouldMat.onBeforeCompile=()=>{};mouldMat.customProgramCacheKey=()=> 'fresh-solid-mould';
  const cassette=group(style.name+' · 100.4 × 63.8 × 12.7 mm',parent,position);
  mesh(api.cassetteAsset.geo,V(),shellMat,'Clean moulded cassette shell with real thickness',cassette);
  api.cassetteVariations=[...api.cassetteAsset.finishes.keys()].map(i=>styles[i].name);
  // The centre seam, screws and reinforcing ribs are geometry, not an aged bitmap.
  for(const x of [-.0499,.0499]){
    box(V(x,0,0),[.00045,.057,.0003],mat.rubber,'Join between two cassette shell halves',cassette,.0001);
    for(let k=0;k<5;k++)box(V(x, .009+k*.003,.003),[.0005,.0007,.006],shellMat,'Moulded grip rib',cassette,.0001);
  }
  for(const z of [-.00575,.00575]){
    const print=mesh(new THREE.PlaneGeometry(.087,.0155),V(0,.020,z),printedLabel(style,title,z>0?'A':'B'),'New crisp cassette label',cassette,false);
    if(z<0)print.rotation.y=Math.PI;
    for(const x of [-.044,.044])for(const y of [-.026,.026]){
      cylinder(V(x,y,z),.00105,.0006,mat.metal,'Cassette shell fastening screw',cassette,'z');
      box(V(x,y,z+(z>0?.00035:-.00035)),[.0013,.00016,.00012],mat.rubber,'Cassette screw slot',cassette,0);
    }
    const window=box(V(0,.0005,z),[.023,.009,.00035],new THREE.MeshPhysicalMaterial({color:0xa4b5ba,transparent:true,opacity:.20,roughness:.08,clearcoat:1,depthWrite:false}),'Clear tape inspection window',cassette,.00025);
    window.castShadow=false;
    label(style.length==='60'?'HIGH BIAS · 70 μs':'NORMAL BIAS · 120 μs',V(0,-.020,z+(z>0?.0001:-.0001)),.066,.004,{color:variant===2?'#c9c1d2':'#7c705f'},cassette);
  }
  for(const [index,x] of [[0,-.023],[1,.023]]){
    const wheel=group('Rotating cassette reel',cassette,V(x,.0005,0));wheel.userData.dynamic=true;
    const tape=cylinder(V(),.021,.0039,new THREE.MeshStandardMaterial({color:0x362517,roughness:.53}),'Wound magnetic tape inside cassette',wheel,'z');
    const hubMat=new THREE.MeshStandardMaterial({color:style.hub,roughness:.36,metalness:0});
    for(const z of [-.0046,.0046]){
      cylinder(V(0,0,z),.0061,.0010,hubMat,'Moulded plastic reel hub',wheel,'z');
      cylinder(V(0,0,z+(z>0?.0006:-.0006)),.0025,.0004,mat.rubber,'Open spindle centre',wheel,'z');
      for(let tooth=0;tooth<6;tooth++){const a=tooth*Math.PI/3,m=box(V(Math.cos(a)*.0043,Math.sin(a)*.0043,z+(z>0?.00055:-.00055)),[.0012,.0018,.0007],hubMat,'Reel drive tooth',wheel,.00015);m.rotation.z=a;}
      torus(V(x,.0005,z+(z>0?.0007:-.0007)),.00745,.00045,shellMat,'Reinforced spindle opening',cassette);
    }
    // Open cylinders give the aperture walls actual depth.
    const guide=mesh(new THREE.CylinderGeometry(.00735,.00735,.0105,36,1,true),V(x,.0005,0),mouldMat,'Deep spindle guide wall',cassette);guide.rotation.x=Math.PI/2;
    if(deck!==null)reels.push({wheel,tape,deck,index});
  }
  for(const x of [-.041,-.019,0,.019,.041])cylinder(V(x,-.027,0),.00145,.0065,mat.rubber,'Tape head guide opening',cassette,'z');
  return cassette;
}
