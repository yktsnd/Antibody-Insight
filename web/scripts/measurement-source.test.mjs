import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {preview} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const outDir=process.argv[2] || '../build/tap-web';
const candidates=['Twin','Twin','Pending','Summary'].map((label,i)=>({id:'c'+i,label}));
const measurements=[0,13,7,8].map((value,i)=>({
  id:'m'+i,candidateId:['c0','c1','c3','c0'][i],metric:'Signal',value,unit:'AU',kind:'EXP',
  sample:'Lot '+i,conditions:i===1?'B':'A',source:'File, "1"',sourceRow:i+2,
  ...(i===2?{statistic:'Mean',n:2,sd:0}:{replicateSet:'Pair 1'})
}));
const project={id:'audit',title:'Audit',subtitle:'Synthetic',note:'Synthetic',
  candidates,components:candidates.map(c=>({id:c.id+'-seq',candidateId:c.id,label:'Sequence',kind:'AA',sequence:''})),
  measurements,structures:[],defaultComponentId:'c0-seq',defaultPosition:1,defaultMetric:'Signal'};
const server=await preview({configFile:false,base:outDir.includes('public')?'/Antibody-Insight/':'/',build:{outDir},preview:{host:'127.0.0.1',port:0}});
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'measure-review-'));
let browser;
try {
  browser=await chromium.launch({channel:'msedge',headless:true,env:{...process.env,TEMP:temp,TMP:temp}});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(24000);
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('input[accept*="json"]').last().setInputFiles({
    name:'audit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
  });
  const table=page.locator('.measurement-source-rows').filter({hasText:'Signal'});
  await table.locator('summary').click();
  const before=await table.innerText();
  if(process.env.TRACE_IMAGE) await table.screenshot({path:process.env.TRACE_IMAGE});
  if(process.argv[3]==='baseline') console.log('CSV buttons',await table.getByText('CSV').count());
  else {
    const save=async()=>{
      const [download]=await Promise.all([page.waitForEvent('download'),table.getByText('CSV',{exact:true}).click()]);
      return (await fs.readFile(await download.path(),'utf8')).trim().split('\r\n');
    };
    const first=await save();
    assert.match(before,/3 included · 1 excluded · 1 missing/);
    assert.match(before,/Twin\s+c0/);
    assert.match(before,/Twin\s+c1/);
    assert.match(first[1],/^"c0","Twin","Signal","Included","Calculated mean","m0","2","0","AU","EXP","Lot 0","A","File, ""1""","Pair 1"/);
    assert.match(first[2],/^"c1","Twin","Signal","Excluded","Other measurement context"/);
    assert.match(first[3],/"Reported mean","m2","4","7","AU".*"Mean","2","0"/);
    assert.equal(first[5],'"c2","Pending","Signal","Missing","No record"'+',""'.repeat(17));
    assert.equal(first.length,6);
    await page.getByLabel('Y-axis measurement context').selectOption({index:1});
    const second=await save();
    const after=await table.innerText();
    assert.match(after,/1 included · 3 excluded · 1 missing/);
    assert.match(second[1],/"Excluded","Other measurement context"/);
    assert.match(second[2],/"Included".*"m1","3","13","AU","EXP","Lot 1","B"/);
    assert.equal(first[5],second[5]);
    console.log(JSON.stringify({browser:browser.version(),before,after,first,second},null,2));
    assert.notDeepEqual(first,second);
  }
} finally {
  await browser?.close();
  await server.close();
  await fs.rm(temp,{recursive:true,force:true});
}
