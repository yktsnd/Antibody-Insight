import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [dir,output]=process.argv.slice(2);
const live=dir==='live';
const base=dir.includes('public')?'/Antibody-Insight/':'/';
const srv=live?null:await preview({configFile:false,base,build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
const url=live?'https://yktsnd.github.io/Antibody-Insight/':'http://127.0.0.1:'+srv.httpServer.address().port+base;
const errors=[];
let browser;
try{
browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
fs.mkdirSync(output,{recursive:true});
for(const [width,height] of [[390,844],[1366,768]]){
 const page=await browser.newPage({viewport:{width,height},colorScheme:width===390?'dark':'light'});
 page.setDefaultTimeout(14000);
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 const pane=async name=>{if(width===390)await page.locator('.pane-nav').getByText(name,{exact:true}).click()};
 await page.goto(url+'?example=compare&plot=tap2');
 await pane('Antibodies');
 await page.locator('.component-btn').filter({hasText:'pTT5 HC construct'}).last().click();
 const toggle=page.locator('.compare-trigger').first();
 const state=()=>toggle.getAttribute('aria-pressed');
 if(await state()==='true')await toggle.click();
 assert.equal(await state(),'false');
 await page.screenshot({path:output+'/'+width+'-compare.png'});
 await toggle.click();
 assert.equal(await state(),'true');
 assert.ok(await toggle.isVisible());
 await pane('Sequences');
 const base=async n=>page.locator('[data-sequence-cell="'+n+'"]').first().click();
 await base(403);
 await pane('Structures');
 const readout=page.locator('#structureContext');
 await readout.filter({hasText:/Seq .113/}).waitFor();
 await page.locator('#structureViewport canvas').first().waitFor();
 await page.waitForTimeout(900);
 console.log(width,await readout.innerText(),await page.locator('.scene-key').innerText());
 await page.screenshot({path:output+'/'+width+'-403.png'});
 assert.match(await page.locator('#activeContext').textContent(),/A403/);
 assert.match(await page.locator('.scene-key').innerText(),/7N3H/);
 await pane('Sequences');
 await base(1);
 await pane('Structures');
 await readout.filter({hasText:/nt 1 · No mapped residue/}).waitFor();
 assert.equal(await page.locator('.structure-empty').count(),0);
 await pane('Sequences');
 await base(403);
 await pane('Structures');
 await readout.filter({hasText:/nt 403 · PDB H:108 · Seq M113/}).waitFor();
 await pane('Antibodies');
 await toggle.click();
 assert.equal(await state(),'false');
 await pane('Structures');
 await readout.filter({hasText:/nt 403 · PDB H:108 · Seq M113/}).waitFor();
 assert.doesNotMatch(await page.locator('.scene-key').innerText(),/7N3G/);
 await pane('Sequences');
 await base(404);
 await pane('Structures');
 await readout.filter({hasText:/nt 404 · PDB H:108 · Seq M113/}).waitFor();
 // Pick a different heavy-chain residue in the actual renderer, then check the DNA cursor.
 const canvas=page.locator('#structureViewport canvas').first();
 const box=await canvas.boundingBox();
 await page.waitForTimeout(500);
 let picked;
 for(const x of [.5,.45,.55,.4,.6,.35,.65]){
   for(const y of [.5,.4,.6,.35,.65]){
     await page.mouse.click(box.x+x*box.width,box.y+y*box.height);
     await page.waitForTimeout(130);
     const result=(await readout.innerText()).match(/nt (\d+) · PDB H:.*?Seq [A-Z](\d+)/);
     if(result&&Number(result[1])!==404){picked=result;break}
   }
   if(picked)break;
 }
 assert.ok(picked,'heavy chain pick');
 assert.equal(Number(picked[1]),145+3*(Number(picked[2])-27));
 console.log(width,'3D to DNA',picked[0]);
 await page.close();
}
assert.deepEqual(errors,[]);
}finally{await browser?.close();await srv?.close()}
