import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createSupportPrompt} from '../src/support-prompt.js';
import {bindSceneUI} from '../src/scene-ui.js';
import {installDOM,Element} from './support.mjs';

test('production contains no model exporter, inspection commands, source maps or source files',()=>{
  const root=new URL('../dist/',import.meta.url),files=[];
  function walk(directory){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){const filename=path.join(directory,entry.name);if(entry.isDirectory())walk(filename);else files.push(filename);}}
  walk(root.pathname);
  assert(files.every(name=>/\.(js|jpg|txt|html|xml|svg|png|ico|webmanifest)$/.test(name)||name.endsWith('/_headers')));
  assert(!files.some(name=>/GLTFExporter|\.map$|\.glb$|diagnostics/.test(name)));
  const runtime=files.filter(name=>name.endsWith('.js')).map(name=>fs.readFileSync(name,'utf8')).join('\n');
  for(const name of ['exportScene','sceneDiagnostics','setInspectionCamera','setSimulationTime','captureAudioStream','reelLocations','controlLocations','GLTFExporter'])assert(!runtime.includes(`window.${name}=`)&&!runtime.includes(`window.${name} =`));
  assert(!runtime.includes('GLTFExporter'));
});

test('CSP permits hashed inline scripts and the analytics beacon while retaining export protections',()=>{
  const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  const headers=fs.readFileSync(new URL('../dist/_headers',import.meta.url),'utf8');
  for(const page of [html,fs.readFileSync(new URL('../dist/about/index.html',import.meta.url),'utf8')]){
    for(const match of page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)){
      if(!match[1])continue;
      const hash=createHash('sha256').update(match[1]).digest('base64');
      assert(headers.includes(`'sha256-${hash}'`),'every inline script and structured-data block must have its exact CSP hash');
    }
  }
  const scripts=headers.match(/script-src ([^;]+)/)[1];
  const connections=headers.match(/connect-src ([^;]+)/)[1];
  assert.deepEqual(scripts.match(/https?:\/\/[^ ]+/g),['https://static.cloudflareinsights.com/beacon.min.js']);
  assert.deepEqual(connections.match(/https?:\/\/[^ ]+/g),['https://cloudflareinsights.com']);
  assert(!headers.includes("'unsafe-eval'"));
  assert(headers.includes("object-src 'none'")&&headers.includes("frame-ancestors 'self'"));
  assert(html.includes('https://x.com/intent/follow?screen_name=power_ai_'));
  assert(html.includes('Following is optional. All features are free.'));
});

test('an optional invitation can be dismissed even with unavailable session storage',()=>{
  const denied={getItem(){throw new Error('Disabled');},setItem(){throw new Error('Disabled');}};
  const prompt=createSupportPrompt(denied);assert(prompt.pending);assert.doesNotThrow(()=>prompt.dismiss());assert(!prompt.pending);
  let saved;const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value;}};
  createSupportPrompt(storage).dismiss();assert(!createSupportPrompt(storage).pending);
});

test('Escape opens the invitation once; declining immediately opens functional menus',()=>{
  installDOM();const element=new Element(),fly={active:false,pending:false,addEventListener(){},start(){},stop(){}};
  const rig={camera:{},controls:{},fly,cancel(){}};
  const ui=bindSceneUI({renderer:{domElement:element},cameraRig:rig,refCamera:{},model:{interactive:[]},sound:{},render(){},supportPrompt:true});
  window.dispatch('keydown',{code:'Escape'});assert.equal(ui.getState().menuPage,'support');
  document.getElementById('support-continue').onclick();assert.equal(ui.getState().menuPage,'home');
  document.getElementById('presets-menu').onclick();assert.equal(ui.getState().menuPage,'presets');
  window.dispatch('keydown',{code:'Escape'});window.dispatch('keydown',{code:'Escape'});window.dispatch('keydown',{code:'Escape'});
  assert.equal(ui.getState().menuPage,'home');
});
