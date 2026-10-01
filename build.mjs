import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
await build({entryPoints:[path.join(root,'src/main.js')],bundle:true,format:'iife',target:'es2022',outfile:path.join(root,'bundle.js'),minify:true});
const assets={};
for(const name of ['reference','fsol-poster','after-hours-poster','jungle-poster']){
  assets[name]=`data:image/jpeg;base64,${fs.readFileSync(path.join(root,'public',`${name}.jpg`)).toString('base64')}`;
}
assets.posters=assets['fsol-poster'];
assets.clubPosters=[assets['after-hours-poster'],assets['jungle-poster']];
assets.gumInserts=Object.fromEntries(['turbo-porsche','turbo-ferrari','turbo-carrera','donald-duck'].map(name=>[name,`data:image/jpeg;base64,${fs.readFileSync(path.join(root,'public',`${name}.jpg`)).toString('base64')}`]));
for(const name of ['fsol-poster','after-hours-poster','jungle-poster'])delete assets[name];
const bundle=fs.readFileSync(path.join(root,'bundle.js'),'utf8').replaceAll('</script','<\\/script');
const html=fs.readFileSync(path.join(root,'template.html'),'utf8').replace('__ASSETS__',()=>JSON.stringify(assets)).replace('__BUNDLE__',()=>bundle);
fs.writeFileSync(path.join(root,'../output/sharp-qt88-scene.html'),html);
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist/index.html'),html);
console.log(`Standalone scene built: ${(Buffer.byteLength(html)/1024/1024).toFixed(2)} MB`);
