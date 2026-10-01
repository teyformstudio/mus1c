import * as THREE from 'three';

export async function loadSceneTextures(assets,maximumAnisotropy=8){
  const loader=new THREE.TextureLoader();
  const inserts=Object.entries(assets.gumInserts||{}),clubs=assets.clubPosters||[];
  const textures=await Promise.all([assets.posters,...clubs,...inserts.map(([,url])=>url)].map(async url=>{
    const texture=await loader.loadAsync(url);
    texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,maximumAnisotropy);
    return texture;
  }));
  return {posterTexture:textures[0],clubPosterTextures:textures.slice(1,1+clubs.length),gumInsertTextures:Object.fromEntries(inserts.map(([name],i)=>[name,textures[1+clubs.length+i]]))};
}
