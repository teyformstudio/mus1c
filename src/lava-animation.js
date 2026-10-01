// Keep the original 36-cell field and wax profile; cache its fixed vessel boundary.
export function createLavaAnimation(wax,centres,{maxRadius,topRadius}){
  const size=wax.size,size2=size*size,coordinates=Float64Array.from({length:size},(_,i)=>i/size),outside=[];
  for(let z=1;z<size-1;z++)for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const yy=coordinates[y],xx=(coordinates[x]-.5)*2,zz=(coordinates[z]-.5)*2,r=(maxRadius+(topRadius-maxRadius)*yy-.0035)/(maxRadius-.002);
    if(yy<.022||yy>.975||xx*xx+zz*zz>r*r)outside.push(z*size2+y*size+x);
  }
  let lastTime=-Infinity;
  function addBall(bx,by,bz,strength,stretch){
    const r=Math.sqrt(strength/12);
    const minX=Math.max(1,Math.floor((bx-r)*size)),maxX=Math.min(size-1,Math.ceil((bx+r)*size));
    const minY=Math.max(1,Math.floor((by-r/stretch)*size)),maxY=Math.min(size-1,Math.ceil((by+r/stretch)*size));
    const minZ=Math.max(1,Math.floor((bz-r)*size)),maxZ=Math.min(size-1,Math.ceil((bz+r)*size));
    for(let z=minZ;z<maxZ;z++){
      const dz=coordinates[z]-bz;
      for(let y=minY;y<maxY;y++){
        const dy=(coordinates[y]-by)*stretch,offset=z*size2+y*size,distanceYZ=dy*dy+dz*dz+.000001;
        for(let x=minX;x<maxX;x++){
          const dx=coordinates[x]-bx,value=strength/(dx*dx+distanceYZ)-12;
          if(value>0)wax.field[offset+x]+=value;
        }
      }
    }
  }
  function update(time){
    if(Math.abs(time-lastTime)<1/24)return false;
    lastTime=time;
    wax.field.fill(0);wax.normal_cache.fill(0);
    wax.addBall(.5,.105,.5,1.45,12);
    for(let i=0;i<3;i++){
      const initial=[-1.0,-.05,1.38][i],phase=time*.122+initial,y=.17+.71*(.5+.5*Math.sin(phase));
      const x=[.64,.36,.57][i]+.035*(Math.sin(phase*1.23+i)-Math.sin(initial*1.23+i)),z=.5+.04*Math.cos(phase*.91+i);
      addBall(x,y,z,[2.8,3.4,3.0][i]+.10*Math.sin(phase*.8+i),i===1?1.25:1.65);
      centres[i].set((x-.5)*2,(y-.5)*2,(z-.5)*2);
    }
    for(const index of outside)wax.field[index]=0;
    wax.update();return true;
  }
  return {update};
}
