import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createCameraImpact,CAMERA_IMPACT_DURATION} from '../src/camera-impact.js';

function camera(){const c=new T.PerspectiveCamera(35,9/16);c.position.set(.4,.3,1);c.lookAt(0,.1,0);c.updateMatrixWorld();return c;}
function take(rms,enabled=true){const impact=createCameraImpact(),c=camera(),position=c.position.clone(),rotation=c.quaternion.clone(),projection=c.projectionMatrix.clone(),frames=[];impact.setEnabled(enabled);
  for(let i=0;i<120;i++){impact.update(i/30,rms(i/30));impact.apply(c);frames.push({position:c.position.toArray(),rotation:c.quaternion.toArray(),...impact.audit()});impact.restore();assert(c.position.equals(position));assert(c.quaternion.equals(rotation));assert(c.projectionMatrix.equals(projection));}
  return frames;
}
test('only sudden strong musical impacts trigger a bounded short quake; steady loudness, gentle swells and weak beats stay still',()=>{
  for(const levels of [()=>.35,t=>.04+t*.01,t=>.09+(t%1>.2&&t%1<.3?.008:0)])assert(take(levels).every(f=>f.cameraImpactCount===0));
  const levels=t=>t>=1&&t<1.1?.28:.035,frames=take(levels);assert(frames.some(f=>f.cameraImpactStrength>.1));assert.equal(frames.at(-1).cameraImpactCount,1);assert.equal(frames.at(-1).cameraImpactStrength,0);
  assert(frames.every(f=>f.cameraImpactStrength>=0&&f.cameraImpactStrength<=1));const base=camera();for(const f of frames){assert(new T.Vector3().fromArray(f.position).distanceTo(base.position)<.002);assert(new T.Quaternion().fromArray(f.rotation).angleTo(base.quaternion)<.004);}
  const active=frames.filter(f=>f.cameraImpactStrength>0);assert(active.length/30<=CAMERA_IMPACT_DURATION+1/30);assert(take(levels,false).every(f=>f.cameraImpactCount===0));
});
test('adaptive impacts work with quiet and loud recordings, enforce recovery and replay deterministically on the export clock',()=>{
  for(const [body,hit]of [[.005,.03],[.035,.28],[.22,.42]]){
    const levels=t=>(t>=1&&t<1.13||t>=1.25&&t<1.38||t>=2.5&&t<2.63)?hit:body,first=take(levels),replay=take(levels);assert.deepEqual(first,replay);assert.equal(first.at(-1).cameraImpactCount,2,'nearby impacts cannot turn into continuous vibration');
  }
  const impact=createCameraImpact();impact.setEnabled(true);impact.update(0,.035);impact.update(.033,.28);impact.update(.066,.28);assert(impact.audit().cameraImpactStrength>0);impact.update(0,.035);assert.equal(impact.audit().cameraImpactStrength,0);assert.equal(impact.audit().cameraImpactCount,0);
});
test('render-only tremors restore camera matrices exactly and disabling the preset clears any residual displacement',()=>{
  const impact=createCameraImpact(),c=camera(),position=c.position.clone(),rotation=c.quaternion.clone(),matrix=c.matrixWorld.clone();impact.setEnabled(true);impact.update(0,.035);impact.update(.033,.28);impact.update(.066,.28);
  assert(impact.apply(c));c.updateMatrixWorld();assert(!c.matrixWorld.equals(matrix));assert.equal(impact.apply(c),false,'an already displaced frame cannot accumulate another offset');impact.restore();assert(c.position.equals(position));assert(c.quaternion.equals(rotation));assert(c.matrixWorld.equals(matrix));
  impact.apply(c);impact.setEnabled(false);assert(c.position.equals(position));assert(c.quaternion.equals(rotation));assert.equal(impact.apply(c),false);assert.equal(impact.audit().cameraImpactStrength,0);
});
