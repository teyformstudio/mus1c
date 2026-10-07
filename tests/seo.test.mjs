import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root=new URL('../dist/',import.meta.url),origin='https://mus1c.pages.dev';
test('canonical pages expose static descriptions, real content and share-image metadata',()=>{
  for(const [file,url]of [['index.html',origin+'/'],['about/index.html',origin+'/about/']]){
    const html=fs.readFileSync(new URL(file,root),'utf8');
    assert(html.includes(`<link rel="canonical" href="${url}">`));
    assert(html.includes(`<meta property="og:url" content="${url}">`));
    assert(html.includes('name="description"')&&html.includes('summary_large_image'));
    assert(html.includes('<h1>')&&html.includes('3D music visualizer'));
    assert(html.includes('max-image-preview:large')&&!html.includes('noindex'));
    assert(html.includes(`${origin}/social-preview.jpg`));
    for(const name of ['favicon.ico','apple-touch-icon.png','site.webmanifest'])assert(html.includes(`href="/${name}"`)&&fs.existsSync(new URL(name,root)));
    assert(html.includes('<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">'));
  }
  const home=fs.readFileSync(new URL('index.html',root),'utf8');
  const identity=JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(identity['@type'],'WebSite');assert.equal(identity.name,'mus1c');assert.equal(identity.url,origin+'/');
  const image=fs.readFileSync(new URL('social-preview.jpg',root));assert.equal(image.readUInt16BE(0),0xffd8);
  const about=fs.readFileSync(new URL('about/index.html',root),'utf8');
  const data=JSON.parse(about.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.url,origin+'/');assert.equal(data.isAccessibleForFree,true);assert(!data.aggregateRating);
});

test('bookmark icons have correct dimensions and the manifest resolves to real images',()=>{
  const ico=fs.readFileSync(new URL('favicon.ico',root));assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3);
  for(const [i,size]of [16,32,48].entries()){assert.equal(ico[6+i*16],size);assert.equal(ico[7+i*16],size);assert(ico.readUInt32LE(18+i*16)+ico.readUInt32LE(14+i*16)<=ico.length);}
  const manifest=JSON.parse(fs.readFileSync(new URL('site.webmanifest',root),'utf8'));assert.equal(manifest.lang,'en');assert.equal(manifest.display,'browser');
  for(const [name,size]of [['apple-touch-icon.png',180],['icon-192.png',192],['icon-512.png',512]]){const png=fs.readFileSync(new URL(name,root));assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);}
  for(const icon of manifest.icons)assert(fs.existsSync(new URL(icon.src.slice(1),root)));
});

test('sitemap contains only published canonical pages and robots allows their discovery',()=>{
  const sitemap=fs.readFileSync(new URL('sitemap.xml',root),'utf8');
  const urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1]);
  assert.deepEqual(urls,[origin+'/',origin+'/about/']);
  assert.deepEqual(fs.readFileSync(new URL('sitemap.txt',root),'utf8').trim().split('\n'),urls);
  for(const url of urls)assert(fs.existsSync(new URL(url.endsWith('/about/')?'about/index.html':'index.html',root)));
  const index=fs.readFileSync(new URL('sitemap-index.xml',root),'utf8');assert(index.includes(`<loc>${origin}/sitemap.xml</loc>`));
  const robots=fs.readFileSync(new URL('robots.txt',root),'utf8');assert(robots.includes('Allow: /'));assert(robots.includes(`Sitemap: ${origin}/sitemap-index.xml`));
  assert(!robots.includes('Disallow: /\n'));
  assert(!/^Disallow:\s*\/\S*/m.test(robots),'identity images must remain crawlable');
});
