import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {collectProjectMetrics,directoryMetrics} from './tools/project-metrics.mjs';
import {writeHostedHtml,validateHostedHtml} from './tools/hosted-html.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const projectMetrics=collectProjectMetrics(root);
const production={minify:true,treeShaking:true,sourcemap:false,keepNames:false,legalComments:'eof'};
await build({entryPoints:[path.join(root,'src/main.js')],bundle:true,format:'iife',target:'es2022',outfile:path.join(root,'bundle.js'),...production});
const posters=['fsol-poster','after-hours-poster','jungle-poster'],inserts=['turbo-porsche','turbo-ferrari','turbo-carrera','donald-duck'];
const imageNames=['reference',...posters,...inserts];
function assetMap(url){
  return {reference:url('reference'),posters:url(posters[0]),clubPosters:posters.slice(1).map(url),gumInserts:Object.fromEntries(inserts.map(name=>[name,url(name)]))};
}
const bundle=fs.readFileSync(path.join(root,'bundle.js'),'utf8').replaceAll('</script','<\\/script');
const template=fs.readFileSync(path.join(root,'template.html'),'utf8');
const render=(assets,runtime,metrics)=>template.replace('__ASSETS__',()=>JSON.stringify(assets)).replace('__PROJECT_INFO__',()=>JSON.stringify(metrics)).replace('__SCENE_RUNTIME__',()=>runtime);
const inlineAssets=assetMap(name=>`data:image/jpeg;base64,${fs.readFileSync(path.join(root,'public',`${name}.jpg`)).toString('base64')}`);

// Keep hosted files separate: embedding every image made the HTML vulnerable to truncation.
const dist=path.join(root,'dist');fs.mkdirSync(path.join(dist,'assets'),{recursive:true});
// Serve only the browser build. Internal diagnostics and model exports have
// no import path from the production entry point.
fs.rmSync(path.join(dist,'chunks'),{recursive:true,force:true});
const hostedBuild=await build({entryPoints:{scene:path.join(root,'src/main.js')},bundle:true,format:'esm',splitting:true,target:'es2022',outdir:dist,chunkNames:'chunks/[hash]',...production,metafile:true});
if(Object.keys(hostedBuild.metafile.inputs).some(name=>name.endsWith('/diagnostics.js')||name.includes('GLTFExporter')))throw new Error('Private inspection code reached the public build');
const emitted=new Set(Object.keys(hostedBuild.metafile.outputs).map(name=>path.resolve(name)));
for(const name of fs.readdirSync(path.join(dist,'chunks'))){
  const filename=path.join(dist,'chunks',name);
  if(!emitted.has(filename)){fs.unlinkSync(filename);continue;}
  if(fs.statSync(filename).size===0)fs.writeFileSync(filename,'export {};\n');
}
const runtimeVersion=createHash('sha256').update(fs.readFileSync(path.join(dist,'scene.js'))).digest('hex').slice(0,12);
for(const name of imageNames)fs.copyFileSync(path.join(root,'public',`${name}.jpg`),path.join(dist,'assets',`${name}.jpg`));
fs.copyFileSync(path.join(root,'public/media-notices.txt'),path.join(dist,'assets/media-notices.txt'));
const publicFiles=new Set([...emitted,path.join(dist,'index.html'),path.join(dist,'_headers'),...imageNames.map(name=>path.join(dist,'assets',`${name}.jpg`)),path.join(dist,'assets/media-notices.txt')]);
const seoFiles={'about.html':'about/index.html','404.html':'404.html','robots.txt':'robots.txt','sitemap.xml':'sitemap.xml','sitemap-index.xml':'sitemap-index.xml','sitemap.txt':'sitemap.txt','icon.svg':'icon.svg','social-preview.jpg':'social-preview.jpg','indexnow-key.txt':'indexnow-key.txt'};
for(const name of ['favicon.ico','apple-touch-icon.png','icon-192.png','icon-512.png','site.webmanifest'])seoFiles[name]=name;
for(const [source,destination]of Object.entries(seoFiles)){
  const filename=path.join(dist,destination);fs.mkdirSync(path.dirname(filename),{recursive:true});
  fs.copyFileSync(path.join(root,'public/seo',source),filename);publicFiles.add(filename);
}
function prune(directory){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){const filename=path.join(directory,entry.name);if(entry.isDirectory())prune(filename);else if(!publicFiles.has(filename))fs.unlinkSync(filename);}}
prune(dist);
let metrics={...projectMetrics,projectBytes:0,deploymentBytes:0,projectFiles:0},html,settled=false;
// The HTML contains its own size; a short fixed-point pass makes the byte totals exact.
for(let pass=0;pass<8;pass++){
  html=render(assetMap(name=>`./assets/${name}.jpg`),`<script type="module" src="./scene.js?v=${runtimeVersion}"></script>`,metrics);
  writeHostedHtml(path.join(dist,'index.html'),html);
  const scriptHashes=[html,fs.readFileSync(path.join(dist,'about/index.html'),'utf8')].flatMap(page=>[...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].filter(match=>match[1]).map(match=>`'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`)).join(' ');
  fs.writeFileSync(path.join(dist,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js ${scriptHashes} 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' https://cloudflareinsights.com blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self' https://games.teyform.studio\n`);
  fs.appendFileSync(path.join(dist,'_headers'),'\n/sitemap.xml\n  Content-Type: application/xml; charset=utf-8\n  Cache-Control: no-cache\n/sitemap-index.xml\n  Content-Type: application/xml; charset=utf-8\n  Cache-Control: no-cache\n/sitemap.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: no-cache\n/robots.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: no-cache\n');
  const deployment=directoryMetrics(dist),projectBytes=projectMetrics.sourceBytes+deployment.bytes,projectFiles=projectMetrics.sourceFiles+deployment.files;
  if(metrics.projectBytes===projectBytes&&metrics.deploymentBytes===deployment.bytes&&metrics.projectFiles===projectFiles){settled=true;break;}
  metrics={...metrics,projectBytes,deploymentBytes:deployment.bytes,projectFiles};
}
if(!settled)throw new Error('Project size statistics did not converge');
fs.mkdirSync(path.join(root,'../output'),{recursive:true});
fs.writeFileSync(path.join(root,'../output/sharp-qt88-scene.html'),render(inlineAssets,`<script>${bundle}</script>`,metrics));
for(const name of ['index.html','scene.js',...imageNames.map(name=>`assets/${name}.jpg`)]){
  const bytes=fs.statSync(path.join(dist,name)).size;
  if(bytes===0)throw new Error(`Hosted file is empty: ${name}`);
  if(bytes>=4*1024*1024)throw new Error(`Hosted file exceeds the build limit: ${name}`);
}
const savedHtml=fs.readFileSync(path.join(dist,'index.html'),'utf8');
validateHostedHtml(savedHtml);
if(savedHtml!==html)throw new Error('Hosted HTML changed after generation');
console.log(`Hosted scene built: ${(Buffer.byteLength(savedHtml)/1024).toFixed(1)} KB verified HTML, separate code and ${imageNames.length} unchanged images`);
console.log(`Project: ${metrics.projectBytes} bytes, ${metrics.codeLines} code lines (${metrics.sceneLines} scene), ${metrics.requestIterations} requests, ${metrics.savedVersions} versions`);
