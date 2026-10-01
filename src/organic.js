import * as THREE from 'three';
import {lavaMaterials} from './lava-materials.js';
import {canvasTexture} from './materials.js';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {createLavaAnimation} from './lava-animation.js';
import {smallBubblePose} from './lava-physics.js';
import {createAirDust} from './air-dust.js';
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
  const bottom=vessel[0][1],top=vessel.at(-1)[1],height=top-bottom,maxR=vessel[0][0],topR=vessel.at(-1)[0],lavaMat=lavaMaterials(bottom,top,maxR,mat.chrome);
  lathe(base,V(),lavaMat.metal,'Polished metal lava base with coloured reflections',lava);
  const glass=lathe([...vessel,...vessel.slice().reverse().map(([r,y])=>[r-.0012,y]),vessel[0]],V(),lavaMat.glass,'Hollow clear glass vessel',lava);glass.castShadow=false;glass.renderOrder=4;
  const liquidProfile=[[0,bottom+.0015],...vessel.map(([r,y])=>[r-.0016,y]),[0,top-.001]];
  const liquidBack=lathe(liquidProfile,V(),lavaMat.liquid,'Deep ruby liquid behind the wax',lava);liquidBack.renderOrder=1;
  const liquidFront=lathe(liquidProfile,V(),lavaMat.liquidFront,'Thin glowing magenta liquid at the glass surface',lava);liquidFront.renderOrder=3;
  lathe(cap,V(),lavaMat.metal,'Metal lava cap with blue pink and orange reflections',lava);
  const rimMat=new THREE.MeshBasicMaterial({color:0xff7028,toneMapped:false});
  torus(V(0,bottom,0),maxR,.00065,rimMat,'Bright lower glass seat',lava,'y');torus(V(0,top,0),topR,.00055,rimMat,'Bright upper glass seat',lava,'y');
  const wax=new MarchingCubes(40,lavaMat.wax,false,false,16000);wax.name='Continuous flowing and merging lava wax';wax.position.set(0,bottom+height/2,0);wax.scale.set(maxR-.002,height/2,maxR-.002);lava.add(wax);wax.castShadow=false;all.push(wax);
  const waxAnimation=createLavaAnimation(wax,lavaMat.centres,{maxRadius:maxR,topRadius:topR});
  const pool=cylinder(V(0,bottom+.002,0),maxR-.003,.003,lavaMat.pool,'Hot yellow centre and orange edge of the wax pool',lava);pool.castShadow=false;
  const haloMap=canvasTexture(128,128,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,.24)');g.addColorStop(.40,'rgba(255,255,255,.13)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:haloMap,color:0xff1548,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));halo.name='Soft local red glow around the liquid';halo.position.set(0,bottom+height*.48,0);halo.scale.set(maxR*3.1,height*1.3,1);lava.add(halo);
  const lavaLight=new THREE.PointLight(0xff4b0a,.083,.72,2);lavaLight.position.copy(lavaPos).add(V(0,bottom+.01,0));scene.add(lavaLight);
  const wallGlow=new THREE.SpotLight(0xff304b,.15,.9,.55,.85,2);wallGlow.position.copy(lavaPos).add(V(0,bottom+height*.42,-.025));wallGlow.target.position.copy(api.roomCorner).setY(bottom+height*.43);scene.add(wallGlow,wallGlow.target);
  // Low energy diffuse fills approximate coloured bounce. Unlike a one-sided
  // rectangle they have no emitter plane cutting across the walls or tabletop.
  const purple=new THREE.PointLight(0x361aff,.052,1.5,2);purple.name='Diffuse violet bounce behind the lava lamp';purple.position.copy(lavaPos).add(V(-.020,.23,-.11));scene.add(purple);
  const wallLights=[];
  const pinkPosition=api.roomCorner.clone().addScaledVector(api.wallRight,api.wallRight.dot(api.hero.position.clone().sub(api.roomCorner))-.045).addScaledVector(api.wallNormal,.085).setY(api.config.radioHeight+.002);
  for(const [name,p,color,power,width,height,outward]of [
    ['Blue wash on the left corner',api.leftWallAt(100,275,.11),0x193dff,5,.20,.26,api.wallRight],
    ['Ruby light below the lava lamp on the left wall',api.leftWallAt(18,490,.09),0xff3b31,3,.12,.16,api.wallRight],
    ['Blue violet light behind the recorder and leaves',api.wallAt(320,320,.13),0x294bff,5.5,.26,.28,api.wallNormal],
    ['Pink light on the lower wall behind the recorder',pinkPosition,0xff429b,6.5,.22,.18,api.wallNormal],
    ['Golden desk lamp light on the right wall',api.wallAt(1350,520,.13),0xffb53d,7,.23,.27,api.wallNormal]
  ]){
    const energy=name.startsWith('Blue')?.25:name.startsWith('Golden')?.30:.14;
    const light=new THREE.PointLight(color,power*width*height*energy,1.8,2);light.name=name;
    const along=outward===api.wallNormal?api.wallRight:api.wallNormal;
    const clearance=along.dot(p.clone().sub(api.roomCorner));
    p.addScaledVector(along,Math.max(0,width/2+.025-clearance));p.y=Math.max(p.y,height/2+.008);
    light.position.copy(p);scene.add(light);wallLights.push(light);
  }
  contact(lavaPos,maxR*1.35,maxR*1.3,.32);solids.push({name:'lava lamp',center:lavaPos.clone().add(V(0,top/2,0)),half:V(maxR,top/2,maxR),yaw:0});
  const lavaPlug=api.leftWallAt(15,652,.008);
  const lavaCable=new THREE.CatmullRomCurve3([lavaPos.clone().add(V(0,.002,-maxR*.7)),lavaPos.clone().add(V(-.06,.002,-.1)),api.keepOnTable(at(35,680,'y',.002),.003,.003),lavaPlug]);mesh(new THREE.TubeGeometry(lavaCable,60,.0017,8,false),V(),mat.rubber,'Lava lamp power cord',assembly);
  let lampPos=at(1410,677,'y',0);lampPos.x-=.018;lampPos=api.keepOnTable(lampPos,.049,.049);const lamp=group('Black metal desk lamp',assembly,lampPos),shadeWorld=at(1384,367,'z',lampPos.z+.080),shadeCenter=shadeWorld.clone().sub(lampPos),shadeR=radiusForPixels(shadeWorld,118);
  cylinder(V(0,.006,0),.049,.012,mat.black,'Weighted circular lamp base',lamp);torus(V(0,.009,0),.047,.0011,mat.metal,'Lamp base rim',lamp,'y');
  const elbow=at(1444,479,'z',lampPos.z).sub(lampPos),upper=shadeCenter.clone().add(V(.024,.002,-.007));
  for(const dx of [-.007,.007]){tube(V(dx,.026,0),elbow.clone().add(V(dx,0,0)),.0041,mat.metal,'Paired lower lamp arm',lamp);tube(elbow.clone().add(V(dx,0,0)),upper.clone().add(V(dx,0,0)),.0038,mat.metal,'Paired upper lamp arm',lamp);}
  cylinder(elbow,.009,.026,mat.black,'Adjustable arm hinge',lamp,'z');cylinder(V(0,.019,0),.010,.024,mat.black,'Lower lamp collar',lamp,'y',.006);
  for(const end of [elbow,upper]){tube(end.clone().add(V(-.013,0,0)),end.clone().add(V(.013,0,0)),.0024,mat.chrome,'Arm cross pin',lamp);}
  const armStart=V(.007,.026,0),armEnd=elbow.clone().add(V(.007,0,0)),springAnchorA=armStart.clone().lerp(armEnd,.17),springAnchorB=armStart.clone().lerp(armEnd,.57),springStart=springAnchorA.clone().add(V(.012,0,.006)),springEnd=springAnchorB.clone().add(V(.012,0,.006)),springAxis=springEnd.clone().sub(springStart),springU=springAxis.clone().normalize().cross(V(0,0,1)).normalize(),springV=springAxis.clone().normalize().cross(springU).normalize(),springPoints=[springStart];
  for(let i=0;i<=120;i++){const t=.09+.82*i/120,angle=i/120*Math.PI*20;springPoints.push(springStart.clone().addScaledVector(springAxis,t).addScaledVector(springU,.0036*Math.cos(angle)).addScaledVector(springV,.0036*Math.sin(angle)));}springPoints.push(springEnd);
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPoints),180,.00055,6,false),V(),mat.metal,'Ten turn tension spring aligned between arm anchors',lamp);
  for(const [anchor,end]of [[springAnchorA,springStart],[springAnchorB,springEnd]])tube(anchor,end,.0011,mat.chrome,'Spring anchor pin attached to lower arm',lamp);
  const outer=[];for(let i=0;i<=32;i++){const a=i/32*Math.PI/2;outer.push([Math.max(.001,Math.sin(a)*shadeR),Math.cos(a)*shadeR*.82]);}const inner=outer.slice().reverse().map(([r,y])=>[Math.max(.0005,r-.0017),Math.max(.001,y-.0017)]);
  lathe([...outer,...inner],shadeCenter,mat.black,'Hollow domed metal shade',lamp);
  const bulb=mesh(new THREE.SphereGeometry(.011,32,18),shadeCenter.clone().add(V(0,-.006,0)),mat.warm,'Glowing desk lamp bulb',lamp,false);bulb.scale.y=.6;
  const reflector=cylinder(shadeCenter.clone().add(V(0,.009,0)),shadeR*.72,.001,new THREE.MeshStandardMaterial({color:0xc7aa78,emissive:0xff7510,emissiveIntensity:.8,metalness:.25,roughness:.36,side:THREE.DoubleSide}),'Metal shade reflector',lamp);reflector.castShadow=false;
  cylinder(shadeCenter.clone().add(V(0,-.001,0)),shadeR*.94,.0005,new THREE.MeshBasicMaterial({color:0xffa62b,toneMapped:false}),'Warm lit underside of the lamp shade',lamp);
  // The extended bulb lights its own arm and shade from many directions.
  // A single shadow ray from inside the fixture creates an artificial dark line.
  lamp.traverse(part=>{if(part.isMesh)part.castShadow=false;});
  const warm=new THREE.RectAreaLight(0xff8614,28,.055,.036);warm.name='Extended warm desk lamp emitter';warm.position.copy(shadeWorld).add(V(0,-.027,0));warm.lookAt(warm.position.clone().add(V(0,-1,0)));scene.add(warm);
  const spot=new THREE.SpotLight(0xff941c,.62,3,Math.PI*.39,.75,2);spot.name='Soft desk lamp shadow';spot.position.copy(shadeWorld).add(V(0,-.025,0));spot.target.position.set(.15,0,.25);scene.add(spot,spot.target);spot.castShadow=true;
  spot.shadow.mapSize.set(4096,4096);spot.shadow.radius=5;spot.shadow.focus=1;
  spot.shadow.bias=-.000025;spot.shadow.normalBias=.00055;spot.shadow.camera.near=.03;spot.shadow.camera.far=2.4;
  const key=new THREE.DirectionalLight(0x929ddc,.28);key.position.set(-.3,.8,1.3);scene.add(key);scene.add(new THREE.HemisphereLight(0x66608e,0x382113,.105));
  const lampPlug=api.roomCorner.clone().addScaledVector(api.wallRight,1.08).addScaledVector(api.wallNormal,.006).setY(.034);
  const cable=new THREE.CatmullRomCurve3([lampPos.clone().add(V(.020,.002,.020)),lampPos.clone().add(V(-.025,.002,-.018)),lampPlug.clone().setY(.002),lampPlug]);mesh(new THREE.TubeGeometry(cable,45,.0017,8,false),V(),mat.rubber,'Desk lamp power cord',assembly);contact(lampPos,.062,.062,.34);solids.push({name:'desk lamp base',center:lampPos.clone().add(V(0,.006,0)),half:V(.049,.006,.049),yaw:0});
  for(const [p,angle]of [[lampPlug,api.roomYaw],[lavaPlug,api.roomYaw+Math.PI/2]]){const plug=box(p,[.018,.024,.008],mat.black,'Power plug attached to the wall',assembly,.002);plug.rotation.y=angle;}
  const shelfY=api.wallAt(164,146,.080).y,shelfTop=shelfY+.008;
  const mainShelfP=api.roomCorner.clone().addScaledVector(api.wallRight,.065).addScaledVector(api.wallNormal,.065).setY(shelfY),leftShelfP=api.roomCorner.clone().addScaledVector(api.wallRight,.065).addScaledVector(api.wallNormal,.38).setY(shelfY);
  const shelf=box(mainShelfP,[.13,.016,.13],mat.wood,'Main board of continuous corner shelf',assembly,.001);shelf.rotation.y=api.roomYaw;
  const leftShelf=box(leftShelfP,[.13,.016,.50],mat.wood,'Return board of continuous corner shelf',assembly,.001);leftShelf.rotation.y=api.roomYaw;
  for(const [side,dist]of [[0,.075],[1,.22],[1,.43],[1,.58]]){const along=side?api.wallNormal:api.wallRight,out=side?api.wallRight:api.wallNormal,p=api.roomCorner.clone().addScaledVector(along,dist).addScaledVector(out,.008).setY(shelfY-.04);const bracket=box(p,[.008,.066,.016],mat.black,'Shelf bracket anchored to plaster',assembly,.001);bracket.rotation.y=api.roomYaw+side*Math.PI/2;tube(p.clone().add(V(0,-.02,0)),p.clone().addScaledVector(out,.109).add(V(0,.031,0)),.003,mat.black,'Shelf diagonal brace',assembly);}
  const plant=group('Potted trailing heart leaf plant',assembly),leafGeos=[],veinGeos=[];
  function plantAt(u,v,z,padding=.065){const p=at(u,v,'z',z);return api.wallRight.dot(p.clone().sub(api.roomCorner))<padding?api.leftWallAt(u,v,padding):p;}
  let plantRoot;const plantRoots=[];
  for(const [u,r]of [[50,.029],[178,.035]]){const p=plantAt(u,119,api.wallZ+.085,.075),delta=p.clone().sub(api.roomCorner);p.addScaledVector(api.wallNormal,THREE.MathUtils.clamp(delta.dot(api.wallNormal),.13+r,.63-r)-delta.dot(api.wallNormal));p.y=shelfTop;lathe([[0,0],[r*.66,0],[r*.75,.004],[r,.075],[r,.081],[r-.002,.081],[r-.006,.072],[r*.66,.008],[0,.008]],p,mat.brass,'Hollow metal plant pot',plant);cylinder(p.clone().add(V(0,.072,0)),r-.005,.003,mat.soil,'Potting soil',plant);torus(p.clone().add(V(0,.078,0)),r-.001,.0018,mat.brass,'Folded pot rim',plant,'y');plantRoot=p.clone().add(V(0,.073,0));plantRoots.push(plantRoot);}
  const anchors=[[252,64,49,60],[327,44,53,49],[407,114,53,107],[322,171,64,90],[273,213,48,67],[401,224,36,71],[312,270,47,96],[427,270,53,113],[266,354,32,55],[350,324,43,95],[285,426,58,78],[390,415,69,64],[253,488,44,68],[329,517,47,89],[251,562,65,63],[292,602,49,64],[378,27,49,92],[143,17,66,55],[27,31,67,49],[275,35,48,58],[194,24,63,52],[93,10,58,56],[310,388,32,64],[307,102,51,55]];
  const points=[plantRoot,plantRoot.clone().add(V(.035,.040,.012)),...[[280,68,-.81],[303,108,-.58],[305,206,-.49],[291,306,-.39],[310,399,-.31],[283,481,-.27],[276,571,-.22],[300,627,-.17]].map(([u,v,z])=>plantAt(u,v,api.wallZ+.13+v/600*.20))],vine=new THREE.CatmullRomCurve3(points);mesh(new THREE.TubeGeometry(vine,110,.0017,8,false),V(),mat.veins,'Vine growing from the soil',plant);
  const canopy=new THREE.CatmullRomCurve3([plantRoots[0],plantRoots[0].clone().add(V(0,.07,.016)),...[[85,15],[170,12],[260,25],[325,45]].map(([u,v])=>plantAt(u,v,api.wallZ+.19))]);mesh(new THREE.TubeGeometry(canopy,70,.0014,7,false),V(),mat.veins,'Canopy branches connected to the left pot',plant);
  const upperVine=new THREE.CatmullRomCurve3([plantRoot,plantRoot.clone().add(V(.03,.07,.01)),...[[275,35],[355,25],[407,114],[390,220]].map(([u,v])=>plantAt(u,v,api.wallZ+.22))]);mesh(new THREE.TubeGeometry(upperVine,70,.0014,7,false),V(),mat.veins,'Upper plant stems rooted in the right pot',plant);
  const branchCurves=[vine,canopy,upperVine];let maxLeafAttachmentGap=0;
  for(let i=0;i<anchors.length;i++){
    const [u,v,pw,ph]=anchors[i],depth=api.wallZ+.13+Math.min(v,600)/600*.20+(i%3)*.012,p=plantAt(u,v,depth),z=p.z,width=Math.abs(at(u+pw/2,v,'z',z).x-at(u-pw/2,v,'z',z).x),height=Math.abs(at(u,v+ph/2,'z',z).y-at(u,v-ph/2,'z',z).y);
    const s=new THREE.Shape();s.moveTo(0,.05);s.bezierCurveTo(.17,.24,.5,.17,.48,-.14);s.bezierCurveTo(.46,-.43,.18,-.54,0,-.66);s.bezierCurveTo(-.19,-.53,-.47,-.43,-.48,-.14);s.bezierCurveTo(-.5,.17,-.17,.24,0,.05);
    let g=subdividedLeaf(s);const pos=g.attributes.position,color=[],c=new THREE.Color(1,1,1).multiplyScalar(.84+(i%4)*.04);
    for(let j=0;j<pos.count;j++){const x=pos.getX(j),y=pos.getY(j),curve=.17*Math.max(0,1-(x/.50)**2)*Math.sin((y+.66)/.9*Math.PI)+.012*Math.sin(x*8+y*6);pos.setXYZ(j,x*width/.96,(y+.21)*height/.85,curve*height);const shade=.91+.07*Math.sin(y*13)+.025*Math.cos(x*24);color.push(c.r*shade,c.g*shade,c.b*shade);}g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g=mergeVertices(g,1e-7);g.computeVertexNormals();
    const matrix=new THREE.Matrix4().compose(p,new THREE.Quaternion().setFromEuler(new THREE.Euler((i%4-1.5)*.15,(i%3-1)*.25,(i%5-2)*.14)),V(1,1,1));g.applyMatrix4(matrix);leafGeos.push(g);
    const surface=(x,y)=>{const xx=x/width*.96,yy=y/height*.85-.21,z=(.17*Math.max(0,1-(xx/.5)**2)*Math.sin((yy+.66)/.9*Math.PI)+.012*Math.sin(xx*8+yy*6))*height+.00012;return V(x,y,z).applyMatrix4(matrix);};
    const vp=[surface(0,height*(.26/.85)),surface(0,0),surface(0,-height*.49)];veinGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vp),15,.00028,5,false));
    for(const t of [.25,.4,.56,.7])for(const side of [-1,1]){const y=height*(.3-.8*t),x=side*width*.39*(1-t),branch=[surface(0,y),surface(x*.55,y+height*.035),surface(x,y+height*.07)];veinGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(branch),6,.00013,4,false));}
    const end=vp[0];let start,nearest=Infinity;for(const curve of branchCurves)for(let k=0;k<=160;k++){const q=curve.getPoint(k/160),distance=q.distanceToSquared(end);if(distance<nearest){nearest=distance;start=q;}}const petiole=new THREE.CatmullRomCurve3([start,start.clone().lerp(end,.65).add(V(0,.005,.008)),end]);maxLeafAttachmentGap=Math.max(maxLeafAttachmentGap,petiole.getPoint(1).distanceTo(end));veinGeos.push(new THREE.TubeGeometry(petiole,12,.0010,7,false));
  }
  mesh(mergeGeometries(leafGeos),V(),mat.leaf,'Twenty four separate curved leaves',plant);mesh(mergeGeometries(veinGeos),V(),mat.veins,'Leaf veins and petioles',plant);
  const bubbleCount=28;const bubbleMat=new THREE.MeshPhysicalMaterial({color:0xffb653,emissive:0xff7216,emissiveIntensity:.6,transparent:true,opacity:.40,roughness:.045,metalness:0,clearcoat:1,depthWrite:false});
  const bubbles=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),bubbleMat,bubbleCount);bubbles.name='Small slow rising bubbles inside the lava liquid';bubbles.renderOrder=2;bubbles.castShadow=false;lava.add(bubbles);all.push(bubbles);
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bubbles.boundingSphere=new THREE.Sphere(V(0,bottom+height/2,0),height/2+maxR);
  const bubbleTransform=new THREE.Matrix4(),bubblePose={};
  const bubbleBounds={count:bubbleCount,bottom,height,maxRadius:maxR,topRadius:topR};
  const dustCount=600,defaultDustCount=180,dustGeo=new THREE.BufferGeometry(),dustPositions=new Float32Array(dustCount*3),dustColors=new Float32Array(dustCount*3),dustSeeds=[];
  let seed=91;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<dustCount;i++){const p=[-.76+random()*1.35,.04+random()*.62,api.wallZ+.10+random()*.95];dustSeeds.push(p);dustPositions.set(p,i*3);const c=new THREE.Color(p[0]>.1?0xffb464:0x8d79ea);dustColors.set(c.toArray(),i*3);}
  dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));dustGeo.setAttribute('color',new THREE.BufferAttribute(dustColors,3));
  dustGeo.setDrawRange(0,defaultDustCount);
  const dustCanvas=document.createElement('canvas');dustCanvas.width=dustCanvas.height=32;const dc=dustCanvas.getContext('2d'),dg=dc.createRadialGradient(16,16,0,16,16,16);dg.addColorStop(0,'rgba(255,255,255,1)');dg.addColorStop(.2,'rgba(255,255,255,.65)');dg.addColorStop(1,'rgba(255,255,255,0)');dc.fillStyle=dg;dc.fillRect(0,0,32,32);
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({map:new THREE.CanvasTexture(dustCanvas),size:.0014,vertexColors:true,transparent:true,opacity:.25,depthWrite:false,blending:THREE.AdditiveBlending}));dust.name='Subtle floating dust in the colored light';assembly.add(dust);
  const cinematicDust=createAirDust({roomCorner:api.roomCorner,wallRight:api.wallRight,wallNormal:api.wallNormal,warmLight:shadeWorld,coolLight:lavaPos.clone().add(V(0,height*.6,0))});
  let cinematicDustEnabled=false;
  function setCinematicDust(enabled){cinematicDustEnabled=!!enabled;dust.visible=!enabled;cinematicDust.setEnabled(enabled);}
  let lastParticleTime=-Infinity,lastBubbleTime=-Infinity;
  function update(time,lavaTime=time){
    cinematicDust.update(time);
    for(const steam of api.coffeeSteamMaterials)steam.uniforms.uTime.value=time;
    if(lavaTime!==lastBubbleTime){lastBubbleTime=lavaTime;for(let i=0;i<bubbleCount;i++){const b=smallBubblePose(i,lavaTime,bubbleBounds,bubblePose);bubbleTransform.makeScale(b.radius,b.radius,b.radius).setPosition(b.x,b.y,b.z);bubbles.setMatrixAt(i,bubbleTransform);}bubbles.instanceMatrix.needsUpdate=true;}
    if(!cinematicDustEnabled&&Math.abs(time-lastParticleTime)>=1/30){
      lastParticleTime=time;
      for(let i=0;i<dustCount;i++){const p=dustSeeds[i];dustPositions[i*3]=p[0]+Math.sin(time*.035+i)*.012;dustPositions[i*3+1]=.04+(p[1]-.04+time*.0015)%.62;dustPositions[i*3+2]=p[2]+Math.cos(time*.027+i)*.009;}dustGeo.attributes.position.needsUpdate=true;
    }
    waxAnimation.update(lavaTime);
  }
  function audit(){const pos=wax.geometry.attributes.position;let overflow=0;for(let i=0;i<wax.geometry.drawRange.count;i++){const y=(pos.getY(i)+1)/2,r=(maxR+(topR-maxR)*y-.001)/(maxR-.002);overflow=Math.max(overflow,Math.hypot(pos.getX(i),pos.getZ(i))-r);}return {waxVertices:wax.geometry.drawRange.count,waxOverflow:overflow,lavaGlassHeight:height,smallLavaBubbles:bubbleCount,dustParticles:dustCount,wallLightWashes:wallLights.map(l=>({name:l.name,intensity:l.intensity})),maxLeafAttachmentGap,lampWallClearances:{baseBack:api.wallNormal.dot(lampPos.clone().sub(api.roomCorner))-.049,baseLeft:api.wallRight.dot(lampPos.clone().sub(api.roomCorner))-.049,shadeBack:api.wallNormal.dot(shadeWorld.clone().sub(api.roomCorner))-shadeR,shadeLeft:api.wallRight.dot(shadeWorld.clone().sub(api.roomCorner))-shadeR}};}
  return {update,audit:()=>({...audit(),...(cinematicDustEnabled?cinematicDust.audit():{dustParticles:dustGeo.drawRange.count,dustParticleSize:dust.material.size,dustOpacity:dust.material.opacity,dustGpuAnimation:false,dustOverlayDraws:0})}),setCinematicDust,cinematicDust,leafCount:anchors.length,wax,lava,lamp};
}
