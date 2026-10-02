import * as THREE from 'three';

export function buildRoom(api){
  const {mat,V,box,group,assembly,solids}=api;
  const theta=api.roomYaw,wallZ=api.wallZ;
  const corner=V().fromArray(api.config.roomCorner),normal=V(Math.sin(theta),0,Math.cos(theta)),right=V(Math.cos(theta),0,-Math.sin(theta));
  api.roomCorner=corner;api.wallNormal=normal;api.wallRight=right;api.cornerX=corner.x;
  // The two room planes use the same rotation, so the corner is exactly 90 degrees.
  const backdrop=group('Room backdrop');api.backdrop=backdrop;
  const mainWidth=2.4,wallHeight=2.6,wallDepth=2.0,thickness=.035;
  mat.wall.color.setHex(0x64556a);
  const rearCenter=corner.clone().addScaledVector(right,mainWidth/2).addScaledVector(normal,-thickness/2);rearCenter.y=.55;
  const rear=box(rearCenter,[mainWidth,wallHeight,thickness],mat.wall,'Main plaster wall',backdrop,0);rear.rotation.y=theta;
  const sideMat=mat.wall.clone();sideMat.color.setHex(0x64556a);
  const sideCenter=corner.clone().addScaledVector(normal,wallDepth/2).addScaledVector(right,-thickness/2);sideCenter.y=.55;
  const side=box(sideCenter,[thickness,wallHeight,wallDepth],sideMat,'Perpendicular left wall behind the lava lamp',backdrop,0);side.rotation.y=theta;
  // The cool photographic fill faces this wall but falls behind the left one.
  // Keep their dark plaster base alike; practical lights still illuminate both.
  mat.wall.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color=vec3(0.);'));
  };
  mat.wall.customProgramCacheKey=()=> 'dark-room-wall-practical-lighting-v1';
  // A real 160 x 80 x 75 cm desk stays parallel to the room walls.
  // Its position is independent of the camera and the tabletop objects.
  const [tw,td,tableHeight]=api.config.tableSize,tt=.046,gap=.008;
  const tableRight=right,tableNormal=normal,tableYaw=theta;
  const tableOffset=V().fromArray(api.config.tableOffset||[0,0,0]);
  const tableCenter=corner.clone().addScaledVector(right,tw/2+gap+tableOffset.x).addScaledVector(normal,td/2+gap+tableOffset.z).setY(0);
  api.keepOnTable=(p,halfX,halfZ,yaw=0)=>{const delta=p.clone().sub(tableCenter),angle=yaw-tableYaw,rx=Math.abs(Math.cos(angle))*halfX+Math.abs(Math.sin(angle))*halfZ,rz=Math.abs(Math.sin(angle))*halfX+Math.abs(Math.cos(angle))*halfZ,x=THREE.MathUtils.clamp(delta.dot(right),-tw/2+rx+.004,tw/2-rx-.004),z=THREE.MathUtils.clamp(delta.dot(normal),-td/2+rz+.004,td/2-rz-.004);return tableCenter.clone().addScaledVector(right,x).addScaledVector(normal,z).setY(p.y);};
  const table=group('Rectangular varnished cherry desk',assembly,tableCenter);table.rotation.y=tableYaw;
  const tabletop=box(V(0,-tt/2,0),[tw,tt,td],mat.wood,'Rectangular solid tabletop with parallel opposite edges',table,.002);
  const legHeight=tableHeight-tt;
  for(const x of [-tw/2+.065,tw/2-.065])for(const z of [-td/2+.065,td/2-.065])box(V(x,-tt-legHeight/2,z),[.058,legHeight,.058],mat.wood,'Square wooden table leg',table,.002);
  for(const z of [-td/2+.030,td/2-.030])box(V(0,-.083,z),[tw-.07,.075,.030],mat.wood,'Straight front and rear table apron',table,.001);
  for(const x of [-tw/2+.030,tw/2-.030])box(V(x,-.083,0),[.030,.075,td-.09],mat.wood,'Straight side table apron',table,.001);
  const corners=[[-tw/2,-td/2],[tw/2,-td/2],[tw/2,td/2],[-tw/2,td/2]].map(([x,z])=>V(x,0,z).applyAxisAngle(V(0,1,0),tableYaw).add(tableCenter));
  api.tableAudit=()=>{const edges=corners.map((q,i)=>corners[(i+1)%4].clone().sub(q));return {width:tw,depth:td,height:tableHeight,thickness:tt,yaw:tableYaw,wallYaw:theta,wallAlignmentDegrees:THREE.MathUtils.radToDeg(tableYaw-theta),wallClearances:[Math.min(...corners.map(p=>normal.dot(p.clone().sub(corner)))),Math.min(...corners.map(p=>right.dot(p.clone().sub(corner))))],corners:corners.map(p=>p.toArray()),cornerAngles:edges.map((e,i)=>THREE.MathUtils.radToDeg(e.angleTo(edges[(i+1)%4]))),oppositeEdgeDifference:[Math.abs(edges[0].length()-edges[2].length()),Math.abs(edges[1].length()-edges[3].length())],unsupportedObjects:solids.filter(s=>{const p=s.center.clone().sub(tableCenter),a=s.yaw-tableYaw,rx=Math.abs(Math.cos(a))*s.half.x+Math.abs(Math.sin(a))*s.half.z,rz=Math.abs(Math.sin(a))*s.half.x+Math.abs(Math.cos(a))*s.half.z;return Math.abs(p.dot(tableRight))+rx>tw/2+.002||Math.abs(p.dot(tableNormal))+rz>td/2+.002;}).map(s=>s.name)};};
  const wallPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,corner);
  function wallAt(u,v,offset=0){const ray=new THREE.Ray(api.refCamera.position,V(u/api.config.width*2-1,1-v/api.config.height*2,.5).unproject(api.refCamera).sub(api.refCamera.position).normalize());return ray.intersectPlane(wallPlane.clone().translate(normal.clone().multiplyScalar(offset)),V());}
  api.wallAt=wallAt;
  const leftPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(right,corner);
  api.leftWallAt=(u,v,offset=0)=>{const ray=new THREE.Ray(api.refCamera.position,V(u/api.config.width*2-1,1-v/api.config.height*2,.5).unproject(api.refCamera).sub(api.refCamera.position).normalize());return ray.intersectPlane(leftPlane.clone().translate(right.clone().multiplyScalar(offset)),V());};
  box(V(0,-tableHeight-.0175,0),[5,.035,4],new THREE.MeshStandardMaterial({color:0x1a1419,roughness:.94}),'Floor below desk',assembly,.001);
  return {theta,normal,right,backdrop,corner,wallAt};
}
