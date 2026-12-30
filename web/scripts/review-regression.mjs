// Run from web/ with a built local Web folder, a fixture directory and an empty evidence folder.
// Fixture inputs are documented in web/scripts/replay-fixtures.md. No research files are needed.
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
a.setDefaultTimeout(8500);
const body=()=>a.locator('body').innerText();
const wait=ms=>a.waitForTimeout(ms);
const shot=async name=>{await a.screenshot({path:path.join(output,name+'.png')})};
const text=name=>a.getByText(name,{exact:true}).filter({visible:true}).first();
const click=async name=>{await text(name).click();await wait(320)};
const go=async path=>{await a.goto(url+path);await wait(850)};
const log=x=>{checks.push(x);console.log(x)};
a.on('pageerror',e=>errors.push(e.message));
let messages=[];
a.on('dialog',async d=>{messages.push(d.message());await d.dismiss()});
const load=async name=>{await go('');await a.locator('input[accept*="'+(name.endsWith('.pdb')?'pdb':'json')+'"]').first().setInputFiles(path.join(files,name));await wait(1350)};
const check=async(name,fn)=>{try{await fn();log(name)}catch(e){errors.push([name,e.message.slice(0,300)]);console.log(name,e.message.slice(0,300));await shot('failure-'+name)}};
await check('seven',async()=>{
 await load('7N3H.pdb');await a.getByRole('button',{name:/7N3H.pdb H I26/}).first().click();await wait(500);await shot('seven');
 const t=await body();assert(t.includes('IMGT 28')&&t.includes('H:27')&&t.includes('H+L · 46')&&t.includes('P35'),t.slice(-600));
});
await check('metrics',async()=>{
 await load('1DQJ.pdb');await a.getByLabel('Active sequence',{exact:true}).selectOption({index:1});await a.getByLabel('Preset',{exact:true}).selectOption('us');
 const select=a.getByLabel('Reference metric',{exact:true});
 const result=[];
 for(let i=0;i<15;i++){
  await select.selectOption({index:i});await wait(140);
  const value=await a.locator('.market-mark').first().innerText();result.push(value);
  if(i===6)await shot('extinction');
 }
 console.log(result);assert.equal(result.filter(v=>v.includes('—')).length,0);
 assert(result[14].includes('B+A')&&result[6].includes('36900')&&result[11].includes('17085'));
});
await check('partner',async()=>{
 await load('1MLC.pdb');
 const select=a.getByLabel('Partner chain',{exact:true});
 await select.selectOption({index:2});await wait(450);await shot('partner');
 const t=await body();assert(t.includes('A+D · 43')&&t.includes('Plot partner · D'));
});
await check('library',async()=>{
 await load('xy.json');await text('Library').waitFor();
 const exportData=async()=>{await click('Menu');const [d]=await Promise.all([a.waitForEvent('download'),click('Export FASTA')]);await a.keyboard.press('Escape');return fs.readFileSync(await d.path(),'utf8')};
 const before=await exportData();assert.equal(before.match(/^>/gm).length,5);
 for(let i=0;i<10;i++){
 await click('Library');assert.equal(await a.locator('#libraryWorkspace').count(),1);
 if(i===0){
 await a.getByLabel('Compare with',{exact:true}).selectOption({index:1});await click('Compare');await shot('compare');
 assert((await body()).includes('Preview only')&&(await body()).includes('---'));await a.keyboard.press('Escape');
 }
 await click('Project');assert.equal(await a.locator('#libraryWorkspace').count(),0);
 }
 await a.reload();await wait(1000);assert.equal(await exportData(),before);await shot('return');
});
await check('csv',async()=>{
 await go('?workspace=1');
 await click('Import');await a.getByRole('group',{name:'Import format'}).getByRole('button',{name:'CSV / XLSX',exact:true}).click();
 const fill=async value=>{await a.locator('textarea:visible').first().fill(value);await a.getByRole('button',{name:'Import',exact:true}).last().click();await wait(250)};
 await fill(fs.readFileSync(path.join(files,'collision.csv'),'utf8'));assert(messages.at(-1)?.includes('Conflicting'));
 await click('FASTA');await a.locator('textarea:visible').first().fill(fs.readFileSync(path.join(files,'mixed.fasta'),'utf8'));await shot('invalid');
 assert((await body()).includes('Beta protein · invalid'));assert(await a.getByRole('button',{name:'Import',exact:true}).last().isDisabled());
 await a.keyboard.press('Escape');
 await load('xy.json');await click('Import');await a.getByRole('group',{name:'Import format'}).getByRole('button',{name:'CSV / XLSX',exact:true}).click();
 const csv=fs.readFileSync(path.join(files,'partial.csv'),'utf8').trim();
 await fill(csv);assert(messages.at(-1)?.includes('Excluded CSV'));
 await fill(csv.split(/\r?\n/).slice(0,3).join('\n'));await wait(600);await shot('measured');assert((await body()).includes('2 readings'));
 await click('Import');await a.getByRole('group',{name:'Import format'}).getByRole('button',{name:'CSV / XLSX',exact:true}).click();await fill(csv);assert(messages.at(-1)?.includes('duplicate'));await a.keyboard.press('Escape');
 await click('Menu');await click('Observation card…');await wait(900);await shot('card');
});
await check('controls',async()=>{
 await go('?pdb=1N8Z&chain=Z');await click('B');await wait(900);assert((await body()).includes('1N8Z · B'));
 await go('?market=properties');await a.getByLabel('US reference antibody').selectOption('trastuzumab');await click('TAP-2 cohort →');
 await wait(650);assert.equal((await a.getByLabel('TAP-2 antibody').inputValue()).toLowerCase(),'trastuzumab');
 await go('?example=compare&plot=tap2');await a.getByLabel('Preset',{exact:true}).selectOption('us');await shot('usref');
 assert.equal(await a.locator('.reference-plots .market-mark').count(),2);
});
await check('library-digest',async()=>{
 await go('?workspace=1');await click('Library');await click('+ New part');
 await a.getByPlaceholder('Part name').fill('Review fixture');
 await a.locator('textarea:visible').first().fill('MPEPTIDE');
 await click('Save');await a.getByText('c5666c6b9aaf',{exact:true}).first().waitFor();await shot('digest');
 await click('Project');await click('Design');assert.equal(await a.locator('#libraryWorkspace').count(),0);
});
await check('fasta-protein',async()=>{
 await go('?workspace=1');await click('Import');await click('FASTA');
 await a.locator('textarea:visible').first().fill('>Alpha protein\nACGTACGTACGT\n>Gamma protein\nMQELVK');
 await a.getByRole('button',{name:'Import',exact:true}).last().click();await wait(500);
 await shot('protein');assert((await body()).includes('Alpha protein (12)'));
 await click('Menu');const [d]=await Promise.all([a.waitForEvent('download'),click('Export FASTA')]);
 assert.match(fs.readFileSync(await d.path(),'utf8'),/>Alpha protein[^\n]*\[AA\]/);
});
await check('mobile',async()=>{
 await a.setViewportSize({width:390,height:844});await go('?market=1');await a.getByRole('searchbox',{name:'Search products'}).fill('trastuzumab');await click('1N8Z');await a.goBack();await wait(900);await shot('back');assert((await body()).includes('11 of 254'));
 await go('?example=compare&plot=tap2');await a.getByRole('button',{name:'Sequences',exact:true}).click();await wait(600);await shot('mobile');assert((await body()).includes('IMGT 28'));
 const regions=await a.getByRole('group',{name:'Antibody regions'}).boundingBox();
 assert(regions&&regions.width>250&&regions.x+regions.width<=390);
});
}finally{
fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({checks,errors},null,2));
await browser?.close();await srv.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:5});
}
assert.equal(errors.length,0,JSON.stringify(errors));
