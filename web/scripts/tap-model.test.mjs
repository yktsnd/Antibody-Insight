// Run from web with the optional Python runner and upstream model fixture directory.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [python,dir,out]=process.argv.slice(2);
const standalone=fs.existsSync(python)&&fs.statSync(python).isDirectory();
const base=python.includes('public')?'/Antibody-Insight/':'/';
const preview=standalone?await (await import('vite')).preview({configFile:false,base,build:{outDir:python},preview:{host:'127.0.0.1',port:0}}):null;
const server=standalone?null:spawn(python,['-I','-B',process.env.TAP2_WEB_SCRIPT||'../tools/tap2_web.py','--no-browser'],{stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser;
const errors=[];
try{
  const lines=server&&createInterface({input:server.stdout});
  const [url]=preview?['http://127.0.0.1:'+preview.httpServer.address().port+base]:await Promise.race([once(lines,'line'),once(server,'exit').then(()=>{throw Error('Local server unavailable')})]);
  if(server)assert.equal((await fetch(url+'tap-model',{method:'POST'})).status,403);
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
  const a=await browser.newPage({viewport:{width:1400,height:960},acceptDownloads:true});
  a.setDefaultTimeout(18000);
  a.on('pageerror',e=>errors.push(e.message));
  await a.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(r.request().method()==='POST'){errors.push('unexpected POST');return r.abort()}
    if(u.protocol.startsWith('http')&&u.origin!==new URL(url).origin){errors.push(u.origin);return r.abort()}
    return r.continue();
  });
  for(const [id,expected] of Object.entries({Abagovomab:[46,139.066,0,.2534,8.61],Abrilumab:[45,112.4051,0,.7359,-6],Cinrebafusp:[47,112.5333,.2487,.0687,9.3]})){
    const file=path.join(dir,id+'.pdb');
    await a.goto(url);
    await a.locator('input[accept*="pdb"]').first().setInputFiles(file);
    await a.getByText('Calculate TAP-2 from this model',{exact:true}).click();
    const run=a.getByRole('button',{name:'Calculate TAP-2',exact:true});
    assert(await run.isDisabled());
    await a.getByLabel('ABodyBuilder2 version').fill('Oxford regression fixture ecd57bf');
    await run.click();
    await a.locator('.tap-five span').filter({hasText:'TAP 2.0.1'}).first().waitFor();
    const cells=a.locator('.tap-five button strong');
    assert.deepEqual(await cells.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.value))),expected);
    assert.ok((await cells.allTextContents()).every(t=>t.trim()!==''&&Number.isFinite(Number(t))));
    await a.locator('.tap-five button').nth(1).click();
    await a.locator('.reference-interpretation').filter({hasText:'Rank'}).waitFor();
    if(out)await a.screenshot({path:path.join(out,id+'.png')});
    const button=a.getByRole('button',{name:'Download TAP results'});
    if(!await button.isVisible())await a.getByText(/H \+ L · Model results/).click();
    const [d]=await Promise.all([a.waitForEvent('download'),button.click()]);
    const data=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
    assert.equal(data.pdb_sha256,createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
    assert.deepEqual(data.metrics.map(m=>m.value),expected);
    await a.getByText('Clear model results').click();
    assert.equal(await cells.nth(1).textContent(),'—');
    console.log(id,'five values, chart, download and reset passed');
  }
  await a.goto(url);
  const original=fs.readFileSync(path.join(dir,'Abagovomab.pdb'),'utf8');
  const changed=original.replace(/^(.{21}H)   1 /gm,'$1   1A');
  assert.notEqual(changed,original);
  await a.locator('input[accept*="pdb"]').first().setInputFiles({name:'wrong-numbering.pdb',mimeType:'chemical/x-pdb',buffer:Buffer.from(changed)});
  await a.getByText('Calculate TAP-2 from this model',{exact:true}).click();
  await a.getByLabel('ABodyBuilder2 version').fill('Altered fixture');
  await a.getByRole('button',{name:'Calculate TAP-2',exact:true}).click();
  await a.getByText(/does not match the full IMGT numbering/).waitFor();
  assert.equal(await a.locator('.tap-five button strong').nth(1).textContent(),'—');
  console.log('Mismatched numbering rejected');
  assert.deepEqual(errors,[]);
}catch(e){
  const a=browser?.contexts()[0]?.pages()[0];
  if(a){console.log((await a.locator('#plots').innerText().catch(()=>'' )).slice(0,750));if(out)await a.screenshot({path:path.join(out,'failure.png')})}
  throw e;
}finally{
  await browser?.close();
  server?.kill();await preview?.close();
}
