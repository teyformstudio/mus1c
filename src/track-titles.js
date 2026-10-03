import * as THREE from 'three';

export const TITLE_CYCLE=5;
export const TITLE_POSITION=2/3;
const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,240);
export function titlePhase(seconds){
  const time=Math.max(0,Number(seconds)||0),cycle=Math.floor(time/TITLE_CYCLE);
  return {phase:time-cycle*TITLE_CYCLE,variation:cycle%3};
}

// Cached atlases for each orientation; the GPU animates the ink and underline.
// The pass is last in the camera canvas, so the same titles enter every MP4.
export const trackTitleShader={
  uniforms:{tDiffuse:{value:null},titleAtlas:{value:null},titleAspect:{value:.1875},titlePosition:{value:TITLE_POSITION},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},titleTime:{value:0},titleVariation:{value:0},titleAccent:{value:new THREE.Vector3(1,.45,.63)},headlineAtlas:{value:null},headlineAspect:{value:.32},headlineMode:{value:0},headlineAge:{value:100},headlineStrength:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,titleAtlas,headlineAtlas;uniform vec2 resolution;
    uniform float pixelRatio,titleTime,titleVariation,titleAspect,titlePosition;uniform vec3 titleAccent;varying vec2 vUv;
    uniform float headlineAspect,headlineMode,headlineAge,headlineStrength;
    float titleEase(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
    float headlineInk(vec2 p){return texture2D(headlineAtlas,clamp(p,vec2(0.),vec2(1.))).a*step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);}
    vec3 bigTitle(vec3 scene,vec2 point,vec2 screen){
      if(headlineMode<.5||headlineAge>2.65)return scene;
      float enter=titleEase(headlineAge/.22),leave=titleEase((headlineAge-1.70)/.80),alpha=enter*(1.-leave)*headlineStrength;
      float width=screen.x*(screen.y>screen.x?.94:.87),height=width*headlineAspect;
      vec2 p=(point-vec2((screen.x-width)*.5,screen.y*.53-height*.5))/vec2(width,height);
      if(headlineMode<1.5){
        float band=floor(p.y*3.),sign=mod(band,2.)<.5?1.:-1.;
        p.x+=(1.-enter)*sign*.45+leave*sign*.28;p.x+=(p.y-.5)*.055;
        float trail=headlineInk(p+vec2(.018*sign,-.012));
        scene=mix(scene,titleAccent,trail*alpha*.64);
        float text=headlineInk(p),wipe=1.-smoothstep(enter*1.4-.05,enter*1.4+.05,p.x+.30*p.y);
        scene=mix(scene,vec3(.985,.97,.94),text*alpha*wipe);
        float line=1.-smoothstep(.006,.012,abs(p.y-.08));
        scene=mix(scene,titleAccent,line*step(.08,p.x)*step(p.x,.08+.82*enter)*alpha*.80);
      }else{
        p=(p-.5)/(1.+(1.-enter)*.22+leave*.05)+.5;
        for(int i=1;i<=3;i++){
          float offset=float(i)*(.024+.10*(1.-enter)+.06*leave);
          float a=headlineInk(p+vec2(offset,offset*.50)),b=headlineInk(p+vec2(offset+.002,offset*.50));
          float border=abs(a-b);
          scene=mix(scene,titleAccent,border*alpha*(.82-float(i)*.14));
        }
        float shadow=headlineInk(p+vec2(.004,-.008));scene=mix(scene,vec3(.035,.025,.075),shadow*alpha*.70);
        scene=mix(scene,mix(titleAccent,vec3(1.),.56),headlineInk(p)*alpha);
      }
      return scene;
    }
    void main(){
      vec3 scene=texture2D(tDiffuse,vUv).rgb;
      vec2 screen=resolution/pixelRatio,point=gl_FragCoord.xy/pixelRatio;
      scene=bigTitle(scene,point,screen);
      bool portrait=screen.y>screen.x;
      float scale=clamp(screen.y/1080.,.65,1.3),width=portrait?screen.x*.82:min(640.*scale,screen.x*.78),height=width*titleAspect;
      vec2 origin=vec2(portrait?screen.x*.06:max(22.,screen.x*.028),screen.y*(1.-titlePosition)-height*.5);
      vec2 p=(point-origin)/vec2(width,height);
      float entrance=titleEase(titleTime/.62),exit=titleEase((titleTime-4.10)/.68),opacity=entrance*(1.-exit);
      if(headlineMode>.5&&headlineAge<2.5)opacity*=.15;
      if(p.x<-.15||p.x>1.2||p.y<-.25||p.y>1.4||opacity<.001){gl_FragColor=vec4(scene,1.);return;}
      float row=step(.56,p.y),stagger=row*.12,slice=floor(p.y*11.);
      float show=titleEase((titleTime-stagger)/.55),departure=titleEase((titleTime-4.10-row*.08)/.60);
      float angle=titleVariation<.5?.12:(titleVariation<1.5?-.16:0.);
      float wipe=1.-smoothstep(show*1.26-.055,show*1.26+.015,p.x+angle*(p.y-.5));
      float sliceDelay=titleVariation>1.5?mod(slice,3.)*.04:0.;
      float shift=(1.-titleEase((titleTime-stagger-sliceDelay)/.6))*(.065+mod(slice,2.)*.026);
      shift+=departure*(titleVariation<1.5?.055:.11)*(mod(slice,2.)<.5?1.:-1.);
      vec2 uv=p-vec2(shift,(1.-show)*.12);
      float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
      float text=texture2D(titleAtlas,clamp(uv,vec2(0.),vec2(1.))).a*inside*wipe*(1.-departure);
      if(headlineMode>.5&&headlineAge<2.5)text*=.15;
      vec2 shadowUv=uv+vec2(.0025,-.014);
      float shadow=texture2D(titleAtlas,clamp(shadowUv,vec2(0.),vec2(1.))).a*inside*wipe*(1.-departure);
      float wash=(1.-smoothstep(.38,1.12,p.x))*(1.-smoothstep(.50,1.4,abs(p.y-.4)))*smoothstep(-.25,-.08,p.y)*opacity*.17;
      scene*=1.-wash;scene=mix(scene,vec3(.015,.018,.025),shadow*.62);
      float scan=1.-smoothstep(.006,.042,abs(p.x-show*1.05));
      vec3 ink=mix(vec3(.96,.965,.96),titleAccent,scan*.7*(1.-show));
      scene=mix(scene,ink,text);
      float aa=max(fwidth(p.y),.003),line=1.-smoothstep(.008-aa,.008+aa,abs(p.y-.037));
      float lineLength=.12+.24*show,bar=step(0.,p.x)*step(p.x,lineLength)*line*opacity;
      scene=mix(scene,titleAccent,bar*.88);
      // A small travelling diamond punctuates the reveal rather than flashing.
      vec2 diamond=(p-vec2(lineLength+.026,.037))*vec2(1.,height/width);
      float mark=1.-smoothstep(.004,.008,abs(diamond.x)+abs(diamond.y));
      scene=mix(scene,titleAccent,mark*opacity*.85);
      gl_FragColor=vec4(scene,1.);
    }`
};

export function createTrackTitles({createCanvas=()=>document.createElement('canvas')}={}){
  const empty=new THREE.DataTexture(new Uint8Array(4),1,1);empty.needsUpdate=true;
  const atlases=new Map();let artist='',title='',rasterizations=0,headlineBirth=-Infinity,lastHeadline=-Infinity,lastBeat=0,lastTime=null,lastStyle=null;
  function rasterize(portrait,large=false){
    const key=(portrait?'portrait':'landscape')+(large?'-headline':'');if(atlases.has(key))return atlases.get(key);
    const canvas=createCanvas(),c=canvas.getContext('2d');canvas.width=1024;
    c.font=`700 ${large?128:64}px Arial, sans-serif`;let lines=[title];
    if(portrait&&c.measureText(title).width>1000){
      const words=title.split(' ');let best=Infinity;
      for(let i=1;i<words.length;i++){
        const candidate=[words.slice(0,i).join(' '),words.slice(i).join(' ')],widths=candidate.map(line=>c.measureText(line).width);
        const score=Math.max(...widths)+Math.abs(widths[0]-widths[1])*.2;
        if(score<best){best=score;lines=candidate;}
      }
    }
    canvas.height=large?(lines.length===2?448:320):(lines.length===2?256:192);
    c.clearRect(0,0,1024,canvas.height);c.fillStyle='#fff';c.textBaseline='alphabetic';c.textAlign='left';
    function text(value,fontSize,weight,y){
      c.font=`${weight} ${fontSize}px Arial, sans-serif`;const measured=c.measureText(value).width;
      if(measured>1000)c.font=`${weight} ${Math.max(fontSize*.56,fontSize*1000/measured)}px Arial, sans-serif`;
      c.fillText(value,2,y,1000);
    }
    text(artist,large?64:32,600,large?84:44);lines.forEach((line,i)=>text(line,large?128:64,700,large?220+i*144:(lines.length===2?130+i*75:124)));
    const texture=new THREE.CanvasTexture(canvas);texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.generateMipmaps=false;texture.name=`Music video titles · ${key}`;
    const atlas={texture,aspect:canvas.height/1024,lines:lines.length};atlases.set(key,atlas);rasterizations++;return atlas;
  }
  function setTrack(track){
    const nextArtist=track?(clean(track.artist)||'LOCAL AUDIO'):'',nextTitle=track?(clean(track.title)||'UNTITLED'):'';
    if(nextArtist===artist&&nextTitle===title)return false;
    artist=nextArtist;title=nextTitle;for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();
    headlineBirth=lastHeadline=-Infinity;lastBeat=0;lastTime=null;
    if(!track)return true;
    rasterize(false);return true;
  }
  function update(uniforms,seconds,size,ratio,preset,accent,response={},headlineStyle){
    if(lastTime!==null&&(seconds<lastTime||seconds-lastTime>.5)||lastStyle!==headlineStyle){headlineBirth=lastHeadline=-Infinity;lastBeat=0;}
    lastTime=seconds;lastStyle=headlineStyle;
    const accentId=response.kickId??response.beatId,accentAge=response.kickAge??response.beatAge,accentStrength=response.kickStrength??response.strength;
    const ready=headlineStyle&&accentId&&accentId!==lastBeat&&accentAge<.12&&accentStrength>.78;
    if(ready&&seconds-lastHeadline>=10.){headlineBirth=seconds-accentAge;lastHeadline=seconds;lastBeat=accentId;}
    const phase=titlePhase(seconds);uniforms.titleTime.value=phase.phase;uniforms.titleVariation.value=phase.variation;
    const atlas=title?rasterize(size.y>size.x):null;
    uniforms.titleAtlas.value=atlas?.texture??empty;uniforms.titleAspect.value=atlas?.aspect??.1875;
    uniforms.resolution.value.copy(size);uniforms.pixelRatio.value=ratio;
    uniforms.titleAccent.value.fromArray(preset===6?[.82,.85,.84]:preset===10?[.36,.83,.58]:accent??[1,.45,.63]);
    if(uniforms.headlineMode){
      const headline=headlineStyle&&title?rasterize(size.y>size.x,true):null;
      uniforms.headlineAtlas.value=headline?.texture??empty;uniforms.headlineAspect.value=headline?.aspect??.32;
      uniforms.headlineMode.value=headlineStyle==='split'?1:headlineStyle==='echo'?2:0;uniforms.headlineAge.value=Math.min(100,seconds-headlineBirth);uniforms.headlineStrength.value=1;
    }
  }
  return {setTrack,update,get active(){return !!title;},audit:()=>({trackTitles:!!title,titleArtist:artist,titleTrack:title,titleCycleSeconds:TITLE_CYCLE,titlePositionFromTop:TITLE_POSITION,titleRasterizations:rasterizations,titlePortraitLines:atlases.get('portrait')?.lines??0,headlineStyle:lastStyle??null,headlineActive:lastTime-headlineBirth<2.65}),dispose(){for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();empty.dispose();}};
}
