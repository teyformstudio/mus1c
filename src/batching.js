import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Each prop keeps useful bounds. Moving doors and reels own their rigid details.
export function batchStatic(api){
  const {assembly,all,interactive}=api;
  assembly.updateMatrixWorld(true);
  const controls=new Set(interactive),sets=new Map(),removed=new Set(),created=[];
  function owner(mesh){
    let scope=assembly;
    for(let p=mesh.parent;p&&p!==assembly;p=p.parent){
      if(p.userData.dynamic)return p;
      if(mesh.material.transparent&&p.userData.rigidAssembly)return p;
      if(p.parent===assembly)scope=p;
    }
    return scope;
  }
  for(const mesh of all){
    if(mesh.isMarchingCubes||mesh.isInstancedMesh||mesh.userData.dynamic||mesh.userData.keepSeparate||controls.has(mesh)||mesh.material.isShaderMaterial||mesh.material.transmission>0)continue;
    const parent=owner(mesh);
    if(mesh.material.transparent&&!parent.userData.rigidAssembly&&!parent.userData.dynamic)continue;
    const key=[parent.uuid,mesh.material.uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder].join(':');
    if(!sets.has(key))sets.set(key,{parent,material:mesh.material,meshes:[]});
    sets.get(key).meshes.push(mesh);
  }
  for(const {parent,material,meshes}of sets.values()){
    if(meshes.length<2)continue;
    const inverse=new THREE.Matrix4().copy(parent.matrixWorld).invert();
    const geometries=meshes.map(mesh=>{
      const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld));
      if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
      return geometry;
    });
    const geometry=mergeGeometries(geometries);
    for(const part of geometries)part.dispose();
    if(!geometry)continue;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const merged=new THREE.Mesh(geometry,material);
    merged.name='Rigid details of '+parent.name;merged.userData.sourceNames=meshes.map(mesh=>mesh.name);
    merged.castShadow=meshes[0].castShadow;merged.receiveShadow=meshes[0].receiveShadow;merged.renderOrder=meshes[0].renderOrder;
    parent.add(merged);created.push(merged);
    for(const mesh of meshes){mesh.removeFromParent();removed.add(mesh);}
  }
  const kept=all.filter(mesh=>!removed.has(mesh));
  all.splice(0,all.length,...kept,...created);
  const used=new Set(all.map(mesh=>mesh.geometry));
  for(const mesh of removed)if(!used.has(mesh.geometry))mesh.geometry.dispose();
  return {batchedParts:removed.size,staticBatches:created.length};
}

export function freezeStaticTransforms(scene){
  scene.updateMatrixWorld(true);
  scene.traverse(object=>{if(!object.userData.dynamic)object.matrixAutoUpdate=false;});
  // The viewer updates world transforms once, before both render passes.
  // Prevent WebGLRenderer from repeating the full tree walk for each pass.
  scene.matrixWorldAutoUpdate=false;
}
