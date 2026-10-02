import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {labelMaterial,canvasTexture} from './materials.js';

export function geometryTools({scene,refCamera,config,mat}){
  const assembly=new THREE.Group();assembly.name='Procedural tabletop reconstruction';scene.add(assembly);
  const hero=new THREE.Group();hero.name='Working double cassette recorder';hero.position.fromArray(config.heroPosition||[0,0,0]);assembly.add(hero);
  const all=[],solids=[],interactive=[],V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const geometries=new Map();
  function geometry(key,create){if(!geometries.has(key))geometries.set(key,create());return geometries.get(key);}
  const materials=new Map(),labelTextures=new Map();
  function cachedMaterial(key,create){if(!materials.has(key))materials.set(key,create());return materials.get(key);}
  function releaseConstructionCaches(){geometries.clear();materials.clear();labelTextures.clear();}
  function at(u,v,axis='z',value=0){const dir=V(u/config.width*2-1,1-v/config.height*2,.5).unproject(refCamera).sub(refCamera.position).normalize();return refCamera.position.clone().addScaledVector(dir,(value-refCamera.position[axis])/dir[axis]);}
  function group(name,parent=assembly,p=V()){const g=new THREE.Group();g.name=name;g.position.copy(p);parent.add(g);return g;}
  function mesh(geo,p,material,name,parent=hero,shadow=true){const m=new THREE.Mesh(geo,material);m.name=name;m.position.copy(p);parent.add(m);m.castShadow=shadow&&!material.transparent;m.receiveShadow=true;all.push(m);return m;}
  function box(p,size,material,name,parent=hero,r=.001){return mesh(geometry('box:'+size+':'+r,()=>r?new RoundedBoxGeometry(...size,r<=.0004?1:2,r):new THREE.BoxGeometry(...size)),p,material,name,parent);}
  function tube(a,b,r,material,name,parent=hero){const delta=b.clone().sub(a),m=mesh(new THREE.CylinderGeometry(r,r,delta.length(),10),a.clone().add(b).multiplyScalar(.5),material,name,parent);m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return m;}
  function torus(p,r,t,material,name,parent=hero,axis='z',arc=Math.PI*2){const m=mesh(new THREE.TorusGeometry(r,t,10,72,arc),p,material,name,parent);if(axis==='y')m.rotation.x=Math.PI/2;return m;}
  function cylinder(p,r,h,material,name,parent=hero,axis='y',rt=r){const m=mesh(geometry('cylinder:'+rt+':'+r+':'+h,()=>new THREE.CylinderGeometry(rt,r,h,64)),p,material,name,parent);if(axis==='z')m.rotation.x=Math.PI/2;return m;}
  function lathe(points,p,material,name,parent=assembly){return mesh(new THREE.LatheGeometry(points.map(q=>new THREE.Vector2(...q)),80),p,material,name,parent);}
  function label(text,p,w,h,options={},parent=hero,axis='z'){const m=mesh(new THREE.PlaneGeometry(w,h),p,labelMaterial(text,{...options,aspect:w/h,textureCache:labelTextures}),text,parent,false);if(axis==='y')m.rotation.x=-Math.PI/2;return m;}
  function screw(p,parent=hero){cylinder(p,.002,.001,mat.chrome,'Cross head screw',parent,'z');for(const axis of ['x','y']){const a=p.clone(),b=p.clone();a[axis]-=.0012;b[axis]+=.0012;a.z+=p.z<0?-.0007:.0007;b.z+=p.z<0?-.0007:.0007;tube(a,b,.00018,mat.rubber,'Screw slot',parent);}}
  const contactMap=canvasTexture(128,128,(ctx,w,h)=>{const g=ctx.createRadialGradient(64,64,9,64,64,64);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(.5,'rgba(0,0,0,.3)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);});
  function contact(p,rx,rz,opacity=.29){const m=mesh(new THREE.PlaneGeometry(rx*2,rz*2),V(p.x,.0005,p.z),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity,depthWrite:false,toneMapped:false}),'Soft contact shadow',assembly,false);m.rotation.x=-Math.PI/2;m.receiveShadow=false;}
  function radiusForPixels(center,pixels){let lo=0,hi=.3;for(let k=0;k<22;k++){const r=(lo+hi)/2;let min=Infinity,max=-Infinity;for(let i=0;i<48;i++){const t=i/48*Math.PI*2,p=center.clone().add(V(r*Math.cos(t),0,r*Math.sin(t))).project(refCamera);min=Math.min(min,p.x);max=Math.max(max,p.x);}if((max-min)*config.width/4>pixels)hi=r;else lo=r;}return (lo+hi)/2;}
  function intersects(a,b){if(Math.abs(a.center.y-b.center.y)>=a.half.y+b.half.y-.0005)return false;const axes=[V(Math.cos(a.yaw),0,-Math.sin(a.yaw)),V(Math.sin(a.yaw),0,Math.cos(a.yaw)),V(Math.cos(b.yaw),0,-Math.sin(b.yaw)),V(Math.sin(b.yaw),0,Math.cos(b.yaw))],delta=a.center.clone().sub(b.center);for(const axis of axes){const extent=a.half.x*Math.abs(axis.dot(axes[0]))+a.half.z*Math.abs(axis.dot(axes[1]))+b.half.x*Math.abs(axis.dot(axes[2]))+b.half.z*Math.abs(axis.dot(axes[3]));if(Math.abs(delta.dot(axis))>=extent-.0005)return false;}return true;}
  function auditSolids(){const collisions=[];for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++)if(intersects(solids[i],solids[j]))collisions.push([solids[i].name,solids[j].name]);return {collisions,physicalObjects:solids.length};}
  return {scene,refCamera,config,mat,assembly,hero,all,solids,interactive,V,at,group,mesh,box,tube,torus,cylinder,lathe,label,screw,contact,radiusForPixels,auditSolids,geometry,cachedMaterial,releaseConstructionCaches};
}

export function perforatedGrille(radius){
  const positions=[],indices=[],pitch=.0035,side=pitch/Math.sqrt(3),hole=.00082;
  const depth=r=>.0075*(1-Math.min(1,r*r/(radius*radius)));
  const point=(x,y,z)=>{positions.push(x,y,z);return positions.length/3-1;};
  for(let row=-40;row<=40;row++)for(let col=-40;col<=40;col++){
    const cx=col*pitch+(row%2?pitch/2:0),cy=row*pitch*Math.sqrt(3)/2;if(Math.hypot(cx,cy)>radius-side*1.15)continue;
    const outer=t=>{const sector=Math.floor(t/(Math.PI/3)),u=(t-sector*Math.PI/3)/(Math.PI/3);return [cx+side*((1-u)*Math.cos(sector*Math.PI/3+Math.PI/6)+u*Math.cos((sector+1)*Math.PI/3+Math.PI/6)),cy+side*((1-u)*Math.sin(sector*Math.PI/3+Math.PI/6)+u*Math.sin((sector+1)*Math.PI/3+Math.PI/6))];};
    for(let j=0;j<12;j++){const a=j/12*Math.PI*2,b=(j+1)/12*Math.PI*2,o=outer(a),q=outer(b),ix=cx+hole*Math.cos(a+Math.PI/6),iy=cy+hole*Math.sin(a+Math.PI/6),jx=cx+hole*Math.cos(b+Math.PI/6),jy=cy+hole*Math.sin(b+Math.PI/6);const ids=[point(o[0],o[1],depth(Math.hypot(...o))),point(q[0],q[1],depth(Math.hypot(...q))),point(ix,iy,depth(Math.hypot(ix,iy))),point(jx,jy,depth(Math.hypot(jx,jy)))];indices.push(ids[0],ids[1],ids[2],ids[1],ids[3],ids[2]);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
