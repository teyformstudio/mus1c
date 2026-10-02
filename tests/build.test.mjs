import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

test('the hosted page is complete and its runtime and images are present without truncation',()=>{
  const dist=new URL('../dist/',import.meta.url),html=fs.readFileSync(new URL('index.html',dist),'utf8');
  assert(html.includes('<html lang="en">'));assert(!/[А-Яа-яЁё]/.test(html),'all hosted interface text and metadata must be English');
  assert(html.trimEnd().endsWith('</body></html>'),'the hosted document must have its closing tags');
  assert(!html.includes('data:image/'),'hosted image data must be in separate files');
  assert(Buffer.byteLength(html)<32*1024);
  assert(!html.includes('id="options"'));assert(!html.includes('id="close-settings"'));
  const dock=html.slice(html.indexOf('<section id="controls-dock"'),html.indexOf('</section>'));
  const toolbar=dock.match(/<nav class="toolbar"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.equal((toolbar.match(/<button /g)||[]).length,3);assert(toolbar.includes('id="fly"'));assert(toolbar.includes('>Camera</button>'));assert(toolbar.includes('id="presets-menu"'));assert(toolbar.includes('>Information</button>'));
  assert(dock.includes('id="preset-2"'));assert(dock.includes('2 · After Midnight'));assert(!html.includes('Живая ризография'));
  const choices=dock.match(/<div id="presets-panel"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.equal((choices.match(/<button /g)||[]).length,8);
  for(const [id,label] of [[3,'Neon Drips'],[4,'Moon Collage'],[5,'Venus Dream'],[6,'Black &amp; White'],[7,'Sci-Fi · Teal &amp; Orange']])assert(choices.includes(`id="preset-${id}"`)&&choices.includes(label));
  for(const id of ['presets-panel'])assert(dock.match(new RegExp(`<div id="${id}"[^>]* hidden`)));
  for(const id of ['camera-menu','camera-panel','reset','focus','view-table','view-corner','view-cassettes','view-collection','view-screen','compare','sound','fullscreen','photo-texture','wireframe','motion','volume','hint'])assert(!html.includes(`id="${id}"`));
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];assert.equal(scripts.length,2);
  const context={window:{}};vm.runInNewContext(scripts[0][2],context);
  const {reference,posters,clubPosters,gumInserts}=context.window.SCENE_ASSETS;
  const images=[reference,posters,...clubPosters,...Object.values(gumInserts)];assert.equal(images.length,8);
  for(const url of images){
    assert(url.startsWith('./assets/'));const data=fs.readFileSync(new URL(url,dist));
    assert(data.length<4*1024*1024);assert.equal(data.readUInt16BE(0),0xffd8);assert.equal(data.readUInt16BE(data.length-2),0xffd9);
  }
  assert.equal(scripts[1][1].trim(),'src="./scene.js" defer');
  const runtime=fs.readFileSync(new URL('scene.js',dist),'utf8');
  assert(!/[А-Яа-яЁё]/.test(runtime),'runtime messages and scene inscriptions must be English');
  assert(Buffer.byteLength(runtime)<4*1024*1024);assert(runtime.includes('SCENE_READY'));
  assert.doesNotThrow(()=>new vm.Script(runtime));
});

test('project statistics report the actual packaged bytes and source lines without inventing usage',()=>{
  const root=new URL('../',import.meta.url),html=fs.readFileSync(new URL('dist/index.html',root),'utf8');
  const context={window:{}};vm.runInNewContext([...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)][0][1],context);
  const stats=context.window.PROJECT_INFO,history=JSON.parse(fs.readFileSync(new URL('project-history.json',root)));
  assert.equal(stats.requestIterations,history.requestIterations);
  for(const key of ['computeSeconds','tokens','costUsd'])assert(!(key in stats),`${key} is omitted without a session usage record`);
  assert.equal(stats.estimatedCostUsd,2.5);assert.equal(stats.model,'GPT-6.1 Sol');assert.equal(stats.reasoningEffort,'XHigh');
  assert(!html.includes('нет данных'));assert(!html.includes('id="info-tokens"'));assert(!html.includes('id="info-compute"'));
  const files=[...new Set(execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean))].filter(name=>fs.existsSync(new URL(name,root)));
  let total=0,deployment=0,code=0,scene=0;
  for(const name of files){
    const data=fs.readFileSync(new URL(name,root));total+=data.length;
    if(name.startsWith('dist/')){deployment+=data.length;continue;}
    if(['.js','.mjs','.cjs','.py','.html','.css','.ts','.tsx','.jsx'].includes(path.extname(name))){
      const text=data.toString(),count=(text.match(/\n/g)||[]).length+Number(text.length>0&&!text.endsWith('\n'));
      code+=count;if(name.startsWith('src/'))scene+=count;
    }
  }
  assert.equal(stats.projectBytes,total);assert.equal(stats.deploymentBytes,deployment);
  assert.equal(stats.codeLines,code);assert.equal(stats.sceneLines,scene);assert.equal(stats.projectFiles,files.length);
  assert(html.includes('id="project-info"'));assert(!html.includes('__PROJECT_INFO__'));
});
