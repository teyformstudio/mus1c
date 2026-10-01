import * as THREE from 'three';

export async function loadSceneTextures(assets,maximumAnisotropy=8){
  const loader=new THREE.TextureLoader();
  const textures=await Promise.all([assets.posters,...assets.clubPosters].map(async url=>{
    const texture=await loader.loadAsync(url);
    texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,maximumAnisotropy);
    return texture;
  }));
  return {posterTexture:textures[0],clubPosterTextures:textures.slice(1)};
}
