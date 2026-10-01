import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('the hosted page is complete and its runtime and images are present without truncation',()=>{
  const dist=new URL('../dist/',import.meta.url),html=fs.readFileSync(new URL('index.html',dist),'utf8');
  assert(html.trimEnd().endsWith('</body></html>'),'the hosted document must have its closing tags');
  assert(!html.includes('data:image/'),'hosted image data must be in separate files');
  assert(Buffer.byteLength(html)<32*1024);
  assert(!html.includes('id="options"'));assert(!html.includes('id="close-settings"'));
  const dock=html.slice(html.indexOf('<section id="controls-dock"'),html.indexOf('</section>'));
  for(const id of ['reset','focus','compare','fly','sound','fullscreen','view-table','view-corner','view-cassettes','view-collection','photo-texture','wireframe','motion','volume'])assert(dock.includes(`id="${id}"`),`${id} is visible in the bottom dock`);
  assert(!dock.includes(' hidden'));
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
  assert(Buffer.byteLength(runtime)<4*1024*1024);assert(runtime.includes('SCENE_READY'));
  assert.doesNotThrow(()=>new vm.Script(runtime));
});
