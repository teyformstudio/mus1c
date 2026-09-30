import * as THREE from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

function subdividedLeaf(shape){
  const source=new THREE.ShapeGeometry(shape,16),p=source.attributes.position,idx=source.index.array;let triangles=[];
  for(let i=0;i<idx.length;i+=3)triangles.push([0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,idx[i+j])));
  for(let level=0;level<2;level++){
    const next=[];for(const [a,b,c]of triangles){const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);next.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]);}triangles=next;
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(triangles.flatMap(t=>t.flatMap(p=>p.toArray())),3));source.dispose();return g;
}

export function buildOrganic(api){
  const {scene,assembly,mat,V,mesh,box,tube,torus,cylinder,lathe,group,at,radiusForPixels,contact,all,solids}=api;
  const lavaPos=at(169,701,'y',0),lava=group('Animated lava lamp',assembly,lavaPos);
  function profile(outline){return outline.map(([r,v])=>{const p=at(169,v,'z',lavaPos.z);return [radiusForPixels(p,r),p.y];});}
  const base=profile([[0,700],[77,700],[77,695],[40,605],[75,522]]),vessel=profile([[75,522],[75,519],[40,290],[40,287]]),cap=profile([[42,290],[28,207],[26,204],[0,204]]);
  lathe(base,V(),mat.chrome,'Polished metal lava base',lava);
  const bottom=vessel[0][1],top=vessel.at(-1)[1],height=top-bottom,maxR=vessel[0][0],topR=vessel.at(-1)[0];
  const glassMat=new THREE.MeshPhysicalMaterial({color:0xe8dbf7,transmission:.93,ior:1.46,thickness:.0015,roughness:.035,metalness:0,attenuationColor:0xc1aad9,attenuationDistance:.42,side:THREE.DoubleSide,clearcoat:.5});
  const glass=lathe([...vessel,...vessel.slice().reverse().map(([r,y])=>[r-.0012,y]),vessel[0]],V(),glassMat,'Hollow purple glass vessel',lava);glass.castShadow=false;
  lathe(cap,V(),mat.chrome,'Closed metal lava cap',lava);torus(V(0,bottom,0),maxR,.001,mat.brass,'Lower glass seat',lava,'y');torus(V(0,top,0),topR,.001,mat.brass,'Upper glass seat',lava,'y');
  const waxMaterial=new THREE.MeshPhysicalMaterial({color:0xffb934,emissive:0xff6712,emissiveIntensity:1.45,roughness:.38,clearcoat:.22});
  const wax=new MarchingCubes(32,waxMaterial,false,false,12000);wax.name='Continuous flowing and merging lava wax';wax.position.set(0,bottom+height/2,0);wax.scale.set(maxR-.002,height/2,maxR-.002);lava.add(wax);wax.castShadow=false;all.push(wax);
  const pool=cylinder(V(0,bottom+.002,0),maxR-.004,.003,mat.warm,'Lava heating glow',lava);pool.castShadow=false;
  const lavaLight=new THREE.PointLight(0xff520c,.095,.75,2);lavaLight.position.copy(lavaPos).add(V(0,bottom+.01,0));scene.add(lavaLight);
  const purple=new THREE.PointLight(0x6343ff,.22,2.1,2);purple.position.copy(lavaPos).add(V(-.04,.23,-.75));scene.add(purple);
  contact(lavaPos,maxR*1.35,maxR*1.3,.32);solids.push({name:'lava lamp',center:lavaPos.clone().add(V(0,top/2,0)),half:V(maxR,top/2,maxR),yaw:0});
  const lavaCable=new THREE.CatmullRomCurve3([lavaPos.clone().add(V(0,.002,-maxR*.7)),lavaPos.clone().add(V(-.06,.002,-.1)),V(-.79,.002,-.21),V(-.89,.002,-.68)]);mesh(new THREE.TubeGeometry(lavaCable,60,.0017,8,false),V(),mat.rubber,'Lava lamp power cord',assembly);
  const lampPos=at(1410,677,'y',0),lamp=group('Black metal desk lamp',assembly,lampPos),shadeWorld=at(1384,367,'z',lampPos.z),shadeCenter=shadeWorld.clone().sub(lampPos),shadeR=radiusForPixels(shadeWorld,118);
  cylinder(V(0,.006,0),.064,.012,mat.black,'Weighted circular lamp base',lamp);torus(V(0,.009,0),.061,.0011,mat.metal,'Lamp base rim',lamp,'y');
  const elbow=at(1444,479,'z',lampPos.z).sub(lampPos);tube(V(0,.026,0),elbow,.003,mat.metal,'Lower lamp arm',lamp);tube(elbow,shadeCenter.clone().add(V(.024,.002,-.007)),.0028,mat.metal,'Upper lamp arm',lamp);cylinder(elbow,.006,.010,mat.black,'Adjustable arm hinge',lamp,'z');cylinder(V(0,.019,0),.008,.021,mat.black,'Lower lamp collar',lamp,'y',.005);
  const outer=[];for(let i=0;i<=32;i++){const a=i/32*Math.PI/2;outer.push([Math.max(.001,Math.sin(a)*shadeR),Math.cos(a)*shadeR*.82]);}const inner=outer.slice().reverse().map(([r,y])=>[Math.max(.0005,r-.0017),Math.max(.001,y-.0017)]);
  lathe([...outer,...inner],shadeCenter,mat.black,'Hollow domed metal shade',lamp);
  const bulb=mesh(new THREE.SphereGeometry(.011,32,18),shadeCenter.clone().add(V(0,-.006,0)),mat.warm,'Glowing desk lamp bulb',lamp,false);bulb.scale.y=.6;
  const reflector=cylinder(shadeCenter.clone().add(V(0,.009,0)),shadeR*.72,.001,new THREE.MeshStandardMaterial({color:0xc7aa78,metalness:.88,roughness:.36,side:THREE.DoubleSide}),'Metal shade reflector',lamp);reflector.castShadow=false;
  const warm=new THREE.PointLight(0xffad55,.65,2.5,2);warm.position.copy(shadeWorld).add(V(0,-.027,0));scene.add(warm);
  const spot=new THREE.SpotLight(0xffaf59,1.05,3,Math.PI*.39,.75,2);spot.position.copy(shadeWorld).add(V(0,-.025,0));spot.target.position.set(.12,0,.11);scene.add(spot,spot.target);spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);spot.shadow.bias=-.00012;spot.shadow.normalBias=.0013;spot.shadow.camera.near=.03;spot.shadow.camera.far=3;
  const key=new THREE.DirectionalLight(0xe0d3c2,1.65);key.position.set(-.3,.8,1.3);scene.add(key);scene.add(new THREE.HemisphereLight(0xb5aacc,0x1c1314,.52));
  const bounce=new THREE.PointLight(0xff8748,.085,1.4,2);bounce.position.set(.39,.11,.39);scene.add(bounce);
  const cable=new THREE.CatmullRomCurve3([lampPos.clone().add(V(.039,.002,0)),lampPos.clone().add(V(.09,.002,-.04)),V(.62,.002,-.84),V(.9,.002,-.90)]);mesh(new THREE.TubeGeometry(cable,45,.0017,8,false),V(),mat.rubber,'Desk lamp power cord',assembly);contact(lampPos,.079,.079,.34);solids.push({name:'desk lamp base',center:lampPos.clone().add(V(0,.006,0)),half:V(.064,.006,.064),yaw:0});
  const shelfP=at(164,146,'z',-.838),shelfTop=shelfP.y+.011;
  box(shelfP,[.44,.022,.17],mat.wood,'Wooden wall shelf',assembly,.001);
  for(const x of [-.16,.16]){box(shelfP.clone().add(V(x,-.042,-.057)),[.008,.066,.018],mat.black,'Shelf wall bracket',assembly,.001);tube(shelfP.clone().add(V(x,-.062,-.055)),shelfP.clone().add(V(x,-.011,.053)),.003,mat.black,'Shelf diagonal brace',assembly);}
  const plant=group('Potted trailing heart leaf plant',assembly),leafGeos=[],veinGeos=[];
  let plantRoot;
  for(const [u,r]of [[50,.043],[178,.052]]){const p=at(u,119,'z',-.814);p.y=shelfTop;lathe([[0,0],[r*.66,0],[r*.75,.004],[r,.075],[r,.081],[r-.002,.081],[r-.006,.072],[r*.66,.008],[0,.008]],p,mat.brass,'Hollow metal plant pot',plant);cylinder(p.clone().add(V(0,.072,0)),r-.005,.003,mat.soil,'Potting soil',plant);torus(p.clone().add(V(0,.078,0)),r-.001,.0018,mat.brass,'Folded pot rim',plant,'y');plantRoot=p.clone().add(V(0,.073,0));}
  const anchors=[[252,64,49,60],[327,44,53,49],[407,114,53,107],[322,171,64,90],[273,213,48,67],[401,224,36,71],[312,270,47,96],[427,270,53,113],[266,354,32,55],[350,324,43,95],[285,426,58,78],[390,415,69,64],[253,488,44,68],[329,517,47,89],[251,562,65,63],[292,602,49,64],[378,27,49,92],[143,17,66,55],[27,31,67,49],[275,35,48,58],[194,24,63,52],[93,10,58,56],[310,388,32,64],[307,102,51,55]];
  const points=[plantRoot,plantRoot.clone().add(V(.035,.040,.012)),...[[280,68,-.81],[303,108,-.58],[305,206,-.49],[291,306,-.39],[310,399,-.31],[283,481,-.27],[276,571,-.22],[300,627,-.17]].map(([u,v,z])=>at(u,v,'z',z))],vine=new THREE.CatmullRomCurve3(points);mesh(new THREE.TubeGeometry(vine,110,.0011,8,false),V(),mat.veins,'Vine growing from the soil',plant);
  for(let i=0;i<anchors.length;i++){
    const [u,v,pw,ph]=anchors[i],z=v<90?-.77:-.56+Math.min(v,600)/1800+(i%3)*.025,p=at(u,v,'z',z),width=Math.abs(at(u+pw/2,v,'z',z).x-at(u-pw/2,v,'z',z).x),height=Math.abs(at(u,v+ph/2,'z',z).y-at(u,v-ph/2,'z',z).y);
    const s=new THREE.Shape();s.moveTo(0,.05);s.bezierCurveTo(.17,.24,.5,.17,.48,-.14);s.bezierCurveTo(.46,-.43,.18,-.54,0,-.66);s.bezierCurveTo(-.19,-.53,-.47,-.43,-.48,-.14);s.bezierCurveTo(-.5,.17,-.17,.24,0,.05);
    let g=subdividedLeaf(s);const pos=g.attributes.position,color=[],c=new THREE.Color().setHSL(.245+(i%4)*.016,.5,.145+(i%3)*.02);
    for(let j=0;j<pos.count;j++){const x=pos.getX(j),y=pos.getY(j),curve=.17*Math.max(0,1-(x/.50)**2)*Math.sin((y+.66)/.9*Math.PI)+.012*Math.sin(x*8+y*6);pos.setXYZ(j,x*width/.96,(y+.21)*height/.85,curve*height);const shade=.91+.07*Math.sin(y*13)+.025*Math.cos(x*24);color.push(c.r*shade,c.g*shade,c.b*shade);}g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g=mergeVertices(g,1e-7);g.computeVertexNormals();
    const matrix=new THREE.Matrix4().compose(p,new THREE.Quaternion().setFromEuler(new THREE.Euler((i%4-1.5)*.15,(i%3-1)*.25,(i%5-2)*.14)),V(1,1,1));g.applyMatrix4(matrix);leafGeos.push(g);
    const surface=(x,y)=>{const xx=x/width*.96,yy=y/height*.85-.21,z=(.17*Math.max(0,1-(xx/.5)**2)*Math.sin((yy+.66)/.9*Math.PI)+.012*Math.sin(xx*8+yy*6))*height+.00012;return V(x,y,z).applyMatrix4(matrix);};
    const vp=[surface(0,height*.26),surface(0,0),surface(0,-height*.49)];veinGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vp),15,.00028,5,false));
    for(const t of [.25,.4,.56,.7])for(const side of [-1,1]){const y=height*(.3-.8*t),x=side*width*.39*(1-t),branch=[surface(0,y),surface(x*.55,y+height*.035),surface(x,y+height*.07)];veinGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(branch),6,.00013,4,false));}
    const start=vine.getPoint(THREE.MathUtils.clamp(.12+v/750,0,1)),end=vp[0];veinGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start,start.clone().lerp(end,.65).add(V(0,.002,.006)),end]),10,.00048,5,false));
  }
  mesh(mergeGeometries(leafGeos),V(),mat.leaf,'Twenty four separate curved leaves',plant);mesh(mergeGeometries(veinGeos),V(),mat.veins,'Leaf veins and petioles',plant);
  let lastWaxTime=-100;
  function update(time){
    if(Math.abs(time-lastWaxTime)<1/24)return;lastWaxTime=time;wax.reset();wax.addBall(.5,.105,.5,2.6,12);
    for(let i=0;i<4;i++){const phase=time*.047+i*1.63,y=.18+.64*(.5+.5*Math.sin(phase));wax.addBall(.5+.043*Math.sin(phase*1.23+i),y,.5+.045*Math.cos(phase*.91+i),1.25+.32*Math.sin(phase*.8+i),12);}
    const size=wax.size;for(let z=1;z<size-1;z++)for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){const yy=y/size,xx=(x/size-.5)*2,zz=(z/size-.5)*2,r=(maxR+(topR-maxR)*yy-.0025)/(maxR-.002);if(yy<.022||yy>.975||xx*xx+zz*zz>r*r)wax.field[z*size*size+y*size+x]=0;}wax.update();
  }
  function audit(){const pos=wax.geometry.attributes.position;let overflow=0;for(let i=0;i<wax.geometry.drawRange.count;i++){const y=(pos.getY(i)+1)/2,r=(maxR+(topR-maxR)*y-.001)/(maxR-.002);overflow=Math.max(overflow,Math.hypot(pos.getX(i),pos.getZ(i))-r);}return {waxVertices:wax.geometry.drawRange.count,waxOverflow:overflow,lavaGlassHeight:height};}
  return {update,audit,leafCount:anchors.length,wax,lava,lamp};
}
