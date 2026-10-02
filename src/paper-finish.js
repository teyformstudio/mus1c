import * as THREE from 'three';

export function paperMaterial({map,color=0xffffff,roughness=.78,coating=0}={}){
  return new THREE.MeshPhysicalMaterial({map:map??null,color,roughness,metalness:0,ior:1.47,specularIntensity:.7,
    clearcoat:coating,clearcoatRoughness:.55,side:THREE.DoubleSide});
}
