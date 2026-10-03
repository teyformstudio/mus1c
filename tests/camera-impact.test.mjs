import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {createCameraImpact,CAMERA_IMPACT_DURATION} from '../src/camera-impact.js';
function camera(){const c=new T.PerspectiveCamera(35,9/16);c.position.set(.4,.3,1);c.lookAt(0,.1,0);c.updateMatrixWorld();return c;}
function eventAt(time,hits=[1,2.5],strength=1){const index=hits.findLastIndex(t=>t<=time);return index<0?{}:{impactId:index+1,impactAge:time-hits[index],impactStrength:strength};}
function take(features,enabled=true){const impact=createCameraImpact(),c=camera(),position=c.position.clone(),rotation=c.quaternion.clone(),projection=c.projectionMatrix.clone(),frames=[];impact.setEnabled(enabled);
  for(let i=0;i<120;i++){impact.update(i/30,features(i/30));impact.apply(c);frames.push({position:c.position.toArray(),rotation:c.quaternion.toArray(),...impact.audit()});impact.restore();assert(c.position.equals(position));assert(c.quaternion.equals(rotation));assert(c.projectionMatrix.equals(projection));}return frames;
}
test('volume alone never starts a tremor; only preselected strong bass attacks start a perceptible, brief and fading quake',()=>{
  for(const values of [()=>.95,()=>({pulse:1,energy:1,beatId:4,strength:1}),t=>eventAt(t,[1],.5)])assert(take(values).every(f=>f.cameraImpactCount===0));
  const frames=take(t=>eventAt(t,[1])),base=camera();assert.equal(frames.at(-1).cameraImpactCount,1);assert.equal(frames.at(-1).cameraImpactStrength,0);
  const active=frames.filter(f=>f.cameraImpactStrength>0);assert(active.length>=10&&active.length/30<=CAMERA_IMPACT_DURATION+1/30);
  assert(Math.max(...active.map(f=>new T.Vector3().fromArray(f.position).distanceTo(base.position)))>.003,'the shake is visible');
  assert(Math.max(...active.map(f=>new T.Quaternion().fromArray(f.rotation).angleTo(base.quaternion)))>.008);
  for(let i=1;i<active.length;i++)assert(active[i].cameraImpactStrength<active[i-1].cameraImpactStrength,'after its quick attack the envelope only fades');
  assert(frames.every(f=>new T.Vector3().fromArray(f.position).distanceTo(base.position)<.010));assert(take(t=>eventAt(t),false).every(f=>f.cameraImpactCount===0));
});
test('nearby hits cannot reset a quake into stuttering, and export replay has the same offsets and recovery',()=>{
  const features=t=>eventAt(t,[1,1.18,1.36,2.5]),first=take(features);assert.deepEqual(first,take(features));assert.equal(first.at(-1).cameraImpactCount,2);
  const impact=createCameraImpact();impact.setEnabled(true);impact.update(1.04,eventAt(1.04,[1]));assert(impact.audit().cameraImpactStrength>.5);impact.update(0,{});assert.equal(impact.audit().cameraImpactStrength,0);assert.equal(impact.audit().cameraImpactCount,0);
});
test('temporary offsets follow a moving route without accumulating, and disabling a preset restores the exact pose',()=>{
  const impact=createCameraImpact(),c=camera();impact.setEnabled(true);
  for(let frame=0;frame<15;frame++){
    const t=1+frame/30;c.position.x+=.002;const position=c.position.clone(),rotation=c.quaternion.clone();c.updateMatrixWorld();const matrix=c.matrixWorld.clone();
    impact.update(t,eventAt(t,[1]));const applied=impact.apply(c);if(applied){assert.equal(impact.apply(c),false);c.updateMatrixWorld();assert(!c.matrixWorld.equals(matrix));}
    impact.restore();assert(c.position.equals(position));assert(c.quaternion.equals(rotation));assert(c.matrixWorld.equals(matrix));
  }
  impact.update(2.04,eventAt(2.04,[2]));const pose=c.position.clone();assert(impact.apply(c));impact.setEnabled(false);assert(c.position.equals(pose));assert.equal(impact.apply(c),false);
});
