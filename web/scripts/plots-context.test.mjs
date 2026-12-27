/* Run against a built Local Web server: node plots-context.test.mjs http://127.0.0.1:PORT/
   Requires playwright-core and Edge. All project data are passed through the file picker. */
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const url=process.argv[2];
assert(url, 'Pass the Local Web URL');
const names=['Jain 2017 row 1','Jain 2017 row 2','Jain 2017 row 3','No record'];
const candidates=names.map((label,i)=>({id:'c'+i,label}));
const assays=[
  ['HIC retention time','min',[9.2,9.4,8.8],'aggregation/jain2017biophyscial_HICRT.csv'],
  ['Fab Tm by DSF','°C',[75.5,71,71],'thermostability/jain2017biophysical_Tm.csv'],
  ['HEK titer','mg/L',[89.6,100.2,134.9],'expression/jain2017biophysical_HEK.csv']
];
const measurements=assays.flatMap(([metric,unit,values,file],j)=>values.map((value,i)=>({
  id:'m'+j+'-'+i,candidateId:'c'+i,metric,value,unit,kind:'REF',
  source:'https://raw.githubusercontent.com/Graylab/FLAb/main/data/'+file+'#row='+(i+2)
})));
const project={id:'context-test',title:'Jain context test',subtitle:'Published numeric values',
  note:'FLAb rows 2–4, Jain et al. 2017, doi:10.1073/pnas.1616408114',
  candidates,components:candidates.map(c=>({id:c.id+'-seq',candidateId:c.id,label:'Sequence',kind:'AA',sequence:''})),
  measurements,structures:[],defaultComponentId:'c0-seq',defaultPosition:1,defaultMetric:assays[0][0]};
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  await page.goto(url);
  await page.locator('input[accept*="json"]').last().setInputFiles({
    name:'context-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
  });
  const chart=page.locator('#plotContainer');
  await chart.waitFor();
  page.setDefaultTimeout(12000);
  const expectCaption=async(text)=>{
    await page.waitForFunction(t=>Array.from(document.querySelectorAll('small')).some(e=>e.textContent?.includes(t)),text);
  };
  await expectCaption('1 reading · 2 candidates in other contexts · 1 missing');
  assert.equal(await page.locator('.plot-issue').filter({hasText:'other contexts'}).count(),2);
  assert.equal(await page.locator('.plot-issue').filter({hasText:'missing'}).count(),1);
  const y=page.getByLabel('Y-axis measurement context');
  assert((await y.locator('option').first().innerText()).includes('#row=2'));
  await y.selectOption({index:1});
  await expectCaption('1 reading · 2 candidates in other contexts · 1 missing');
  await y.selectOption({index:0});
  await page.getByLabel('X-axis dimension').selectOption('Fab Tm by DSF');
  await expectCaption('1 pair · 2 candidates in other contexts · 1 missing');
  assert((await page.locator('.plot-issues').innerText()).includes('X · other contexts'));
  await page.getByLabel('X-axis dimension').selectOption('candidate');
  await page.getByRole('button',{name:'Profile',exact:true}).click();
  await expectCaption('9 values · 18 values in other contexts · 9 missing');
  await page.getByRole('button',{name:'Bar',exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByTitle('Save plot SVG').click()]);
  const svg=await fs.readFile(await download.path(),'utf8');
  assert(svg.includes('in other contexts'));
  assert(svg.includes('Values not plotted'));
  assert(svg.includes('No record')||svg.includes('missing'));
  console.log('Plot context, missing values, paired axes, profile and SVG caption passed.');
} finally { await browser.close(); }
