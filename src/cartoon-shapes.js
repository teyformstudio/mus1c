import * as THREE from 'three';

// Alternatives are cached once. Restoring the main view restores exact originals.
export function createCartoonShapes(model,config={}){
  const assembly=model?.assembly,hero=model?.hero,groups=[],rounded=[],emitters=[];
  let enabled=false,prepared=false;
  function add(root,factor,lift=false){if(root)groups.push({root,scale:root.scale.clone(),position:root.position.clone(),factor:new THREE.Vector3(...factor),lift});}
  add(hero,[1.045,.96,1.22]);
  add(assembly?.getObjectByName('Animated lava lamp'),[1.14,1.02,1.14]);
  const lamp=assembly?.getObjectByName('Black metal desk lamp');add(lamp,[1.08,1,1.08]);
  add(assembly?.getObjectByName('Hot coffee in a glazed ceramic cup'),[1.08,.96,1.08]);
  assembly?.traverse(root=>{
    if(!root.isGroup||!/cassette case$/i.test(root.name))return;
    for(let p=root.parent;p;p=p.parent)if(p.name==='Three row cassette storage rack')return;
    add(root,[1.035,1.30,1.035],true);
  });
  if(lamp)for(const name of ['Extended warm desk lamp emitter','Soft desk lamp shadow']){
    const light=assembly.parent?.getObjectByName(name);if(light)emitters.push({light,position:light.position.clone(),offset:light.position.clone().sub(lamp.position)});
  }
  function prepare(){
    if(prepared||!hero)return;prepared=true;hero.updateWorldMatrix(true,true);
    const inverse=new THREE.Matrix4().copy(hero.matrixWorld).invert(),point=new THREE.Vector3();
    const width=config.radioWidth??.58,height=config.radioHeight??.17,depth=config.radioDepth??.11,radius=.018;
    hero.traverse(mesh=>{
      if(!mesh.isMesh||mesh.isInstancedMesh)return;
      if(!(mesh.userData.sourceNames??[mesh.name]).some(name=>/cabinet|fascia|side cover|service cover/i.test(name)))return;
      const original=mesh.geometry,geometry=original.clone(),positions=geometry.attributes.position;
      const toHero=new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),fromHero=toHero.clone().invert();let changed=false;
      for(let i=0;i<positions.count;i++){
        point.fromBufferAttribute(positions,i).applyMatrix4(toHero);
        if(point.z< -depth-.006||point.z>.007||point.y<.007||point.y>height+.002)continue;
        const x=THREE.MathUtils.clamp(point.x,-width/2+radius,width/2-radius),y=THREE.MathUtils.clamp(point.y,.008+radius,height-radius);
        const dx=point.x-x,dy=point.y-y,length=Math.hypot(dx,dy);
        if(Math.abs(dx)<1e-7||Math.abs(dy)<1e-7||length<=radius)continue;
        point.x=x+dx*radius/length;point.y=y+dy*radius/length;point.applyMatrix4(fromHero);positions.setXYZ(i,point.x,point.y,point.z);changed=true;
      }
      if(changed){geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();rounded.push({mesh,original,geometry});}else geometry.dispose();
    });
  }
  function setEnabled(value){
    value=!!value;if(enabled===value)return false;if(value)prepare();enabled=value;
    for(const item of groups){
      item.root.scale.copy(item.scale);item.root.position.copy(item.position);
      if(enabled){item.root.scale.multiply(item.factor);if(item.lift)item.root.position.y*=item.factor.y;}
      item.root.updateMatrix();
    }
    for(const item of rounded)item.mesh.geometry=enabled?item.geometry:item.original;
    for(const item of emitters){item.light.position.copy(enabled?lamp.position.clone().add(item.offset.clone().multiply(new THREE.Vector3(1.08,1,1.08))):item.position);item.light.updateMatrix();}
    assembly?.updateMatrixWorld(true);assembly?.parent?.updateMatrixWorld(true);return true;
  }
  return {setEnabled,audit:()=>({cartoonShapes:enabled,cartoonShapeGroups:groups.length,cartoonRoundedMeshes:rounded.length}),dispose(){setEnabled(false);for(const item of rounded)item.geometry.dispose();}};
}
