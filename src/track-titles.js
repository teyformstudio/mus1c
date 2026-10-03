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
  uniforms:{tDiffuse:{value:null},titleAtlas:{value:null},titleAspect:{value:.1875},titlePosition:{value:TITLE_POSITION},resolution:{value:new THREE.Vector2(1,1)},pixelRatio:{value:1},titleTime:{value:0},titleVariation:{value:0},titleAccent:{value:new THREE.Vector3(1,.45,.63)},headlineAtlas:{value:null},headlineAspect:{value:.32},previousHeadlineAtlas:{value:null},previousHeadlineAspect:{value:.32},headlineMode:{value:0},headlineAge:{value:100},headlineDuration:{value:5},headlineWordAge:{value:0},headlineReveal:{value:1},headlineLetter:{value:new THREE.Vector2(0,1)},headlinePulse:{value:0},headlineVariant:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse,titleAtlas,headlineAtlas,previousHeadlineAtlas;uniform vec2 resolution,headlineLetter;
    uniform float pixelRatio,titleTime,titleVariation,titleAspect,titlePosition;uniform vec3 titleAccent;varying vec2 vUv;
    uniform float headlineAspect,previousHeadlineAspect,headlineMode,headlineAge,headlineDuration,headlineWordAge,headlineReveal,headlinePulse,headlineVariant;
    float titleEase(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
    float typeMask(vec2 p){return step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);}
    float headlineInk(vec2 p){return texture2D(headlineAtlas,clamp(p,vec2(0.),vec2(1.))).a*typeMask(p);}
    float previousInk(vec2 p){return texture2D(previousHeadlineAtlas,clamp(p,vec2(0.),vec2(1.))).a*typeMask(p);}
    vec3 letterFootage(vec2 uv){
      // A second view of the moving film exists only inside the glyphs.
      vec2 q=vec2(1.-uv.x,uv.y)*.78+vec2(.11,.08);
      q+=vec2(sin(uv.y*8.+headlineAge)*.014,headlinePulse*.008);
      vec3 film=texture2D(tDiffuse,clamp(q,vec2(.001),vec2(.999))).rgb;
      float l=dot(film,vec3(.2126,.7152,.0722));
      vec3 dye=mix(vec3(.12,.59,.72),vec3(.98,.53,.72),smoothstep(.12,.75,l));
      return mix(film.brg,dye,.38)+titleAccent*(.12+.18*l);
    }
    vec3 bigTitle(vec3 scene,vec2 point,vec2 screen){
      if(headlineMode<.5||headlineAge>=headlineDuration)return scene;
      float enter=titleEase(headlineAge/.25),leave=titleEase((headlineAge-headlineDuration+.45)/.45),alpha=enter*(1.-leave);
      if(headlineMode<1.5){
        // Keep real letter proportions: long names travel across the frame,
        // rather than shrinking into another two-line caption.
        float height=screen.y*(screen.y>screen.x?.38:.57),width=height/headlineAspect;
        float travel=clamp(headlineAge/headlineDuration,0.,1.);
        float left=headlineVariant<1.5?mix(screen.x,-width,travel):mix(-width,screen.x,travel);
        vec2 p=(point-vec2(left,screen.y*.52-height*.5))/vec2(width,height);
        float ink=headlineInk(p);vec2 aa=vec2(2.)/vec2(width,height);
        float rim=max(max(headlineInk(p+vec2(aa.x,0.)),headlineInk(p-vec2(aa.x,0.))),max(headlineInk(p+vec2(0.,aa.y)),headlineInk(p-vec2(0.,aa.y))))-ink;
        vec3 film=letterFootage(vUv);
        if(headlineVariant>.5&&headlineVariant<1.5)film=mix(film.gbr,titleAccent,.32);
        scene=mix(scene,film,ink*alpha*.85);
        scene=mix(scene,mix(titleAccent,vec3(1.),.30),rim*alpha*.92);
      }else if(headlineMode>2.5){
        // Film credits become spacious, single-field type: luminous rose glass,
        // golden serif outlines, or silver shutter cuts. All are beat-timed.
        float progress=clamp(headlineAge/headlineDuration,0.,1.);
        float height=screen.y*(headlineMode<4.5?.30:.43),width=height/headlineAspect;
        float centre=screen.x*.5;
        if(width>screen.x*.88)centre=mix(screen.x*.85-width*.5,screen.x*.15+width*.5,progress);
        float rise=(1.-enter)*height*.35-leave*height*.16;
        vec2 p=(point-vec2(centre-width*.5,screen.y*.50-height*.5-rise))/vec2(width,height);
        p.x+=(p.y-.5)*(headlineVariant-1.)*.035;
        if(headlineMode>4.5)p.x+=sin(floor(p.y*7.)*2.4)*.008*headlinePulse;
        float reveal=1.-smoothstep(enter*1.12-.025,enter*1.12+.025,p.x);
        float ink=headlineInk(p)*reveal;vec2 texel=vec2(1.8)/vec2(width,height);
        float outer=max(max(headlineInk(p+vec2(texel.x,0.)),headlineInk(p-vec2(texel.x,0.))),max(headlineInk(p+vec2(0.,texel.y)),headlineInk(p-vec2(0.,texel.y))));
        float inner=min(min(headlineInk(p+vec2(texel.x,0.)),headlineInk(p-vec2(texel.x,0.))),min(headlineInk(p+vec2(0.,texel.y)),headlineInk(p-vec2(0.,texel.y))));
        float outline=clamp(outer-inner,0.,1.)*reveal;
        float sheen=1.-smoothstep(.015,.075,abs(p.x-progress*1.2));
        vec3 footage=letterFootage(vUv),ivory=mix(vec3(1.,.97,.92),titleAccent,.15);
        if(headlineMode<3.5){scene=mix(scene,mix(footage,ivory,.55),ink*alpha*(.56+.30*sheen));scene=mix(scene,ivory,outline*alpha*.85);}
        else if(headlineMode<4.5){scene=mix(scene,footage,ink*alpha*.24);scene=mix(scene,mix(titleAccent,ivory,sheen),outline*alpha);}
        else{scene=mix(scene,ivory,ink*alpha*.92);scene=mix(scene,titleAccent,outline*alpha*.7);}
        // Quiet travelling hairline; it never repeats the normal two-line caption.
        float line=(1.-smoothstep(.65,1.25,abs(point.y-screen.y*.50-height*.57)))*step(abs(point.x-screen.x*.5),screen.x*.18*enter);
        scene=mix(scene,titleAccent,line*alpha*.60);
      }else{
        float lift=titleEase(headlineWordAge/.28);
        float width=min(screen.x*.90,screen.y*.44/headlineAspect),height=width*headlineAspect;
        vec2 p=(point-vec2((screen.x-width)*.5,screen.y*.51-height*.5-(1.-lift)*height*.8))/vec2(width,height);
        p.x+=(headlineVariant-1.)*(1.-lift)*.09;
        p.x=(p.x-.5)*(1.+(1.-lift)*(p.y-.5)*.45)+.5;
        float typed=1.-smoothstep(headlineReveal,headlineReveal+.002,p.x);
        // A word pushes its predecessor upward and away in perspective.
        float oldWidth=min(screen.x*.90,screen.y*.44/previousHeadlineAspect),oldHeight=oldWidth*previousHeadlineAspect;
        vec2 old=(point-vec2(screen.x*.5,screen.y*.51+oldHeight*(.20+lift*.90)))/vec2(oldWidth*(1.-lift*.35),oldHeight*(1.-lift*.55))+.5;
        old.x+=(old.y-.5)*lift*.25;
        scene=mix(scene,titleAccent,previousInk(old)*(1.-lift)*alpha*.55);
        // The current letter is a giant, quiet stencil behind the typed word.
        float letterWidth=max(.005,headlineLetter.y-headlineLetter.x),glyphAspect=headlineAspect/letterWidth;
        float glyphH=screen.y*.86,glyphW=glyphH/glyphAspect;
        vec2 glyph=(point-vec2(screen.x*.72-glyphW*.5,screen.y*.49-glyphH*.5))/vec2(glyphW,glyphH);
        vec2 glyphUv=vec2(mix(headlineLetter.x,headlineLetter.y,glyph.x),glyph.y);
        scene=mix(scene,letterFootage(vUv),headlineInk(glyphUv)*typeMask(glyph)*alpha*.23);
        for(int i=5;i>0;i--){
          vec2 offset=vec2(float(i)*3.,-float(i)*4.)/vec2(width,height);
          scene=mix(scene,titleAccent*.32,headlineInk(p+offset)*typed*alpha*.50);
        }
        vec3 inkColour=mix(vec3(.99,.97,.92),titleAccent,smoothstep(.1,.95,p.y)*.32);
        scene=mix(scene,inkColour,headlineInk(p)*typed*alpha);
        float cursor=step(0.,p.y)*step(p.y,.88)*(1.-smoothstep(.002,.008,abs(p.x-headlineReveal-.008)));
        scene=mix(scene,titleAccent,cursor*alpha*(1.-step(.99,headlineReveal)));
      }
      return scene;
    }
    void main(){
      vec3 scene=texture2D(tDiffuse,vUv).rgb;
      vec2 screen=resolution/pixelRatio,point=gl_FragCoord.xy/pixelRatio;
      scene=bigTitle(scene,point,screen);
      // No duplicate caption, underline or caption shadow during kinetic type.
      if(headlineMode>.5&&headlineAge<headlineDuration){gl_FragColor=vec4(scene,1.);return;}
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
  const atlases=new Map();let artist='',title='',rasterizations=0,headlineBirth=-Infinity,lastHeadline=-Infinity,lastBeat=0,lastHeadlineBeat=-Infinity,lastTime=null,lastStyle=null,sequence=0,headline=null;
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
  function typeAtlas(value,film=false){
    const text=value.toLocaleUpperCase('en'),key=`type:${film?'film:':''}${text}`;if(atlases.has(key))return atlases.get(key);
    const canvas=createCanvas(),c=canvas.getContext('2d');const fontFamily=film?'400 256px Georgia, serif':'900 256px Arial Black, Arial, sans-serif';c.font=fontFamily;
    const natural=c.measureText(text).width+24,scale=Math.min(1,8192/natural),font=256*scale,padding=12*scale;
    canvas.width=Math.ceil(natural*scale);canvas.height=Math.ceil(308*scale);
    c.font=film?`400 ${font}px Georgia, serif`:`900 ${font}px Arial Black, Arial, sans-serif`;c.fillStyle='#fff';c.textBaseline='alphabetic';c.textAlign='left';
    c.fillText(text,padding,256*scale);
    const letters=Array.from(text),bounds=[padding/canvas.width];let prefix='';
    for(const letter of letters){prefix+=letter;bounds.push((padding+c.measureText(prefix).width)/canvas.width);}
    const texture=new THREE.CanvasTexture(canvas);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.name=`Kinetic type · ${text}`;
    const atlas={texture,aspect:canvas.height/canvas.width,text,bounds};atlases.set(key,atlas);rasterizations++;return atlas;
  }
  function beginHeadline(seconds,age,style,beatId,period){
    const variation=sequence%3,field=sequence++%2===0?'track':'artist',value=field==='artist'?artist:title;
    const words=value.split(' ').filter(Boolean),duration=Math.min(period*7,Math.max(period*(style.startsWith('cinema')?6:5),words.length*.09+.2)),hold=(duration-.2)/words.length;
    headline={field,text:value,words,hold,duration,variation};headlineBirth=seconds-age;lastHeadline=seconds;lastHeadlineBeat=beatId;
  }
  function setTrack(track){
    const nextArtist=track?(clean(track.artist)||'LOCAL AUDIO'):'',nextTitle=track?(clean(track.title)||'UNTITLED'):'';
    if(nextArtist===artist&&nextTitle===title)return false;
    artist=nextArtist;title=nextTitle;for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();
    headlineBirth=lastHeadline=-Infinity;lastBeat=sequence=0;lastHeadlineBeat=-Infinity;lastTime=null;headline=null;
    if(!track)return true;
    rasterize(false);return true;
  }
  function update(uniforms,seconds,size,ratio,preset,accent,response={},headlineStyle){
    if(lastTime!==null&&seconds<lastTime||lastStyle!==headlineStyle){headlineBirth=lastHeadline=-Infinity;lastBeat=sequence=0;lastHeadlineBeat=-Infinity;headline=null;}
    lastTime=seconds;lastStyle=headlineStyle;
    const accentId=response.beatId??response.kickId,accentAge=response.beatAge??response.kickAge,accentStrength=response.strength??response.kickStrength;
    const period=response.beatPeriod??(response.bpm?60/response.bpm:.5),stride=headlineStyle?.startsWith('cinema')?12:8;
    const ready=headlineStyle&&accentId&&accentId!==lastBeat&&accentAge<Math.min(.22,period*.55)&&accentStrength>.12;
    if(ready&&accentId-lastHeadlineBeat>=stride&&title){beginHeadline(seconds,accentAge,headlineStyle,accentId,period);lastBeat=accentId;}
    const phase=titlePhase(seconds);uniforms.titleTime.value=phase.phase;uniforms.titleVariation.value=phase.variation;
    const atlas=title?rasterize(size.y>size.x):null;
    uniforms.titleAtlas.value=atlas?.texture??empty;uniforms.titleAspect.value=atlas?.aspect??.1875;
    uniforms.resolution.value.copy(size);uniforms.pixelRatio.value=ratio;
    uniforms.titleAccent.value.fromArray(preset===6?[.82,.85,.84]:preset===10?[.36,.83,.58]:accent??[1,.45,.63]);
    if(uniforms.headlineMode){
      const age=Math.min(100,seconds-headlineBirth),active=headline&&age<headline.duration;
      let current=null,previous=null,wordAge=0,reveal=1,letter=[0,1];
      if(active&&headlineStyle!=='type-stack')current=typeAtlas(headline.text,headlineStyle.startsWith('cinema'));
      if(active&&headlineStyle==='type-stack'){
        const index=Math.min(headline.words.length-1,Math.floor(age/headline.hold));wordAge=age-index*headline.hold;
        current=typeAtlas(headline.words[index]);previous=index?typeAtlas(headline.words[index-1]):null;
        const count=current.bounds.length-1,n=Math.min(count,Math.max(0,Math.floor((wordAge-.08)/Math.min(.10,headline.hold*.58/count))));
        reveal=current.bounds[n];letter=[current.bounds[Math.max(0,n-1)],current.bounds[Math.max(1,n)]];
      }
      uniforms.headlineAtlas.value=current?.texture??empty;uniforms.headlineAspect.value=current?.aspect??.32;
      uniforms.previousHeadlineAtlas.value=previous?.texture??empty;uniforms.previousHeadlineAspect.value=previous?.aspect??.32;
      uniforms.headlineMode.value=({'film-strip':1,'type-stack':2,'cinema-glass':3,'cinema-outline':4,'cinema-shutter':5})[headlineStyle]??0;uniforms.headlineAge.value=age;uniforms.headlineDuration.value=headline?.duration??0;
      uniforms.headlineVariant.value=headline?.variation??0;uniforms.headlineWordAge.value=wordAge;uniforms.headlineReveal.value=reveal;uniforms.headlineLetter.value.fromArray(letter);uniforms.headlinePulse.value=response.pulse??0;
    }
  }
  return {setTrack,update,get active(){return !!title;},audit:()=>({trackTitles:!!title,titleArtist:artist,titleTrack:title,titleCycleSeconds:TITLE_CYCLE,titlePositionFromTop:TITLE_POSITION,titleRasterizations:rasterizations,titlePortraitLines:atlases.get('portrait')?.lines??0,headlineStyle:lastStyle??null,headlineActive:!!headline&&lastTime-headlineBirth<headline.duration,headlineField:headline?.field??null,headlineText:headline?.text??null}),dispose(){for(const atlas of atlases.values())atlas.texture.dispose();atlases.clear();empty.dispose();}};
}
