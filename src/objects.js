import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function buildScene({scene, refCamera, textures, config}) {
  const W=config.width, H=config.height;
  const RH=config.radioHeight,sy=RH/.266,D=config.radioDepth;
  const assembly=new THREE.Group(); assembly.name='Photograph reconstruction'; scene.add(assembly);
  const hero=new THREE.Group();hero.name='SHARP QT88 — detailed cassette recorder';assembly.add(hero);
  const projected=[], physical=[], all=[];
  const referenceMatrix=new THREE.Matrix4().multiplyMatrices(refCamera.projectionMatrix,refCamera.matrixWorldInverse);
  const materials={
    black:new THREE.MeshStandardMaterial({color:0x121217,roughness:.47,metalness:.23}),
    blackSoft:new THREE.MeshStandardMaterial({color:0x101014,roughness:.78}),
    chrome:new THREE.MeshStandardMaterial({color:0xa1a2ab,metalness:.97,roughness:.22}),
    darkMetal:new THREE.MeshStandardMaterial({color:0x28242d,metalness:.83,roughness:.26}),
    glass:new THREE.MeshPhysicalMaterial({color:0x251719,roughness:.12,metalness:.12,transparent:true,opacity:.75}),
    orange:new THREE.MeshStandardMaterial({color:0xd08d39,emissive:0xff5709,emissiveIntensity:.8,roughness:.4}),
    green:new THREE.MeshStandardMaterial({color:0x25372a,roughness:.75,side:THREE.DoubleSide}),
    wall:new THREE.MeshStandardMaterial({color:0x806657,roughness:1}),
    wood:new THREE.MeshStandardMaterial({color:0x986044,map:textures.wood,roughness:.39,metalness:.06}),
    clear:new THREE.MeshPhysicalMaterial({color:0x807078,transparent:true,opacity:.38,roughness:.1,metalness:.05}),
  };
  textures.wood.wrapS=textures.wood.wrapT=THREE.RepeatWrapping;textures.wood.repeat.set(2,3);

  function at(u,v,axis='z',value=0){
    const point=new THREE.Vector3(u/W*2-1,1-v/H*2,.5).unproject(refCamera);
    const dir=point.sub(refCamera.position).normalize();
    const d=(value-refCamera.position[axis])/dir[axis];
    return refCamera.position.clone().addScaledVector(dir,d);
  }
  function photoMaterial(texture=textures.reference,fallback=materials.black){
    const mat=new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide,toneMapped:false});
    mat.name='Observed photograph surface';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.referenceMatrix={value:referenceMatrix};
      shader.uniforms.projectedFallbackColor={value:fallback.color??new THREE.Color(0x171218)};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 referenceMatrix;\nvarying vec4 vPhotoPosition;')
        .replace('#include <project_vertex>','#include <project_vertex>\nvPhotoPosition = referenceMatrix * modelMatrix * vec4(transformed, 1.0);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vPhotoPosition;\nuniform vec3 projectedFallbackColor;')
        .replace('#include <map_fragment>','vec2 photoUV = (vPhotoPosition.xy / vPhotoPosition.w) * 0.5 + 0.5;\nvec4 sampledDiffuseColor = texture2D(map, clamp(photoUV, vec2(0.001), vec2(0.999)));\nfloat insidePhoto = step(0.0, photoUV.x) * step(photoUV.x, 1.0) * step(0.0, photoUV.y) * step(photoUV.y, 1.0);\ndiffuseColor *= mix(vec4(projectedFallbackColor, 1.0), sampledDiffuseColor, insidePhoto);');
    };
    mat.customProgramCacheKey=()=> 'frozen-photo-projection-v1';
    mat.userData.fallback=fallback;
    return mat;
  }
  function bakeUV(mesh){
    mesh.updateWorldMatrix(true,false);
    const pos=mesh.geometry.attributes.position;
    const uv=new Float32Array(pos.count*2);const p=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(refCamera);
      uv[i*2]=Math.max(0,Math.min(1,(p.x+1)/2));uv[i*2+1]=Math.max(0,Math.min(1,(p.y+1)/2));
    }
    mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  }
  function add(geo,position,material,name,parent=hero,photo=true,texture=textures.reference){
    const mesh=new THREE.Mesh(geo,photo?photoMaterial(texture,material):material);
    mesh.name=name;mesh.position.copy(position);parent.add(mesh);mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.userData.source='Single supplied photograph; unseen surfaces inferred';
    if(photo){projected.push(mesh);bakeUV(mesh);}else physical.push(mesh);
    all.push(mesh);return mesh;
  }
  function box(position,size,material,name,parent=hero,photo=true,round=.001){
    const geo=round?new RoundedBoxGeometry(...size,2,round):new THREE.BoxGeometry(...size,4,4,4);
    return add(geo,position,material,name,parent,photo);
  }
  function pxBox(u0,v0,u1,v1,z,depth,material,name,parent=hero,photo=true){
    const a=at(u0,v0,'z',z),b=at(u1,v1,'z',z);
    return box(new THREE.Vector3((a.x+b.x)/2,(a.y+b.y)/2,z-depth/2),[Math.abs(a.x-b.x),Math.abs(a.y-b.y),depth],material,name,parent,photo);
  }
  function tube(start,end,radius,material,name,parent=hero,photo=true){
    const delta=end.clone().sub(start);const geo=new THREE.CylinderGeometry(radius,radius,delta.length(),12,4);
    const mesh=add(geo,start.clone().add(end).multiplyScalar(.5),material,name,parent,photo);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());if(photo)bakeUV(mesh);return mesh;
  }
  function polygon(coords,axis,value,material,name,parent=assembly,photo=true,texture=textures.reference){
    const ps=coords.map(([u,v])=>at(u,v,axis,value));
    const positions=[],indices=[];for(const p of ps)positions.push(...p.toArray());
    const projected2D=ps.map(p=>axis==='z'?new THREE.Vector2(p.x,p.y):new THREE.Vector2(p.x,p.z));
    const triangles=THREE.ShapeUtils.triangulateShape(projected2D,[]);
    for(const t of triangles)indices.push(...t);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();
    // The observed side of arbitrary outline meshes faces the source camera.
    const normal=new THREE.Vector3().fromBufferAttribute(geo.attributes.normal,0);
    if(normal.dot(refCamera.position.clone().sub(ps[0]))<0){const ids=geo.index.array;for(let i=0;i<ids.length;i+=3){const a=ids[i];ids[i]=ids[i+2];ids[i+2]=a;}geo.computeVertexNormals();}
    return add(geo,new THREE.Vector3(),material,name,parent,photo,texture);
  }
  function quad(points,material,name,parent=hero,photo=true,texture=textures.reference){
    const segments=16,positions=[],indices=[];
    for(let y=0;y<=segments;y++)for(let x=0;x<=segments;x++){
      const a=points[0].clone().lerp(points[1],x/segments),b=points[3].clone().lerp(points[2],x/segments);
      positions.push(...a.lerp(b,y/segments).toArray());
    }
    for(let y=0;y<segments;y++)for(let x=0;x<segments;x++){
      const a=y*(segments+1)+x,b=a+1,c=a+segments+1,d=c+1;indices.push(a,b,c,b,d,c);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
    const n=new THREE.Vector3().fromBufferAttribute(g.attributes.normal,0);
    if(n.dot(refCamera.position.clone().sub(points[0]))<0){const ids=g.index.array;for(let i=0;i<ids.length;i+=3){const a=ids[i];ids[i]=ids[i+2];ids[i+2]=a;}g.computeVertexNormals();}
    return add(g,new THREE.Vector3(),material,name,parent,photo,texture);
  }
  function lathe(u,v,radiusPx,heightPx,y0,z,profile,material,name,parent=assembly,photo=true){
    const base=z!==undefined?at(u,v,'z',z):at(u,v,'y',y0);
    const radius=z!==undefined?Math.abs(at(u+radiusPx,v,'z',z).x-base.x):at(u+radiusPx,v,'y',y0).distanceTo(base);
    const height=z!==undefined?Math.abs(at(u,v-heightPx,'z',z).y-base.y):heightPx*radius/radiusPx;
    const points=profile.map(([r,y])=>new THREE.Vector2(r*radius,y*height));
    const geo=new THREE.LatheGeometry(points,64);
    base.z=z??base.z;
    return add(geo,base,material,name,parent,photo);
  }
  // Casing: full volume, rear plate, top, underside and separately recessed face.
  box(new THREE.Vector3(0,RH/2,-D/2),[.782,RH+.002,D],materials.black,'Main cabinet with softened moulded edges',hero,false,.0015);
  const front=polygon([[357,451],[1222,452],[1219,750],[357,706]],'z',.001,materials.black,'Observed front casing',hero);
  // The side depth is measured from the photograph's two right-side edges.
  quad([new THREE.Vector3(.3916,0,.001),new THREE.Vector3(.3916,RH+.001,.001),new THREE.Vector3(.3916,RH+.001,-D),new THREE.Vector3(.3916,0,-D)],materials.black,'Solid cabinet right side',hero,false);
  quad([new THREE.Vector3(-.391,RH+.002,.001),new THREE.Vector3(.391,RH+.002,.001),new THREE.Vector3(.391,RH+.002,-D),new THREE.Vector3(-.391,RH+.002,-D)],materials.black,'Solid cabinet top surface',hero,false);
  pxBox(357,441,1219,452,-.001,.007,materials.black,'Raised narrow top fascia');
  box(new THREE.Vector3(0,.137*sy,-D-.004),[.746,.234*sy,.007],materials.blackSoft,'Rear battery cover and service panel',hero,false,.002);
  for(const x of [-.34,.34])for(const y of [.033*sy,.239*sy]){
    const screw=add(new THREE.CylinderGeometry(.003,.003,.0018,12),new THREE.Vector3(x,y,-D-.008),materials.darkMetal,'Rear cross head screw',hero,false);screw.rotation.x=Math.PI/2;
    tube(new THREE.Vector3(x-.0017,y,-D-.009),new THREE.Vector3(x+.0017,y,-D-.009),.0003,materials.blackSoft,'Screw slot',hero,false);
  }
  for(let i=0;i<23;i++)box(new THREE.Vector3(-.135+i*.012,.202*sy,-D-.008),[.007,.029*sy,.002],materials.black,'Rear ventilation slot',hero,false,0);
  for(const x of [-.3,.3])box(new THREE.Vector3(x,-.001,-D/2),[.065,.006,.036],materials.blackSoft,'Rubber support foot',hero,false);
  // Speakers: cabinet seat, outer bright rim, recessed perforated convex grille and dust cap.
  const speakers=[];
  for(const [u,v,edge] of [[457,596,551],[1095,624,1206]]){
    const center=at(u,v,'z',.013),rim=at(edge,v,'z',.013);const r=Math.abs(rim.x-center.x);
    const backing=add(new THREE.CylinderGeometry(r+ .003,r+.003,.016,96),center.clone().add(new THREE.Vector3(0,0,-.006)),materials.blackSoft,'Speaker seat',hero);backing.rotation.x=Math.PI/2;bakeUV(backing);
    const outer=add(new THREE.TorusGeometry(r,.0033,12,128),center,materials.chrome,'Metallic speaker surround',hero);speakers.push(outer);
    const inner=add(new THREE.TorusGeometry(r-.006,.0018,8,96),center.clone().add(new THREE.Vector3(0,0,.001)),materials.darkMetal,'Inner speaker bezel',hero);
    // A convex radial surface, separate from the casing, preserving the photographed grille pattern.
    const coords=[0,0,.008],normals=[],uv=[],ids=[];const rings=26,segs=128;
    for(let k=1;k<=rings;k++)for(let s=0;s<segs;s++){
      const t=s/segs*2*Math.PI,rr=(r-.008)*k/rings,zz=.008*(1-(k/rings)**2);
      coords.push(rr*Math.cos(t),rr*Math.sin(t),zz);
    }
    for(let s=0;s<segs;s++)ids.push(0,1+s,1+(s+1)%segs);
    for(let k=0;k<rings-1;k++)for(let s=0;s<segs;s++){
      const a=1+k*segs+s,b=1+k*segs+(s+1)%segs,c=a+segs,d=b+segs;ids.push(a,c,b,b,c,d);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));geo.setIndex(ids);geo.computeVertexNormals();
    const grilleMat=new THREE.MeshStandardMaterial({color:0x222226,roughness:.67,metalness:.4,bumpMap:textures.grille,bumpScale:.0012});
    const grille=add(geo,center,grilleMat,'Convex perforated speaker grille',hero);speakers.push(grille);
    const dust=add(new THREE.SphereGeometry(r*.205,48,24),center.clone().add(new THREE.Vector3(0,0,.009)),grilleMat,'Speaker central dust dome',hero);dust.scale.z=.35;bakeUV(dust);
  }
  // Separate tweeter housings and their inset horizontal slats.
  for(const [u0,u1]of [[425,491],[1052,1132]]){
    pxBox(u0,445,u1,494,.012,.018,materials.chrome,'Tweeter rectangular chrome frame');
    pxBox(u0+7,449,u1-7,490,.015,.013,materials.black,'Recessed tweeter');
    for(let i=0;i<3;i++)pxBox(u0+8,455+i*12,u1-8,461+i*12,.018,.006,materials.darkMetal,'Tweeter grille bar');
  }
  // Radio scale, glass lens, tuning indicator, and etched divisions.
  pxBox(563,451,1007,524,.012,.015,materials.blackSoft,'FM AM scale outer surround');
  pxBox(573,458,989,513,.014,.008,materials.glass,'Radio tuning glass');
  pxBox(684,480,951,488,.015,.002,materials.orange,'Illuminated frequency scale');
  // Cassette assembly: hinged rectangular surround, inset cassette and real reels.
  pxBox(594,523,784,650,.009,.016,materials.blackSoft,'Cassette door surround');
  pxBox(617,547,755,619,.012,.004,materials.glass,'Cassette viewing lens');
  pxBox(627,556,745,611,.013,.003,materials.orange,'Amber cassette label and tape shell');
  for(const [u,v] of [[660,581],[721,583]]){
    const p=at(u,v,'z',.015);const radius=Math.abs(at(u+14,v,'z',.015).x-p.x);
    add(new THREE.TorusGeometry(radius,.0013,8,48),p,materials.darkMetal,'Cassette reel ring',hero);
    const hub=add(new THREE.CylinderGeometry(radius*.63,radius*.63,.0015,32),p,materials.blackSoft,'Cassette tape hub',hero);hub.rotation.x=Math.PI/2;bakeUV(hub);
  }
  // Eight independent equalizer faders, channels, grooves, and engraved panel.
  pxBox(786,528,970,658,.008,.011,materials.blackSoft,'Graphic equalizer recessed fascia');
  for(let i=0;i<8;i++){
    const u=804+i*20;pxBox(u,548,u+5,629,.012,.004,materials.blackSoft,`Equalizer channel ${i+1}`);
    const y=[596,567,586,556,609,571,619,576][i];pxBox(u-4,y,u+10,y+9,.021,.01,materials.darkMetal,`Equalizer slider ${i+1}`);
  }
  // Cassette transport keys: six stepped keys with individual bevels.
  const keys=[];
  for(let i=0;i<5;i++)keys.push(pxBox(603+i*30,653,628+i*30,681,.023,.025,materials.darkMetal,['Pause key','Stop eject key','Fast forward key','Rewind key','Play key'][i]));
  for(const [u,v]of [[578,678],[577,581]]){
    const p=at(u,v,'z',.015);const knob=add(new THREE.CylinderGeometry(.006,.006,.008,24),p,materials.black,'Rotary cassette control',hero);knob.rotation.x=Math.PI/2;bakeUV(knob);
  }
  // Carrying handle including two tall supports and a fluted horizontal grip.
  const handle=new THREE.Group();handle.name='Raised carrying handle';hero.add(handle);
  pxBox(582,378,597,441,-.032,.011,materials.darkMetal,'Handle left support',handle);
  pxBox(909,378,923,443,-.032,.011,materials.darkMetal,'Handle right support',handle);
  pxBox(591,376,916,399,-.032,.021,materials.black,'Moulded handle grip',handle);
  for(let i=0;i<7;i++)pxBox(599,382+i*2,907,383+i*2,-.031,.003,materials.blackSoft,'Grip moulding groove',handle);
  // Telescopic antenna, segmented chrome tube, dark pivot and end cap.
  const antA=at(1049,439,'z',-.046),antB=at(840,249,'z',-.083);
  for(let i=0;i<4;i++){
    const a=antA.clone().lerp(antB,i/4),b=antA.clone().lerp(antB,(i+1)/4);
    tube(a,b,.0019-i*.00028,materials.chrome,`Telescopic antenna segment ${i+1}`);
    const joint=add(new THREE.SphereGeometry(.0024-i*.0002,12,8),a,materials.darkMetal,'Antenna sliding collar',hero);joint.scale.set(.8,.8,.8);bakeUV(joint);
  }
  add(new THREE.SphereGeometry(.003,16,8),antB,materials.darkMetal,'Antenna end cap',hero);
  // Actual top switches, knobs and roller controls.
  for(const [u,v,w]of [[470,434,23],[505,434,15],[529,433,16],[554,434,18],[953,440,16],[988,440,17],[1102,442,31]]){
    const p=at(u,v,'z',-.035);p.y=RH+.006;box(p,[w*.00083,.007,.017],materials.black,'Top selector and tuning control',hero,false);
  }
  // A minimal illuminated material environment for the inferred surfaces.
  scene.add(new THREE.HemisphereLight(0x9295b8,0x17111a,.8));
  const warm=new THREE.PointLight(0xff7a20,.3,4,2);warm.position.copy(at(1373,437,'z',.03));scene.add(warm);
  const purple=new THREE.PointLight(0x5e3bff,.12,2.6,2);purple.position.copy(at(143,340,'z',-.02));scene.add(purple);
  const frontLight=new THREE.DirectionalLight(0xd3c4c8,.7);frontLight.position.set(.3,.7,1.2);scene.add(frontLight);

  // Desk, solid edge and legs. The photo is baked only onto the observed top.
  const edgeA=at(0,814,'y',.0004),edgeB=at(1448,1078,'y',.0004);
  const edgeDirection=edgeB.clone().sub(edgeA).normalize();edgeA.addScaledVector(edgeDirection,-.9);edgeB.addScaledVector(edgeDirection,.9);
  const backA=new THREE.Vector3(-1.6,.0004,-.895),backB=new THREE.Vector3(1.7,.0004,-.895);
  const table=quad([backA,backB,edgeB,edgeA],materials.wood,'Observed grain and light reflections on the desktop',assembly,true,textures.desk);
  const downA=edgeA.clone().add(new THREE.Vector3(0,-.047,0)),downB=edgeB.clone().add(new THREE.Vector3(0,-.047,0));
  quad([edgeA,edgeB,downB,downA],materials.wood,'Thick wooden desk front edge',assembly,true,textures.desk);
  quad([backA,edgeA,downA,backA.clone().add(new THREE.Vector3(0,-.047,0))],materials.wood,'Desk left side edge',assembly,false);
  quad([backB,edgeB,downB,backB.clone().add(new THREE.Vector3(0,-.047,0))],materials.wood,'Desk right side edge',assembly,false);
  for(const x of [-.8,.8])box(new THREE.Vector3(x,-.35,.4),[.052,.7,.052],materials.wood,'Desk leg',assembly,false,.002);
  // Back wall, observed plaster, and two separately raised prints.
  box(new THREE.Vector3(0,.58,-.916),[5,3,.028],materials.wall,'Solid plaster wall',assembly,false,0);
  const wallGeo=new THREE.PlaneGeometry(5,3,96,96);
  add(wallGeo,new THREE.Vector3(0,.59,-.900),materials.wall,'Observed purple and orange wall illumination',assembly,true,textures.wall);
  for(const [name,rect]of [['Rave wireframe globe poster',[465,-30,845,365]],['Future Sound of London poster',[941,-28,1440,370]]]){
    const [u0,v0,u1,v1]=rect;
    const poster=pxBox(u0,v0,u1,v1,-.891,.004,materials.blackSoft,name,assembly,true);
    poster.material=photoMaterial(textures.posters,materials.blackSoft);
  }
  // Shelf, plant pot volumes, and individually shaped leaves at measured image landmarks.
  const shelf=box(at(164,128,'z',-.85),[.40,.022,.10],materials.wood,'Wall mounted wooden shelf',assembly,false);
  polygon([[0,91],[277,140],[371,163],[271,181],[0,120]],'z',-.796,materials.wood,'Observed wooden shelf fascia',assembly,true);
  const foliage=new THREE.Group();foliage.name='Trailing heart leaf houseplant';assembly.add(foliage);
  const inferredLeaves=[];
  const leafShapes=[
    [[238,86],[216,55],[232,36],[267,48],[291,73],[278,88],[248,91]],
    [[317,70],[293,54],[304,31],[337,20],[367,24],[363,46],[341,64]],
    [[374,85],[393,60],[417,72],[426,111],[419,151],[400,171],[395,130]],
    [[286,135],[304,130],[329,144],[354,185],[336,211],[313,214],[299,183]],
    [[286,184],[268,181],[253,211],[248,244],[277,222],[297,215]],
    [[377,204],[385,188],[406,194],[414,216],[410,243],[398,265],[391,237]],
    [[313,245],[290,222],[287,252],[300,287],[312,312],[334,281],[333,253]],
    [[390,240],[414,220],[439,230],[449,265],[441,302],[423,326],[409,294]],
    [[282,339],[265,326],[255,335],[250,358],[263,382],[277,369]],
    [[340,303],[330,280],[347,281],[365,315],[365,349],[346,365]],
    [[301,398],[276,388],[267,415],[255,449],[290,460],[312,444]],
    [[359,410],[368,386],[395,387],[418,408],[429,438],[396,440],[372,430]],
    [[281,474],[254,455],[235,477],[239,510],[251,522],[269,511]],
    [[303,503],[309,479],[332,484],[352,503],[343,533],[323,551],[316,526]],
    [[261,551],[240,530],[229,546],[221,574],[252,588],[274,575]],
    [[307,581],[290,562],[270,585],[272,610],[295,629],[309,617]],
    [[353,14],[361,-8],[387,-5],[401,22],[390,53],[375,71],[366,47]],
    [[115,18],[139,-8],[166,4],[178,16],[163,35],[135,36]],
    [[33,26],[16,12],[0,26],[0,44],[28,59],[48,48]],
  ];
  for(let i=0;i<leafShapes.length;i++){
    const coords=leafShapes[i];const mesh=polygon(coords,'z',-.315+(i%4)*.018,materials.green,`Heart shaped leaf ${i+1}`,foliage,true);
    mesh.visible=true;inferredLeaves.push(mesh);
    mesh.material=photoMaterial(textures.foliage,materials.green);mesh.material.alphaTest=.45;
    mesh.material.side=THREE.DoubleSide;
    const p=mesh.geometry.attributes.position;const pos=[];
    const center=new THREE.Vector3();for(let j=0;j<p.count;j++)center.add(new THREE.Vector3().fromBufferAttribute(p,j));center.divideScalar(p.count);
    // Slightly bowed leaves preserve visible volume in side views.
    center.z+=.006;const points=[...Array(p.count)].map((_,j)=>new THREE.Vector3().fromBufferAttribute(p,j));
    const vertices=[...center.toArray(),...points.flatMap(p=>p.toArray())],ids=[];
    for(let j=0;j<points.length;j++)ids.push(0,j+1,(j+1)%points.length+1);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(ids);g.computeVertexNormals();mesh.geometry.dispose();mesh.geometry=g;bakeUV(mesh);
  }
  // The observed plant silhouette is cut out at pixel precision, on a bowed depth mesh.
  // Original wall pixels between the leaves remain on the wall, so camera motion reveals real gaps.
  const fp=[],fi=[],nx=90,ny=132;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx*448,v=j/ny*641;
    const z=-.315+.015*Math.sin(i*.23)*Math.cos(j*.15);
    fp.push(...at(u,v,'z',z).toArray());
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;fi.push(a,c,b,b,c,d);}
  const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute(fp,3));fg.setIndex(fi);fg.computeVertexNormals();
  const observedPlant=add(fg,new THREE.Vector3(),materials.green,'Fine stems and small leaf silhouettes',foliage,true,textures.foliageResidual);
  observedPlant.material.side=THREE.DoubleSide;observedPlant.material.alphaTest=.45;observedPlant.userData.photoOnly=true;
  const stemPath=[[285,40],[303,105],[305,210],[291,306],[310,399],[283,481],[276,571],[304,629]].map(([u,v])=>at(u,v,'z',-.295));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stemPath),80,.0018,6,false),new THREE.Vector3(),materials.green,'Trailing vine stem',foliage);
  for(const [u,v,r,h]of [[50,119,53,89],[178,121,64,92]]){
    lathe(u,v,r,h,.485,-.82,[[.55,0],[.77,.05],[1,.45],[.96,.86],[.75,1]],materials.darkMetal,'Metal plant pot on shelf',assembly,true);
  }
  // Lava lamp, revolved from separate support, pedestal, glass vessel, and metal cap.
  const lava=new THREE.Group();lava.name='Purple and orange lava lamp';assembly.add(lava);
  const lavaBase=at(169,701,'y',-.002);const lavaX=lavaBase.x,lavaZ=lavaBase.z;
  function lampPart(profile,name,mat,photo=false){
    const geo=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),72);
    return add(geo,new THREE.Vector3(lavaX,0,lavaZ),mat,name,lava,photo);
  }
  function lampProfile(outline){
    return outline.map(([pixels,v])=>{
      const y=at(169,v,'z',lavaZ).y;
      let lo=0,hi=.15;
      // Fit a circular cross-section, including perspective foreshortening.
      for(let k=0;k<24;k++){
        const r=(lo+hi)/2;let min=Infinity,max=-Infinity;
        for(let n=0;n<64;n++){
          const t=n/64*Math.PI*2,p=new THREE.Vector3(lavaX+r*Math.cos(t),y,lavaZ+r*Math.sin(t)).project(refCamera);
          min=Math.min(min,p.x);max=Math.max(max,p.x);
        }
        if((max-min)*W/4>pixels)hi=r;else lo=r;
      }
      return [(lo+hi)/2,y];
    });
  }
  lampPart(lampProfile([[0,700],[77,700],[77,695],[40,605],[75,522]]),'Brushed metal lava lamp base',materials.chrome,true);
  lampPart(lampProfile([[75,522],[75,518],[40,290],[40,287]]),'Transparent tapered glass lava vessel',new THREE.MeshPhysicalMaterial({color:0x791d71,transparent:true,opacity:.18,roughness:.1,metalness:.03,clearcoat:1,side:THREE.DoubleSide,depthWrite:false}));
  lampPart(lampProfile([[42,290],[28,207],[26,204],[0,204]]),'Brushed metal lava lamp cap',materials.chrome,true);
  const lavaLight=new THREE.PointLight(0xff3808,.08,1.4,2);lavaLight.position.set(lavaX,.16,lavaZ+.02);scene.add(lavaLight);
  // Wax is spatial, separately modelled behind the observed front vessel.
  for(const [u,v,r,ry]of [[180,318,28,28],[143,401,25,37],[187,468,25,25],[171,510,26,16]]){
    const p=at(u,v,'z',lavaZ+.008);const rr=Math.abs(at(u+r,v,'z',lavaZ+.008).x-p.x);
    const wax=new THREE.MeshStandardMaterial({color:0xffa322,emissive:0xff5208,emissiveIntensity:.8,roughness:.72});
    const blob=add(new THREE.SphereGeometry(rr,32,24),p,wax,'Suspended warm lava wax',lava,true);
    blob.scale.set(.93,Math.abs(at(u,v+ry,'z',lavaZ+.008).y-p.y)/rr,.85);
  }
  // Right desk lamp: actual domed shade, underside, stem, pivot and pedestal.
  const deskLamp=new THREE.Group();deskLamp.name='Warm black desk lamp';assembly.add(deskLamp);
  const lp=at(1410,677,'y',.001);const lx=lp.x,lz=lp.z;
  const shadeCenter=at(1384,367,'z',lz),shadeRadius=Math.abs(at(1266,366,'z',lz).x-shadeCenter.x);
  const shade=add(new THREE.SphereGeometry(shadeRadius,64,32,0,Math.PI*2,0,Math.PI/2),shadeCenter,materials.black,'Solid black metal dome lamp shade',deskLamp,false);shade.scale.set(1,.83,1);
  const inner=add(new THREE.CircleGeometry(shadeRadius*.93,64),shadeCenter.clone().add(new THREE.Vector3(0,-.0004,0)),materials.orange,'Warm luminous shade underside',deskLamp,false);inner.rotation.x=Math.PI/2;
  warm.position.copy(shadeCenter).add(new THREE.Vector3(0,-.035,.008));
  const end=at(1444,479,'z',lz);
  tube(lp.clone().add(new THREE.Vector3(0,.021,0)),end,.0038,materials.darkMetal,'Desk lamp support arm',deskLamp,false);
  tube(end,shadeCenter.clone().add(new THREE.Vector3(.024,0,-.005)),.0036,materials.darkMetal,'Desk lamp upper support',deskLamp,false);
  add(new THREE.CylinderGeometry(.0055,.006,.016,16),end,materials.black,'Lamp hinge',deskLamp,false);
  const pedestal=add(new THREE.CylinderGeometry(.081,.088,.011,64),lp.clone().add(new THREE.Vector3(0,.0055,0)),materials.black,'Grounded circular metal lamp base',deskLamp,false);
  // Stack of three transparent cassette cases with their photographed band titles.
  const tapes=new THREE.Group();tapes.name='The Prodigy, Moby and Underworld cassette cases';assembly.add(tapes);
  for(let i=0;i<3;i++){
    const y=.01+i*.022;const p=at(303,715-i*28,'y',y);p.y=y;
    const tape=box(p,[.163,.019,.105],materials.clear,['Underworld case','Moby case','The Prodigy case'][i],tapes,true,.001);
  }
  // Ashtray/bowl and two separate closed CD cases on the near side of the desk.
  const bowl=at(1353,744,'y',0);const bowlR=Math.abs(at(1433,744,'y',0).x-bowl.x);
  add(new THREE.LatheGeometry([[0,0],[bowlR*.55,0],[bowlR,.012],[bowlR,.033],[bowlR*.85,.031],[bowlR*.65,.009],[0,.008]].map(p=>new THREE.Vector2(...p)),64),bowl,materials.darkMetal,'Small reflective bowl',assembly);
  const jewel=new THREE.Group();jewel.name='Two separate closed rectangular CD jewel cases';assembly.add(jewel);
  for(const [u,v,yaw,image,name] of [[1120,835,-.28,textures.cd1,'Aphex Twin CD'],[1385,851,.15,textures.cd2,'Second CD']]){
    const g=new THREE.Group();g.name=name+' in a closed case';g.position.copy(at(u,v,'y',.0055));g.rotation.y=yaw;jewel.add(g);
    const tray=new THREE.MeshStandardMaterial({color:0x151218,roughness:.36,metalness:.15});
    box(new THREE.Vector3(0,.001,0),[.146,.004,.129],tray,name+' rectangular tray',g,false,.001);
    const casing=new THREE.MeshPhysicalMaterial({color:0xd3c2d5,transparent:true,opacity:.22,roughness:.12,metalness:.05,clearcoat:1,depthWrite:false});
    box(new THREE.Vector3(0,.004,0),[.149,.011,.132],casing,name+' clear closed shell',g,false,.001);
    const insert=add(new THREE.PlaneGeometry(.136,.121),new THREE.Vector3(0,.009,0),new THREE.MeshBasicMaterial({map:image,toneMapped:false}),name+' printed cover',g,false);insert.rotation.x=-Math.PI/2;
    const lid=add(new THREE.PlaneGeometry(.144,.128),new THREE.Vector3(0,.0097,0),casing,name+' closed transparent lid',g,false);lid.rotation.x=-Math.PI/2;
    for(const z of [-.048,.048])box(new THREE.Vector3(-.070,.005,z),[.009,.011,.009],casing,name+' hinge knuckle',g,false,.001);
    const disc=add(new THREE.RingGeometry(.0075,.060,96),new THREE.Vector3(0,.003,0),new THREE.MeshStandardMaterial({color:0xbcb3c7,metalness:.97,roughness:.13}),name+' circular optical disc',g,false);disc.rotation.x=-Math.PI/2;
  }
  // Foreground chair intentionally omitted by the user's explicit direction.

  // All front textures remain fixed on the geometry while the inspection camera moves.
  const focus=new THREE.Vector3(0,RH*.53,.005);
  let photoEnabled=true;
  function setPhoto(enabled){
    photoEnabled=enabled;
    for(const mesh of projected){
      if(!mesh.userData.originalMaterial)mesh.userData.originalMaterial=mesh.material;
      mesh.material=enabled?mesh.userData.originalMaterial:mesh.userData.originalMaterial.userData.fallback;
      if(mesh.userData.photoOnly)mesh.visible=enabled;
    }
    for(const leaf of inferredLeaves)leaf.visible=true;
  }
  function setWireframe(enabled){
    for(const mesh of all){
      if(enabled){if(!mesh.userData.wire){mesh.userData.wire=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,15),new THREE.LineBasicMaterial({color:0x8ee8dd,transparent:true,opacity:.58}));mesh.add(mesh.userData.wire);}mesh.userData.wire.visible=true;}
      else if(mesh.userData.wire)mesh.userData.wire.visible=false;
    }
  }
  return {assembly,hero,focus,projected,all,setPhoto,setWireframe,bakeUV,at,materials};
}
