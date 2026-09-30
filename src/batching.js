import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Batch only rigid opaque parts. Doors, reels, keys, LEDs, glass and decals stay separate.
export function batchStatic(api){
  const {assembly,hero,all,interactive}=api;assembly.updateMatrixWorld(true);
  const sets=new Map(),removed=new Set(),created=[];
  for(const m of all){
    if(m.isMarchingCubes||m.material.transparent||m.material.transmission>0||interactive.includes(m))continue;
    let p=m,dynamic=false,isHero=false;while(p&&p!==assembly){if(p.userData.dynamic||p.userData.visibilityDependent)dynamic=true;if(p===hero)isHero=true;p=p.parent;}
    if(dynamic)continue;
    const key=m.material.uuid+(isHero?'hero':'props')+(m.castShadow?'cast':'no');
    if(!sets.has(key))sets.set(key,{material:m.material,parent:isHero?hero:assembly,meshes:[]});sets.get(key).meshes.push(m);
  }
  for(const set of sets.values()){
    if(set.meshes.length<2)continue;
    const geos=set.meshes.map(m=>{
      const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(new THREE.Matrix4().copy(set.parent.matrixWorld).invert().multiply(m.matrixWorld));
      if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
      return g;
    });
    const geo=mergeGeometries(geos);if(!geo){for(const g of geos)g.dispose();continue;}
    const merged=new THREE.Mesh(geo,set.material);merged.name='Rigid procedural assembly: '+set.meshes.map(m=>m.name).join(', ');merged.castShadow=set.meshes[0].castShadow;merged.receiveShadow=true;set.parent.add(merged);created.push(merged);
    for(const m of set.meshes){m.parent.remove(m);removed.add(m);}for(const g of geos)g.dispose();
  }
  const kept=all.filter(m=>!removed.has(m));all.splice(0,all.length,...kept,...created);
  return {batchedParts:removed.size,staticBatches:created.length};
}
