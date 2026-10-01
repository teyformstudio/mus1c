import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
await build({entryPoints:[path.join(root,'src/main.js')],bundle:true,format:'iife',target:'es2022',outfile:path.join(root,'bundle.js'),minify:true});
const posters=['fsol-poster','after-hours-poster','jungle-poster'],inserts=['turbo-porsche','turbo-ferrari','turbo-carrera','donald-duck'];
const imageNames=['reference',...posters,...inserts];
function assetMap(url){
  return {reference:url('reference'),posters:url(posters[0]),clubPosters:posters.slice(1).map(url),gumInserts:Object.fromEntries(inserts.map(name=>[name,url(name)]))};
}
const bundle=fs.readFileSync(path.join(root,'bundle.js'),'utf8').replaceAll('</script','<\\/script');
const template=fs.readFileSync(path.join(root,'template.html'),'utf8');
const render=(assets,runtime)=>template.replace('__ASSETS__',()=>JSON.stringify(assets)).replace('__SCENE_RUNTIME__',()=>runtime);
const inlineAssets=assetMap(name=>`data:image/jpeg;base64,${fs.readFileSync(path.join(root,'public',`${name}.jpg`)).toString('base64')}`);
fs.writeFileSync(path.join(root,'../output/sharp-qt88-scene.html'),render(inlineAssets,`<script>${bundle}</script>`));

// Keep hosted files separate: embedding every image made the HTML vulnerable to truncation.
const dist=path.join(root,'dist');fs.mkdirSync(path.join(dist,'assets'),{recursive:true});
for(const name of imageNames)fs.copyFileSync(path.join(root,'public',`${name}.jpg`),path.join(dist,'assets',`${name}.jpg`));
fs.copyFileSync(path.join(root,'bundle.js'),path.join(dist,'scene.js'));
const html=render(assetMap(name=>`./assets/${name}.jpg`),'<script src="./scene.js" defer></script>');
fs.writeFileSync(path.join(dist,'index.html'),html);
for(const name of ['index.html','scene.js',...imageNames.map(name=>`assets/${name}.jpg`)]){
  const bytes=fs.statSync(path.join(dist,name)).size;
  if(bytes>=4*1024*1024)throw new Error(`Hosted file exceeds the build limit: ${name}`);
}
console.log(`Hosted scene built: ${(Buffer.byteLength(html)/1024).toFixed(1)} KB HTML, separate code and ${imageNames.length} unchanged images`);
