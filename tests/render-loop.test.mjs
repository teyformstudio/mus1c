import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {Element,installDOM} from './support.mjs';import {createViewerLoop} from '../src/viewer-loop.js';import {freezeStaticTransforms} from '../src/batching.js';

test('one world update supplies current transforms to reflection and main rendering',()=>{
  installDOM();const scene=new T.Scene(),group=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  group.userData.dynamic=true;mesh.position.set(.1,.2,.3);group.add(mesh);scene.add(group);freezeStaticTransforms(scene);
  assert.equal(scene.matrixWorldAutoUpdate,false);let walks=0;
  const update=scene.updateMatrixWorld.bind(scene);scene.updateMatrixWorld=force=>{walks++;update(force);};
  const seen=[],camera=new T.PerspectiveCamera(),renderer={domElement:new Element(),shadowMap:{},render(s){
    if(s.matrixWorldAutoUpdate)s.updateMatrixWorld();seen.push(mesh.getWorldPosition(new T.Vector3()).toArray());
  }};
  const loop=createViewerLoop({renderer,scene,model:{state:{},setCamera(){},update(){group.position.x=.7;group.rotation.y=.4;return true;}},cameraRig:{camera,fly:{stop(){}},update:()=>false},sound:{level:()=>0},resolution:{update(){}},reflections:{update(c){renderer.render(scene,c);}},getViewState:()=>({comparing:false}),status:new Element()});
  let tick;globalThis.requestAnimationFrame=callback=>{tick=callback;return 1;};loop.start();tick(performance.now()+16);
  assert.equal(walks,1);assert.equal(seen.length,2);assert.deepEqual(seen[0],seen[1]);
  assert(Math.abs(seen[0][0]-(.7+.1*Math.cos(.4)+.3*Math.sin(.4)))<1e-12);
  assert.equal(renderer.shadowMap.needsUpdate,true);delete globalThis.requestAnimationFrame;
});

test('musical scene art is prepared once before the world walk and planar reflection',()=>{
  installDOM();const scene=new T.Scene(),camera=new T.PerspectiveCamera(),events=[],renderer={domElement:new Element(),shadowMap:{}};
  scene.updateMatrixWorld=()=>events.push('world');camera.updateMatrixWorld=()=>events.push('camera');
  const loop=createViewerLoop({renderer,scene,model:{setCamera(){}},cameraRig:{camera,fly:{stop(){}}},status:new Element(),
    cinematic:{prepare(now){events.push(`ink:${now}`);},render(now){events.push(`style:${now}`);}},reflections:{update(){events.push('reflection');}}});
  loop.render(200);assert.deepEqual(events,['ink:200','world','camera','reflection','style:200']);
});

test('a failed optional reflection still renders the main frame and records a bounded fault',()=>{
  installDOM();let drawn=0,resets=0;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),renderer={domElement:new Element(),shadowMap:{},render(){drawn++;}};
  const loop=createViewerLoop({renderer,scene,model:{setCamera(){},updateWorldMatrices(){}},cameraRig:{camera,fly:{stop(){}}},
    reflections:{update(){throw new Error('reflection failed');},reset(){resets++;}},status:new Element()});
  for(let i=0;i<40;i++)loop.render(i);
  assert.equal(drawn,40);assert.equal(resets,40);assert.equal(renderer.debug.sceneErrors.length,1);assert.equal(renderer.debug.sceneErrors[0].count,40);
  assert.equal(renderer.debug.sceneErrors[0].phase,'Planar reflection');
});

test('export owns the render timeline and postprocessed canvas without competing live camera or resolution updates',()=>{
  installDOM();let tick,cameraUpdates=0,resizes=0,captured=0,closed=0,draws=0;globalThis.requestAnimationFrame=callback=>{tick=callback;return 1;};
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),renderer={domElement:new Element(),shadowMap:{}},levels=[],rms=[],times=[];
  const loop=createViewerLoop({renderer,scene,model:{state:{},setCamera(){},update(time){times.push(time);levels.push(this.state.audioLevel);rms.push(this.state.musicEnergy);return true;}},cameraRig:{camera,fly:{stop(){}},update(){cameraUpdates++;}},sound:{level:()=>.2,visualLevel:()=>.09},resolution:{update(){resizes++;},beginCapture(){captured++;},endCapture(){closed++;}},cinematic:{render(){draws++;}},status:new Element()});
  loop.start();const capture=loop.beginCapture(1920,1080);tick(performance.now());assert.equal(cameraUpdates,0);assert.equal(resizes,0);capture.render(0,.3,.10);capture.render(1/30,.7,.28);assert.equal(draws,2);assert.deepEqual(levels,[.3,.7]);assert.deepEqual(rms,[.10,.28]);assert(Math.abs(times[1]-times[0]-1/30)<1e-10);capture.close();assert.equal(closed,1);assert.equal(captured,1);tick(performance.now()+16);assert.equal(rms.at(-1),.09);assert.equal(cameraUpdates,1);delete globalThis.requestAnimationFrame;
});
