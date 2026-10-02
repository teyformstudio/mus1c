import * as THREE from 'three';

// Include the tabletop's mirrored view, not just the main frustum. The generous
// bound covers the vessel, the wax and the camera-facing glow at any angle.
export function createLavaVisibility(lava,{bottom,height,radius}){
  const local=new THREE.Sphere(new THREE.Vector3(0,bottom+height*.5,0),height*.65+radius*1.6),world=new THREE.Sphere();
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),mirror=new THREE.PerspectiveCamera();
  const eye=new THREE.Vector3(),target=new THREE.Vector3(),up=new THREE.Vector3();
  const previousCamera=new THREE.Matrix4(),previousProjection=new THREE.Matrix4(),previousLava=new THREE.Matrix4();let cached=false,visible=true;
  return camera=>{
    camera.updateMatrixWorld();lava.updateWorldMatrix(true,false);
    if(cached&&previousCamera.equals(camera.matrixWorld)&&previousProjection.equals(camera.projectionMatrix)&&previousLava.equals(lava.matrixWorld))return visible;
    cached=true;previousCamera.copy(camera.matrixWorld);previousProjection.copy(camera.projectionMatrix);previousLava.copy(lava.matrixWorld);
    world.copy(local).applyMatrix4(lava.matrixWorld);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    visible=frustum.intersectsSphere(world);
    if(visible)return true;
    eye.setFromMatrixPosition(camera.matrixWorld);if(eye.y<=.002)return false;
    camera.getWorldDirection(target).add(eye);up.set(0,1,0).transformDirection(camera.matrixWorld);
    eye.y=-eye.y;target.y=-target.y;up.y=-up.y;
    mirror.position.copy(eye);mirror.up.copy(up);mirror.lookAt(target);mirror.updateMatrixWorld();mirror.projectionMatrix.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse));
    visible=frustum.intersectsSphere(world);return visible;
  };
}
