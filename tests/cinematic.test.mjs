import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRecorderFocus,createCinematicRenderer,createRecorderDepthMaterial} from '../src/cinematic.js';

test('recorder focus protects the entire cabinet at close, side, overhead and distant angles',()=>{
  const config={radioWidth:.58,radioHeight:.17,radioDepth:.11},hero=new T.Group();hero.position.set(.23,0,.003);hero.rotation.y=.194;hero.updateMatrixWorld(true);
  const focus=hero.localToWorld(new T.Vector3(0,.085,.015)),tracker=createRecorderFocus({hero,focus},config);
  const camera=new T.PerspectiveCamera(30,4/3,.005,12);
  for(const position of [[.96,.24,1.05],[.24,.1,.17],[.95,.11,.04],[.25,1.2,.02],[-.25,.3,.2],[2,1.5,3]]){
    camera.position.fromArray(position);camera.up.set(0,1,0);camera.lookAt(focus);camera.updateMatrixWorld(true);
    const state=tracker.update(camera);
    const expected=-focus.clone().applyMatrix4(camera.matrixWorldInverse).z;
    assert(Math.abs(state.distance-expected)<1e-10);
    assert(state.near>=state.distance-state.halfRange);assert(state.far<=state.distance+state.halfRange);
    assert(Number.isFinite(state.halfRange)&&state.halfRange>0);
  }
  camera.position.set(.3,.2,1);camera.lookAt(focus.clone().add(new T.Vector3(.6,0,0)));camera.updateMatrixWorld(true);
  const state=tracker.update(camera);
  assert(Math.abs(state.distance-camera.position.distanceTo(focus))>.01,'off-axis focus uses axial depth, not the wrong radial distance');
});

test('default presentation uses the existing direct renderer without allocating postprocessing',()=>{
  let renders=0;const dust=[];
  const renderer={render(){renders++;}},scene=new T.Scene(),camera=new T.PerspectiveCamera(),hero=new T.Group();scene.add(hero);
  const model={hero,focus:new T.Vector3(0,.1,0),organic:{setCinematicDust:value=>dust.push(value)}};
  const presentation=createCinematicRenderer({renderer,scene,camera,model,config:{radioWidth:.58,radioHeight:.17,radioDepth:.11}});
  presentation.render(0);presentation.setPreset(0);presentation.render(10);
  assert.equal(renders,2);assert.deepEqual(dust,[false]);assert.equal(presentation.audit().postProcessingPixels,0);
  assert.equal(presentation.preset,0);presentation.dispose();
});

test('every recorder part stays sharp, including moving doors and newly added wireframe lines',()=>{
  const hero=new T.Group(),door=new T.Group(),cassette=new T.Mesh(),background=new T.Mesh();hero.add(door);door.add(cassette);
  const depth=createRecorderDepthMaterial(hero),draw=object=>{depth.uniformsNeedUpdate=false;depth.onBeforeRender(null,null,null,null,object);assert(depth.uniformsNeedUpdate);return depth.uniforms.recorderPart.value;};
  assert.equal(draw(hero),1);assert.equal(draw(cassette),1);door.rotation.x=.72;assert.equal(draw(cassette),1);
  const wire=new T.LineSegments();cassette.add(wire);assert.equal(draw(wire),1);assert.equal(draw(background),0);
  assert.equal(depth.side,T.DoubleSide);assert.equal(depth.defines.DEPTH_PACKING,T.RGBDepthPacking);depth.dispose();
});
