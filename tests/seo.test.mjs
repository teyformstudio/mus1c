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
  }
  const image=fs.readFileSync(new URL('social-preview.jpg',root));assert.equal(image.readUInt16BE(0),0xffd8);
  const about=fs.readFileSync(new URL('about/index.html',root),'utf8');
  const data=JSON.parse(about.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.url,origin+'/');assert.equal(data.isAccessibleForFree,true);assert(!data.aggregateRating);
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
});
