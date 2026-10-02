import * as THREE from 'three';
import {createDeckGlassMaterial} from './deck-glass.js';

export function canvasTexture(width,height,draw){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;return texture;
}

export function labelMaterial(text,{color='#c9c0b6',background=null,font='500 66px Arial',lit=false,aspect=8,textureCache=null}={}){
  const height=Math.max(24,Math.min(256,Math.round(1024/aspect))),key=JSON.stringify([text,color,background,font,height]);
  let texture=textureCache?.get(key);
  if(!texture){texture=canvasTexture(1024,height,(ctx,w,h)=>{
    if(background){ctx.fillStyle=background;ctx.fillRect(0,0,w,h);}
    ctx.font=font.replace(/\d+px/,Math.round(h*.73)+'px');ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,w/2,h/2,w*.94);
  });textureCache?.set(key,texture);}
  const Type=lit?THREE.MeshBasicMaterial:THREE.MeshStandardMaterial;
  return new Type({map:texture,transparent:!background,alphaTest:.015,depthWrite:!!background,...(lit?{}:{roughness:1,metalness:0}),side:THREE.DoubleSide,toneMapped:!lit});
}

export function makeMaterials(){
  const wood=new THREE.MeshPhysicalMaterial({color:0x603027,roughness:.29,metalness:0,clearcoat:.94,clearcoatRoughness:.19,envMapIntensity:1.15});
  wood.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGrain; varying vec3 vGrainNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvGrain = position; vGrainNormal = normal;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vGrain; varying vec3 vGrainNormal;
      float grainNoise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float grainValue(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(grainNoise(i),grainNoise(i+vec2(1.,0.)),f.x),mix(grainNoise(i+vec2(0.,1.)),grainNoise(i+1.),f.x),f.y);}
      vec2 woodUV(){vec3 n=abs(vGrainNormal);return n.y>n.z&&n.y>n.x?vGrain.xz:(n.z>n.x?vGrain.xy:vGrain.zy);}
      float woodLine(vec2 p){float drift=.018*sin(p.x*9.+p.y*3.)+grainValue(p*vec2(1.1,4.))*.034+grainValue(p*vec2(3.,12.))*.008;return pow(.5+.5*sin((p.y+drift)*145.),9.);}
    `).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=woodUV();
      float rings=woodLine(p),fibres=grainValue(p*vec2(35.,1700.)),broad=grainValue(p*vec2(1.1,5.));
      float knot=exp(-dot((p-vec2(-.35,.43))*vec2(3.,14.),(p-vec2(-.35,.43))*vec2(3.,14.)));
      diffuseColor.rgb*=mix(vec3(.63,.46,.43),vec3(1.12,.95,.88),broad)*(.84+.21*fibres-.19*rings-.17*knot);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.070*rings+.050*grainValue(p*vec2(16.,280.)),.26,.40);
    `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      float relief=rings*.00016+fibres*.000055;
      vec3 wx=dFdx(-vViewPosition),wy=dFdy(-vViewPosition),r1=cross(wy,normal),r2=cross(normal,wx);
      float determinant=dot(wx,r1);
      vec3 woodNormal=abs(determinant)*normal-sign(determinant)*(dFdx(relief)*r1+dFdy(relief)*r2);
      float woodNormalLength=dot(woodNormal,woodNormal);
      if(woodNormalLength>1e-24)normal=woodNormal*inversesqrt(woodNormalLength);
    `);
  };
  wood.customProgramCacheKey=()=> 'procedural-lacquer-cherry-v7';
  const wall=new THREE.MeshStandardMaterial({color:0x82776d,roughness:.94,side:THREE.DoubleSide});
  const plaster=canvasTexture(256,256,(ctx,w,h)=>{
    const data=ctx.createImageData(w,h),hash=(x,y,period=256)=>{x=(x%period+period)%period;y=(y%period+period)%period;const q=Math.sin(x*127.1+y*311.7)*43758.5453;return q-Math.floor(q);};
    const noise=(x,y,period)=>{const a=Math.floor(x),b=Math.floor(y);let fx=x-a,fy=y-b;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);return (1-fy)*((1-fx)*hash(a,b,period)+fx*hash(a+1,b,period))+fy*((1-fx)*hash(a,b+1,period)+fx*hash(a+1,b+1,period));};
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const c=100+noise(x*.125,y*.125,32)*55+noise(x*.5,y*.5,128)*22+hash(x,y)*12,i=(y*w+x)*4;data.data.set([c,c,c,255],i);}ctx.putImageData(data,0,0);
  });
  plaster.colorSpace=THREE.NoColorSpace;plaster.wrapS=plaster.wrapT=THREE.RepeatWrapping;plaster.repeat.set(15,11);
  wall.bumpMap=plaster;wall.bumpScale=.0016;
  return {
    black:new THREE.MeshStandardMaterial({color:0x444449,roughness:.36,metalness:.28}),
    plastic:new THREE.MeshStandardMaterial({color:0x3a3a40,roughness:.61,metalness:.06}),
    rubber:new THREE.MeshStandardMaterial({color:0x08090d,roughness:.91}),
    chrome:new THREE.MeshStandardMaterial({color:0xc3c3bf,metalness:1,roughness:.19}),
    metal:new THREE.MeshStandardMaterial({color:0x343238,metalness:.83,roughness:.31}),
    grille:new THREE.MeshStandardMaterial({color:0x303139,metalness:.78,roughness:.39,side:THREE.DoubleSide}),
    brass:new THREE.MeshStandardMaterial({color:0xbca282,metalness:.95,roughness:.24}),
    clear:new THREE.MeshPhysicalMaterial({color:0xe1e5e6,transparent:true,opacity:.29,roughness:.045,metalness:0,ior:1.49,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:1.4,depthWrite:false,side:THREE.DoubleSide}),
    glass:new THREE.MeshPhysicalMaterial({color:0xffffff,transparent:true,opacity:.065,roughness:.045,metalness:0,clearcoat:.8,specularIntensity:.5,depthWrite:false,side:THREE.FrontSide}),
    deckGlass:createDeckGlassMaterial(),
    warm:new THREE.MeshBasicMaterial({color:0xffbd63,toneMapped:false}),
    amber:new THREE.MeshStandardMaterial({color:0xd96e1b,emissive:0xff5f04,emissiveIntensity:.72,roughness:.38}),
    leaf:new THREE.MeshPhysicalMaterial({color:0x1a4624,vertexColors:true,roughness:.94,metalness:0,specularIntensity:.05,envMapIntensity:.20,side:THREE.DoubleSide}),
    veins:new THREE.MeshStandardMaterial({color:0x17311c,roughness:.94}),
    soil:new THREE.MeshStandardMaterial({color:0x161111,roughness:1}),
    wood,wall,
  };
}

export function makeEnvironment(renderer,scene){
  const texture=canvasTexture(1024,512,(ctx,w,h)=>{
    ctx.fillStyle='#111015';ctx.fillRect(0,0,w,h);
    const softbox=(x,y,rx,ry,color)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(.6,color);g.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    };
    softbox(380,200,30,115,'#3e49ad');softbox(750,220,80,180,'#f5b461');
    softbox(170,242,75,45,'#744124');
    softbox(500,90,190,32,'#888690');softbox(30,320,15,100,'#ec8145');
    softbox(430,260,18,130,'#9492a3');
  });
  texture.mapping=THREE.EquirectangularReflectionMapping;
  const pmrem=new THREE.PMREMGenerator(renderer);const env=pmrem.fromEquirectangular(texture);
  scene.environment=env.texture;scene.environmentIntensity=.75;texture.dispose();pmrem.dispose();
  return env;
}

export function posterMaterial(which,sourceTexture=null){
  if(sourceTexture)return new THREE.MeshStandardMaterial({map:sourceTexture,color:0xc9adb5,roughness:.97,metalness:0,side:THREE.DoubleSide});
  const texture=canvasTexture(which===1?800:1024,1104,(ctx,w,h)=>{
    ctx.fillStyle=which===1?'#07060b':'#080609';ctx.fillRect(0,0,w,h);
    if(which===1){
      const cx=400,cy=470,r=335;
      ctx.strokeStyle='#926c96';ctx.lineWidth=2.7;ctx.globalAlpha=.62;
      for(let lat=-80;lat<=80;lat+=13){
        ctx.beginPath();for(let i=0;i<=100;i++){const lon=i/100*Math.PI*2,a=lat*Math.PI/180;
          const x=r*Math.cos(a)*Math.cos(lon),y=r*(Math.sin(a)*.93+Math.cos(a)*Math.sin(lon)*.18);
          if(i===0)ctx.moveTo(cx+x,cy+y);else ctx.lineTo(cx+x,cy+y);
        }ctx.stroke();
      }
      for(let lon=0;lon<180;lon+=15){
        ctx.beginPath();for(let i=0;i<=120;i++){const a=i/120*Math.PI*2,b=lon*Math.PI/180;
          const x=r*Math.sin(a)*Math.sin(b),y=r*(Math.cos(a)*.93+Math.sin(a)*Math.cos(b)*.18);
          if(i===0)ctx.moveTo(cx+x,cy+y);else ctx.lineTo(cx+x,cy+y);
        }ctx.stroke();
      }
      ctx.globalAlpha=1;ctx.fillStyle='#a781ad';ctx.textAlign='center';ctx.font='700 151px Arial';ctx.save();ctx.translate(400,0);ctx.scale(720/ctx.measureText('rave').width,1);ctx.fillText('rave',0,973);ctx.restore();
      ctx.fillStyle='#9a83a0';ctx.font='600 12px Arial';ctx.fillText('A NEW STATE OF MIND   ACID HOUSE   TECHNO   AMBIENT   JUNGLE   BASS',400,1060,704);
    }else{
      ctx.save();ctx.beginPath();ctx.rect(0,0,690,h);ctx.clip();
      ctx.shadowColor='#970d38';ctx.shadowBlur=18;
      for(let y=18;y<1060;y+=3){
        const yy=(y-250)/740;
        let radius=0;
        if(y<365)radius=70*Math.sqrt(Math.max(0,1-((y-205)/155)**2));
        if(y>320&&y<535)radius=38+Math.sin((y-320)/215*Math.PI)*136;
        if(y>=535&&y<805)radius=180+(y-535)*.37;
        if(y>=805)radius=230-(y-805)*.20;
        const glitch=8*Math.sin(y*.39)+12*Math.sin(y*.08),alpha=.18+.5*Math.sin(y*.55)**2;
        ctx.fillStyle=`rgba(145,21,57,${alpha})`;ctx.fillRect(350-radius+glitch,y,Math.max(0,radius*2),2);
        if(y>610){ctx.fillStyle='rgba(52,8,23,.7)';ctx.fillRect(323+40*Math.sin(y*.01),y,35,2);}
      }
      ctx.restore();ctx.strokeStyle='#604352';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(690,0);ctx.lineTo(690,h);ctx.stroke();
      ctx.fillStyle='#b38890';ctx.textAlign='center';ctx.font='500 54px Arial';
      for(const [s,y]of [['future',465],['sound',555],['of',641],['london',730]])ctx.fillText(s,856,y,300);
      ctx.strokeStyle='#72576a';ctx.lineWidth=8;ctx.strokeRect(5,5,w-10,h-10);
    }
  });
  return new THREE.MeshStandardMaterial({map:texture,roughness:.97,metalness:0,side:THREE.DoubleSide});
}

export function flyerMaterial(which){
  const texture=canvasTexture(512,704,(c,w,h)=>{
    c.fillStyle='#08070e';c.fillRect(0,0,w,h);c.strokeStyle=which?'#875763':'#6e658e';c.lineWidth=2;
    for(let k=0;k<25;k++){c.beginPath();for(let x=24;x<w-24;x+=4){const y=170+k*12+Math.sin(x*.018+k*.19)*(which?30:55)*Math.sin(k/24*Math.PI);if(x===24)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();}
    c.strokeStyle='#564253';c.strokeRect(12,12,w-24,h-24);c.fillStyle=which?'#be8b97':'#aa9ac4';c.textAlign='center';c.font='700 54px Arial';c.fillText(which?'AMBIENT':'ACID HOUSE',w/2,570,456);c.font='500 18px Arial';c.fillText(which?'DEEP LISTENING · AFTER HOURS':'UNDERGROUND · ALL NIGHT',w/2,625,460);
  });
  return new THREE.MeshStandardMaterial({map:texture,roughness:.98,side:THREE.DoubleSide});
}

export function clubGraphicMaterial(which){
  const texture=canvasTexture(800,1200,(c,w,h)=>{
    c.fillStyle=which?'#0b1718':'#14100d';c.fillRect(0,0,w,h);
    c.textAlign='left';c.fillStyle=which?'#b9d0bd':'#ddc897';c.font='700 82px Arial';
    for(const [i,line]of (which?['BREAKBEAT','SEQUENCE']:['ACID','FREQUENCY']).entries())c.fillText(line,44,108+i*94,720);
    c.save();c.beginPath();c.rect(30,280,740,650);c.clip();
    c.strokeStyle=which?'#73aca0':'#d68446';c.lineWidth=3;
    if(which){for(let k=0;k<43;k++){c.beginPath();for(let x=30;x<=780;x+=4){const y=310+k*14+Math.sin(x*.019+k*.4)*43+Math.sin(x*.036-k*.2)*19;if(x===30)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();}}
    else{for(let r=24;r<600;r+=13){c.beginPath();c.ellipse(432,588,r,r*.68,.45,0,Math.PI*2);c.stroke();}c.fillStyle='#dcc35b';c.beginPath();c.arc(432,588,76,0,Math.PI*2);c.fill();c.fillStyle='#14100d';for(const x of [410,454]){c.beginPath();c.arc(x,568,8,0,Math.PI*2);c.fill();}c.strokeStyle='#14100d';c.lineWidth=6;c.beginPath();c.arc(432,589,37,.2,Math.PI-.2);c.stroke();}
    c.restore();c.fillStyle=which?'#b9d0bd':'#ddc897';c.font='600 40px Arial';c.fillText(which?'LIVE / MIXED / REWOUND':'HOUSE / TECHNO / ACID',44,1038,720);
    c.font='500 24px Arial';c.fillText('UNDERGROUND SOUND SYSTEM',44,1090,720);c.fillText('OPEN ALL NIGHT  /  STEREO',44,1135,720);
  });
  return new THREE.MeshStandardMaterial({map:texture,roughness:.97,metalness:0,side:THREE.DoubleSide});
}

export function coverMaterial(which){
  const texture=canvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle=which===1?'#0b0a0d':'#211315';ctx.fillRect(0,0,w,h);
    if(which===1){
      ctx.strokeStyle='#cba780';ctx.lineWidth=25;ctx.lineCap='round';ctx.beginPath();
      ctx.moveTo(148,316);ctx.lineTo(232,156);ctx.lineTo(305,310);ctx.lineTo(359,197);ctx.stroke();
      ctx.font='700 37px Arial';ctx.textAlign='center';ctx.fillStyle='#d9c7b4';ctx.fillText('APHEX TWIN',256,443);
      ctx.fillStyle='#9d795b';ctx.font='15px Arial';ctx.fillText('SELECTED AMBIENT WORKS',256,473);
    }else{
      const g=ctx.createRadialGradient(235,245,3,235,245,270);g.addColorStop(0,'#dc704c');g.addColorStop(.4,'#9e3827');g.addColorStop(1,'#211013');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#321519';ctx.beginPath();ctx.ellipse(263,183,87,106,.16,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(139,448);ctx.quadraticCurveTo(171,278,269,279);ctx.quadraticCurveTo(375,301,411,465);ctx.closePath();ctx.fill();
      ctx.fillStyle='#dfb588';ctx.font='16px Arial';ctx.fillText('ELECTRONIC / 1994',35,477);
    }
  });
  return new THREE.MeshStandardMaterial({map:texture,roughness:.8,metalness:0,side:THREE.DoubleSide});
}
