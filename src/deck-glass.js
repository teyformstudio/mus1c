import * as THREE from 'three';
import {createRenderState} from './render-state.js';

// A thin transparent cover keeps the dielectric reflection independent of its
// faint haze. Ordinary opacity would attenuate the Fresnel reflection twice.
export function createDeckGlassMaterial({cassette=false,casePlastic=false}={}){
  const material=new THREE.MeshPhysicalMaterial({
    color:casePlastic?0xecf3f2:cassette?0xb4ccc9:0x738e91,transparent:true,opacity:casePlastic?.10:cassette?.12:.20,roughness:casePlastic?.075:cassette?.050:.055,metalness:0,
    ior:1.49,specularIntensity:.9,envMapIntensity:casePlastic?1.05:cassette?2.5:2.1,clearcoat:0,
    depthWrite:false,premultipliedAlpha:true,side:casePlastic?THREE.DoubleSide:THREE.FrontSide,fog:false
  });
  material.name=casePlastic?'Polished clear jewel case plastic':cassette?'Polished clear moulded cassette window':'Smoky polished cassette door glazing';
  material.onBeforeCompile=shader=>{
    shader.uniforms.paneHighlightCeiling={value:casePlastic?.75:cassette?1.4:1.0};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vPanePoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPanePoint=position.xy;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vPanePoint;
      uniform float paneHighlightCeiling;
      float paneSmudge(vec2 p){
        vec2 a=(p-vec2(-.027,.016))/vec2(.016,.010);
        vec2 b=(p-vec2(.028,-.020))/vec2(.021,.009);
        return .65*exp(-dot(a,a))+.35*exp(-dot(b,b));
      }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=.024*paneSmudge(vPanePoint);`)
      .replace('#include <opaque_fragment>',`
        float paneCosine=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float paneF0=pow((ior-1.)/(ior+1.),2.);
        float paneFresnel=paneF0+(1.-paneF0)*pow(1.-paneCosine,5.);
        float paneHaze=opacity+.018*paneSmudge(vPanePoint);
        float paneAlpha=paneFresnel+(1.-paneFresnel)*paneHaze;
        diffuseColor.a=paneAlpha;
        // Compress only the optical highlights before unpremultiplying. The
        // enhanced probe must not turn a grazing pane into a white HDR emitter.
        float panePeak=dot(totalSpecular,vec3(.2126,.7152,.0722))/max(paneAlpha,.001);
        vec3 paneSpecular=totalSpecular/(1.+max(panePeak-.45,0.)/paneHighlightCeiling);
        outgoingLight=(paneSpecular+totalDiffuse*paneHaze)/max(paneAlpha,.001);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'dielectric-cassette-cover-v4';
  return material;
}

// Soft HDR cards exist only while making the optical reflection map. Their
// radiance survives the cube capture, and their edges are filtered by PMREM.
// They illuminate neither the scene nor its shadows.
export function createCassetteReflectionCards(origin,hero,refCamera){
  const cards=new THREE.Group();cards.name='Optical reflection cards';
  const width=128,height=32,data=new Uint8Array(width*height*4);
  const soft=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width;
    // Unequal panes and dark mullions retain shape after PMREM filtering.
    const seam=Math.min(Math.abs(u-.31),Math.abs(u-.73));
    const structure=.16+.84*soft((seam-.012)/.035);
    const alpha=soft(Math.min(x,width-1-x)/10)*soft(Math.min(y,height-1-y)/5)*structure*(.72+.28*u),i=(y*width+x)*4;
    data.set([255,255,255,Math.round(255*alpha)],i);
  }
  const map=new THREE.DataTexture(data,width,height);map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  const normal=new THREE.Vector3(0,0,1).applyQuaternion(hero.quaternion);
  const upperPanePoint=hero.localToWorld(new THREE.Vector3(0,.119,.012));
  const eye=refCamera?.position||hero.localToWorld(new THREE.Vector3(.25,.24,1.2));
  const upperReflection=upperPanePoint.clone().sub(eye).normalize().reflect(normal);
  function card(name,offset,w,h,radiance){
    const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,toneMapped:false,fog:false});
    material.color.setRGB(...radiance);
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);panel.name=name;
    panel.position.copy(origin).add(offset);panel.lookAt(origin);panel.renderOrder=1000;cards.add(panel);
  }
  card('Upper soft reflection',upperReflection.multiplyScalar(.55),.29,.014,[4.8,4.1,3.5]);
  card('Cool side reflection',new THREE.Vector3(-.58,.055,.34).applyQuaternion(hero.quaternion),.030,.36,[2.3,3.0,4.1]);
  card('Rear cassette window reflection',new THREE.Vector3(.065,-.11,-.53).applyQuaternion(hero.quaternion),.32,.052,[3.4,3.9,4.3]);
  return cards;
}

// Capture the room plus the optical cards once. Only these materials use the
// resulting strengthened map; it adds no per-frame render pass.
export function captureCassetteReflections(renderer,scene,model,refCamera){
  const materials=new Set(model.all.map(part=>part.material).filter(material=>
    material.name==='Smoky polished cassette door glazing'||material.name==='Polished clear moulded cassette window'));
  const target=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType});
  const camera=new THREE.CubeCamera(.004,5,target);
  scene.updateMatrixWorld(true);
  camera.position.copy(model.hero.localToWorld(new THREE.Vector3(0,.085,.035)));
  const pmrem=new THREE.PMREMGenerator(renderer);
  const cards=createCassetteReflectionCards(camera.position,model.hero,refCamera);
  scene.add(cards);cards.updateMatrixWorld(true);
  const visible=model.hero.visible;
  const renderState=createRenderState(renderer);renderState.save();
  // Keep the boombox in the shadow map, but out of the reflection capture.
  // The main pass creates the complete shadow map after the probe is finished.
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
  model.hero.visible=false;
  try{
    camera.update(renderer,scene);
    const environment=pmrem.fromCubemap(target.texture);
    for(const material of materials){material.envMap=environment.texture;material.needsUpdate=true;}
    return environment;
  }finally{
    cards.removeFromParent();
    const map=cards.children[0].material.map;
    for(const card of cards.children){card.geometry.dispose();card.material.dispose();}map.dispose();
    model.hero.visible=visible;renderState.restore();
    target.dispose();pmrem.dispose();
  }
}
