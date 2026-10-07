import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

test('the hosted page is complete and its runtime and images are present without truncation',()=>{
  const dist=new URL('../dist/',import.meta.url),html=fs.readFileSync(new URL('index.html',dist),'utf8');
  assert(html.includes('<html lang="en">'));assert(!/[А-Яа-яЁё]/.test(html),'all hosted interface text and metadata must be English');
  assert(html.trimEnd().endsWith('</body></html>'),'the hosted document must have its closing tags');
  assert(!html.includes('data:image/'),'hosted image data must be in separate files');
  assert(Buffer.byteLength(html)<32*1024);
  assert(!html.includes('id="options"'));assert(!html.includes('id="close-settings"'));
  assert(!html.includes('id="controls-dock"'));assert(!html.includes('class="toolbar"'));assert(!html.includes('id="fly"'));
  const menu=html.slice(html.indexOf('<section id="scene-menu"'),html.lastIndexOf('</section>'));
  assert(menu.includes('role="dialog"')&&menu.includes('aria-modal="true"'));assert(/id="scene-menu"[^>]* hidden/.test(menu));
  assert(menu.includes('id="resume"'));assert(menu.includes('id="info"'));assert(menu.includes('id="project-info"'));
  const choices=menu.match(/<div id="presets-panel"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.equal((choices.match(/<button /g)||[]).length,11);assert.deepEqual([...choices.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]),['Cinema','Animation','Digital']);assert.deepEqual([...choices.matchAll(/id="preset-(\d+)"/g)].map(m=>+m[1]),[0,2,5,6,7,1,3,4,8,9,10]);
  assert(choices.includes('id="preset-10"')&&choices.includes('Matrix · Digital Matter'));
  for(const [id,label]of [[1,'Dynamic · Electric Tangerine'],[2,'Cinema · Rose Daylight'],[3,'Dynamic · Acid Bloom'],[4,'Manga · Coral Daydream'],[5,'Cinema · Golden Hour'],[6,'Black &amp; White'],[7,'Sci-Fi · Teal &amp; Orange'],[8,'Manga · Violet Starlight'],[9,'Manga · Neon Tokyo']])assert(choices.includes(`id="preset-${id}"`)&&choices.includes(label));
  assert(!html.includes('id="entry-hint"'));assert(!html.includes('id="capture-status"'));assert(!html.includes('Click to explore'));
  assert(/id="presets-page" hidden/.test(html));assert(/id="info-page" hidden/.test(html));
  const home=html.match(/<nav id="menu-home"[^>]*>([\s\S]*?)<\/nav>/)[1];assert.equal((home.match(/<button /g)||[]).length,6);assert(home.includes('Presets')&&home.includes('Information')&&home.includes('Load audio')&&home.includes('Frames')&&home.includes('Export video'));
  for(const value of [30,60,90,'full'])assert(html.includes(`id="export-${value}"`));assert(/id="export-menu"[^>]* disabled/.test(html));
  for(const format of ['landscape','portrait'])assert(html.includes(`id="export-${format}"`));assert(html.includes('aria-label="Video format"'));assert(html.includes('Portrait<small>9:16'));
  assert(html.includes('<title>mus1c — Free Online 3D Music Visualizer</title>'));assert(html.includes('type="file" accept=".wav,.mp3'));
  for(let slot=0;slot<4;slot++)for(const action of ['save','recall','clear'])assert(html.includes(`id="frame-${slot}-${action}"`));
  assert(home.includes('id="motion-menu"'));assert(!html.includes('frames-motion'));
  assert(html.includes('id="motion-menu"')&&html.includes('id="tour-play"')&&html.includes('Play loop'));assert(/id="tour-page" hidden/.test(html));
  assert(!html.includes('id="tour-style"')&&!html.includes('id="tour-speed"'),'camera movement and speed are calculated automatically');
  for(const id of ['camera-menu','camera-panel','reset','focus','compare','sound','fullscreen','photo-texture','wireframe','motion','volume'])assert(!html.includes(`id="${id}"`));
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(match=>!match[1].includes('application/ld+json'));assert.equal(scripts.length,2);
  const context={window:{}};vm.runInNewContext(scripts[0][2],context);
  const {reference,posters,clubPosters,gumInserts}=context.window.SCENE_ASSETS;
  const images=[reference,posters,...clubPosters,...Object.values(gumInserts)];assert.equal(images.length,8);
  for(const url of images){
    assert(url.startsWith('./assets/'));const data=fs.readFileSync(new URL(url,dist));
    assert(data.length<4*1024*1024);assert.equal(data.readUInt16BE(0),0xffd8);assert.equal(data.readUInt16BE(data.length-2),0xffd9);
  }
  const runtime=fs.readFileSync(new URL('scene.js',dist),'utf8');
  const version=createHash('sha256').update(runtime).digest('hex').slice(0,12);
  assert.equal(scripts[1][1].trim(),`type="module" src="./scene.js?v=${version}"`);
  assert(!/[А-Яа-яЁё]/.test(runtime),'runtime messages and scene inscriptions must be English');
  assert(Buffer.byteLength(runtime)<4*1024*1024);assert(runtime.includes('SCENE_READY'));
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',new URL('scene.js',dist).pathname]));
  const visited=new Set();function verifyModule(filename){if(visited.has(filename))return;visited.add(filename);const source=fs.readFileSync(filename,'utf8');assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',filename]));for(const [,relative] of source.matchAll(/(?:from|import\()\s*["'](\.\/[^"']+)["']/g)){const dependency=path.resolve(path.dirname(filename),relative);assert(fs.statSync(dependency).size>0);verifyModule(dependency);}}
  verifyModule(new URL('scene.js',dist).pathname);assert(visited.size>3);
});

test('project statistics report the actual packaged bytes and source lines without inventing usage',()=>{
  const root=new URL('../',import.meta.url),html=fs.readFileSync(new URL('dist/index.html',root),'utf8');
  const context={window:{}};vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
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
