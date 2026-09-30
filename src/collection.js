import * as THREE from 'three';
import {buildCassetteCase,cloneCassetteCase} from './cassette-case.js';
import {clubGraphicMaterial} from './materials.js';

export function buildCollection(api){
  const {V,box,mesh,group,mat,assembly,solids}=api;
  const rows=3,columns=12,pitch=.022,rowPitch=.126,wall=.010,w=columns*pitch+wall*2,h=rows*rowPitch+wall,d=.092;
  const position=V(1.10,0,-.340),rack=group('Three row cassette storage rack',assembly,position);
  const walnut=mat.wood.clone();walnut.color.setHex(0x3b281d);walnut.clearcoat=.22;walnut.roughness=.60;
  box(V(0,h/2,-d/2+.003),[w,h,.006],walnut,'Cassette rack solid back',rack,.001);
  for(const x of [-w/2+wall/2,w/2-wall/2])box(V(x,h/2,0),[wall,h,d],walnut,'Cassette rack side wall',rack,.001);
  for(let row=0;row<=rows;row++)box(V(0,wall/2+row*rowPitch,0),[w-wall*2,wall,d],walnut,'Horizontal shelf supporting cassette cases',rack,.001);
  const titles=['UNDERWORLD','MOBY','THE PRODIGY','NIGHT DRIVE','DUB MIX','ORBITAL','MASSIVE ATTACK','LEFTFIELD','APHEX TWIN','PORTISHEAD','CHEMICAL BROS','AFTER HOURS'];
  const masters=new Map(),slots=[];
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const key=(col+row*4)%titles.length,variant=2+(key%3),p=V(-w/2+wall+pitch*(col+.5)+.0088,wall+row*rowPitch+.056,0);
    let cassette;if(masters.has(key))cassette=cloneCassetteCase(api,masters.get(key),rack,p);else{cassette=buildCassetteCase(api,rack,p,{title:titles[key],variant});masters.set(key,cassette);}
    cassette.rotation.z=Math.PI/2;
    slots.push({row,col,bottom:wall+row*rowPitch,top:wall+row*rowPitch+.112,centreX:p.x-.0088});
    if(col<columns-1)box(V(-w/2+wall+pitch*(col+1),wall+row*rowPitch+.015,.028),[.0013,.030,.023],walnut,'Low cassette slot divider',rack,.0002);
  }
  solids.push({name:'cassette rack',center:position.clone().add(V(0,h/2,0)),half:V(w/2,h/2,d/2),yaw:0});
  api.collectionAudit=()=>({cassetteRack:{rows,columns,cases:slots.length,width:w,height:h,depth:d,position:position.toArray(),caseDimensions:[.112,.071,.0175],caseClearance:pitch-.0181,rowClearance:rowPitch-.112-wall,contained:slots.every(s=>Math.abs(s.centreX)+.00905<w/2-wall&&s.top<=h-wall+.0001)},additionalClubPosters:4,photographicClubPosters:2});

  const posters=[
    {name:'After Hours photographic DJ poster',side:0,along:1.245,y:.62,w:.25,h:.375,photo:0},
    {name:'Jungle photographic dance floor poster',side:0,along:1.730,y:.49,w:.26,h:.390,photo:1},
    {name:'Acid Frequency graphic club poster',side:0,along:2.125,y:.73,w:.25,h:.375,graphic:0},
    {name:'Breakbeat Sequence graphic club poster',side:1,along:1.08,y:.50,w:.22,h:.330,graphic:1}
  ];
  for(const p of posters){
    const out=p.side?api.wallRight:api.wallNormal,along=p.side?api.wallNormal:api.wallRight,position=api.roomCorner.clone().addScaledVector(along,p.along).addScaledVector(out,.001).setY(p.y),angle=api.roomYaw+(p.side?Math.PI/2:0);
    const edge=box(position,[p.w,p.h,.0007],mat.rubber,p.name+' paper',api.backdrop,.00015);edge.rotation.y=angle;
    const texture=api.clubPosterTextures?.[p.photo],material=texture?new THREE.MeshStandardMaterial({map:texture,roughness:.96,metalness:0,side:THREE.DoubleSide}):clubGraphicMaterial(p.graphic??p.photo);
    const geo=new THREE.PlaneGeometry(p.w-.001,p.h-.001);geo.rotateY(angle);mesh(geo,position.clone().addScaledVector(out,.0008),material,p.name+' print',api.backdrop,false);
    for(const dx of [-p.w/2+.014,p.w/2-.014]){const tack=mesh(new THREE.SphereGeometry(.0013,8,6),position.clone().addScaledVector(along,dx).addScaledVector(out,.0012).add(V(0,p.h/2-.014,0)),mat.metal,'Poster pin',api.backdrop);tack.scale.z=.35;}
  }
  return rack;
}
