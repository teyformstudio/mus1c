import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {installDOM} from './support.mjs';
import {buildScene} from '../src/objects.js';
import {createReferenceCamera} from '../src/camera.js';
import {createPracticalMusic} from '../src/practical-music.js';
import {createPresetLighting} from '../src/preset-lighting.js';
import {musicStyles} from '../src/art-presets.js';
import config from '../src/calibration.json' with {type:'json'};

test('all presets animate actual batched scene lights and reflective surfaces, without camera shake or glow billboards',()=>{
  installDOM();const scene=new T.Scene(),camera=createReferenceCamera(config);
  const model=buildScene({scene,refCamera:camera,config,posterTexture:new T.Texture()});
  const music=createPracticalMusic(scene),pose=camera.position.clone(),rotation=camera.quaternion.clone();
  const lamps=[];scene.traverse(o=>{if(o.isLight)lamps.push(o);});const baseline=lamps.map(l=>l.intensity);
  const cone=scene.getObjectByName('Loudspeaker cone behind grille'),coneZ=cone.position.z;
  assert(cone.matrixAutoUpdate,'the cone was retained outside static batches');
  const materials=new Set();scene.traverse(o=>{if(o.material)materials.add(o.material);});
  const coffee=[...materials].find(m=>m.userData.musicRipple);assert(coffee);
  const steam=[...materials].filter(m=>m.uniforms?.uMusic);assert.equal(steam.length,3);
  for(let preset=0;preset<11;preset++){
    music.setPreset(preset);music.update({pulse:0,strength:0});const quiet=lamps.map(l=>l.intensity);
    music.update({pulse:1,strength:1,rhythmPhase:0,kickActivity:1});scene.updateMatrixWorld();
    assert(lamps.some((light,i)=>light.intensity>quiet[i]*1.08),`preset ${preset} has a real visible light animation`);
    assert(coffee.userData.musicRipple.pulse.value>0);assert(steam.some(m=>m.uniforms.uMusic.value>0));assert(cone.position.z>coneZ);
    if(preset===2){assert(lamps.filter(l=>/desk lamp/i.test(l.name)).every(l=>l.intensity===0),'the desk lamp is switched off in morning light');assert(lamps.filter(l=>/blue|pink|violet/i.test(l.name)).every(l=>l.intensity<.003),'night washes do not contaminate rose daylight');}
    const audit=music.audit();assert.equal(audit.musicAnimation,musicStyles[preset].animation);assert(audit.reactiveLights>=12);assert(audit.reactiveSurfaces>=4);
    assert(camera.position.equals(pose));assert(camera.quaternion.equals(rotation));
    music.update({pulse:.01,strength:.07,kickActivity:0,rhythmPhase:.5});assert(coffee.userData.musicRipple.pulse.value<.011);assert.equal(cone.position.z,coneZ);
  }
  music.dispose();assert.deepEqual(lamps.map(l=>l.intensity),baseline);assert.equal(coffee.userData.musicRipple.pulse.value,0);assert(steam.every(m=>m.uniforms.uMusic.value===0));
});

test('directed rose and golden window light project a real aperture, dim night fills and restore the night room',()=>{
  const scene=new T.Scene();scene.fog=new T.FogExp2(0x392736,.09);scene.background=new T.Color(0x060709);
  const fill=new T.DirectionalLight(0x7799dd,.4);scene.add(fill);
  const fog=scene.fog.color.clone(),background=scene.background.clone(),lighting=createPresetLighting(scene);
  lighting.setPreset(2);const rose=scene.getObjectByName('Morning window sunlight');assert.equal(rose.color.getHex(),0xff96ba);assert.equal(lighting.audit().windowLight,'morning');
  const sun=scene.getObjectByName('Directed sunlight through the left window');assert(sun.isSpotLight&&sun.castShadow&&sun.map);assert.equal(sun.map.image.width,64);assert(sun.map.image.data[0]<10);assert(sun.position.x<-.25);assert(fill.intensity<.1);assert(rose.intensity>=30);
  const rosePower=rose.intensity;lighting.update({pulse:1});assert(rose.intensity>rosePower*1.1);
  lighting.setPreset(5);const gold=scene.getObjectByName('Evening window sunlight'),sky=scene.getObjectByName('Daylight from the window');
  assert.equal(rose.intensity,0);assert(gold.color.r>gold.color.g&&gold.color.g>gold.color.b);assert(sky.color.b>sky.color.r);assert(scene.fog.color.r>scene.fog.color.b,'golden light also colours the room atmosphere');
  assert(gold.position.y<rose.position.y*.5,'the warm sunlight is low');const goldPower=gold.intensity;lighting.update({pulse:1});assert(gold.intensity>goldPower*1.1);
  lighting.setPreset(0);assert.equal(gold.intensity,0);assert.equal(sky.intensity,0);assert(scene.fog.color.equals(fog));assert(scene.background.equals(background));lighting.dispose();assert.equal(scene.children.length,1);assert.equal(fill.intensity,.4);
});
