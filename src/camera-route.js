import * as THREE from 'three';
import {validCameraFrame} from './camera-frames.js';

export const CAMERA_TOUR_PACE=1.15*1.5;

const up=new THREE.Vector3(0,1,0),clamp=THREE.MathUtils.clamp;
const v=value=>new THREE.Vector3().fromArray(value),q=value=>new THREE.Quaternion().fromArray(value).normalize();
function qlog(value){const length=Math.hypot(value.x,value.y,value.z);return new THREE.Vector3(value.x,value.y,value.z).multiplyScalar(length<1e-9?1:Math.atan2(length,value.w)/length);}
function qexp(value){const angle=value.length(),factor=angle<1e-9?1:Math.sin(angle)/angle;return new THREE.Quaternion(value.x*factor,value.y*factor,value.z*factor,Math.cos(angle));}
function relative(a,b){const value=a.clone().invert().multiply(b);if(value.w<0)value.set(-value.x,-value.y,-value.z,-value.w);return qlog(value);}
const rotations=Array.from({length:6},()=>new THREE.Quaternion());
function sphericalBezier(a,b,ca,cb,t,out){
  rotations[0].copy(a);rotations[1].copy(ca[0]);rotations[2].copy(ca[1]);rotations[3].copy(cb[1]);rotations[4].copy(cb[0]);rotations[5].copy(b);
  for(let count=5;count>0;count--)for(let index=0;index<count;index++)rotations[index].slerp(rotations[index+1],t);
  return out.copy(rotations[0]).normalize();
}
class SoftCameraCurve extends THREE.Curve{
  constructor(points){super();this.points=points;this.arcLengthDivisions=4096;}
  getPoint(t,out=new THREE.Vector3()){
    const s=1-t,p=this.points,weights=[s**5,5*t*s**4,10*t*t*s**3,10*t**3*s*s,5*t**4*s,t**5];out.set(0,0,0);
    for(let index=0;index<6;index++)out.addScaledVector(p[index],weights[index]);return out;
  }
}
function roomPlanes(room){
  if(!room)return [];
  const corner=v(room.roomCorner),yaw=room.roomYaw;
  return [new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw))].map(normal=>({normal,constant:normal.dot(corner)+.025}));
}
function inside(point,planes){return planes.every(({normal,constant})=>normal.dot(point)>=constant-1e-7);}
function safeHandle(point,direction,length,planes){
  for(const {normal,constant}of planes){const approach=normal.dot(direction);if(approach<0)length=Math.min(length,Math.max(0,(normal.dot(point)-constant)/-approach)*.98);}
  return length;
}
function sharedFocus(a,b,qa,qb,fallback){
  const da=new THREE.Vector3(0,0,-1).applyQuaternion(qa),db=new THREE.Vector3(0,0,-1).applyQuaternion(qb),delta=a.clone().sub(b),dot=da.dot(db),denominator=1-dot*dot;
  if(denominator<.008)return fallback;
  const d=da.dot(delta),e=db.dot(delta),ta=(dot*e-d)/denominator,tb=(e-dot*d)/denominator;
  if(ta<.08||tb<.08||ta>5||tb>5)return fallback;
  const pa=a.clone().addScaledVector(da,ta),pb=b.clone().addScaledVector(db,tb);
  return pa.distanceTo(pb)<.06?pa.add(pb).multiplyScalar(.5):fallback;
}
function pathCurves(nodes,planes,loop){
  const tangents=nodes.map((point,index)=>{
    if(!loop&&index===0)return nodes[1].clone().sub(point).normalize();
    if(!loop&&index===nodes.length-1)return point.clone().sub(nodes[index-1]).normalize();
    const previous=nodes[index===0?nodes.length-2:index-1],next=nodes[index===nodes.length-1?1:index+1];
    const incoming=point.clone().sub(previous).normalize(),outgoing=next.clone().sub(point).normalize(),tangent=incoming.clone().add(outgoing);
    // A return move gets a rounded hairpin, never a zero-length cusp.
    if(tangent.lengthSq()>1e-8)return tangent.normalize();
    const cross=new THREE.Vector3().crossVectors(incoming,up);return cross.lengthSq()>1e-8?cross.normalize():new THREE.Vector3(1,0,0);
  });
  return nodes.slice(0,-1).map((point,index)=>{
    const next=nodes[index+1],distance=point.distanceTo(next);
    const previous=index?point.distanceTo(nodes[index-1]):loop?point.distanceTo(nodes.at(-2)):distance,following=index+2<nodes.length?next.distanceTo(nodes[index+2]):loop?next.distanceTo(nodes[1]):distance;
    const outgoing=tangents[index],incoming=tangents[index+1].clone().negate();
    // Two collinear controls give zero curvature at either key. Arc-length
    // traversal therefore joins with continuous velocity AND acceleration.
    const a=safeHandle(point,outgoing,Math.min(previous,distance)*.50,planes),b=safeHandle(next,incoming,Math.min(following,distance)*.50,planes);
    return new SoftCameraCurve([point.clone(),point.clone().addScaledVector(outgoing,a/2),point.clone().addScaledVector(outgoing,a),next.clone().addScaledVector(incoming,b),next.clone().addScaledVector(incoming,b/2),next.clone()]);
  });
}
function makeControls(quaternions,durations,loop){
  const incoming=[],outgoing=[];
  for(let index=0;index<quaternions.length;index++){
    const current=quaternions[index],prev=index?relative(current,quaternions[index-1]):loop?relative(current,quaternions.at(-2)):null,next=index+1<quaternions.length?relative(current,quaternions[index+1]):loop?relative(current,quaternions[1]):null;
    const before=durations[index===0?durations.length-1:index-1],after=durations[index===quaternions.length-1?0:index];
    let velocity=new THREE.Vector3();
    if(prev&&next){velocity.copy(prev).multiplyScalar(-after/before).addScaledVector(next,before/after).divideScalar(before+after);
      const limit=.8*Math.min(prev.length()/before,next.length()/after);if(velocity.length()>limit)velocity.setLength(limit);}
    outgoing[index]=[1,2].map(factor=>current.clone().multiply(qexp(next?velocity.clone().multiplyScalar(after*factor/5):new THREE.Vector3())));
    incoming[index]=[1,2].map(factor=>current.clone().multiply(qexp(prev?velocity.clone().multiplyScalar(-before*factor/5):new THREE.Vector3())));
  }
  return {incoming,outgoing};
}

// Translation is parametrized by metres along a precomputed curve. Rotations
// use time-aware quaternion tangents, including unequal distances between keys.
export function buildCameraRoute(input,{mode='auto',speed=.08,room=null,target=[0,.1,0],loop=true,pace=1}={}){
  const valid=input.filter(validCameraFrame);
  const same=(a,b)=>v(a.position).distanceToSquared(v(b.position))<=1e-10&&q(a.quaternion).angleTo(q(b.quaternion))<=1e-7&&Math.abs(a.fov-b.fov)<=1e-7;
  const keyframes=valid.filter((frame,index)=>index===0||!same(frame,valid[index-1])).map(frame=>structuredClone(frame));
  if(loop&&keyframes.length>1&&same(keyframes[0],keyframes.at(-1)))keyframes.pop();
  if(valid.length>=2&&keyframes.length<2)throw new Error('The saved frames are identical. Move the camera before saving another frame.');
  if(keyframes.length<2)throw new Error('Save at least two frames.');
  const frames=loop?[...keyframes,structuredClone(keyframes[0])]:keyframes;
  if(!['auto','dolly','arc'].includes(mode))throw new Error('Choose a camera movement.');
  speed=clamp(Number(speed)||.08,.025,.20);
  const planes=roomPlanes(room),focus=v(target),positions=frames.map(frame=>v(frame.position));
  if(positions.some(point=>!inside(point,planes)))throw new Error('A saved frame is behind a wall. Move it inside the room.');
  const nodes=[positions[0].clone()],keyIndices=[0],kinds=[];
  for(let index=0;index<frames.length-1;index++){
    const a=positions[index],b=positions[index+1],subject=sharedFocus(a,b,q(frames[index].quaternion),q(frames[index+1].quaternion),focus),ra=a.clone().sub(subject),rb=b.clone().sub(subject);
    const radiusA=Math.hypot(ra.x,ra.z),radiusB=Math.hypot(rb.x,rb.z),start=Math.atan2(ra.x,ra.z);
    let angle=Math.atan2(rb.x,rb.z)-start;angle=Math.atan2(Math.sin(angle),Math.cos(angle));
    const aimed=[index,index+1].every(i=>new THREE.Vector3(0,0,-1).applyQuaternion(q(frames[i].quaternion)).dot(subject.clone().sub(positions[i]).normalize())>.85);
    let arc=mode==='arc'||mode==='auto'&&aimed&&Math.abs(angle)>.16&&Math.abs(angle)<2.9&&Math.min(radiusA,radiusB)>.12&&Math.max(radiusA,radiusB)/Math.min(radiusA,radiusB)<2.5;
    const extra=[];
    if(arc&&a.distanceToSquared(b)>1e-10){
      const steps=Math.max(2,Math.ceil(Math.abs(angle)/.22));
      for(let step=1;step<steps;step++){const t=step/steps,radius=THREE.MathUtils.lerp(radiusA,radiusB,t),theta=start+angle*t;
        extra.push(new THREE.Vector3(subject.x+Math.sin(theta)*radius,THREE.MathUtils.lerp(a.y,b.y,t),subject.z+Math.cos(theta)*radius));}
      if(extra.some(point=>!inside(point,planes)))arc=false;
    }
    const pan=a.distanceToSquared(b)<1e-10;
    if(pan){keyIndices.push(nodes.length-1);kinds.push(q(frames[index].quaternion).angleTo(q(frames[index+1].quaternion))>.001?'Pan / Tilt':'Zoom');continue;}
    if(arc)nodes.push(...extra);
    nodes.push(b.clone());keyIndices.push(nodes.length-1);
    const direction=b.clone().sub(a).normalize(),forward=new THREE.Vector3(0,0,-1).applyQuaternion(q(frames[index].quaternion));
    kinds.push(arc?(Math.abs(radiusA-radiusB)<.03&&Math.abs(a.y-b.y)<.03?'Orbit':'Arc'):Math.abs(direction.y)>.75?'Crane':Math.abs(direction.dot(forward))>.75?'Dolly':'Tracking');
  }
  // Identical frames are harmless, but do not create divisions by zero.
  const quaternions=frames.map(frame=>q(frame.quaternion));
  for(let i=1;i<quaternions.length;i++)if(quaternions[i-1].dot(quaternions[i])<0){const value=quaternions[i];value.set(-value.x,-value.y,-value.z,-value.w);}
  const curves=nodes.length>1?pathCurves(nodes,planes,loop):[],segments=[],durations=[];
  for(let index=0;index<frames.length-1;index++){
    const parts=curves.slice(keyIndices[index],keyIndices[index+1]),lengths=parts.map(curve=>curve.getLength()),length=lengths.reduce((sum,value)=>sum+value,0),angle=quaternions[index].angleTo(quaternions[index+1]);
    const lens=Math.abs(Math.log(frames[index+1].fov/frames[index].fov));
    const duration=length>1e-6?length/speed:Math.max(angle/.20,lens/ .08,.001);
    segments.push({parts,lengths,length,start:0,duration,kind:kinds[index]});durations.push(duration);
  }
  if(segments.every((segment,index)=>segment.length<1e-6&&quaternions[index].angleTo(quaternions[index+1])<1e-6&&Math.abs(frames[index].fov-frames[index+1].fov)<1e-6))throw new Error('The saved frames are identical. Move the camera before saving another frame.');
  let controls=makeControls(quaternions,durations,loop),maxRate=0,maxAcceleration=0,previous=new THREE.Quaternion(),next=new THREE.Quaternion();
  for(let index=0;index<segments.length;index++){
    previous.copy(quaternions[index]);let before=null;
    for(let step=1;step<=256;step++){sphericalBezier(quaternions[index],quaternions[index+1],controls.outgoing[index],controls.incoming[index+1],step/256,next);const velocity=relative(previous,next).multiplyScalar(512/durations[index]).applyQuaternion(previous);maxRate=Math.max(maxRate,velocity.length());if(before)maxAcceleration=Math.max(maxAcceleration,velocity.distanceTo(before)*256/durations[index]);before=velocity;previous.copy(next);}
  }
  // If keys require a large turn in a short distance, slow the ENTIRE take.
  // Translation therefore retains one speed, rather than braking at that key.
  let curvature=0;
  for(const curve of curves){const length=curve.getLength();let tangent=curve.getTangentAt(0);for(let step=1;step<=256;step++){const nextTangent=curve.getTangentAt(step/256);curvature=Math.max(curvature,tangent.angleTo(nextTangent)*256/Math.max(length,1e-9));tangent=nextTangent;}}
  pace=clamp(Number(pace)||1,.5,2);
  const stretch=Math.max(1,maxRate/.22,Math.sqrt(maxAcceleration/.10),Math.sqrt(curvature*speed*speed/.025))/pace;durations.forEach((duration,index)=>{durations[index]=duration*stretch;});controls=makeControls(quaternions,durations,loop);
  let duration=0;segments.forEach((segment,index)=>{segment.start=duration;segment.duration=durations[index];duration+=segment.duration;});
  const sampleQuaternion=new THREE.Quaternion(),samplePosition=new THREE.Vector3();
  function sample(seconds){
    seconds=loop?THREE.MathUtils.euclideanModulo(seconds,duration):clamp(seconds,0,duration);if(loop&&(seconds<1e-10||duration-seconds<1e-10))seconds=0;let index=segments.findIndex(segment=>seconds<segment.start+segment.duration);if(index<0)index=segments.length-1;
    const segment=segments[index],t=clamp((seconds-segment.start)/segment.duration,0,1);
    if(segment.length<1e-6)samplePosition.copy(positions[index]);
    else{
      let distance=t*segment.length,part=0;while(part<segment.parts.length-1&&distance>segment.lengths[part])distance-=segment.lengths[part++];
      segment.parts[part].getPointAt(clamp(distance/segment.lengths[part],0,1),samplePosition);
    }
    sphericalBezier(quaternions[index],quaternions[index+1],controls.outgoing[index],controls.incoming[index+1],t,sampleQuaternion);
    const blend=t*t*(3-2*t),fov=Math.exp(THREE.MathUtils.lerp(Math.log(frames[index].fov),Math.log(frames[index+1].fov),blend));
    const cameraUp=v(frames[index].up).lerp(v(frames[index+1].up),blend);if(cameraUp.lengthSq()<1e-10)cameraUp.set(0,1,0).applyQuaternion(sampleQuaternion);
    return {position:samplePosition.toArray(),quaternion:sampleQuaternion.toArray(),up:cameraUp.normalize().toArray(),fov,segment:index,progress:seconds/duration};
  }
  return {duration,speed:speed/stretch,requestedSpeed:speed,mode,loop,frames:keyframes,segments:segments.map(({start,duration,length,kind})=>({start,duration,length,kind})),sample,
    audit:()=>({duration,speed:speed/stretch,requestedSpeed:speed,mode,loop,segments:segments.map(({kind,length,duration})=>({kind,length,duration})),constantTranslationSpeed:true,maxAngularSpeed:maxRate/stretch,maxAngularAcceleration:maxAcceleration/stretch**2,maxTranslationAcceleration:curvature*(speed/stretch)**2})};
}

export function createCameraTour(camera,{onFinish=()=>{},onChange=()=>{}}={}){
  let route=null,playing=false,lastTime=null,elapsed=0;
  const apply=frame=>{camera.position.fromArray(frame.position);camera.quaternion.fromArray(frame.quaternion);camera.up.fromArray(frame.up);if(Math.abs(camera.fov-frame.fov)>1e-8){camera.fov=frame.fov;camera.updateProjectionMatrix();}camera.updateMatrixWorld();};
  return {
    play(next){route=next;elapsed=0;lastTime=null;playing=true;apply(route.sample(0));onChange();},
    stop(){if(!playing)return;playing=false;lastTime=null;onChange();},
    suspend(){lastTime=null;},
    update(now){if(!playing)return false;const dt=lastTime===null?0:Math.max(0,(now-lastTime)/1000);lastTime=now;elapsed=route.loop?(elapsed+dt)%route.duration:Math.min(route.duration,elapsed+dt);apply(route.sample(elapsed));if(!route.loop&&elapsed===route.duration){playing=false;onChange();onFinish();}return true;},
    get playing(){return playing;},get route(){return route;},get elapsed(){return elapsed;}
  };
}
