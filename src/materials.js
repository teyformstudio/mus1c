import * as THREE from 'three';

export function canvasTexture(width,height,draw){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;return texture;
}

export function labelMaterial(text,{color='#c9c0b6',background=null,font='500 66px Arial',lit=false,aspect=8}={}){
  const texture=canvasTexture(1024,Math.max(24,Math.min(256,Math.round(1024/aspect))),(ctx,w,h)=>{
    if(background){ctx.fillStyle=background;ctx.fillRect(0,0,w,h);}
    ctx.font=font.replace(/\d+px/,Math.round(h*.73)+'px');ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,w/2,h/2,w*.94);
  });
  const Type=lit?THREE.MeshBasicMaterial:THREE.MeshStandardMaterial;
  return new Type({map:texture,transparent:!background,alphaTest:.015,depthWrite:!!background,...(lit?{}:{roughness:1,metalness:0}),side:THREE.DoubleSide,toneMapped:!lit});
}

export function makeMaterials(){
  const wood=new THREE.MeshStandardMaterial({color:0x805337,roughness:.42,metalness:.015});
  wood.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGrain;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvGrain = position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vGrain;
      float grainNoise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float grainValue(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(grainNoise(i),grainNoise(i+vec2(1.,0.)),f.x),mix(grainNoise(i+vec2(0.,1.)),grainNoise(i+1.),f.x),f.y);}
    `).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vGrain.xz;
      float wave=grainValue(p*vec2(2.,22.))*.16+grainValue(p*vec2(9.,58.))*.028;
      float rings=pow(.5+.5*sin((p.y+wave)*790.0),7.0);
      float fibres=grainValue(p*vec2(90.,1100.));
      float broad=grainValue(p*vec2(.8,6.));
      diffuseColor.rgb*=mix(vec3(.54,.43,.34),vec3(1.15,1.08,.95),broad)*(.82+.2*fibres-.18*rings);
    `);
  };
  wood.customProgramCacheKey=()=> 'procedural-walnut-v2';
  const wall=new THREE.MeshStandardMaterial({color:0x635362,roughness:.96});
  const plaster=canvasTexture(128,128,(ctx,w,h)=>{const data=ctx.createImageData(w,h);let seed=19;for(let i=0;i<data.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const c=110+(seed%34);data.data.set([c,c,c,255],i);}ctx.putImageData(data,0,0);});
  plaster.colorSpace=THREE.NoColorSpace;plaster.wrapS=plaster.wrapT=THREE.RepeatWrapping;plaster.repeat.set(28,18);
  wall.bumpMap=plaster;wall.bumpScale=.00045;
  return {
    black:new THREE.MeshStandardMaterial({color:0x292b30,roughness:.43,metalness:.16}),
    plastic:new THREE.MeshStandardMaterial({color:0x292b2e,roughness:.61,metalness:.06}),
    rubber:new THREE.MeshStandardMaterial({color:0x08090d,roughness:.91}),
    chrome:new THREE.MeshStandardMaterial({color:0xc3c3bf,metalness:1,roughness:.19}),
    metal:new THREE.MeshStandardMaterial({color:0x343238,metalness:.83,roughness:.31}),
    grille:new THREE.MeshStandardMaterial({color:0x2b2e34,metalness:.72,roughness:.47,side:THREE.DoubleSide}),
    brass:new THREE.MeshStandardMaterial({color:0xbca282,metalness:.95,roughness:.24}),
    clear:new THREE.MeshPhysicalMaterial({color:0xc8d3dc,transparent:true,opacity:.17,roughness:.1,metalness:.03,clearcoat:1,depthWrite:false,side:THREE.DoubleSide}),
    glass:new THREE.MeshPhysicalMaterial({color:0xc4bec7,transparent:true,opacity:.14,roughness:.08,metalness:.02,clearcoat:1,depthWrite:false,side:THREE.DoubleSide}),
    warm:new THREE.MeshBasicMaterial({color:0xffbd63,toneMapped:false}),
    amber:new THREE.MeshStandardMaterial({color:0xd96e1b,emissive:0xff5f04,emissiveIntensity:.72,roughness:.38}),
    leaf:new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.6,metalness:.02,side:THREE.DoubleSide}),
    veins:new THREE.MeshStandardMaterial({color:0x496b2b,roughness:.8}),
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
    softbox(180,210,72,180,'#7b67b3');softbox(750,220,38,180,'#e5a55a');
    softbox(500,90,190,32,'#888690');softbox(30,320,15,100,'#ec8145');
    softbox(430,260,18,130,'#9492a3');
  });
  texture.mapping=THREE.EquirectangularReflectionMapping;
  const pmrem=new THREE.PMREMGenerator(renderer);const env=pmrem.fromEquirectangular(texture);
  scene.environment=env.texture;scene.environmentIntensity=.75;texture.dispose();pmrem.dispose();
  return env;
}

export function posterMaterial(which){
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
