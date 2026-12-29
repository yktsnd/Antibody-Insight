/*
 * UI acceptance for existing builds. Run from web with
 *   node scripts/metric-acceptance.mjs [build-directory ...]
 * Paths are relative to the repository root. Requires playwright-core and Edge.
 * UI-01 / ID-02 / SQ-01 / DA-01 / RF-01
 * compare example: expand reference provenance without changing target, inspect
 * full/local DNA GC denominators, navigate numbered differences, and operate
 * US reference metrics at desktop and 390px. Missing values stay unavailable.
 * The known C098 construct and C099/C098 heavy-chain comparison are the
 * independent reference cases. Mobile actions use touch. No builds or writes.
 */
import {preview} from 'vite';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const dirs=process.argv.slice(2);
if(!dirs.length)dirs.push('build/qa3','build/qa4-public');
const results=[];
let browser;
try {
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
  for(const dir of dirs){
    const outDir=path.resolve(root,dir);
    const html=fs.readFileSync(path.join(outDir,'index.html'),'utf8');
    const base=html.includes('/Antibody-Insight/assets/')?'/Antibody-Insight/':'/';
    const server=await preview({configFile:false,base,build:{outDir},preview:{host:'127.0.0.1',port:0}});
    try{
      const url='http://127.0.0.1:'+server.httpServer.address().port+base+'?example=compare';
      for(const width of [1366,390]){
        const touch=width===390;
        const act=loc=>touch?loc.tap():loc.click();
        const pane=async name=>{if(touch)await act(page.getByRole('button',{name,exact:true}));};
        let page;
        const check=async (name,fn)=>{
          const context=await browser.newContext({viewport:{width,height:touch?844:768},hasTouch:touch});
          try{
            page=await context.newPage();
            page.setDefaultTimeout(12000);
            await page.goto(url,{waitUntil:'domcontentloaded'});
            const detail=await fn();
            results.push({build:dir,width,check:name,pass:true,detail});
          }catch(error){
            results.push({build:dir,width,check:name,pass:false,error:String(error.message).split('\n').slice(0,3).join(' ')});
          }finally{await context.close();}
        };
        await check('REF expands only its own record',async()=>{
          const refs=page.locator('td[data-metric*="IC50"] button.provenance.REF');
          await refs.first().waitFor();
          await act(page.getByRole('button',{name:'All metrics'}));
          assert.equal(await refs.count(),2);
          const count=await page.locator('.candidate-row').first().locator('td[data-metric]:visible').count();
          assert.equal(count,6);
          const ref=refs.first();
          await act(ref);
          assert.equal(await ref.getAttribute('aria-expanded'),'true');
          const context=await page.locator('.metric-context').innerText();
          assert.match(context,/Reference.*1551 ng\/mL/);
          assert.match(context,/Immunity/);
          await act(ref);
          assert.equal(await ref.getAttribute('aria-expanded'),'false');
          assert.equal(await page.locator('.metric-context').count(),0);
          return context;
        });
        await check('DNA GC denominators',async()=>{
          await act(page.getByRole('button',{name:/Toggle chains for C098/}));
          await act(page.getByRole('button',{name:/pTT5 HC construct/}).first());
          await pane('Sequences');
          const full=page.getByRole('button',{name:/Full GC/});
          const local=page.getByRole('button',{name:/Local GC/});
          await act(full); await act(local);
          const f=await full.innerText(), l=await local.innerText();
          assert.match(f,/66\.9%.*527\/788 ACGT/);
          assert.match(await page.locator('#activeContext').innerText(),/G1\b/);
          assert.match(l,/68\.0%.*17\/25 nt/);
          assert.equal((100*527/788).toFixed(1),'66.9');
          assert.equal('GCTTGCGGCCGCGAATTCGCCACCA'.match(/[GC]/g).length,17);
          await pane('Plots');
          await act(page.getByRole('button',{name:'Summary',exact:true}));
          await act(page.getByRole('button',{name:/^Chart ▾/}));
          const metric=page.getByLabel('Y-axis metric',{exact:true}).filter({visible:true});
          await metric.waitFor();
          assert.equal(await metric.inputValue(),'Full GC');
          const scopes=await metric.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
          for(const field of ['DNA length','Full GC','CDS GC','CAI','GC1','GC2','GC3','dsDNA mass'])assert(scopes.includes(field));
          await metric.selectOption('CDS GC');
          assert.equal(await metric.inputValue(),'CDS GC');
          return {full:f,local:l,scopes};
        });
        await check('numbered differences and selection',async()=>{
          await pane('Sequences');
          await act(page.locator('.sequence-changes summary'));
          const cells=page.locator('.diff-cells button');
          const labels=await cells.allTextContents();
          assert.deepEqual(labels,['I27 / F27','M51 / I51','A53 / S53','F58 / Y58','D73 / N73','F79 / Y79','I92 / V92']);
          await act(cells.nth(1));
          await page.waitForFunction(()=>!!document.querySelector('.aln-col.is-selected[data-pos="51"]'));
          return labels;
        });
        await check('US properties grid and touch targets',async()=>{
          await pane('Plots');
          const modes=page.getByRole('button',{name:'Structure',exact:true});
          if(await modes.isVisible() && await modes.getAttribute('aria-pressed')!=='true')await act(modes);
          await page.getByLabel('Preset',{exact:true}).selectOption('us');
          const grid=page.getByRole('group',{name:'US properties',exact:true});
          await grid.waitFor();
          const buttons=grid.getByRole('button');
          const count=await buttons.count();
          assert(count>=5);
          const style=await grid.evaluate(el=>({display:getComputedStyle(el).display,columns:getComputedStyle(el).gridTemplateColumns}));
          assert.equal(style.display,'grid');
          for(let i=0;i<count;i++){
            const button=buttons.nth(i);
            await button.scrollIntoViewIfNeeded();
            const box=await button.boundingBox();
            assert(box && box.x>=0 && box.x+box.width<=width+1 && box.width>=24 && box.height>=24);
            await act(button);
            assert.equal(await button.getAttribute('aria-pressed'),'true');
          }
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          return {count,...style};
        });
      }
    }finally{await server.close();}
  }
}finally{await browser?.close();}
console.log(JSON.stringify(results,null,2));
if(results.some(r=>!r.pass))process.exitCode=1;
