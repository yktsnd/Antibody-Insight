import {preview} from 'vite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {valid,validRow} from '../usage-events.mjs';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const base='/Antibody-Insight/';
const site='https://yktsnd.github.io';
const url=site+base;
const endpoint='https://test.usage-test.workers.dev/count';
const srv=await preview({configFile:false,base,build:{outDir:'../build/usage-check'},preview:{host:'127.0.0.1',port:0}});
const local='http://127.0.0.1:'+srv.httpServer.address().port;
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const packets=[],errors=[],other=[];
  let blocked=false;
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===site && u.pathname.startsWith(base)){
      return r.fulfill({response:await page.request.get(local+u.pathname)});
    }
    if(req.url()!==endpoint&&req.url()!==endpoint.replace('/count','/steps')){other.push(req.url());return r.abort()}
    packets.push({headers:await req.allHeaders(),body:req.postData(),method:req.method()});
    if(blocked)return r.abort();
    return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':site}});
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const events=()=>packets.map(p=>p.body);
  const waitFor=async event=>{
    for(let i=0;i<60&&!events().includes(event);i++)await page.waitForTimeout(100);
    assert.ok(events().includes(event),JSON.stringify(events())+' missing '+event);
  };
  await page.context().addCookies([{name:'test',value:'PRIVATE',url:endpoint}]);
  await page.goto(url+'?example=compare&src=X01&note=PRIVATE');
  await click('Sequences');
  await page.getByRole('button',{name:'Kabat',exact:true}).first().waitFor();
  await waitFor('x01.open');
  assert.ok(events().every(valid));
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('antibody-insight.usage.v2.visit')),null);
  await click('Share steps');
  await waitFor('x01.compare_ready');
  await waitFor('x01.compare_visible');
  await page.getByRole('button',{name:'Kabat',exact:true}).first().click();
  await click('Next difference');
  await waitFor('x01.compare_follow');
  await click('Next difference');
  await page.waitForTimeout(2000);
  assert.equal(events().filter(e=>e==='x01.compare_follow').length,1);
  assert.ok(events().includes('x01.first_day'));
  const rows=events().filter(e=>e.startsWith('[')).flatMap(e=>JSON.parse(e));
  assert.ok(rows.some(r=>r[6]==='kabat')&&rows.filter(r=>r[6]==='next').length===2&&!rows.some(r=>r[6]==='residue'));
  assert.ok(rows.every(r=>r[3]==='x01'));
  assert.ok(rows.some(r=>r[7]==='active'));
  assert.deepEqual(rows.map(r=>r[1]),rows.map((_,i)=>i+1));
  assert.ok(events().includes('x01.compare_switch'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await page.evaluate(()=>localStorage.setItem('antibody-insight.usage.v2.day','2020-01-01'));
  await page.setViewportSize({width:1366,height:768});
  await page.goto(url+'?src=PRIVATE');
  await waitFor('direct.return_day');
  const upload=page.locator('input[accept^=".pdb"]').first();
  await upload.setInputFiles({name:'PRIVATE.pdb',mimeType:'text/plain',buffer:Buffer.from('PRIVATE')});
  await waitFor('direct.file_error');
  await page.goto(url);
  await upload.setInputFiles({name:'PRIVATE.pdb',mimeType:'text/plain',
    buffer:await (await page.request.get(local+base+'structures/7N3H.pdb')).body()});
  await waitFor('direct.file_read');
  blocked=true;
  await page.goto(url+'?example=compare');
  await page.getByRole('button',{name:'Kabat',exact:true}).first().click();
  await waitFor('direct.compare_switch');
  await page.getByRole('button',{name:/Usage.*Change/}).click();
  await click('Turn off');
  const n=packets.length;
  await page.reload();
  await page.getByRole('button',{name:'Kabat',exact:true}).first().click();
  assert.equal(packets.length,n);
  await page.evaluate(()=>{localStorage.removeItem('antibody-insight.usage.v2');localStorage.setItem('antibody-insight.usage.v1','off')});
  await page.reload();
  await page.getByRole('button',{name:'Kabat',exact:true}).first().waitFor();
  assert.equal(packets.length,n);
  await page.evaluate(()=>localStorage.removeItem('antibody-insight.usage.v1'));
  await page.goto(url+'?usage=owner');
  await page.locator('.usage-strip').waitFor();
  assert.equal(packets.length,n);
  await page.goto(url+'?example=compare');
  await page.getByRole('button',{name:'Kabat',exact:true}).first().waitFor();
  assert.equal(packets.length,n);
  await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await page.evaluate(()=>localStorage.setItem('antibody-insight.usage.v2','on'));
  await page.reload();
  await page.getByRole('button',{name:'Kabat',exact:true}).first().waitFor();
  assert.equal(packets.length,n);
  for(const {method,headers,body} of packets){
    assert.equal(method,'POST');
    assert.equal(headers.origin,site);
    assert.ok(!headers.cookie&&!headers.referer&&!body.includes('PRIVATE')&&(valid(body)||JSON.parse(body).every(validRow)));
  }
  assert.deepEqual(other,[]);
  assert.deepEqual(errors,[]);
  console.log('Passed',packets.length,'packets',rows.map(r=>r[6]));
}finally{await browser.close();await srv.close()}
