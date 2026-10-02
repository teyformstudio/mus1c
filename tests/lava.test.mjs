import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';import {createLavaPhysics,smallBubblePose} from '../src/lava-physics.js';import {createLavaAnimation} from '../src/lava-animation.js';
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js';
import {createLavaVisibility} from '../src/lava-visibility.js';
const snapshot=points=>points.map(point=>({...point}));

test('offscreen lava skips mesh uploads but remains identical when it reappears, including views in the table reflection',()=>{
  const create=()=>{const wax=new MarchingCubes(40,new T.MeshBasicMaterial(),false,false,16000);return {wax,animation:createLavaAnimation(wax,[new T.Vector3(),new T.Vector3(),new T.Vector3()],{maxRadius:.04,topRadius:.025})};};
  const visible=create(),hidden=create();visible.animation.update(0);hidden.animation.update(0);const version=hidden.wax.geometry.attributes.position.version;
  for(let frame=1;frame<=180;frame++){visible.animation.update(frame/60);assert.equal(hidden.animation.update(frame/60,false),false);}
  assert.equal(hidden.wax.geometry.attributes.position.version,version);assert(hidden.animation.update(3));
  const count=visible.wax.geometry.drawRange.count;assert.equal(hidden.wax.geometry.drawRange.count,count);
  for(const name of ['position','normal'])assert.deepEqual(hidden.wax.geometry.attributes[name].array.subarray(0,count*3),visible.wax.geometry.attributes[name].array.subarray(0,count*3));
  const lava=new T.Group();lava.position.set(0,0,0);const inView=createLavaVisibility(lava,{bottom:.1,height:.3,radius:.04});
  const camera=new T.PerspectiveCamera(35,16/9,.005,12);camera.position.set(0,.5,1);camera.lookAt(0,.25,0);assert(inView(camera));camera.lookAt(0,.5,3);assert(!inView(camera));
  camera.position.set(0,1,1);camera.lookAt(0,-.35,0);assert(inView(camera),'the lamp remains animated when only its tabletop reflection is visible');
  camera.position.set(.1,.25,.20);camera.lookAt(0,.25,0);for(const side of [-1,1])for(const delta of [-.0001,0,.0001]){camera.lookAt(0,.25,0);camera.rotateY(Math.atan(side*.93*camera.aspect*Math.tan(T.MathUtils.degToRad(camera.fov/2)))+delta);assert(inView(camera),'close lamp at either image edge must stay animated');}
});

test('thermal motion is deterministic at different display rates and stays bounded',()=>{
  const coarse=createLavaPhysics(.55),fine=createLavaPhysics(.55);
  for(let frame=0;frame<=30*30;frame++)coarse.sample(frame/30);
  for(let frame=0;frame<=30*120;frame++)fine.sample(frame/120);
  assert.deepEqual(snapshot(coarse.sample(30)),snapshot(fine.sample(30)));
  const start=snapshot(coarse.sample(0)),heated=snapshot(coarse.sample(5));
  assert(heated[0].temperature>start[0].temperature);assert(heated[2].temperature<start[2].temperature);
  const ranges=Array.from({length:3},()=>[1,0]);
  for(let time=0;time<=180;time+=.25)coarse.sample(time).forEach((body,index)=>{
    assert(body.y>.14&&body.y<.87);assert(Math.abs(body.vy)<.05);assert(body.stretch>1&&body.stretch<2);
    ranges[index][0]=Math.min(ranges[index][0],body.y);ranges[index][1]=Math.max(ranges[index][1],body.y);
  });
  assert(ranges.every(([min,max])=>min<.23&&max>.79),'all three masses must complete rise/cool/sink cycles');
  const left=snapshot(coarse.sample(10-.000001)),right=snapshot(coarse.sample(10+.000001));
  for(let i=0;i<3;i++)assert(Math.hypot(right[i].x-left[i].x,right[i].y-left[i].y,right[i].z-left[i].z)<1e-6);
});

test('partial uploads give Three.js every visible wax vertex and normal as the shape changes',()=>{
  let bound,uploaded=0;
  const gl={FLOAT:5126,ARRAY_BUFFER:34962,createBuffer:()=>({}),bindBuffer(type,buffer){bound=buffer;},
    bufferData(type,array){bound.data=array.slice();},bufferSubData(type,byteOffset,array,start=0,count=array.length){bound.data.set(array.subarray(start,start+count),byteOffset/array.BYTES_PER_ELEMENT);uploaded+=count*array.BYTES_PER_ELEMENT;}};
  const attributes=WebGLAttributes(gl),wax=new MarchingCubes(40,new T.MeshBasicMaterial(),false,false,16000);
  const animation=createLavaAnimation(wax,[new T.Vector3(),new T.Vector3(),new T.Vector3()],{maxRadius:.04,topRadius:.025});
  for(const time of [0,2,12,60,90,180]){
    animation.update(time);uploaded=0;
    for(const attribute of [wax.geometry.attributes.position,wax.geometry.attributes.normal]){
      attributes.update(attribute,gl.ARRAY_BUFFER);
      assert.deepEqual(attributes.get(attribute).buffer.data.subarray(0,wax.geometry.drawRange.count*3),attribute.array.subarray(0,wax.geometry.drawRange.count*3));
    }
    if(time!==0){assert.equal(uploaded,wax.geometry.drawRange.count*3*4*2);assert(uploaded<wax.positionArray.byteLength,'both partial buffers use less traffic than one full buffer');}
  }
});

test('small bubbles fill all four quadrants and remain inside the tapered vessel',()=>{
  const bounds={count:28,bottom:.1,height:.15,maxRadius:.04,topRadius:.025};
  for(const time of [0,15,45,90]){
    const quadrants=[0,0,0,0];
    for(let index=0;index<28;index++){
      const bubble=smallBubblePose(index,time,bounds),height=(bubble.y-bounds.bottom)/bounds.height;
      quadrants[(bubble.x>0?1:0)+(bubble.z>0?2:0)]++;
      const radius=bounds.maxRadius+(bounds.topRadius-bounds.maxRadius)*height;
      assert(Math.hypot(bubble.x,bubble.z)+bubble.radius<radius-.001);
      assert(bubble.y-bubble.radius>bounds.bottom&&bubble.y+bubble.radius<bounds.bottom+bounds.height);assert(bubble.radius>0);
    }
    assert(quadrants.every(count=>count>=5));
  }
  const spawn=smallBubblePose(0,0,bounds),justBefore=smallBubblePose(0,1/.0175-1e-6,bounds);assert(spawn.radius<.00001&&justBefore.radius<.00001);
});

test('wax updates every displayed frame and produces consistent shared normals while merging',()=>{
  const wax=new MarchingCubes(40,new T.MeshBasicMaterial(),false,false,16000),centres=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const animation=createLavaAnimation(wax,centres,{maxRadius:.04,topRadius:.025});
  for(let frame=0;frame<=120;frame++){
    const before=wax.geometry.attributes.position.version;assert(animation.update(8+frame/60));assert.equal(wax.geometry.attributes.position.version,before+1);
    assert(wax.geometry.drawRange.count>0&&wax.geometry.drawRange.count<48000);
    for(const attribute of [wax.geometry.attributes.position,wax.geometry.attributes.normal])assert.deepEqual(attribute.updateRanges,[{start:0,count:wax.geometry.drawRange.count*3}]);
    const positions=wax.geometry.attributes.position,normals=wax.geometry.attributes.normal;
    const shared=frame%60===0?new Map():null;
    for(let index=0;index<wax.geometry.drawRange.count;index++){
      assert(Number.isFinite(normals.getX(index)+normals.getY(index)+normals.getZ(index)));
      if(shared){const key=[positions.getX(index),positions.getY(index),positions.getZ(index)].map(v=>v.toFixed(6)).join(':');const n=new T.Vector3().fromBufferAttribute(normals,index).normalize();assert(n.lengthSq()>.99);if(shared.has(key))assert(n.dot(shared.get(key))>.999);else shared.set(key,n);}
      const height=(positions.getY(index)+1)/2,radius=(.04+(.025-.04)*height-.001)/(.04-.002);
      assert(Math.hypot(positions.getX(index),positions.getZ(index))<radius+.0001);
    }
  }
  const version=wax.geometry.attributes.position.version;assert.equal(animation.update(10),false);assert.equal(wax.geometry.attributes.position.version,version);
});
