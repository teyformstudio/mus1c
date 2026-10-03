import * as THREE from 'three';
import {DEFAULT_TRACK} from './audio.js';

// Columns of a seven-row bitmap alphabet. Geometry supplies every LED lens;
// only their intensity buffer changes, once per scrolling pixel, in one draw.
export const ledGlyphFont={
 A:[0x7e,0x09,0x09,0x09,0x7e],B:[0x7f,0x49,0x49,0x49,0x36],C:[0x3e,0x41,0x41,0x41,0x22],D:[0x7f,0x41,0x41,0x22,0x1c],
 E:[0x7f,0x49,0x49,0x49,0x41],F:[0x7f,0x09,0x09,0x09,0x01],G:[0x3e,0x41,0x49,0x49,0x3a],H:[0x7f,0x08,0x08,0x08,0x7f],
 I:[0x41,0x41,0x7f,0x41,0x41],J:[0x20,0x40,0x41,0x3f,0x01],K:[0x7f,0x08,0x14,0x22,0x41],L:[0x7f,0x40,0x40,0x40,0x40],
 M:[0x7f,0x02,0x0c,0x02,0x7f],N:[0x7f,0x02,0x04,0x08,0x7f],O:[0x3e,0x41,0x41,0x41,0x3e],P:[0x7f,0x09,0x09,0x09,0x06],
 Q:[0x3e,0x41,0x51,0x21,0x5e],R:[0x7f,0x09,0x19,0x29,0x46],S:[0x46,0x49,0x49,0x49,0x31],T:[0x01,0x01,0x7f,0x01,0x01],
 U:[0x3f,0x40,0x40,0x40,0x3f],V:[0x1f,0x20,0x40,0x20,0x1f],W:[0x3f,0x40,0x38,0x40,0x3f],X:[0x63,0x14,0x08,0x14,0x63],
 Y:[0x07,0x08,0x70,0x08,0x07],Z:[0x61,0x51,0x49,0x45,0x43],
 0:[0x3e,0x51,0x49,0x45,0x3e],1:[0x00,0x42,0x7f,0x40,0x00],2:[0x62,0x51,0x49,0x49,0x46],3:[0x22,0x41,0x49,0x49,0x36],
 4:[0x18,0x14,0x12,0x7f,0x10],5:[0x27,0x45,0x45,0x45,0x39],6:[0x3c,0x4a,0x49,0x49,0x30],7:[0x01,0x71,0x09,0x05,0x03],
 8:[0x36,0x49,0x49,0x49,0x36],9:[0x06,0x49,0x49,0x29,0x1e],
 '-':[0x08,0x08,0x08,0x08,0x08],'.':[0x00,0x60,0x60,0x00,0x00],'/':[0x40,0x20,0x08,0x04,0x02],"'":[0,0x03,0x01,0,0],
 '?':[0x02,0x01,0x59,0x09,0x06],' ':[0,0,0,0,0]
};
const text=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-').toUpperCase().trim().slice(0,160);

export function buildLedDisplay(api){
  const {V,group,box,label,mat,assembly,solids}=api;
  const root=group('Low resolution LED now playing display',assembly,V(.768,0,-.193));root.rotation.y=.12;root.userData.rigidAssembly=true;
  const head=group('Tilted LED display enclosure',root,V(0,.095,0));head.rotation.x=-.08;
  const caseMaterial=new THREE.MeshStandardMaterial({color:0x24232a,roughness:.42,metalness:.30});
  box(V(),[.328,.065,.026],caseMaterial,'Rounded LED display cabinet',head,.003);
  box(V(0,0,.0134),[.307,.037,.001],mat.rubber,'Recessed black dot matrix board',head,.0006);
  for(const x of [-.109,.109]){
    box(V(x,.034,-.008),[.009,.062,.013],mat.metal,'Metal LED display support',root,.001);
    box(V(x,.003,.008),[.046,.006,.053],mat.rubber,'Rubber LED display foot',root,.0014);
    const center=V(x,.003,.008).applyAxisAngle(V(0,1,0),root.rotation.y).add(root.position);
    solids.push({name:'LED display foot '+x,center,half:V(.023,.003,.0265),yaw:root.rotation.y});
  }
  label('DOT / 96',V(-.122,-.025,.0136),.033,.0034,{color:'#9c9690'},head);
  box(V(.145,-.025,.014),[.007,.003,.0015],mat.rubber,'LED display power switch recess',head,.0003);
  box(V(.146,-.025,.015),[.003,.002,.0014],mat.metal,'LED display power switch',head,.0002);
  const columns=96,rows=9,pitch=.00315,count=columns*rows;
  const geometry=new THREE.SphereGeometry(.00105,8,6);geometry.scale(1,1,.55);
  const power=new THREE.InstancedBufferAttribute(new Float32Array(count),1);power.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('ledPower',power);
  const material=new THREE.MeshStandardMaterial({color:0x3b2115,emissive:0xff8c28,emissiveIntensity:3.1,roughness:.24,metalness:.05});material.name='Individually switched amber LED lenses';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float ledPower; varying float vLedPower;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLedPower=ledPower;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vLedPower;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vLedPower;');
  };
  material.customProgramCacheKey=()=> 'instanced-amber-led-lenses-v1';
  const dots=new THREE.InstancedMesh(geometry,material,count);dots.name='96 × 9 individual LED lenses';dots.castShadow=false;dots.receiveShadow=false;
  const matrix=new THREE.Matrix4();
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)dots.setMatrixAt(row*columns+col,matrix.makeTranslation((col-(columns-1)/2)*pitch,((rows-1)/2-row)*pitch,.0146));
  dots.computeBoundingBox();dots.computeBoundingSphere();head.add(dots);api.all.push(dots);
  const spill=new THREE.RectAreaLight(0xff8c28,9,.300,.026);spill.name='Gentle amber LED display spill';spill.position.set(0,0,.016);spill.rotation.y=Math.PI;head.add(spill);
  solids.push({name:'LED display cabinet',center:root.position.clone().add(V(0,.095,0)),half:V(.164,.034,.016),yaw:root.rotation.y});
  let artist='',title='',message='',raster=[],lastColumn=-1,lastTime=0,startedAt=0;
  function setTrack(track){
    if(!track)return;
    const nextArtist=text(track.artist)||'UNKNOWN ARTIST',nextTitle=text(track.title)||'UNTITLED';
    if(nextArtist===artist&&nextTitle===title)return;
    artist=nextArtist;title=nextTitle;message=artist+'  -  '+title+'    ';raster=[];
    for(const character of message)raster.push(...(ledGlyphFont[character]||ledGlyphFont['?']),0);
    startedAt=lastTime;lastColumn=-1;update(lastTime);
  }
  function update(time){
    lastTime=time;
    const offset=Math.floor(Math.max(0,time-startedAt-1)*14)%raster.length;
    if(offset===lastColumn)return;
    lastColumn=offset;power.array.fill(0);
    for(let x=0;x<columns;x++){const bits=raster[(x+offset)%raster.length];for(let y=0;y<7;y++)power.array[(y+1)*columns+x]=(bits>>y)&1;}
    power.needsUpdate=true;
  }
  setTrack(DEFAULT_TRACK);
  return {root,dots,power,update,setTrack,audit:()=>({ledDisplay:{artist,title,columns,rows,scrollColumnsPerSecond:14,scrollColumn:lastColumn,position:root.position.toArray(),leds:count,litLeds:power.array.reduce((sum,value)=>sum+value,0)}})};
}
