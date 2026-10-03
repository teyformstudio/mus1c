import {Vector3,Quaternion,Euler,MathUtils} from 'three';

export const CAMERA_IMPACT_DURATION=.36;

// An adaptive onset detector reads RMS only. A short analytic tremor is applied
// during rendering and restored afterwards, so route poses never accumulate drift.
export function createCameraImpact(){
  const position=new Vector3(),rotation=new Quaternion(),offset=new Vector3(),angles=new Euler(0,0,0,'YXZ'),turn=new Quaternion();
  let enabled=false,last=null,fast=0,reference=0,peak=0,armed=true,birth=-Infinity,strength=0,serial=0,amount=0,attached=null;
  function restore(){if(!attached)return;attached.position.copy(position);attached.quaternion.copy(rotation);attached.updateMatrixWorld();attached=null;}
  function reset(){restore();last=null;fast=reference=peak=strength=serial=amount=0;armed=true;birth=-Infinity;}
  function setEnabled(value){if(enabled===value)return;enabled=value;reset();}
  function update(seconds,rms){
    amount=0;if(!enabled)return;
    const level=Number.isFinite(rms)?Math.max(0,rms):0,dt=last===null?0:seconds-last;
    if(last===null||dt<0||dt>.5){reset();last=seconds;fast=reference=peak=level;return;}
    last=seconds;const previous=fast;
    fast+=(level-fast)*(1-Math.exp(-dt/(level>fast?.025:.12)));
    reference+=(level-reference)*(1-Math.exp(-dt/1.1));
    peak=Math.max(fast,peak*Math.exp(-dt/5));
    const onset=(fast-reference)/Math.max(reference,.008),slope=dt>0?(fast-previous)/dt:0;
    if(onset<.07)armed=true;
    if(armed&&seconds-birth>=.6&&fast>=Math.max(.012,peak*.86)&&onset>.18&&slope>Math.max(.025,peak*.9)){
      birth=seconds;strength=MathUtils.clamp((onset-.18)/.65,.3,1);serial++;armed=false;
    }
    const age=seconds-birth;
    if(age>=0&&age<CAMERA_IMPACT_DURATION){
      const attack=Math.sin(Math.min(1,age/.025)*Math.PI/2)**2;
      amount=strength*attack*Math.exp(-age/.13)*(1-age/CAMERA_IMPACT_DURATION)**2;
    }
  }
  function apply(camera,focus){
    if(amount<.00001||attached)return false;
    attached=camera;position.copy(camera.position);rotation.copy(camera.quaternion);
    const age=last-birth,phase=serial*2.399963;
    const wave=shift=>.68*Math.sin(age*2*Math.PI*10.7+phase+shift)+.32*Math.sin(age*2*Math.PI*7.3-phase*.7+shift*1.4);
    const scale=focus?MathUtils.clamp(camera.position.distanceTo(focus)/.5,.12,1):1;
    offset.set(wave(0)*.0012,wave(1.9)*.0014,wave(3.4)*.0003).multiplyScalar(amount*scale).applyQuaternion(rotation);camera.position.add(offset);
    angles.set(wave(.7)*.0035*amount,wave(2.6)*.0027*amount,wave(4.2)*.0018*amount,'YXZ');turn.setFromEuler(angles);camera.quaternion.multiply(turn);
    return true;
  }
  return {setEnabled,update,apply,restore,reset,audit:()=>({cameraImpact:enabled,cameraImpactDuration:CAMERA_IMPACT_DURATION,cameraImpactStrength:amount,cameraImpactCount:serial})};
}
