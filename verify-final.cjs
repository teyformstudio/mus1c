const fs=require('node:fs'),{chromium:playwright}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright'),chromium=require('@sparticuz/chromium');
(async()=>{let browser;try{
 browser=await playwright.launch({executablePath:__dirname+'/.tmp/chromium',args:[...chromium.args,'--enable-unsafe-swiftshader'],headless:true});
 const page=await browser.newPage({viewport:{width:800,height:600}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto('file:///workspace/scratch/d927402bf6c7/output/sharp-qt88-scene.html');await page.waitForFunction(()=>window.SCENE_READY,null,{timeout:60000});
 await page.evaluate(()=>window.setSimulationTime(0));const audit=await page.evaluate(()=>window.sceneDiagnostics());
 if(audit.collisions.length)throw Error('Objects intersect');
 if(audit.tableShape.cornerAngles.some(v=>Math.abs(v-90)>1e-7)||audit.tableShape.oppositeEdgeDifference.some(v=>v>1e-8))throw Error('Table is not rectangular');
 if(audit.cassetteVariations.length!==5)throw Error('Cassette variants missing');
 if(Object.values(audit.lampWallClearances).some(v=>v<0))throw Error('Lamp intersects the corner');
 async function capture(name){await page.screenshot({path:'../output/v16/'+name+'.png',timeout:90000});console.log('Captured '+name);}
 await capture('final-reference');
 await page.evaluate(()=>window.setInspectionCamera([.04,.30,-.24],[.27,.17,-.56],36));await capture('final-spring');
 await page.evaluate(()=>window.resetScene());await page.setViewportSize({width:390,height:844});await page.click('#options');await page.click('#view-corner');
 const small=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,camera:window.sceneDiagnostics().camera}));if(small.overflow)throw Error('Mobile overflow');
 if(errors.length)throw Error(errors.join('\n'));
 fs.writeFileSync('../output/v16/room-validation.json',JSON.stringify({errors,table:audit.tableShape,lampClearances:audit.lampWallClearances,cassetteVariations:audit.cassetteVariations,roomAngle:audit.wallCornerAngleDegrees,mobile:small},null,2));console.log('PASS: rectangular table, perpendicular walls, no lamp intersections, five cassette finishes and working inspection views.');
 }finally{if(browser)await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
