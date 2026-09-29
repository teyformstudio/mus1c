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
 if(process.argv.includes('--export')){
  const full=await page.evaluate(()=>window.exportScene(false));fs.writeFileSync('/workspace/scratch/d927402bf6c7/output/sharp-qt88-scene.glb',Buffer.from(full,'base64'));
  const hero=await page.evaluate(()=>window.exportScene(true));fs.writeFileSync('/workspace/scratch/d927402bf6c7/output/sharp-qt88-recorder.glb',Buffer.from(hero,'base64'));
  console.log('Exported scene and recorder GLB');
 }
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);
 await page.screenshot({path:'/workspace/scratch/d927402bf6c7/output/mobile-preview.png'});
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
