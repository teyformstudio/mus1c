import * as THREE from 'three';
import {buildCassette} from './cassette.js';

// The same 112 x 71 x 17.5 mm closed case is used on the desk and in storage.
export function buildCassetteCase(api,parent,position,{title,variant=2}={}){
  const {V,group,box,mat,label,cylinder}=api;
  const root=group(title+' cassette case',parent,position),w=.112,h=.0175,d=.071;
  box(V(0,.001,0),[w,.002,d],mat.black,'Cassette case bottom',root,.0004);
  for(const [x,z,ww,dd]of [[0,d/2,w,.001],[0,-d/2,w,.001],[-w/2,0,.001,d],[w/2,0,.001,d]])box(V(x,h/2,z),[ww,h,dd],mat.clear,'Clear cassette case wall',root,.0003);
  box(V(0,h,0),[w,.0012,d],mat.clear,'Closed cassette case lid',root,.0004);
  const cassette=buildCassette(api,root,V(0,.0088,0),{title,variant});cassette.rotation.x=-Math.PI/2;
  cassette.traverse(part=>{if(part.name==='Rotating cassette reel')part.userData.dynamic=false;});
  const ink=['#d5ccbb','#d1d3ce','#ddd4e8','#d8e6df','#e5d0cb'][variant],paper=['#34251e','#272726','#221521','#20312f','#30232a'][variant];
  label(title,V(0,.0088,d/2+.0007),w-.004,.012,{color:ink,background:paper},root);
  label(title,V(0,.0154,-.020),.090,.008,{color:ink,background:paper},root,'y');
  for(const x of [-.050,.050]){const hinge=cylinder(V(x,.010,-d/2),.0022,.010,mat.clear,'Cassette case hinge pin',root);hinge.rotation.z=Math.PI/2;}
  return root;
}

export function cloneCassetteCase(api,source,parent,position){
  const clone=source.clone(true);clone.position.copy(position);parent.add(clone);
  clone.traverse(part=>{if(part.isMesh)api.all.push(part);});
  return clone;
}
