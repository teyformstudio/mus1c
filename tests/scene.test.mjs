import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';
import {installDOM,Element} from './support.mjs';import {buildScene} from '../src/objects.js';import {createReferenceCamera,createCameraController} from '../src/camera.js';import {createResolutionController} from '../src/rendering.js';import {bindSceneUI} from '../src/scene-ui.js';
installDOM();const config=JSON.parse(fs.readFileSync(new URL('../src/calibration.json',import.meta.url))),scene=new T.Scene(),refCamera=createReferenceCamera(config),model=buildScene({scene,refCamera,config,posterTexture:new T.Texture()});

test('walls stay present on both sides of the room corner',()=>{
  const backdrop=scene.getObjectByName('Room backdrop');
  for(const position of [[.96,.24,1.05],[-.4,.3,.5],[.4,.3,-.5],[-.32,.3,-.2],[.4,.4,-.41],[-.6,.5,-.7]]){model.setCamera(new T.Vector3().fromArray(position));assert.equal(backdrop.visible,true);}
  assert.equal(scene.getObjectByName('Main plaster wall').material.side,T.DoubleSide);
  assert.equal(scene.getObjectByName('Perpendicular left wall behind the lava lamp').material.side,T.DoubleSide);
});

test('batched reel details and cassettes follow moving doors',()=>{
  const reels=[];model.hero.traverse(object=>{if(object.name==='Rotating cassette reel')reels.push(object);});assert.equal(reels.length,4);
  const rotating=reels[2],part=rotating.children.find(child=>child.isMesh&&!child.userData.dynamic),before=new T.Quaternion();scene.updateMatrixWorld();part.getWorldQuaternion(before);
  for(let i=1;i<=60;i++)model.update(i/60);scene.updateMatrixWorld();assert(before.angleTo(part.getWorldQuaternion(new T.Quaternion()))>.1);
  model.transport('eject',1);let dirty=false;for(let i=61;i<=150;i++)dirty=model.update(i/60)||dirty;scene.updateMatrixWorld();assert(dirty);
  assert(model.audit().doorAngles[1]>.70&&model.audit().doorAngles[1]<=.72);assert.equal(part.parent,rotating);
  assert.equal(model.audit().internalCassetteThickness,.0127);assert.equal(model.audit().cassetteBehindGlassGap,.0053);
  model.transport('eject',1);for(let i=151;i<=360;i++)model.update(i/60);assert(model.audit().doorAngles[1]<.0001);
  assert.equal(model.update(6.02),false,'settled controls do not invalidate cached shadows');
});

test('pausing lava keeps coffee steam running and preserves containment',()=>{
  model.update(10,2);const version=model.organic.wax.geometry.attributes.position.version;
  model.update(10.1,2);assert.equal(model.organic.wax.geometry.attributes.position.version,version);assert.equal(model.audit().coffeeSteamTime,10.1);
  for(let time=0;time<=180;time+=2){model.update(time);assert(model.audit().waxOverflow<=.0001);}
  const audit=model.audit();assert.deepEqual(audit.collisions,[]);assert.equal(audit.smallLavaBubbles,28);assert(audit.cassetteRack.contained);assert.deepEqual(audit.tableShape.cornerAngles,[90,90,90,90]);
});

test('camera responds to dragging and restores the calibrated view without residual motion',()=>{
  const element=new Element(),rig=createCameraController(refCamera,element,config);rig.reset(true);
  const start=rig.camera.position.clone();
  element.dispatch('pointerdown',{pointerId:1,pointerType:'mouse',button:0,clientX:600,clientY:500});
  element.dispatch('pointermove',{pointerId:1,pointerType:'mouse',clientX:800,clientY:540});element.dispatch('pointerup',{pointerId:1,pointerType:'mouse'});
  rig.update(performance.now());assert(rig.camera.position.distanceTo(start)>.01);
  rig.reset(true);for(let i=0;i<60;i++)rig.update(performance.now()+i*16);
  assert(rig.camera.position.distanceTo(refCamera.position)<1e-9);assert(rig.camera.quaternion.angleTo(refCamera.quaternion)<1e-7);
  rig.inspect([1.18,.60,.70],[1.15,.41,-.34],50);assert.equal(rig.camera.fov,50);rig.reset(true);assert.equal(rig.camera.fov,config.fov);
  rig.controls.dispose();
});

test('preset dust uses a separate GPU air layer and restores the original particles exactly',()=>{
  const dust=scene.getObjectByName('Subtle floating dust in the colored light'),positions=dust.geometry.attributes.position.array.slice(0,540);
  assert.equal(model.audit().dustParticles,180);
  model.organic.setCinematicDust(true);assert.equal(model.audit().dustParticles,2200);assert.equal(dust.visible,false);
  const air=model.organic.cinematicDust.points,version=air.geometry.attributes.position.version;
  model.organic.cinematicDust.update(42);assert.equal(air.material.uniforms.uTime.value,42);
  assert.equal(air.geometry.attributes.position.version,version,'animation changes a uniform rather than uploading every mote');
  assert.equal(model.audit().dustOverlayDraws,1);assert.equal(model.audit().dustGpuAnimation,true);
  model.organic.setCinematicDust(false);assert.equal(model.audit().dustParticles,180);assert.equal(dust.material.size,.0014);assert.equal(dust.material.opacity,.25);
  assert.deepEqual(dust.geometry.attributes.position.array.slice(0,540),positions);
  assert.equal(dust.visible,true);assert.equal(model.audit().dustOverlayDraws,0);
});

test('camera orbit and panning cannot cross either plaster wall',()=>{
  const rig=createCameraController(refCamera,new Element(),config);
  for(const position of [[-.40,.35,.55],[.4,.3,-.6],[-.5,.3,-.5]]){
    rig.inspect(position,[.1,.2,-.15],50);
    let moving;for(let i=0;i<60;i++)moving=rig.update(performance.now()+i*16);assert.equal(moving,false,'a camera resting beside a wall must settle');
    assert(rig.camera.position.x>=config.roomCorner[0]+.020-1e-9);
    assert(rig.camera.position.z>=config.roomCorner[2]+.020-1e-9);
  }
  rig.inspect([-.5,.3,-.5],[-.8,.2,-.7],50);
  assert(rig.controls.target.x>=config.roomCorner[0]+.020-1e-9);assert(rig.controls.target.z>=config.roomCorner[2]+.020-1e-9);
  rig.reset(true);assert(rig.camera.position.distanceTo(refCamera.position)<1e-9);rig.controls.dispose();
});

test('UI controls remain connected and moving-camera resolution recovers after settling',async()=>{
  const element=new Element(),rig=createCameraController(refCamera,element),renderer={domElement:element,shadowMap:{needsUpdate:false},setPixelRatio(v){this.ratio=v;},setSize(w,h){this.size=[w,h];}};
  let paused=false,rendered=0;const sounds=[];
  const sound={started:false,sync(){},async mechanical(action){sounds.push(action);},async start(){this.started=true;}};
  const ui=bindSceneUI({renderer,cameraRig:rig,refCamera,config,model,sound,assets:{reference:'test'},setLavaPaused:value=>{paused=value;},render:()=>{rendered++;}});
  document.getElementById('compare').onclick();assert(ui.getState().comparing);assert.equal(rig.controls.enabled,false);
  document.getElementById('view-collection').onclick();assert.equal(ui.getState().comparing,false);assert.equal(rig.camera.fov,50);assert.equal(rendered,1);
  document.getElementById('motion').onchange({target:{checked:false}});assert(paused);
  await document.getElementById('sound').onclick();assert(sound.started);assert.deepEqual(sounds,['play']);
  const resolution=createResolutionController(renderer,new Element(),rig.camera,4/3),resting=resolution.pixelRatio;
  assert(resting>1.15);resolution.update(1000,true);assert.equal(resolution.pixelRatio,1.15);resolution.update(1250,false);assert.equal(resolution.pixelRatio,resting);
  assert(resolution.pixels<=3050000);rig.controls.dispose();
});
