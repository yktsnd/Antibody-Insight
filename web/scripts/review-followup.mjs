// Run from web/ with a built local Web folder, a fixture directory and an empty evidence folder.
// Fixture inputs are documented in docs/ja/DEVELOPMENT.md. No research files are needed.
import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [dir,files,output]=process.argv.slice(2);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ai-regression-'));
const srv=await preview({configFile:false,build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
const url='http://127.0.0.1:'+srv.httpServer.address().port+'/';
const checks=[],errors=[];
let browser;
try{
browser=await chromium.launchPersistentContext(profile,{channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader'],viewport:{width:1366,height:768}});
const a=await browser.newPage();
a.setDefaultTimeout(15000);
const body=()=>a.locator('body').innerText();
const wait=ms=>a.waitForTimeout(ms);
const shot=async name=>{await a.screenshot({path:path.join(output,name+'.png')})};
const text=name=>a.getByText(name,{exact:true}).filter({visible:true}).first();
const click=async name=>{await text(name).click();await wait(320)};
const go=async path=>{await a.goto(url+path);await wait(850)};
const log=x=>{checks.push(x);console.log(x)};
a.on('pageerror',e=>errors.push(e.message));
const warnings=[];
a.on('dialog',async d=>{warnings.push(d.message());await d.dismiss()});
const load=async name=>{await go('');await a.locator('input[accept*="'+(name.endsWith('.pdb')?'pdb':'json')+'"]').first().setInputFiles(path.join(files,name));await wait(1350)};
const check=async(name,fn)=>{try{await fn();log(name)}catch(e){errors.push([name,e.message.slice(0,300)]);console.log(name,e.message.slice(0,300));await shot('failure-'+name)}};
await check('timedExports',async()=>{
 await go('?workspace=1');
 await a.locator('#projectTitle .storage-dot.saved').waitFor({state:'attached'});
 const csv='candidate,metric,value,unit,kind,conditions,source,event_time,statistic,error_type,error,n\nC098,Signal,4,AU,Measured,Cold,Test,2026-12-20,Mean,SD,1.2,3';
 const conflict=csv.replace('error_type,error','sd,sem').replace('SD,1.2,3','1.2,2,4');
 const bad=await a.evaluateHandle(s=>{const t=new DataTransfer();t.items.add(new File([s],'conflict.csv',{type:'text/csv'}));return t},conflict);
 const warning=a.waitForEvent('dialog',{timeout:8000});
 await a.locator('main').first().dispatchEvent('drop',{dataTransfer:bad});await warning;
 assert(warnings.some(v=>v.includes('SD and SEM differ')));
 const dt=await a.evaluateHandle(s=>{const t=new DataTransfer();t.items.add(new File([s],'test.csv',{type:'text/csv'}));return t},csv);
 await a.locator('main').first().dispatchEvent('drop',{dataTransfer:dt});await wait(1300);await shot('timed');
 for(const [name,file] of [['Save plot SVG','cold.svg'],['Save PNG','cold.png']]){
  const [d]=await Promise.all([a.waitForEvent('download'),a.getByTitle(name,{exact:true}).click()]);
  await d.saveAs(path.join(output,file));
 }
 const svg=fs.readFileSync(path.join(output,'cold.svg'),'utf8');
 for(const v of ['Cold','Test','2026-12-20','SD 1.2','n=3'])assert(svg.includes(v),v);
});
await check('intake',async()=>{
 await click('Menu');await click('New project');await wait(800);
 const add=async fasta=>{
  await click('Import');
  await a.locator('select:has(option[value="__auto__"])').selectOption('__auto__');
  await a.locator('textarea:visible').fill(fasta);
  await a.getByText('Import',{exact:true}).filter({visible:true}).last().click();
  await wait(700);
 };
 const save=async()=>{
  await click('Menu');await click('Save options…');
  const [d]=await Promise.all([a.waitForEvent('download'),click('All sequences · FASTA')]);
  return fs.readFileSync(await d.path(),'utf8');
 };
 await add('>LotA_HC\nEVQLVESA\n>LotA_LC\nDIQMTQSP\n>LotB_HC\nEVQLVESG\n>LotB_LC\nDIQMTQSP');
 const fasta=await save();assert.equal(fasta.match(/^>/gm).length,4);
 await click('Menu');await click('New project');await wait(800);await add(fasta);
 await a.reload();await wait(1250);assert.equal(await save(),fasta);
 await click('Library');await a.getByLabel('Search library parts').fill('His6');await wait(350);
 await shot('filtered');const t=await a.locator('#libraryWorkspace').innerText();
 assert(t.includes('His6')&&!t.includes('IgE Signal Peptide'));
});
await check('consistent',async()=>{
 await a.setViewportSize({width:390,height:844});
 for(const [query,name] of [['?example=compare&plot=tap2','comparison'],['?pdb=1IGT&chain=B','igt'],['?example=synthetic','synthetic']]){
  await go(query);
  await a.getByRole('button',{name:'Plots',exact:true}).click();
  await click('Reference distributions');
  if(name==='igt')await a.getByLabel('Partner chain',{exact:true}).selectOption({index:1});
  await a.locator('.reference-plots .market-plot').waitFor();await wait(500);await shot(name);
  const t=await a.locator('.reference-plots').innerText();
  assert(t.includes('664')&&t.includes('P95'));
  if(name==='comparison'){
    assert(t.includes('P35')&&t.includes('46'));
    const [d]=await Promise.all([a.waitForEvent('download'),a.getByTitle('Save reference PNG').click()]);
    await d.saveAs(path.join(output,'reference.png'));
  }
  if(name==='igt')assert(t.includes('P24')&&t.includes('45'));
 }
});
await a.setViewportSize({width:1366,height:768});
await check('recovery',async()=>{
 const p=JSON.parse(fs.readFileSync(path.join(files,'xy.json'),'utf8').replace(/^\uFEFF/,''));
 const [x,y]=p.candidates;
 p.measurements=[{candidateId:x.id,id:'csv-5-0',metric:'Plate7',unit:'nM',kind:'EXP',value:123}];
 p.defaultMetric='Plate7';
 p.components.push({candidateId:x.id,kind:'AA',sequence:'MA',id:'lib-cmp-a',label:'Library: test'});
 await go('');
 await a.locator('input[accept*="json"]').first().setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await text('Menu').waitFor();await wait(1200);
 assert.equal(await a.getByText('Check against original CSV…').count(),0);
 await click('Menu');await shot('menu');await click('Exclude temporary sequences…');
 assert.equal(await a.locator('dialog.recovery textarea:visible').count(),0);
 await click('Close');await click('Menu');await click('Check against original CSV…');
 assert.equal(await a.locator('dialog.recovery input:visible').count(),0);
 await shot('paste');
 await click('Exclude temporary sequences');
 await a.getByLabel('Original CSV',{exact:true}).fill('id,candidate,assay,metric,value,unit,kind,event_time,error_type,error\n'+[x.id,y.id,'Plate7','KD',123,'nM','EXP','2026-12-01','SD','3'].join(','));
 for(const el of await a.locator('dialog.recovery input').all())await el.check();
 await shot('review');
 await click('Save changes as a copy (2)');await wait(1800);await shot('reviewed');
 const download=async()=>{await click('Menu');await click('Save options…');const [d]=await Promise.all([a.waitForEvent('download'),click('Export project JSON')]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))};
 await a.reload();await wait(1400);
 const copy=await download();assert.equal(copy.measurements[0].candidateId,y.id);assert.equal(copy.measurements[0].sd,3);assert.equal(copy.components.length,p.components.length-1);await click('Menu');assert.equal(await text('Check against original CSV…').count(),0);assert.equal(await text('Exclude temporary sequences…').count(),0);await a.keyboard.press('Escape');
 await a.goBack();await wait(1500);await click('Menu');await text('Check against original CSV…').waitFor();await a.keyboard.press('Escape');
});
await check('clearPartner',async()=>{
 await load('1MLC.pdb');await a.getByLabel('Partner chain',{exact:true}).selectOption({index:1});
 await a.getByLabel('Active sequence',{exact:true}).selectOption({index:4});await wait(400);assert(!(await body()).includes('Plot partner · B'));
 await a.getByLabel('Active sequence',{exact:true}).selectOption({index:2});await wait(450);await shot('cleared');
 assert.equal(await a.getByLabel('Partner chain',{exact:true}).inputValue(),'');
});
}finally{
fs.writeFileSync(path.join(output,'followup.json'),JSON.stringify({checks,errors},null,2));
await browser?.close();await srv.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:5});
}
assert.equal(errors.length,0,JSON.stringify(errors));
