import * as THREE from 'three';
import {astronautDrawing,notebookCover,ufoBookCover,scannedGumInsert} from './desk-art.js';
import {paperMaterial} from './paper-finish.js';

export function buildDeskClutter(api){
  const {V,box,mesh,tube,group,mat,assembly,label}=api;
  const props=group('Scattered drawing and stationery',assembly),items=[];
  const paper=paperMaterial({color:0xd6ceae,roughness:.84});
  const ink=new THREE.MeshStandardMaterial({color:0x222836,roughness:.53});
  const steel=new THREE.MeshStandardMaterial({color:0xb4b5b1,metalness:.88,roughness:.27});
  const colored=(color,roughness=.38)=>new THREE.MeshPhysicalMaterial({color,roughness,clearcoat:.35,clearcoatRoughness:.27});
  function item(name,x,z,w,d,yaw=0,y=0){
    const root=group(name,props,api.keepOnTable(V(x,y,z),w/2,d/2,yaw));root.rotation.y=yaw;root.userData.rigidAssembly=true;
    items.push({name,root,w,d,yaw,supportY:y});return root;
  }
  function face(root,material,w,d,y,name){
    const surface=mesh(new THREE.PlaneGeometry(w,d),V(0,y,0),material,name,root,false);surface.rotation.x=-Math.PI/2;return surface;
  }
  function sheet(root,w,d,material,name,bend,segments=16){
    const geo=new THREE.PlaneGeometry(w,d,segments,segments),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=-p.getY(i);p.setXYZ(i,x,.00016+bend(x/w+.5,z/d+.5),z);}
    // Mapping a plane's y to -z keeps its front face pointed upward.
    geo.computeVertexNormals();return mesh(geo,V(),material,name,root,true);
  }
  const drawing=item('A4 pencil drawing of an astronaut in space',.285,.218,.210,.297,-.17);
  box(V(0,.000065,0),[.210,.00013,.297],paper,'A4 paper thickness',drawing,0);
  sheet(drawing,.210,.297,astronautDrawing(),'Hand drawn graphite astronaut, Earth and tether',(u,v)=>Math.pow(Math.max(Math.abs(u-.5)*2,Math.abs(v-.5)*2),12)*.0013*(.5+.5*Math.sin(u*5+v*4)));

  function cylinder(root,name,radius,length,material,z,rTop=radius,segments=20){
    const geo=new THREE.CylinderGeometry(rTop,radius,length,segments),part=mesh(geo,V(0,0,z),material,name,root);part.rotation.x=Math.PI/2;return part;
  }
  function writingTool(kind,x,z,yaw,color,supportY=0){
    const marker=kind==='marker',pencil=kind==='pencil',length=marker?.137:pencil?.178:.148,r=marker?.0062:pencil?.0036:.0044;
    const root=item((marker?'Color marker ':pencil?'Sharpened hexagonal pencil ':'Ballpoint pen ')+color,x,z,r*2,length,yaw,supportY+r);
    const body=colored(color,pencil?.49:.28);
    if(pencil){
      cylinder(root,'Hexagonal lacquered pencil barrel',r,.152,body,-.008,r,6);
      cylinder(root,'Exposed cedar pencil sharpening',r,.019,new THREE.MeshStandardMaterial({color:0xb9986d,roughness:.8}),.077,.0007,6);
      cylinder(root,'Graphite writing point',.00072,.006,ink,.089,0,12);
      cylinder(root,'Metal eraser ferrule',r+.0001,.007,steel,-.087);cylinder(root,'Used pink eraser',r,.006,colored(0xb47d80,.82),-.094);
    }else if(marker){
      cylinder(root,'Marker plastic barrel',r*.90,.093,body,.006);
      cylinder(root,'Color marker cap',r,.043,body,-.044);
      cylinder(root,'Marker end plug',r*.91,.003,ink,.053);
      box(V(0,r+.0005,-.045),[.003,.0013,.031],body,'Raised marker cap pocket clip',root,.0003);
      for(let i=0;i<4;i++)cylinder(root,'Marker cap grip ring',r+.0002,.0008,body,-.061+i*.002);
      label('COLOR / 2.0',V(0,r*.90+.0002,.007),.006,.046,{color:'#eee6d4',font:'600 50px Arial'},root,'y');
    }else{
      cylinder(root,'Translucent blue ballpoint barrel',r,.104,body,-.005);
      cylinder(root,'Ballpoint grip',r+.0002,.023,ink,.052);
      for(let i=0;i<5;i++)cylinder(root,'Ballpoint grip groove',r+.0003,.00065,body,.045+i*.003);
      cylinder(root,'Conical steel pen nose',r,.013,steel,.070,.0006);cylinder(root,'Ballpoint tip',.00065,.003,steel,.078,.00025);
      cylinder(root,'Pen click button',.0025,.006,steel,-.062);
      box(V(0,r+.0004,-.039),[.0017,.001,.035],steel,'Metal pen pocket clip',root,.0002);
    }
    return root;
  }
  writingTool('marker',-.075,.325,1.12,0x23999c);
  writingTool('marker',.377,.285,-.56,0xb94071,.0004);
  writingTool('pen',.471,.320,1.24,0x294873);
  writingTool('pencil',.160,.296,-.48,0xbba13b,.0003);

  function notebook(name,x,z,yaw,color,y){
    const w=.165,d=.205,h=.0085,root=item(name,x,z,w,d,yaw,y),cover=colored(color,.81);cover.clearcoat=.08;
    box(V(0,.0005,0),[w,.001,d],cover,'Notebook bottom card cover',root,.0002);
    box(V(.001,h/2,0),[w-.004,h-.002,d-.004],paper,'48 notebook leaves with real thickness',root,.0003);
    for(let k=0;k<6;k++)box(V(.001,.0017+k*.00085,d/2-.0018),[w-.004,.00016,.0002],new THREE.MeshStandardMaterial({color:0xb0a991,roughness:1}),'Fine notebook page edge',root,0);
    box(V(0,h-.0005,0),[w,.001,d],cover,'Notebook top card cover',root,.0002);face(root,notebookCover(color),w-.0004,d-.0004,h+.00007,'Notebook printed title and worn card');
    box(V(-w/2+.0015,h/2,0),[.003,h,d],cover,'Folded notebook spine',root,.0006);
    for(const z of [-.045,.045])tube(V(-w/2-.0002,.0015,z-.004),V(-w/2-.0002,h-.0015,z+.004),.00024,steel,'Notebook spine staple',root);
    return root;
  }
  notebook('Turquoise squared exercise notebook',.920,.170,-.15,'#3e7771',0);
  notebook('Terracotta exercise notebook lying across the first',.913,.187,.16,'#9e584c',.0087);
  notebook('Indigo exercise notebook on top of the stack',.922,.174,-.065,'#454b74',.0174);
  const book=item('Hardcover book about UFOs',1.135,.025,.165,.230,-.085),bookCover=colored(0x1b3447,.64);bookCover.clearcoat=.16;
  box(V(0,.001,0),[.165,.002,.230],bookCover,'UFO book bottom hard cover',book,.0005);
  box(V(.0015,.013,0),[.159,.022,.223],paper,'UFO book bound page block',book,.001);
  for(let i=0;i<15;i++)for(const z of [-.112,.112])box(V(.0015,.003+i*.00135,z),[.157,.00015,.0003],new THREE.MeshStandardMaterial({color:i%3?0xc2b89b:0xaaa187,roughness:1}),'Individual UFO book page edge',book,0);
  box(V(0,.025,0),[.165,.002,.230],bookCover,'UFO book top hard cover',book,.0006);face(book,ufoBookCover(),.163,.228,.0261,'UFO book illustrated cloth cover');
  box(V(-.082,.013,0),[.005,.026,.230],bookCover,'Rounded UFO book bound spine',book,.0018);
  const bookmark=colored(0x9a4141,.8);box(V(.024,.0232,.122),[.011,.0006,.029],bookmark,'Red cloth bookmark protruding from the book',book,.0002);
  for(const [i,p]of [[0,[.11,.343,.54]],[1,[.50,.349,-.35]],[2,[1.064,.326,.35]]]){
    const name=['turbo-porsche','turbo-ferrari','turbo-carrera'][i],root=item(['Porsche 968','Ferrari GTO','Porsche 911 Carrera'][i]+' Turbo photo insert',p[0],p[1],.085,.063,p[2],i===0?.00035:0);
    sheet(root,.085,.063,scannedGumInsert(api.gumInsertTextures[name],name),'Wrinkled Turbo insert with real car photograph and specifications',(u,v)=>.0011*Math.pow(Math.sin(u*Math.PI*3+.6*v),2)+.0007*Math.pow(Math.abs(v-.5)*2,5),20);
  }
  for(const [i,p]of [[0,[.730,.302,-.33]],[1,[1.038,-.187,.27]]]){
    const root=item('Donald Duck comic gum insert '+(i+1),p[0],p[1],.086,.070,p[2]);sheet(root,.086,.070,scannedGumInsert(api.gumInsertTextures['donald-duck'],'donald-duck'),'Four panel Donald Duck comic gum insert',(u,v)=>.0008*Math.pow(Math.abs(u-.5)*2,8));
  }
  api.deskClutterAudit=()=>({deskClutter:items.map(({name,root,w,d,yaw,supportY})=>{
    const position=root.getWorldPosition(V()),projected=position.clone().project(api.refCamera),corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,z])=>root.localToWorld(V(x,0,z)));
    const table=api.tableAudit().corners,xs=table.map(p=>p[0]),zs=table.map(p=>p[2]);
    return {name,position:position.toArray(),width:w,depth:d,yaw,supportY,insideTable:corners.every(p=>p.x>=Math.min(...xs)&&p.x<=Math.max(...xs)&&p.z>=Math.min(...zs)&&p.z<=Math.max(...zs)),outsidePhoto:Math.abs(projected.x)>1||Math.abs(projected.y)>1};
  }),drawingFormat:'A4',stationery:{markers:2,pens:1,pencils:1},exerciseNotebooks:3,ufoBooks:1,turboCarInserts:3,donaldDuckInserts:2,notebooksStacked:3,objectInscriptionLanguage:'en',overlappingNotebooks:true});
  return props;
}
