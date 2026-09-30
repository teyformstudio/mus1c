import * as THREE from 'three';

// One physical cassette is reused in both transports and in every storage case.
// CC0 mesh by Oday Abuzaeed / Poly Haven; spindle hubs are independent geometry.
export function prepareCassette(source){
  let original;source.traverse(m=>{if(m.isMesh)original=m;});
  const geo=original.geometry.clone();geo.rotateX(-Math.PI/2);geo.computeBoundingBox();
  const center=geo.boundingBox.getCenter(new THREE.Vector3()),size=geo.boundingBox.getSize(new THREE.Vector3());
  geo.translate(-center.x,-center.y,-center.z);geo.scale(.1004/size.x,.0638/size.y,.0127/size.z);
  const material=original.material.clone();material.roughness=.49;material.metalness=0;material.side=THREE.DoubleSide;
  return {geo,material};
}
export function buildCassette(api,parent,position,{deck=null,reels=[],title=null}={}){
  const {V,group,mesh,cylinder,torus,box,label,mat}=api;
  const cassette=group('100.4 × 63.8 × 12.7 mm audio cassette',parent,position);
  mesh(api.cassetteAsset.geo,V(),api.cassetteAsset.material,'Poly Haven moulded cassette body, both faces and edges',cassette);
  for(const [index,x] of [[0,-.023],[1,.023]]){
    const wheel=group('Rotating cassette spindle and reel',cassette,V(x,.0005,.0065));wheel.userData.dynamic=true;
    const tape=cylinder(V(0,0,-.003),.010,.004,mat.rubber,'Magnetic tape reel inside shell',wheel,'z');
    cylinder(V(0,0,0),.0058,.0015,mat.brass,'Independent reel hub',wheel,'z');
    cylinder(V(0,0,.001),.002,.0007,mat.rubber,'Open spindle centre',wheel,'z');
    for(let tooth=0;tooth<6;tooth++){const a=tooth*Math.PI/3,m=box(V(Math.cos(a)*.0046,Math.sin(a)*.0046,.0011),[.0013,.0018,.001],mat.plastic,'Six reel drive teeth',wheel,.00015);m.rotation.z=a;}
    torus(V(x,.0005,.0066),.0067,.00035,mat.metal,'Moulded reel opening rim',cassette);
    if(deck!==null)reels.push({wheel,tape,deck,index});
  }
  if(title)label(title,V(0,.020,.00665),.079,.008,{color:'#252018',background:'#c7b18a'},cassette);
  return cassette;
}
