const fs=require('node:fs');
const {chromium:playwright}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const chromium=require('@sparticuz/chromium');
(async()=>{
 const executablePath='/workspace/scratch/d927402bf6c7/scene/.tmp/chromium';
 const browser=await playwright.launch({executablePath,args:[...chromium.args,'--enable-unsafe-swiftshader'],headless:true});
 const page=await browser.newPage({viewport:{width:1448,height:1086}});
 const errors=[];page.on('pageerror',e=>{errors.push(String(e));console.log('Page error:',String(e))});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('Console error:',m.text())}});
 await page.goto('file:///workspace/scratch/d927402bf6c7/output/sharp-qt88-scene.html');
 await page.waitForTimeout(1500);console.log('Boot state:',await page.evaluate(()=>({ready:window.SCENE_READY,status:document.querySelector('#loading').textContent})));
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/boot-preview.png'});
 await page.waitForFunction(()=>window.SCENE_READY===true,null,{timeout:15000});
 await page.waitForTimeout(700);
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/first-preview.png'});
 console.log(JSON.stringify({errors,diagnostics:await page.evaluate(()=>window.sceneDiagnostics())}));
 await page.evaluate(()=>window.inspectAngle(.7));await page.waitForTimeout(350);
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/orbit-preview.png'});
 await page.evaluate(()=>window.resetScene());await page.waitForTimeout(350);
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/reset-preview.png'});
 await page.click('#focus');await page.waitForTimeout(800);await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/focus-preview.png'});
 await page.click('#compare');if(!await page.locator('#comparison').isVisible())throw Error('Photo comparison did not open');
 await page.click('#compare');await page.click('#options');await page.uncheck('#photo-texture');await page.waitForTimeout(250);
 await page.check('#photo-texture');await page.check('#wireframe');await page.waitForTimeout(250);await page.uncheck('#wireframe');await page.click('#close-settings');
 await page.click('#reset');await page.waitForTimeout(800);
 const position=await page.evaluate(()=>window.sceneDiagnostics().camera);if(position.some((v,i)=>Math.abs(v-[.8549934761211887,.21402702432642934,1.913828134952398][i])>1e-5))throw Error('Camera reset did not restore the original pose');
 if(process.argv.includes('--export')){
  const full=await page.evaluate(()=>window.exportScene(false));fs.writeFileSync('/workspace/scratch/d927402bf6c7/output/sharp-qt88-scene.glb',Buffer.from(full,'base64'));
  const hero=await page.evaluate(()=>window.exportScene(true));fs.writeFileSync('/workspace/scratch/d927402bf6c7/output/sharp-qt88-recorder.glb',Buffer.from(hero,'base64'));
  console.log('Exported scene and recorder GLB');
 }
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/mobile-preview.png'});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(overflow)throw Error('Mobile horizontal overflow');
 if(errors.length)throw Error(errors.join('\n'));console.log('Camera controls, focus, comparison, materials, wireframe, reset and mobile layout passed.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
