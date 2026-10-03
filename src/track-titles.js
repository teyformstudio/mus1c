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
  uniforms:{tDiffuse:{value:null},titleAtlas:{value:null},titleAspect:{value:.1875},titlePosition:{value:TITLE_POSITION},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},titleTime:{value:0},titleVariation:{value:0},titleAccent:{value:new THREE.Vector3(1,.45,.63)}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,titleAtlas;uniform vec2 resolution;
    uniform float pixelRatio,titleTime,titleVariation,titleAspect,titlePosition;uniform vec3 titleAccent;varying vec2 vUv;
    float titleEase(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
    void main(){
      vec3 scene=texture2D(tDiffuse,vUv).rgb;
      vec2 screen=resolution/pixelRatio,point=gl_FragCoord.xy/pixelRatio;
      bool portrait=screen.y>screen.x;
      float scale=clamp(screen.y/1080.,.65,1.3),width=portrait?screen.x*.82:min(640.*scale,screen.x*.78),height=width*titleAspect;
      vec2 origin=vec2(portrait?screen.x*.06:max(22.,screen.x*.028),screen.y*(1.-titlePosition)-height*.5);
      vec2 p=(point-origin)/vec2(width,height);
      float entrance=titleEase(titleTime/.62),exit=titleEase((titleTime-4.10)/.68),opacity=entrance*(1.-exit);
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
  const atlases=new Map();let artist='',title='',rasterizations=0;
  function rasterize(portrait){
    const key=portrait?'portrait':'landscape';if(atlases.has(key))return atlases.get(key);
    const canvas=createCanvas(),c=canvas.getContext('2d');canvas.width=1024;
    c.font='700 64px Arial, sans-serif';let lines=[title];
    if(portrait&&c.measureText(title).width>1000){
      const words=title.split(' ');let best=Infinity;
      for(let i=1;i<words.length;i++){
        const candidate=[words.slice(0,i).join(' '),words.slice(i).join(' ')],widths=candidate.map(line=>c.measureText(line).width);
        const score=Math.max(...widths)+Math.abs(widths[0]-widths[1])*.2;
        if(score<best){best=score;lines=candidate;}
      }
    }
    canvas.height=lines.length===2?256:192;
    c.clearRect(0,0,1024,canvas.height);c.fillStyle='#fff';c.textBaseline='alphabetic';c.textAlign='left';
    function text(value,fontSize,weight,y){
      c.font=`${weight} ${fontSize}px Arial, sans-serif`;const measured=c.measureText(value).width;
      if(measured>1000)c.font=`${weight} ${Math.max(fontSize*.56,fontSize*1000/measured)}px Arial, sans-serif`;
      c.fillText(value,2,y,1000);
    }
    text(artist,32,600,44);lines.forEach((line,i)=>text(line,64,700,lines.length===2?130+i*75:124));
    const texture=new THREE.CanvasTexture(canvas);texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.generateMipmaps=false;texture.name=`Music video titles · ${key}`;
    const atlas={texture,aspect:canvas.height/1024,lines:lines.length};atlases.set(key,atlas);rasterizations++;return atlas;
  }
  function setTrack(track){
    const nextArtist=track?(clean(track.artist)||'LOCAL AUDIO'):'',nextTitle=track?(clean(track.title)||'UNTITLED'):'';
    if(nextArtist===artist&&nextTitle===title)return false;
    artist=nextArtist;title=nextTitle;for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();
    if(!track)return true;
    rasterize(false);return true;
  }
  function update(uniforms,seconds,size,ratio,preset,accent){
    const phase=titlePhase(seconds);uniforms.titleTime.value=phase.phase;uniforms.titleVariation.value=phase.variation;
    const atlas=title?rasterize(size.y>size.x):null;
    uniforms.titleAtlas.value=atlas?.texture??empty;uniforms.titleAspect.value=atlas?.aspect??.1875;
    uniforms.resolution.value.copy(size);uniforms.pixelRatio.value=ratio;
    uniforms.titleAccent.value.fromArray(preset===6?[.82,.85,.84]:preset===10?[.36,.83,.58]:accent??[1,.45,.63]);
  }
  return {setTrack,update,get active(){return !!title;},audit:()=>({trackTitles:!!title,titleArtist:artist,titleTrack:title,titleCycleSeconds:TITLE_CYCLE,titlePositionFromTop:TITLE_POSITION,titleRasterizations:rasterizations,titlePortraitLines:atlases.get('portrait')?.lines??0}),dispose(){for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();empty.dispose();}};
}
