import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {buildCameraRoute,CAMERA_TOUR_PACE} from '../src/camera-route.js';import {styleCameraRoute} from '../src/camera-style-motion.js';

const focus=new T.Vector3(0,.12,0),room={roomCorner:[-.5,0,-.5],roomYaw:0};
function frame(position){const c=new T.PerspectiveCamera(38);c.position.fromArray(position);c.lookAt(focus);return {position,quaternion:c.quaternion.toArray(),up:[0,1,0],fov:38};}
const keys=[[.65,.27,.9],[.8,.42,.16],[.12,.25,.7],[-.25,.34,.35]].map(frame);
const vec=x=>new T.Vector3().fromArray(x);

test('only Dynamic styles use a modest twenty-percent speed increase; every other style retains the original motion',()=>{
  const base=buildCameraRoute(keys,{room,loop:true,pace:CAMERA_TOUR_PACE});
  for(const preset of [0,2,4,5,6,7,8,9,10])assert.equal(styleCameraRoute(base,preset),base);
  for(const [preset,speed]of [[1,1.2],[3,1.2]]){
    const route=styleCameraRoute(base,preset);assert.equal(route.duration,base.duration/speed);assert.equal(route.audit().speedMultiplier,speed);assert(route.audit().constantTranslationSpeed);assert(!Object.hasOwn(route.audit(),'cameraImpact'));
    for(let i=0;i<route.segments.length;i++){const s=route.segments[i];assert(vec(route.sample(s.start).position).distanceTo(vec(keys[i].position))<1e-8);}
    assert(vec(route.sample(route.duration).position).distanceTo(vec(keys[0].position))<1e-8);
    assert(vec(route.sample(-.2).position).distanceTo(vec(route.sample(route.duration-.2).position))<1e-10);
    for(let i=0;i<=600;i++){const f=route.sample(i/600*route.duration);assert(f.position.every(Number.isFinite)&&f.quaternion.every(Number.isFinite));assert(f.position[0]>=-.475&&f.position[2]>=-.475);}
  }
});

test('Dynamic camera keeps the base route at one speed and retains continuous velocity and acceleration at every join',()=>{
  const base=buildCameraRoute(keys,{room,loop:true,pace:CAMERA_TOUR_PACE}),h=.0001;
  for(const preset of [1,3]){
    const route=styleCameraRoute(base,preset),position=t=>vec(route.sample(t).position);
    for(const s of route.segments){
      const at=s.start,left=position(at).sub(position(at-h)).divideScalar(h),right=position(at+h).sub(position(at)).divideScalar(h);
      assert(left.distanceTo(right)<.0001,`velocity joins in preset ${preset}`);
      const al=position(at).addScaledVector(position(at-h),-2).add(position(at-2*h)).divideScalar(h*h);
      const ar=position(at+2*h).addScaledVector(position(at+h),-2).add(position(at)).divideScalar(h*h);
      assert(al.distanceTo(ar)<.025,`acceleration joins in preset ${preset}`);
      for(const fraction of [.05,.25,.5,.75,.95]){const t=at+s.duration*fraction;assert.deepEqual(route.sample(t),base.sample(t*1.2));}
    }
    const speeds=Array.from({length:600},(_,i)=>{const t=(i+.5)*route.duration/600;return position(t+h).sub(position(t-h)).length()/(2*h);});
    const mean=speeds.reduce((a,b)=>a+b,0)/speeds.length;assert(Math.max(...speeds)/mean<1.08);assert(Math.min(...speeds)/mean>.92,'there are no eased slowdowns beside saved points');
  }
});
