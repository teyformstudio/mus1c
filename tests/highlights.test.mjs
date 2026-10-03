import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {Matrix4} from 'three';import {displayHighlightsGLSL} from '../src/highlights.js';import {cinematicFinishShader} from '../src/cinematic.js';import {mangaShader} from '../src/manga.js';import {matrixShader} from '../src/matrix.js';import {postShaderSource} from '../tools/post-shader-source.mjs';

test('photographic, manga and Matrix output all use the same highlight curve after their own styling',()=>{
  for(const shader of [cinematicFinishShader,mangaShader,matrixShader]){
    assert(shader.fragmentShader.includes(displayHighlightsGLSL));
    assert.equal((shader.fragmentShader.match(/gl_FragColor=vec4\(openDisplayHighlights\(/g)||[]).length,1);
  }
});

test('native highlight rendering opens SDR whites, preserves shadows and retains a monotonic tonal ramp',t=>{
  if(process.platform!=='linux'){t.skip('native EGL verifier requires Linux');return;}
  const temporary=new URL('../.sites-runtime/highlight-tests/',import.meta.url);fs.mkdirSync(temporary,{recursive:true});const directory=fs.mkdtempSync(path.join(temporary.pathname,'white-')),source=path.join(directory,'ramp.png'),output=path.join(directory,'result.png');
  try{
    const fixture=spawnSync('python3',['-c',`from PIL import Image\nfrom io import BytesIO\nfrom pathlib import Path\nimport sys\nim=Image.new('RGBA',(256,8));im.putdata([(x,x,x,255) for y in range(8) for x in range(256)])\nb=BytesIO();im.save(b,format='PNG');Path(sys.argv[1]).write_bytes(b.getvalue())`,source],{encoding:'utf8'});assert.equal(fixture.status,0,fixture.stderr);
    const shader={vertexShader:cinematicFinishShader.vertexShader,fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;${displayHighlightsGLSL}\nvoid main(){gl_FragColor=vec4(openDisplayHighlights(texture2D(tDiffuse,vUv).rgb),1.);}`},matrix={kind:'m4',value:new Matrix4().elements};
    const program={...postShaderSource(shader,'display_whites'),raster:{width:256,height:8,count:6,attributes:{position:[-1,-1,0,1,-1,0,-1,1,0,1,-1,0,1,1,0,-1,1,0],uv:{size:2,data:[0,0,1,0,0,1,1,0,1,1,0,1]}},frames:[{projectionMatrix:matrix,modelViewMatrix:matrix,tDiffuse:{kind:'t',value:source}}],outputs:[output]}};
    const rendered=spawnSync('python3',[fileURLToPath(new URL('./support-gles.py',import.meta.url))],{input:JSON.stringify([program]),encoding:'utf8',timeout:15000});if(rendered.status===77){t.skip('native EGL unavailable');return;}assert.equal(rendered.status,0,rendered.stderr);
    const check=spawnSync('python3',['-c',`from PIL import Image\nimport sys\np=list(Image.open(sys.argv[1]).getdata())[:256]\nassert all(abs(p[x][0]-x)<=1 for x in range(128)), 'shadows and lower mids must stay unchanged'\nassert all(p[x+1][0]>=p[x][0] for x in range(255)), 'the highlight ramp must stay monotonic'\nassert 234<=p[204][0]<250, 'bright areas should use the upper SDR range with detail'\nassert p[229][0]>=248 and p[250][0]>p[204][0], 'the brightest peaks must approach white'\nassert all(abs(c[0]-c[1])<=1 and abs(c[1]-c[2])<=1 for c in p), 'neutral whites must stay neutral'\nassert sum(c[0]==255 for c in p)<8, 'there must be no broad clipped plateau'\nprint('PASS: preserved blacks, open whites, distinct peaks')`,output],{encoding:'utf8'});assert.equal(check.status,0,check.stderr);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
