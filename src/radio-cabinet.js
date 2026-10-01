import * as THREE from 'three';

function roundedRect(left,bottom,right,top,radius,Type=THREE.Shape){
  const p=new Type(),r=Math.min(radius,(right-left)/2,(top-bottom)/2);
  p.moveTo(left+r,bottom);p.lineTo(right-r,bottom);p.quadraticCurveTo(right,bottom,right,bottom+r);
  p.lineTo(right,top-r);p.quadraticCurveTo(right,top,right-r,top);
  p.lineTo(left+r,top);p.quadraticCurveTo(left,top,left,top-r);
  p.lineTo(left,bottom+r);p.quadraticCurveTo(left,bottom,left+r,bottom);p.closePath();return p;
}
function moulding(shape,depth,bevel){return new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:6});}

// Separate moulded covers enclose a hollow cabinet. Vents pierce the covers;
// dark liners sit farther inside, leaving visible aperture walls and depth.
export function buildRecorderCabinet(api){
  const {config,hero,mat,V,mesh,box,screw,torus}=api,W=config.radioWidth,H=config.radioHeight,D=config.radioDepth;
  const bevel=.0012,face=roundedRect(-W/2+bevel,.008+bevel,W/2-bevel,H-bevel,.004);
  for(const cx of [-.055,.055])face.holes.push(roundedRect(cx-.0525-bevel,.045-bevel,cx+.0525+bevel,.128+bevel,.0025,THREE.Path));
  const fascia=mesh(moulding(face,.006-2*bevel,bevel),V(0,0,-.006+bevel),mat.black,'Bevelled recorder fascia with two open cassette pockets');
  fascia.userData.cabinetBevel=bevel;
  const rear=roundedRect(-W/2+.0065,.008,W/2-.0065,H-.002,.003);
  for(let i=0;i<18;i++){const x=-.105+i*.012;rear.holes.push(roundedRect(x-.003,.132,x+.003,.152,.001,THREE.Path));}
  rear.holes.push(roundedRect(-.097,.0095,.097,.0705,.002,THREE.Path));
  mesh(moulding(rear,.0045,.0004),V(0,0,-D-.0025),mat.black,'Rear service cover with deep ventilation apertures');
  box(V(0,.040,-D-.0010),[.19,.057,.0016],mat.plastic,'Recessed removable battery door',hero,.0005);
  box(V(0,.066,-D-.0019),[.025,.002,.0005],mat.rubber,'Battery door finger recess',hero,.0002);
  for(const x of [-.229,.229])for(const y of [.022,H-.022])screw(V(x,y,-D-.0032));
  box(V(0,.142,-D+.0055),[.24,.028,.001],mat.rubber,'Recessed dark rear vent liner',hero,.0003);
  const side=roundedRect(.0025,.0084,D-.0025,H-.0004,.003);
  for(let i=0;i<6;i++){const s=.026+i*.011;side.holes.push(roundedRect(s-.0015,.053,s+.0015,.091,.001,THREE.Path));}
  for(const s of [.024,.073]){const port=new THREE.Path();port.absarc(s,.030,.003,0,Math.PI*2,true);side.holes.push(port);}
  const sideGeometry=moulding(side,.002,.0003);sideGeometry.rotateY(Math.PI/2);
  for(const sign of [-1,1]){
    mesh(sideGeometry,V(sign>0?W/2-.0023:-W/2+.0003,0,0),mat.black,(sign<0?'Left':'Right')+' moulded side cover with open slots');
    box(V(sign*(W/2-.008),.065,-D/2),[.001,.083,D-.024],mat.rubber,'Dark electronics liner inside side apertures',hero,.0003);
    for(const s of [.024,.073]){
      const sleeve=mesh(new THREE.CylinderGeometry(.00265,.00265,.004,20,1,true),V(sign*(W/2-.0015),.030,-s),mat.metal,'Recessed hollow connector sleeve');sleeve.rotation.z=Math.PI/2;
      const rim=torus(V(sign*(W/2-.0003),.030,-s),.003,.0004,mat.chrome,'Small connector retaining rim');rim.rotation.y=Math.PI/2;
    }
  }
  const roof=roundedRect(-W/2+.002,-D+.002,W/2-.002,-.002,.003);
  for(let i=0;i<18;i++){const x=-.083+i*.01;roof.holes.push(roundedRect(x-.002,-.097,x+.002,-.083,.0007,THREE.Path));}
  const roofGeometry=moulding(roof,.0025,.0005);roofGeometry.rotateX(Math.PI/2);
  mesh(roofGeometry,V(0,H-.0005,0),mat.black,'Bevelled cabinet roof with through ventilation slots');
  box(V(0,H-.006,-.090),[.19,.001,.024],mat.rubber,'Deep shadow inside top ventilation slots',hero,.0003);
  box(V(0,.010,-D/2),[W-.001,.004,D-.001],mat.black,'Rounded underside cabinet cover',hero,.001);
  for(const x of [-.119,.119]){
    box(V(x,H/2,-.0003),[.002,H-.017,.001],mat.rubber,'Inset fascia assembly channel',hero,.0003);
    for(const dx of [-.0016,.0016])box(V(x+dx,H/2,.0002),[.0005,H-.019,.0011],mat.black,'Bevelled lips beside fascia channel',hero,.0002);
  }
  for(const x of [-.061,.061]){
    box(V(x,.035,-.0002),[.10,.0014,.001],mat.rubber,'Recess above transport keys',hero,.0003);
    box(V(x,.034,.0001),[.10,.0006,.001],mat.black,'Lower bevel of transport key surround',hero,.0002);
  }
  return {cabinetBevel:bevel,cabinetCornerRadius:.004,openTopVents:18,openRearVents:18,openSideVents:12,recessedConnectors:4};
}
