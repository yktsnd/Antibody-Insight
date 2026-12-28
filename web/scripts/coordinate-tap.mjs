import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [dir,output]=process.argv.slice(2);
const live=dir==='live';
const base=dir.includes('public')?'/Antibody-Insight/':'/';
const srv=live?null:await preview({configFile:false,base,build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
const url=live?'https://yktsnd.github.io/Antibody-Insight/':'http://127.0.0.1:'+srv.httpServer.address().port+base;
const errors=[],checks=[];
let browser;
try{
browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
const a=await browser.newPage({colorScheme:'dark',hasTouch:true,viewport:{width:390,height:844}});
a.setDefaultTimeout(15000);
a.on('pageerror',e=>errors.push(e.message));
const plot=a.locator('.reference-plots');
const cells=plot.locator('.tap-five strong');
async function verify(expected,partial=false){
  await plot.getByText(/Coordinate results/).first().waitFor();
  assert.deepEqual(await cells.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.value))),expected);
  assert.equal((await plot.locator('.tap-five span').first().innerText()).includes('incomplete'),partial);
  for(let i=1;i<5;i++){
    await cells.nth(i).click();
    await plot.getByText(/No model-based rank/).waitFor();
    assert.ok(await plot.locator('.market-mark').count());
  }
  assert(await a.evaluate(()=>document.documentElement.scrollWidth<=390));
  checks.push(expected);
}
await a.goto(url+'?pdb=1IGT&chain=B');
await a.getByRole('button',{name:'Plots',exact:true}).click();
const partner=a.getByLabel('Partner chain',{exact:true});
await partner.selectOption({index:1});
await plot.getByText(/Rank P24/).waitFor();
await verify([45,128.9658,.1174,.1111,6.82]);
if(output)await a.screenshot({path:output+'/pair.png'});
await plot.getByText(/Coordinate results/).click();
const [d]=await Promise.all([a.waitForEvent('download'),plot.getByText(/Download scores/).click()]);
const json=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
assert.equal(json.mapping.length,225);
assert.equal(json.pair,'B+A');
if(output)fs.writeFileSync(output+'/coordinate.json',JSON.stringify(json));
await partner.selectOption({index:2});
await plot.getByText(/No VH–VL contact/).first().waitFor();
assert.equal(await cells.nth(1).textContent(),'—');
await partner.selectOption({index:1});
await verify([45,128.9658,.1174,.1111,6.82]);
if(!live){
  await a.setViewportSize({width:1400,height:960});
  const button=name=>a.getByRole('button',{name,exact:true});
  await button('Save options').click();
  const [saved]=await Promise.all([a.waitForEvent('download'),button('Export project JSON').click()]);
  const buffer=fs.readFileSync(await saved.path());
  await a.goto(url);
  await a.locator('input[accept*="json"]').first().setInputFiles({name:'pair.json',mimeType:'application/json',buffer});
  await plot.getByText(/Coordinate results/).first().waitFor();
  assert.deepEqual(await cells.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.value))),[45,128.9658,.1174,.1111,6.82]);
  checks.push('Restored B+A from project JSON');
  await a.setViewportSize({width:390,height:844});
}
await a.goto(url+'?example=compare&plot=tap2');
await verify([46,159.3108,1.1225,.2372,4],true);
assert.equal(await plot.locator('.market-mark').count(),2);
if(process.argv[4]&&!live){
  await a.goto(url);
  await a.locator('input[accept*="pdb"]').first().setInputFiles(process.argv[4]);
  await a.getByRole('button',{name:'Plots',exact:true}).click();
  await verify([55,152.8914,.1029,.0603,6.3]);
}
assert.deepEqual(errors,[]);
} catch(e){console.error((await browser.contexts()[0].pages()[0].locator('body').innerText()).slice(0,900));throw e}
finally{await browser?.close();await srv?.close();console.log({checks,errors})}
