// From web/: node scripts/example-parity.mjs <public-build|live> <output-dir> [1MLC-fixture-dir] [local-build]
import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';

import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [dir,output]=process.argv.slice(2);
const live=dir==='live';
const srv=live?null:await preview({configFile:false,base:'/Antibody-Insight/',build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
const url=live?'https://yktsnd.github.io/Antibody-Insight/':'http://127.0.0.1:'+srv.httpServer.address().port+'/Antibody-Insight/';
const errors=[],checks=[];
let browser;
try{
browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
const a=await browser.newPage({colorScheme:'dark',hasTouch:true,viewport:{width:390,height:844}});
a.setDefaultTimeout(15000);
a.on('pageerror',e=>errors.push(e.message));
const mobile={width:390,height:844},desktop={width:1366,height:768};
const cases=['1IGT','1IGY','1HZH','1HIL','1DBJ','1N8Z','5JXE','5B8C','3WD5','6BGT'];
const btn=name=>a.getByRole('button',{name,exact:true});
const pane=async name=>{if(a.viewportSize().width<600)await btn(name).click();await a.waitForTimeout(140)};
const shot=async name=>a.screenshot({path:output+'/'+(live?'live-':'')+name+'.png'});
const go=async q=>{await a.goto(url+'?'+q);await a.locator('#projectTitle').waitFor()};
const actions=async()=>{if(await a.locator('.mobile-actions[aria-expanded=false]').isVisible())await a.locator('.mobile-actions').click()};
async function review(name,full=true){
 console.log('opening',name);
 await pane('Antibodies');
 await a.locator('#candidateFilter').waitFor();
 const header=a.locator('.wv-header');await actions();
 for(const action of ['Examples','Save','Reset','+ Compare'])assert((await header.innerText()).includes(action),action);
 for(const b of ['Values','Columns'])await a.locator('#antibodies').getByRole('button',{name:b,exact:true}).waitFor();
 const mobile=a.viewportSize().width<600;
 const overflow=await a.locator('.candidate-table').evaluate(t=>t.scrollWidth-t.parentElement.clientWidth);
 if(mobile)assert(overflow<=2,name+' table overflow '+overflow);
 const labels=await a.locator('#antibodies .candidate-summary-btn').allTextContents();
 assert(labels.length);

 if(full)await shot(name+'-table');
 await a.locator('#antibodies').getByText('Columns',{exact:true}).click();
 await a.locator('[role=dialog] input[type=checkbox]').first().waitFor();
 await a.keyboard.press('Escape');
 await a.locator('#antibodies').getByText('Values',{exact:true}).click();
 await a.locator('.comparison-values').waitFor();
 if(full)await shot(name+'-values');
 await a.locator('#antibodies').getByText('Candidates',{exact:true}).click();
 if(name==='pair'||name==='compare'||name==='added'){
   await pane('Plots');await btn('Protein').click();
   await a.locator('#plotContainer .main-svg').first().waitFor();await shot(name+'-calculated');
   await btn('Structure').click();
 }
 for(const [label,id,control] of [['Sequences','sequences','Wrap'],['Plots','plots','Structure'],['Structures','structures','Values']]){
   await pane(label);
   const section=label==='Plots'?a.locator('.plot-mode-container'):a.locator('#'+id);
   await section.getByRole('button',{name:control,exact:true}).waitFor();
   if(label==='Plots')await section.locator('.reference-plots .market-plot').waitFor();
   if(label==='Structures' && ['addedFit','pair','single','compare'].includes(name)){
     assert.equal(await btn('All chains').getAttribute('aria-pressed'),'true');
   }
   if(full)await shot(name+'-'+id);
   assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+label);
 }
 checks.push({name,labels,mobile});console.log('ok',name);
}
for(const [name,query] of [['compare','example=compare&plot=tap2'],['normal','example=compare'],['pair','pdb=1IGT&chain=B&vs=1IGY&other=B'],['single','pdb=1IGT&chain=B'],['synthetic','example=synthetic']]){
 await go(query);await review(name);
}
await a.goto(url);
await a.locator('#archive-id').fill('1IGT');await a.locator('.archive-open button').click();await review('archive',false);
await go('pdb=1IGT&chain=B');
const add=async()=>{await actions();await btn('+ Compare').click();await a.locator('.structure-results button').filter({hasText:'1IGY'}).click()};
await add();await btn('Add all chains').click();await a.locator('.candidate-row').nth(1).waitFor();
await review('added');
await pane('Antibodies');await a.getByRole('button',{name:/Show 1IGY/}).click();
await pane('Structures');await a.locator('#fitSummary').filter({hasText:'pairs'}).waitFor();
await pane('Antibodies');await a.getByRole('button',{name:/Hide 1IGY/}).click();
if(!await a.getByRole('button',{name:/Solo 1IGY/}).isVisible())await a.getByRole('button',{name:/Toggle chains for 1IGY/}).click();
await a.getByRole('button',{name:/Solo 1IGY/}).click();
if(await a.locator('.mobile-context[aria-expanded=false]').isVisible())await a.locator('.mobile-context').click();await a.locator('#activeContext').filter({hasText:'1IGY'}).waitFor();
await btn('Reset').click();if(await a.locator('.mobile-context[aria-expanded=false]').isVisible())await a.locator('.mobile-context').click();await a.locator('#activeContext').filter({hasText:'1IGT'}).waitFor();
checks.push('Show, hide, solo and reset');
await go('pdb=1IGT&chain=B');await add();
await a.locator('.fit-chains button').filter({hasText:'B · Heavy'}).click();await btn('Overlay B ↔ B').click();
await a.waitForURL(/vs=1IGY/);await review('addedFit',false);
await go('pdb=1IGT&chain=B&vs=1IGY&other=B');
await pane('Antibodies');
const field=a.getByLabel('Filter candidates');
await field.fill('1IGY');assert.equal(await a.locator('.candidate-row').count(),1);await field.fill('');
const select=a.getByRole('combobox',{name:/Chain for 1IGT/});
await select.selectOption('atlas-1IGT-D');if(await a.locator('.mobile-context[aria-expanded=false]').isVisible())await a.locator('.mobile-context').click();await a.locator('#activeContext').filter({hasText:'1IGT · D'}).waitFor();
await a.locator('#antibodies').getByText('Values',{exact:true}).click();
await a.getByRole('button',{name:'Plot Chain length',exact:true}).click();
await a.locator('#plotContainer .main-svg').first().waitFor();
await actions();await btn('Save options').click();
const [d]=await Promise.all([a.waitForEvent('download'),btn('Export project JSON').click()]);
const saved=JSON.parse(fs.readFileSync(await d.path(),'utf8'));assert.equal(saved.measurements.length,0);assert.equal(saved.defaultComponentId,'atlas-1IGT-D');
checks.push('Filter, switch chain, plot calculated length and export without writing calculated values');
await go('pdb=1HIL&chain=B&vs=1DBJ&other=H&also=1N8Z:B');await review('three');
for(const id of cases){
 await a.goto(url);
 const link=a.locator('a.atlas-row[href="?pdb='+id+'"]');
 if(!await link.isVisible())await link.locator('xpath=ancestor::section').locator('button').first().click();
 await link.click();await a.locator('#projectTitle').waitFor();await review(id,false);
}
await a.goto(url+'?pdb=1IGT&chain=B&focus=1');
await a.getByRole('link',{name:/Back to 4 panes/}).click();await review('focusReturn',false);
if(process.argv[4]){
 await a.goto(url);await a.locator('input[accept*="pdb"]').first().setInputFiles(path.join(process.argv[4],'1MLC.pdb'));await review('file');
}
await a.setViewportSize(desktop);
if(!live)for(const id of cases){
 await go('pdb='+id);await review('wide-'+id,false);
}

for(const [name,q] of [['desktop','example=compare&plot=tap2'],['desktopPair','pdb=1IGT&chain=B&vs=1IGY&other=B']]){
 await go(q);await review(name);
}
await go('example=compare');
await a.getByRole('button',{name:/Toggle chains for C098/}).click();
await a.locator('#antibodies .component-btn').filter({hasText:'Light chain'}).first().click();
if(await a.locator('.mobile-context[aria-expanded=false]').isVisible())await a.locator('.mobile-context').click();await a.locator('#activeContext').filter({hasText:'Light chain'}).waitFor();
await actions();await btn('Save options').click();
const [projectFile]=await Promise.all([a.waitForEvent('download'),btn('Export project JSON').click()]);
const copy=JSON.parse(fs.readFileSync(await projectFile.path(),'utf8'));
assert.equal(copy.defaultComponentId,'c098-l');
assert.equal(copy.defaultCompareComponentId,'c099-l');
assert(copy.measurements.some(r=>r.value===1551));
checks.push('Light chain selection and original values in registered JSON');
if(!live && process.argv[5]){
 const local=await preview({configFile:false,build:{outDir:process.argv[5]},preview:{host:'127.0.0.1',port:0}});
 try {
  await a.goto('http://127.0.0.1:'+local.httpServer.address().port+'/');
  await a.locator('input[accept*="json"]').first().setInputFiles({name:'reopened.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  if(await a.locator('.mobile-context[aria-expanded=false]').isVisible())await a.locator('.mobile-context').click();await a.locator('#activeContext').filter({hasText:/C098.*Light chain.*C099.*Light chain/s}).waitFor();
  checks.push('Reopen both light chains in Local Web');
 } finally {await local.close()}
}
assert.deepEqual(errors,[]);
} catch(e){await browser?.contexts()[0]?.pages()[0]?.screenshot({path:output+'/failed-parity.png'});throw e}
finally{await browser?.close();await srv?.close();fs.writeFileSync(output+'/'+(live?'live-parity':'parity')+'.json',JSON.stringify({checks,errors},null,2));}
