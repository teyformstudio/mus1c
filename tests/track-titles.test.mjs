import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTrackTitles,titlePhase,trackTitleShader} from '../src/track-titles.js';
import {readTrackMetadata} from '../src/track-metadata.js';
import {exportAudioSlice,clipFadeGain} from '../src/audio-samples.js';

test('a cached title atlas accepts real names safely, refreshes only for a new track and repeats on the MP4 clock',()=>{
  const draws=[];let canvases=0;const context={clearRect(){},measureText:text=>({width:text.length*50}),fillText(...args){draws.push(args);}};
  const titles=createTrackTitles({createCanvas(){canvases++;return {getContext:()=>context};}});
  titles.setTrack({artist:'Artist\nName',title:'A <real> & special title'});assert(titles.active);assert.equal(canvases,1);
  assert.equal(draws[0][0],'Artist Name');assert.equal(draws[1][0],'A <real> & special title');
  titles.setTrack({artist:'Artist Name',title:'A <real> & special title'});assert.equal(canvases,1);
  for(const time of [0,4.999,5,10,15,30,90]){const p=titlePhase(time);assert(p.phase>=0&&p.phase<5);assert.equal(p.variation,Math.floor(time/5)%3);}
  assert.deepEqual(titlePhase(5),{phase:0,variation:1});assert.deepEqual(titlePhase(15),{phase:0,variation:0});
  titles.setTrack(null);assert(!titles.active);titles.dispose();
});

test('portrait titles wrap full track names into balanced lines, use safe margins and reuse both cached orientations',()=>{
  const canvases=[],draws=[],context={clearRect(){},measureText:text=>({width:text.length*36}),fillText(...args){draws.push(args);}};
  const titles=createTrackTitles({createCanvas(){const canvas={getContext:()=>context};canvases.push(canvas);return canvas;}}),uniforms=THREE.UniformsUtils.clone(trackTitleShader.uniforms),name='A slow journey through the stars at midnight';
  titles.setTrack({artist:'Real Artist',title:name});titles.update(uniforms,1,new THREE.Vector2(1080,1920),1,10);
  assert.equal(canvases.length,2);assert.equal(canvases[1].width,1024);assert.equal(canvases[1].height,256);assert.equal(uniforms.titleAspect.value,.25);
  assert.equal(draws.slice(3).map(c=>c[0]).join(' '),name);assert.equal(titles.audit().titlePortraitLines,2);
  const portraitAtlas=uniforms.titleAtlas.value;for(let t=2;t<20;t++)titles.update(uniforms,t,new THREE.Vector2(600,1067),2,10);assert.equal(canvases.length,2);assert.equal(uniforms.titleAtlas.value,portraitAtlas);
  titles.update(uniforms,20,new THREE.Vector2(1920,1080),1,0);assert.equal(uniforms.titleAspect.value,192/1024);assert.equal(uniforms.titleAtlas.value.image,canvases[0]);
  titles.update(uniforms,21,new THREE.Vector2(1080,1920),1,0);assert.equal(uniforms.titleAtlas.value,portraitAtlas);assert.equal(uniforms.titleTime.value,1);assert.equal(canvases.length,2);titles.dispose();
});

test('kinetic type uses one metadata field, alternates artist and track, and leaves the normal caption clear between appearances',()=>{
  const draws=[],context={clearRect(){},measureText:text=>({width:text.length*125}),fillText(value){draws.push(value);}},titles=createTrackTitles({createCanvas:()=>({getContext:()=>context})}),u=THREE.UniformsUtils.clone(trackTitleShader.uniforms);
  titles.setTrack({artist:'ASTRA',title:'Midnight Signals'});
  for(const [style,mode,size]of [['film-strip',1,new THREE.Vector2(1920,1080)],['type-stack',2,new THREE.Vector2(1080,1920)],['cinema-glass',3,new THREE.Vector2(1920,1080)],['cinema-outline',4,new THREE.Vector2(1080,1920)],['cinema-shutter',5,new THREE.Vector2(1920,1080)]]){
    let visible=0,starts=0,wasVisible=false,firstText=null,secondText=null,typed=false,previousWord=false;
    for(let i=0;i<900;i++){
      const t=i/30,beat=Math.floor(t*2),age=t-beat*.5;
      titles.update(u,t,size,1,mode===1?4:8,[1,.7,.3],{beatId:beat+1,beatAge:age,strength:.95},style);
      const active=u.headlineAge.value<u.headlineDuration.value;
      if(active)visible++;if(active&&!wasVisible){starts++;if(starts===1)firstText=titles.audit().headlineText;else if(starts===2)secondText=titles.audit().headlineText;}wasVisible=active;
      assert.equal(u.headlineMode.value,mode);assert(Number.isFinite(u.headlineAge.value));
      if(active){assert(['artist','track'].includes(titles.audit().headlineField));assert(!u.headlineAtlas.value.name.includes('Music video titles'));
        typed ||= u.headlineReveal.value<.85;previousWord ||= u.previousHeadlineAtlas.value.name.includes('MIDNIGHT');}
    }
    assert.equal(starts,mode>2?5:8);assert(visible/900<.70,'kinetic type leaves space between appearances');assert(visible/900>.42,'type appears frequently, on the beat');assert.equal(firstText,'Midnight Signals');assert.equal(secondText,'ASTRA');
    if(mode===2){assert(typed,'a word is typed letter by letter');assert(previousWord,'the next word pushes the previous word away');}
  }
  const before=titles.audit().titleRasterizations;
  for(let t=30;t<48;t+=1/30)titles.update(u,t,new THREE.Vector2(1920,1080),1,8,[1,.7,.3],{beatId:1,beatAge:1,strength:1},'type-stack');
  assert.equal(titles.audit().titleRasterizations,before,'animation updates never repaint text');
  titles.update(u,48,new THREE.Vector2(1080,1920),1,9);assert.equal(u.headlineMode.value,0);titles.dispose();
  assert(draws.includes('MIDNIGHT SIGNALS'));assert(draws.includes('ASTRA'));assert(draws.includes('MIDNIGHT'));assert(draws.includes('SIGNALS'));
});

test('MP3 ID3 artist and title override the filename locally, while malformed tags fall back safely',async()=>{
  const encoder=new TextEncoder(),frames=[];
  for(const [id,value]of [['TPE1','Real Artist'],['TIT2','Real Song']]){const payload=encoder.encode('\x03'+value),header=new Uint8Array(10);header.set(encoder.encode(id));new DataView(header.buffer).setUint32(4,payload.length);frames.push(header,payload);}
  const size=frames.reduce((n,f)=>n+f.length,0),header=Uint8Array.from([73,68,51,3,0,0,0,0,size>>7,size&127]),file=new Blob([header,...frames]);file.name='wrong-name.mp3';
  assert.deepEqual(await readTrackMetadata(file),{artist:'Real Artist',title:'Real Song'});
  const bad=new Blob([header]);bad.name='Fallback Artist - Fallback Song.mp3';assert.deepEqual(await readTrackMetadata(bad),{artist:'Fallback Artist',title:'Fallback Song'});
});

test('stereo tail gain is confined to selected clip duration, has smooth endpoints and never mutates the recording',()=>{
  const source=[Float32Array.from({length:20},()=>.4),Float32Array.from({length:20},()=>-.2)],buffer={sampleRate:10,numberOfChannels:2,length:20,getChannelData:c=>source[c]};
  for(const duration of [30,60,90,83.137]){
    const before=exportAudioSlice(buffer,Math.round((duration-6)*10),5,duration);assert.deepEqual([...before.data],Array.from({length:5},()=>[source[0][0],source[1][0]]).flat());
    const tail=exportAudioSlice(buffer,Math.round((duration-3)*10),15,duration);for(let i=0;i<15;i++)assert(Math.abs(tail.data[i*2+1]/tail.data[i*2]+.5)<1e-7);
    assert.equal(clipFadeGain(duration-5,duration),1);assert.equal(clipFadeGain(duration,duration),0);
    assert(Math.abs((clipFadeGain(duration-5+.0001,duration)-1)/.0001)<1e-7);assert(clipFadeGain(duration-.0001,duration)/.0001<1e-7);
  }
  assert(source[0].every(x=>x===source[0][0]));assert.equal(clipFadeGain(1,2),.5);
});
