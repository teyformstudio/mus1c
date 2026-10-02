import {createLavaPhysics} from './lava-physics.js';

const smoother=value=>{const t=Math.min(1,Math.max(0,value));return t*t*t*(t*(t*6-15)+10);};

export function createLavaAnimation(wax,centres,{maxRadius,topRadius}){
  const size=wax.size,size2=size*size,coordinates=Float64Array.from({length:size},(_,i)=>i/size),boundary=new Float32Array(size**3);
  const physics=createLavaPhysics(topRadius/maxRadius);
  for(let z=1;z<size-1;z++)for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const yy=coordinates[y],xx=(coordinates[x]-.5)*2,zz=(coordinates[z]-.5)*2;
    const radius=(maxRadius+(topRadius-maxRadius)*yy-.0025)/(maxRadius-.002);
    boundary[z*size2+y*size+x]=smoother((radius-Math.hypot(xx,zz))/.08)*smoother((yy-.025)/.035)*smoother((.975-yy)/.035);
  }
  wax.isolation=1;
  const distanceX=new Float64Array(size),distanceY=new Float64Array(size),distanceZ=new Float64Array(size);
  let lastTime=-Infinity;
  // The compact cubic kernel has continuous slope and curvature at its support.
  function addBall(bx,by,bz,strength,stretch,support=.34){
    const inverseRadius2=1/(support*support);
    const minX=Math.max(1,Math.floor((bx-support)*size)),maxX=Math.min(size-1,Math.ceil((bx+support)*size));
    const minY=Math.max(1,Math.floor((by-support/stretch)*size)),maxY=Math.min(size-1,Math.ceil((by+support/stretch)*size));
    const minZ=Math.max(1,Math.floor((bz-support)*size)),maxZ=Math.min(size-1,Math.ceil((bz+support)*size));
    for(let x=minX;x<maxX;x++){const dx=coordinates[x]-bx;distanceX[x]=dx*dx;}
    for(let y=minY;y<maxY;y++){const dy=(coordinates[y]-by)*stretch;distanceY[y]=dy*dy;}
    for(let z=minZ;z<maxZ;z++){const dz=coordinates[z]-bz;distanceZ[z]=dz*dz;}
    for(let z=minZ;z<maxZ;z++){
      for(let y=minY;y<maxY;y++){
        const offset=z*size2+y*size,distanceYZ=distanceY[y]+distanceZ[z];
        if(distanceYZ>=support*support)continue;
        for(let x=minX;x<maxX;x++){
          const kernel=1-(distanceX[x]+distanceYZ)*inverseRadius2;
          if(kernel>0)wax.field[offset+x]+=strength*kernel*kernel*kernel;
        }
      }
    }
  }
  // The fixed hot pool is identical on every frame. Preserve its raw Float32
  // field so moving bodies retain exactly the original addition order.
  wax.field.fill(0);addBall(.5,.105,.5,1.45,1,.36);
  const poolField=wax.field.slice();
  const streamedAttributes=[wax.geometry.attributes.position,wax.geometry.attributes.normal];
  function update(time,visible=true){
    if(time===lastTime)return false;
    const bodies=physics.sample(time);
    if(!visible)return false;
    lastTime=time;wax.field.set(poolField);wax.normal_cache.fill(0);
    for(let i=0;i<bodies.length;i++){
      const body=bodies[i];addBall(body.x,body.y,body.z,body.strength,body.stretch);
      centres[i].set((body.x-.5)*2,(body.y-.5)*2,(body.z-.5)*2);
    }
    for(let index=0;index<boundary.length;index++)wax.field[index]*=boundary[index];
    wax.update();
    // MarchingCubes reserves capacity for its largest shape. Upload only the
    // current draw range; unused capacity never contributes to either pass.
    for(const attribute of streamedAttributes){
      attribute.clearUpdateRanges();attribute.addUpdateRange(0,wax.geometry.drawRange.count*attribute.itemSize);
    }
    return true;
  }
  return {update};
}
