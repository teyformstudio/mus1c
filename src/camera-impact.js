import {Vector3,Quaternion,Euler,MathUtils} from 'three';

export const CAMERA_IMPACT_DURATION=.42;

// Only preselected strong percussion events can start this damped tremor.
// during rendering and restored afterwards, so route poses never accumulate drift.
export function createCameraImpact(){
  const position=new Vector3(),rotation=new Quaternion(),offset=new Vector3(),angles=new Euler(0,0,0,'YXZ'),turn=new Quaternion();
  let enabled=false,last=null,lastId=0,birth=-Infinity,strength=0,serial=0,amount=0,attached=null;
  function restore(){if(!attached)return;attached.position.copy(position);attached.quaternion.copy(rotation);attached.updateMatrixWorld();attached=null;}
  function reset(){restore();last=null;lastId=strength=serial=amount=0;birth=-Infinity;}
  function setEnabled(value){if(enabled===value)return;enabled=value;reset();}
  function update(seconds,features={}){
    amount=0;if(!enabled)return;
    if(last!==null&&(seconds<last||seconds-last>.5))reset();last=seconds;
    if(features.impactId&&features.impactId!==lastId){
      lastId=features.impactId;
      if(features.impactAge<.10&&features.impactStrength>=.78&&seconds-birth>=1.){
        birth=seconds-features.impactAge;strength=features.impactStrength;serial++;
      }
    }
    const age=seconds-birth;
    if(age>=0&&age<CAMERA_IMPACT_DURATION){
      const attack=Math.sin(Math.min(1,age/.018)*Math.PI/2)**2;
      amount=strength*attack*Math.exp(-age/.155)*(1-(age/CAMERA_IMPACT_DURATION)**4);
    }
  }
  function apply(camera,focus){
    if(amount<.00001||attached)return false;
    attached=camera;position.copy(camera.position);rotation.copy(camera.quaternion);
    const age=last-birth,phase=serial*2.399963;
    const wave=shift=>.76*Math.sin(age*2*Math.PI*6.2+phase+shift)+.24*Math.sin(age*2*Math.PI*8.9-phase*.7+shift*1.4);
    const scale=focus?MathUtils.clamp(camera.position.distanceTo(focus)/.5,.12,1):1;
    offset.set(wave(0)*.0075,wave(1.9)*.0085,wave(3.4)*.002).multiplyScalar(amount*scale).applyQuaternion(rotation);camera.position.add(offset);
    angles.set(wave(.7)*.022*amount,wave(2.6)*.019*amount,wave(4.2)*.013*amount,'YXZ');turn.setFromEuler(angles);camera.quaternion.multiply(turn);
    return true;
  }
  return {setEnabled,update,apply,restore,reset,audit:()=>({cameraImpact:enabled,cameraImpactDuration:CAMERA_IMPACT_DURATION,cameraImpactStrength:amount,cameraImpactCount:serial})};
}
