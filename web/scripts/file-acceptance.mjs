import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const [dir,output]=process.argv.slice(2);
const base=dir.includes('public')?'/Antibody-Insight/':'/';
const srv=await preview({configFile:false,base,build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
const url='http://127.0.0.1:'+srv.httpServer.address().port+base;
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[],checks=[];
try{
  const a=await browser.newPage({viewport:{width:1380,height:920}});
  a.setDefaultTimeout(12000);
  a.on('pageerror',e=>errors.push(e.message));
  a.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
  a.on('request',r=>{if(r.method()==='POST')errors.push('Unexpected upload')});
  if(fs.existsSync(path.join(output,'external.cif'))){
    await a.goto(url);
    await a.locator('input[accept*="mmcif"]').first().setInputFiles(path.join(output,'external.cif'));
    await a.locator('#activeContext').filter({hasText:'external.cif'}).waitFor();
    await a.getByRole('button',{name:'Save options',exact:true}).click();
    const result=a.waitForEvent('download');
    await a.getByRole('button',{name:'Export project JSON',exact:true}).click();
    const data=JSON.parse(fs.readFileSync(await (await result).path(),'utf8'));
    assert.deepEqual(data.components.map(c=>c.sequence.length),[214,218,214,218,129,129]);
    assert(data.structures.every(s=>s.origin==='Unknown'&&!s.pdbUrl));
    checks.push('external 1MLC mmCIF');
  }
  await a.goto(url+'?example=compare');
  const click=name=>a.getByRole('button',{name,exact:true}).click();
  await click('Edit copy');
  await a.waitForURL(/workspace=1&copy=/);
  const saved=()=>a.locator('#projectTitle .storage-dot.saved').waitFor({state:'attached'});
  await saved();
  async function load(name,expectError=false){
    await a.getByTitle('Import FASTA or PDB',{exact:true}).click();
    const input=a.locator('input[accept*="xlsx"]');
    await input.setInputFiles(path.join(output,name));
    if(expectError){
      await a.getByRole('alert').first().waitFor();
      assert.equal(await a.locator('textarea').last().inputValue(),'');
      await a.keyboard.press('Escape');
      await input.waitFor({state:'detached'});
      checks.push('rejected '+name);
      return;
    }
    await a.locator('button.btn-primary').filter({hasText:/^Import$/}).last().click();
    await input.waitFor({state:'detached'});await saved();
    checks.push(name);
  }
  for(const name of ['formula.xlsx','multi.xlsx','bad.dna'])await load(name,true);
  for(const name of ['sequence.xlsx','measurement.xlsx','fixture.dna'])await load(name);
  await a.reload();await saved();
  await click('Menu');
  const download=a.waitForEvent('download');
  await a.getByRole('menuitem',{name:'Export JSON',exact:true}).click();
  const p=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
  const id=p.candidates.find(c=>c.label==='Sheet check')?.id;
  assert.ok(id);
  assert(p.components.some(c=>c.candidateId===id&&c.label==='Source record'&&c.sequence==='ACGT'));
  assert(p.measurements.some(r=>r.candidateId===id&&r.metric==='Example value'&&r.value===0&&r.unit==='au'));
  const dna=p.components.find(c=>c.sequence==='ACGTRYSWKMBDHVN');
  assert(dna?.circular&&dna.features.some(f=>f.label==='Example'&&f.strand===-1));
  assert.deepEqual(errors,[]);
  console.log('Reopened all records',checks);
}finally{await browser.close();await srv.close()}
