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
for(const [width,height,colorScheme] of [[1280,720,'dark'],[1366,768,'light'],[390,844,'dark'],[360,800,'light']]){
  const mobile=width<800;
  const page=await browser.newPage({viewport:{width,height},colorScheme,hasTouch:mobile});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  const btn=(name,parent=page)=>parent.getByRole('button',{name,exact:true});
  const pane=async name=>{if(mobile)await btn(name,page.locator('.pane-nav')).tap()};
  const shot=async name=>{
    await page.waitForTimeout(450);
    await page.screenshot({path:output+'/'+width+'-'+name+'.png'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  await page.goto(url+'?example=compare&plot=tap2');
  await pane('Antibodies');
  await page.locator('.candidate-mode').waitFor();
  await shot('candidates');
  const selected=page.locator('.candidate-summary-btn[aria-current="true"]');
  assert.ok(await selected.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),'active candidate concealed');
  const mode=page.locator('.candidate-mode');
  await btn('Values',mode).click();
  assert.equal(await btn('Values',mode).getAttribute('aria-pressed'),'true');
  await btn('Candidates',mode).click();
  await pane('Sequences');
  const wrap=btn('Wrap'),before=await wrap.getAttribute('aria-pressed');
  await wrap.click();
  assert.notEqual(await wrap.getAttribute('aria-pressed'),before);
  await wrap.click();
  await shot('sequence');
  const more=page.locator('.sequence-tools-toggle');
  await more.click();
  assert.equal(await more.getAttribute('aria-expanded'),'true');
  await more.click();
  for(const control of [btn('IMGT'),btn('Kabat'),page.getByLabel('Color scheme',{exact:true})]){
    assert.ok(await control.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [r.top+3,r.bottom-3].every(y=>el.contains(document.elementFromPoint(r.x+r.width/2,y)));
    }),String(control)+' clipped');
  }
  await pane('Structures');
  await btn('Reset view').click();
  await shot('structures');
  const fraction=await page.locator('#structureViewport').evaluate(el=>el.clientHeight/el.closest('#structures').clientHeight);
  console.log(width,'3D',fraction);
  if(mobile)assert.ok(fraction>=.60);
  for(const selector of ['#structureAnalysisToggle','#fitSummary']){
    const toggle=page.locator(selector);
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await toggle.click();
  }
  await pane('Plots');
  const source=page.locator('.plot-source');
  await page.locator('.tap-five button').first().waitFor();
  await shot('tap');
  await btn('DNA',source).click();
  await page.locator('.profile-graph .main-svg').first().waitFor();
  await shot('profile');
  await btn('Summary',page.locator('.plot-controls')).click();
  await page.locator('.dna-quick button').nth(1).click();
  await shot('summary');
  assert.equal(await page.locator('.dna-quick button[aria-pressed=true]').count(),1);
  assert.equal(await page.locator('.plot-source button[aria-pressed=true]').innerText(),'DNA');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(()=>document.activeElement.matches(':focus-visible')));
  await btn('Assay',source).click();
  const count=page.locator('.plot-record-count small');
  await count.waitFor();
  assert.ok(await count.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=12));
  await shot('assay');
  if(mobile){
    for(const [toggle,content] of [['More workspace actions','.edit-copy'],['Selection and save details','#activeContext']]){
      await btn(toggle).click();
      await page.locator(content).waitFor();
      await btn(toggle).click();
      assert.ok(!await page.locator(content).isVisible());
    }
  }
  console.log(width,colorScheme,'ok');
  await page.close();
}
assert.deepEqual(errors,[]);
}finally{await browser?.close();await srv?.close()}
