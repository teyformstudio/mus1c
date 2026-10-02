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

test('a failed optional reflection still renders the main frame and records a bounded fault',()=>{
  installDOM();let drawn=0,resets=0;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),renderer={domElement:new Element(),shadowMap:{},render(){drawn++;}};
  const loop=createViewerLoop({renderer,scene,model:{setCamera(){},updateWorldMatrices(){}},cameraRig:{camera,fly:{stop(){}}},
    reflections:{update(){throw new Error('reflection failed');},reset(){resets++;}},status:new Element()});
  for(let i=0;i<40;i++)loop.render(i);
  assert.equal(drawn,40);assert.equal(resets,40);assert.equal(renderer.debug.sceneErrors.length,1);assert.equal(renderer.debug.sceneErrors[0].count,40);
  assert.equal(renderer.debug.sceneErrors[0].phase,'Planar reflection');
});
