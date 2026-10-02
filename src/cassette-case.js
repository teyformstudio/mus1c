import * as THREE from 'three';
import {buildCassette} from './cassette.js';
import {canvasTexture} from './materials.js';
import {paperMaterial} from './paper-finish.js';

const covers=[
  ['#bf654b','#fff0cf','#513549'],['#e1bd64','#35251b','#aa523e'],
  ['#559489','#f5ead3','#254956'],['#a59bc4','#292b48','#f1be8f'],
  ['#dfcdb1','#392e31','#8b4f65'],['#648dab','#f4e3c7','#293f64'],
  ['#ac5976','#f6ddba','#50324d'],['#849254','#faf0cf','#384f44'],
  ['#d98f50','#302d3f','#f1d89f'],['#b7c5bb','#29484a','#ae7052'],
  ['#7b689d','#f7ddac','#b47786'],['#d6ab9f','#473a48','#947858']
];
const collectionTitles=['UNDERWORLD','MOBY','THE PRODIGY','NIGHT DRIVE','DUB MIX','ORBITAL','MASSIVE ATTACK','LEFTFIELD','APHEX TWIN','PORTISHEAD','CHEMICAL BROS','AFTER HOURS'];
export function cassetteCoverPalette(title,variant=2){
  const known=collectionTitles.indexOf(title),hash=Array.from(title||'MIX').reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,variant);
  return covers[known<0?hash%covers.length:known];
}

// The same 112 x 71 x 17.5 mm closed case is used on the desk and in storage.
export function buildCassetteCase(api,parent,position,{title,variant=2}={}){
  const {V,group,box,mesh,mat,label,cylinder}=api;
  const root=group(title+' cassette case',parent,position),w=.112,h=.0175,d=.071;
  root.userData.rigidAssembly=true;
  box(V(0,.001,0),[w,.002,d],mat.black,'Cassette case bottom',root,.0004);
  for(const [x,z,ww,dd]of [[0,d/2,w,.001],[0,-d/2,w,.001],[-w/2,0,.001,d],[w/2,0,.001,d]])box(V(x,h/2,z),[ww,h,dd],mat.clear,'Clear cassette case wall',root,.0003);
  box(V(0,h,0),[w,.0012,d],mat.clear,'Closed cassette case lid',root,.0004);
  const cassette=buildCassette(api,root,V(0,.0088,0),{title,variant});cassette.rotation.x=-Math.PI/2;
  cassette.traverse(part=>{if(part.name==='Rotating cassette reel')part.userData.dynamic=false;});
  const [paper,ink,accent]=cassetteCoverPalette(title,variant);
  const coverTexture=canvasTexture(896,544,(c,w,h)=>{
    c.fillStyle=paper;c.fillRect(0,0,w,h);
    c.save();c.beginPath();c.rect(0,142,w,295);c.clip();c.strokeStyle=accent;c.lineWidth=5;
    for(let i=0;i<19;i++){c.beginPath();for(let x=0;x<=w;x+=8){const y=170+i*13+Math.sin(x*.016+i*.35+variant)*42;if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();}c.restore();
    c.fillStyle=ink;c.font='700 66px Arial';c.textAlign='left';c.fillText(title,34,99,w-68);
    c.font='600 25px Arial';c.fillText('STEREO  /  ELECTRONIC MUSIC',34,481,w-68);
    c.font='500 19px Arial';c.fillText('SIDE A  ·  SIDE B                 ANALOG COLLECTION',34,516,w-68);
  });
  const insertMaterial=paperMaterial({map:coverTexture,roughness:.75,coating:.04});
  const insert=mesh(new THREE.PlaneGeometry(w-.003,d-.004),V(0,.0161,0),insertMaterial,'Coloured printed J-card beneath the clear lid',root,false);insert.rotation.x=-Math.PI/2;
  root.userData.coverColour=paper;
  label(title,V(0,.0088,d/2+.0007),w-.004,.012,{color:ink,background:paper},root);
  for(const x of [-.050,.050]){const hinge=cylinder(V(x,.010,-d/2),.0022,.010,mat.clear,'Cassette case hinge pin',root);hinge.rotation.z=Math.PI/2;}
  return root;
}

export function cloneCassetteCase(api,source,parent,position){
  const clone=source.clone(true);clone.position.copy(position);parent.add(clone);
  clone.traverse(part=>{if(part.isMesh)api.all.push(part);});
  return clone;
}
