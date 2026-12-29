/** PR-02. Run from web/ after a normal npm run build. Requires Node 22+, playwright-core and Edge. */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const outDir = process.env.REPLAY_BUILD || 'dist';
const built = await readFile(join(outDir, 'index.html'),'utf8');
assert.ok(built.includes('src="/assets/'), 'Use a normal build, not the public preview');
const server = await preview({configFile:false, build:{outDir}, preview:{host:'127.0.0.1',port:0,open:false}});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const profile = await mkdtemp(join(tmpdir(), 'ai-local-replay-'));
const note = 'Synthetic test only / PR-02';
const referenceBytes = await readFile(join(outDir,'references/tap2-clinical-stage.aipref.json'));
const referenceId = createHash('sha256').update(referenceBytes).digest('hex').slice(0,12);
const pdbHash = async id => createHash('sha256').update(await readFile(join(outDir,'structures',id+'.pdb'))).digest('hex');
const fixedHash = await pdbHash('7N3H');
const movingHash = await pdbHash('7N3G');
const checks = [];
const errors = [];
async function checkCard(page,menu,label) {
  const dialog = page.getByRole('dialog',{name:'Observation card'});
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    const labels = [];
    CanvasRenderingContext2D.prototype.fillText = function(value,...args) {
      if (this.canvas.width === 1440) labels.push(String(value));
      return original.call(this,value,...args);
    };
    window.readCardLabels = () => {
      CanvasRenderingContext2D.prototype.fillText = original;
      return labels.join(' ');
    };
  });
  await menu('Observation card…');
  await dialog.getByAltText('Observation card preview').waitFor();
  const labels = (await page.evaluate(() => window.readCardLabels())).replace(/\s+/g,' ');
  assert.doesNotMatch(labels,/Private project note test/);
  if (label === 'unavailable') assert.doesNotMatch(labels,/Active · P|n=664/);
  if (['structure','combined'].includes(label)) assert.match(labels.split('PLOTS')[0],/IMGT/);
  else if (!['records','pair','noFit','insert','missing','split'].includes(label)) assert.doesNotMatch(labels.split('PLOTS')[0],/Compare ·|IMGT|KABAT/);
  const expected = {
    records:['Source: Batch A','1 au'],
    pair:['PDB SHA-256 · '+fixedHash.slice(0,12)+' · compared '+movingHash.slice(0,12),'C098','C099','7N3G','7N3H','H:27 (F)','H:27 (I)','Overlay ·','RMSD 0.761 Å','10 pairs use alternate Cα positions','Author range · 10–60','Active · P35'],
    insert:['Seq N83','H:82A (N)','Seq N83 · PDB H:82A (N)','7N3H','7N3G'],
    split:['Primary view only','Compared with 7N3G','Seq N83 · PDB H:82A (N)'],
    missing:['Chain H · No mapped residue','Seq E1 · PDB H:1 (E)','7N3H','7N3G'],
    noFit:['Overlay unavailable · primary only','H:27 (I)'],
    reference:['Synthetic replay','47 aa','TAP 2 updated protocol','1 missing',referenceId,'Active · P44','n=664'],
    unavailable:['Synthetic replay','47 aa','Saved reference unavailable','1 missing',referenceId],
    structure:['1N8Z','A:12','No measurement records','Range 10–12','3/3 mapped'],
    combined:['1N8Z','Synthetic check','0 au','1 missing','Replay CSV','Synthetic only','Range 10–12','CALC'],
  };
  for (const text of expected[label]) assert.ok(labels.includes(text),text);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await menu('Observation card…');
  const preview = dialog.getByAltText('Observation card preview');
  await preview.waitFor();
  assert.equal(await preview.evaluate(el=>el.naturalWidth),1440);
  const [download] = await Promise.all([page.waitForEvent('download'),dialog.getByText('Save PNG').click()]);
  assert.equal(download.suggestedFilename(),'Observation.png');
  const bytes = await readFile(await download.path());
  assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(await preview.getAttribute('src'),'data:image/png;base64,'+bytes.toString('base64'));
  if (process.env.CARD_EVIDENCE) await download.saveAs(process.env.CARD_EVIDENCE+'-'+label+'.png');
  await dialog.getByRole('button',{name:'Close'}).click();
  checks.push(label+' card preview, cancellation and local PNG');
}

async function withBrowser(run, legacy, profilePath = profile) {
  const context = await chromium.launchPersistentContext(profilePath, {
    channel:'msedge',headless:true,serviceWorkers:'block',viewport:{width:1440,height:900},
  });
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (/^https?:$/.test(url.protocol)) errors.push('Unexpected external request: '+url.origin);
      return route.abort();
    });
    const page = context.pages()[0];
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    if (legacy) await page.addInitScript(data => {
      localStorage.setItem('antibody-insight-webview-project-v1', JSON.stringify(data));
    }, legacy);
    await page.goto(origin+'/?workspace');
    const saved = () => page.locator('#projectTitle .storage-dot.saved').waitFor({state:'attached'});
    const menu = async name => {
      await page.getByRole('button',{name:'Menu',exact:true}).click();
      await page.getByRole('menuitem',{name,exact:true}).click();
    };
    await saved();
    await run(page,menu,saved);
  } finally { await context.close(); }
}
let shared, reply, projectJson, blankUrl;
const openView = async (page,menu,buffer) => {
  await menu(/^Bookmarks/);
  await page.getByLabel('Web view file').setInputFiles({name:'test.aiview',mimeType:'application/octet-stream',buffer});
};
try {
  await withBrowser(async (page,menu,saved) => {
    const fit = page.locator('#fitSummary');
    const pos = page.locator('.wv-footer');
    const ready = async aa => {
      await pos.filter({hasText:'H:27 ('+aa+')'}).waitFor();
      await fit.filter({hasText:'RMSD'}).waitFor();
    };
    await page.getByTitle('Compare candidate values and sources').click();
    await page.getByRole('button',{name:'Plot Total CDR Length',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Assay',exact:true}).getAttribute('aria-pressed'),'true');
    await page.locator('#tempCompareValue').waitFor();
    await page.locator('button[title^="Superpose "]').click();
    await ready('I');
    const markers = page.locator('#plotContainer .scatterlayer .point');
    const pick = async id => {
      const idx = await page.locator('#plotContainer .js-plotly-plot, #plotContainer.js-plotly-plot').first()
        .evaluate((el,id)=>el.data.filter(t=>t.mode==='markers').findIndex(t=>t.customdata?.[0]===id),id);
      assert.ok(idx>=0);
      await markers.nth(idx).hover({force:true});
      await page.locator('#plotContainer .hovertext').filter({hasText:id.toUpperCase()}).first().waitFor();
      await markers.nth(idx).click({force:true});
    };
    await pick('c098');
    await ready('F');
    await pick('c099');
    await ready('I');
    if(!await page.getByLabel('Fit last residue').isVisible())await page.locator('#fitSummary').click();
    const first = page.getByLabel('Fit first residue');
    const last = page.getByLabel('Fit last residue');
    await first.fill('10');
    await last.fill('60');
    await fit.filter({hasText:'51 pairs'}).waitFor();
    await page.locator('#toggleDomainsBtn').click();
    await menu(/^Bookmarks/);
    if (process.env.VIEW_EVIDENCE) await page.screenshot({animations:'disabled',path:process.env.VIEW_EVIDENCE+'-menu.png'});
    const downloading = page.waitForEvent('download');
    await page.getByRole('button',{name:'Save Web view'}).click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(),'Observation.aiview');
    shared = await readFile(await download.path());
    const exporting = page.waitForEvent('download');
    await menu('Export JSON');
    projectJson = await readFile(await (await exporting).path());
    assert.doesNotMatch(shared.toString(),/c098|c099|7n3g|7n3h|Total CDR|Revisit fit|sequence|pdbUrl/i);
    await menu(/^Bookmarks/);
    await page.getByLabel('Bookmark name').fill('Revisit fit');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByText('Revisit fit',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await page.reload();
    await saved();
    await ready('I');
    assert.equal(await last.inputValue(),'60');
    await last.fill('11');
    await fit.filter({hasText:'need at least 3'}).waitFor();
    await checkCard(page,menu,'noFit');
    await page.locator('button[title^="Superpose "]').click();
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).click();
    await ready('I');
    assert.equal(await first.inputValue(),'10');
    assert.equal(await last.inputValue(),'60');
    await checkCard(page,menu,'pair');
    checks.push('equal points swap C098/C099, fit follows restart and bookmark, insufficient pairs withheld');
  },undefined,join(profile,'pair-test'));
  await withBrowser(async (page,menu,saved) => {
    assert.equal(JSON.parse(shared).coordinates,fixedHash+'.'+movingHash);
    const footer = page.locator('.wv-footer');
    const fit = page.locator('#fitSummary');
    await openView(page,menu,shared);
    await fit.filter({hasText:'51 pairs'}).waitFor();
    await menu(/^Bookmarks/);
    await page.getByLabel('Bookmark name').fill('Exact pair');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByText('Exact pair',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    const changed = await readFile(join(outDir,'structures/7N3H.pdb'));
    await page.route('**/structures/7N3G.pdb',route=>route.fulfill({body:changed}));
    await page.reload();
    await saved();
    await footer.filter({hasText:'Saved view skipped'}).waitFor();
    assert.equal(await fit.count(),0);
    await openView(page,menu,shared);
    await footer.filter({hasText:'Structure files differ'}).waitFor();
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-changed.png'});
    assert.equal(await fit.count(),0);
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).click();
    await footer.filter({hasText:'Bookmark unavailable'}).waitFor();
    assert.equal(await fit.count(),0);
    const older = JSON.parse(shared);
    delete older.coordinates;
    older.format = 'antibody-insight-web-view/1';
    await openView(page,menu,Buffer.from(JSON.stringify(older)));
    await footer.filter({hasText:'older view'}).waitFor();
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-rejected.png'});
    await page.unroute('**/structures/7N3G.pdb');
    await page.route('**/structures/7N3H.pdb',route=>route.fulfill({status:404}));
    await page.reload();
    await saved();
    await openView(page,menu,shared);
    await footer.filter({hasText:'Structure files differ'}).waitFor();
    assert.equal(await fit.count(),0);
    await page.unroute('**/structures/7N3H.pdb');
    await page.reload();
    await saved();
    await fit.filter({hasText:'51 pairs'}).waitFor();
    checks.push('Temporary coordinate outage preserves previous view until the files return');
    checks.push('Changed overlay file at same path blocks reload, bookmark and shared view. Missing primary and unverified legacy views rejected');
  },undefined,join(profile,'different-coordinates'));
  await withBrowser(async (page,menu,saved) => {
    const fit = page.locator('#fitSummary').filter({hasText:'51 pairs'});
    await openView(page,menu,shared);
    await fit.waitFor();
    await page.locator('.wv-footer').filter({hasText:'H:27 (I)'}).waitFor();
    await page.locator('#tempCompareValue').waitFor();
    await checkCard(page,menu,'pair');
    await page.reload();
    await saved();
    await fit.waitFor();
    assert.equal(await page.locator('#toggleDomainsBtn').getAttribute('aria-pressed'),'false');
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-restored.png'});
    for (const change of [{position:99999},{reference:'0'.repeat(64)},{extra:'unexpected'}]) {
      await openView(page,menu,Buffer.from(JSON.stringify({...JSON.parse(shared),...change})));
      await page.locator('.wv-footer').filter({hasText:'View unchanged'}).waitFor();
      await fit.waitFor();
    }
    await page.setViewportSize({width:390,height:844});
    await menu(/^Bookmarks/);
    const dialog = page.getByRole('dialog');
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (process.env.VIEW_EVIDENCE) await page.screenshot({animations:'disabled',path:process.env.VIEW_EVIDENCE+'-mobile.png'});
    await page.keyboard.press('Escape');
    await openView(page,menu,shared);
    await page.locator('.wv-footer').filter({hasText:'Web view restored'}).waitFor();
    await page.locator('#toggleDomainsBtn').waitFor();
    await page.setViewportSize({width:1440,height:900});
    const readout = page.locator('#structureContext');
    const select = async i => page.locator('[data-sequence-cell="'+i+'"]').first().click();
    await select(1);
    await readout.filter({hasText:'No mapped coordinates'}).filter({hasText:'Compared · Seq E1 · PDB H:1 (E)'}).waitFor();
    assert.equal(await page.getByTitle('Zoom to active residue').isDisabled(),true);
    await checkCard(page,menu,'missing');
    for (const [i,key] of [[82,'82'],[84,'82B'],[83,'82A']]) {
      await select(i);
      await readout.filter({hasText:'PDB H:'+key+' · Seq'}).waitFor();
    }
    if(!await page.getByLabel('Fit last residue').isVisible())await page.locator('#fitSummary').click();
    await page.getByLabel('Fit last residue').fill('59');
    await page.locator('#fitSummary').filter({hasText:'50 pairs'}).waitFor();
    await menu(/^Bookmarks/);
    const returning = page.waitForEvent('download');
    await page.getByRole('button',{name:'Save Web view'}).click();
    reply = await readFile(await (await returning).path());
    checks.push('Web view in a fresh profile, restored fit, plot, card and reload, invalid views rejected');
  },undefined,join(profile,'recipient'));
  await withBrowser(async (page,menu,saved) => {
    const fit = page.locator('#fitSummary');
    await fit.filter({hasText:'51 pairs'}).waitFor();
    await openView(page,menu,reply);
    await fit.filter({hasText:'50 pairs'}).waitFor();
    await page.reload();
    await saved();
    await fit.filter({hasText:'50 pairs'}).waitFor();
    if(!await page.getByLabel('Fit last residue').isVisible())await page.locator('#fitSummary').click();
    assert.equal(await page.getByLabel('Fit last residue').inputValue(),'59');
    await page.locator('#structureContext').filter({hasText:'PDB H:82A · Seq N83'})
      .filter({hasText:'Compared · Seq N83 · PDB H:82A (N)'}).waitFor();
    assert.equal(await page.getByTitle('Zoom to active residue').isEnabled(),true);
    await checkCard(page,menu,'insert');
    await page.getByRole('button',{name:'Split',exact:true}).click();
    await checkCard(page,menu,'split');
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).click();
    await fit.filter({hasText:'51 pairs'}).waitFor();
    checks.push('reply changes sender fit after reload without replacing original bookmark');
  },undefined,join(profile,'pair-test'));
  const legacy = {
    id:'old-records', title:'Legacy test', subtitle:'Synthetic only', note:'Private project note test',
    candidates:[{id:'a',label:'Example A'}],
    components:[{id:'part',candidateId:'a',label:'Part',kind:'AA',sequence:'MA'}],
    structures:[], defaultComponentId:'part', defaultPosition:1, defaultMetric:'Signal',
    measurements:[
      {conditions:'Batch A'}, {source:'Batch A'}, {conditions:'Batch B',source:'Sheet C'}, {},
    ].map((fields,i) => ({
      id:'m'+i,candidateId:'a',metric:'Signal',unit:'au',value:i,kind:'EXP',...fields,
    })),
  };
  const context = page => page.getByLabel('Y-axis measurement context');
  let selected;
  await withBrowser(async (page,menu) => {
    await page.locator('#projectTitle').getByText('Legacy test',{exact:true}).waitFor();
    assert.equal(await context(page).locator('option').count(),4);
    const labels = await context(page).locator('option').allTextContents();
    assert.equal(new Set(labels).size,4);
    assert.ok(labels.some(label => label.includes('Conditions: Batch A')));
    const source = labels.find(label => label.includes('Source: Batch A'));
    assert.ok(source);
    await context(page).selectOption({label:source});
    selected = await context(page).inputValue();
    await openView(page,menu,shared);
    await page.locator('.wv-footer').filter({hasText:'identical Web project'}).waitFor();
    assert.equal(await context(page).inputValue(),selected);
    await page.getByTitle('Measurement records and provenance').click();
    const table = page.getByRole('table').filter({hasText:'Sheet C'});
    const rows = table.locator('tbody tr');
    assert.equal(await rows.count(),4);
    assert.deepEqual((await table.locator('th').allTextContents()).slice(-3,-1),['Conditions','Source']);
    const provenance = async i => (await rows.nth(i).locator('td').allTextContents()).slice(-3,-1);
    assert.deepEqual(await provenance(0),['Batch A','—']);
    assert.deepEqual(await provenance(1),['—','Batch A']);
    assert.deepEqual(await provenance(2),['Batch B','Sheet C']);
    assert.deepEqual(await provenance(3),['—','—']);
    assert.match(await rows.first().innerText(),/0 au/);
    const search = page.getByLabel('Filter measurement records');
    await search.fill('sheet c');
    assert.equal(await rows.count(),1);
    await search.fill('batch a');
    await page.getByRole('row').filter({hasText:'Batch A'}).first().waitFor();
    assert.equal(await page.getByRole('row').filter({hasText:'Batch A'}).count(),2);
    checks.push('legacy project preserves conditions, sources and zero');
  },legacy);
  await withBrowser(async (page,menu) => {
    await page.locator('#projectTitle').getByText('Legacy test',{exact:true}).waitFor();
    assert.equal(await context(page).inputValue(),selected);
    await checkCard(page,menu,'records');
    checks.push('measurement context restored after restart');
    await page.emulateMedia({media:'print'});
    await page.locator('#plotsTitle').waitFor();
    if (process.env.REPLAY_PRINT) await page.screenshot({path:process.env.REPLAY_PRINT,fullPage:true});
    const chart = page.locator('#plotContainer svg.main-svg').first();
    await chart.waitFor();
    const fits = await chart.evaluate(el => {
      const svg = el.getBoundingClientRect();
      const pane = el.closest('.pane-section').getBoundingClientRect();
      return svg.bottom <= pane.bottom + 1 && svg.right <= pane.right + 1;
    });
    assert.ok(fits, 'Printed plot must fit its pane');
    checks.push('print layout contains the chart');
  });
  await withBrowser(async (page,menu,saved) => {
    await menu('New project');
    await page.waitForURL(/copy=local-new-/);
    blankUrl = page.url();
    await page.locator('#projectTitle').getByText('Untitled antibody project',{exact:true}).waitFor();
    await menu('Project note');
    await page.getByLabel('Project note',{exact:true}).fill(note);
    await page.getByRole('button',{name:'Save note'}).click();
    await saved();
    checks.push('new project saved');
    await page.goto(origin+'/?example=synthetic');
    await page.locator('#projectTitle').getByText('Example A / B · Plasmid',{exact:true}).waitFor();
    await Promise.all([page.waitForEvent('load'),page.getByRole('button',{name:'Reset',exact:true}).click()]);
    await page.getByText('Example · Unsaved',{exact:true}).waitFor();
    assert.equal(await page.locator('#projectTitle .storage-dot').count(),0);
    assert.equal(await page.getByRole('button',{name:'Menu',exact:true}).count(),0);
    assert.ok(!(await page.locator('body').innerText()).includes(note));
    checks.push('read-only example reset');
  });
  await withBrowser(async (page,menu,saved) => {
    await page.locator('#projectTitle').getByText('Legacy test',{exact:true}).waitFor();
    assert.equal(await context(page).inputValue(),selected);
    await page.goto(blankUrl);
    await saved();
    await page.locator('#projectTitle').getByText('Untitled antibody project',{exact:true}).waitFor();
    await menu('Project note');
    assert.equal(await page.getByLabel('Project note',{exact:true}).inputValue(),note);
    checks.push('local note restored after browser restart');
  });
  await withBrowser(async (page,menu,saved) => {
    const button = name => page.getByRole('button',{name,exact:true}).first();
    await page.goto(origin+'/?pdb=1HIL&chain=B&residue=93&vs=1DBJ&other=H');
    await page.getByRole('group',{name:'Numbering scheme'}).getByRole('button',{name:'Kabat'}).click();
    await button('% ID').click();
    await page.getByText(/Shared numbered positions/).waitFor();
    await page.getByLabel('Preset',{exact:true}).selectOption('us');
    await page.getByLabel('Reference metric',{exact:true}).waitFor();
    await button('Edit copy').click();
    await page.waitForURL(/workspace=1&copy=local-file-/);
    await saved();
    const selection = page.locator('#structureContext').filter({hasText:'Kabat 93'});
    await selection.waitFor();
    await page.getByLabel('Reference metric',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('Preset',{exact:true}).inputValue(),'us');
    await button('Assay').click();
    await button('Structure').click();
    assert.equal(await page.getByLabel('Preset',{exact:true}).inputValue(),'us');
    await page.reload();
    await saved();
    await selection.waitFor();
    await page.getByLabel('Displayed models').filter({hasText:'1DBJ'}).waitFor();
    checks.push('Fab comparison retains selected residue, numbering, overlay and reference source in an editable copy');
  },undefined,join(profile,'inspection-test'));
  let copyUrl;
  const openCopy = async page => {
    await page.getByRole('link',{name:'Focus view'}).click();
    await page.getByRole('button',{name:'Open as new project'}).click();
    await page.waitForURL(/workspace=1&copy=atlas-1N8Z-/);
    await page.locator('#projectTitle .storage-dot.saved').waitFor({state:'attached'});
    assert.match(await page.locator('#projectTitle').innerText(),/Trastuzumab/);
  };
  await withBrowser(async (page,menu,saved) => {
    await page.goto(origin+'/?pdb=1IGT&chain=B&residue=100H&focus=1');
    const readout = page.locator('#structureContext');
    await readout.filter({hasText:'PDB B:100H TYR · PDB numbering 97→100H'}).waitFor();
    assert.equal(await page.locator('.atlas-residues button').nth(101).getAttribute('aria-pressed'),'true');
    if (process.env.JUMP_EVIDENCE) await page.screenshot({path:process.env.JUMP_EVIDENCE});
    await page.locator('.atlas-residues button[title^="PDB B:97 ·"], .atlas-residues button[title="PDB B:97"]').click();
    await readout.filter({hasText:'PDB B:97 GLY · PDB numbering 97→100H'}).waitFor();
    checks.push('author numbering jump across adjacent observed residues');
    await page.goto(origin+'/?pdb=1N8Z&chain=A&residue=12');
    await openCopy(page);
    copyUrl = page.url();
    assert.equal(await page.getByLabel('Active sequence',{exact:true}).inputValue(),'atlas-1N8Z-A');
    await page.locator('.wv-footer').filter({hasText:'A:12'}).waitFor();
    const cell = pos => page.locator('[data-sequence-cell="'+pos+'"]').first();
    const range = page.locator('.sequence-range-readout');
    const checkRange = async () => {
      await range.filter({hasText:'10–12'}).waitFor();
      await page.locator('#structureContext').filter({hasText:'3/3 mapped'}).waitFor();
      assert.equal(await page.locator('.is-range-selected').count(),3);
      await page.locator('.wv-footer').filter({hasText:'A:12'}).waitFor();
    };
    await cell(10).click();
    await cell(12).click({modifiers:['Shift']});
    await checkRange();
    await menu(/^Bookmarks/);
    const spanDownload = page.waitForEvent('download');
    await page.getByRole('button',{name:'Save Web view'}).click();
    const span = await readFile(await (await spanDownload).path());
    await cell(13).click();
    await openView(page,menu,span);
    await checkRange();
    await menu(/^Bookmarks/);
    await page.getByLabel('Bookmark name').fill('Check local span');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByText('Check local span',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await page.reload();
    await saved();
    await checkRange();
    await cell(13).click();
    await range.waitFor({state:'hidden'});
    await cell(13).press('Shift+ArrowLeft');
    await range.filter({hasText:'12–13'}).waitFor();
    await page.locator('#structureContext').filter({hasText:'2/2 mapped'}).waitFor();
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).click();
    await checkRange();
    checks.push('range follows 1N8Z after reload, single selection and bookmark restore');
    await page.getByRole('button',{name:'Assay',exact:true}).click();
    await checkCard(page,menu,'structure');
    if(process.env.STARTER_EVIDENCE) await page.screenshot({path:process.env.STARTER_EVIDENCE});
    await page.getByRole('button',{name:'Import',exact:true}).click();
    await page.getByLabel('Paste data to import').fill('>TrialSample\nMPEPTIDE');
    await page.locator('select').filter({has:page.locator('option[value="__auto__"]')}).selectOption('__auto__');
    await page.getByRole('button',{name:'Import',exact:true}).last().click();
    await page.locator('#projectTitle').filter({hasText:'2 candidates'}).waitFor();
    await openView(page,menu,span);
    await page.locator('.wv-footer').filter({hasText:'identical Web project'}).waitFor();
    checks.push('structure-only range view restores before import and rejects changed copy');
    await saved();
    // A short synthetic FASTA alone supplies no measured value.
    await page.getByRole('button',{name:'Add record',exact:true}).click();
    await page.getByLabel('Metric name',{exact:true}).fill('Synthetic check');
    const candidate = page.getByLabel('Measurement candidate');
    await candidate.selectOption({index:0});
    assert.match(await candidate.locator('option:checked').innerText(),/Trastuzumab/);
    const value = page.getByLabel('Value',{exact:true});
    assert.equal(await value.inputValue(),'');
    assert.equal(await page.getByLabel('Unit',{exact:true}).inputValue(),'');
    await value.fill('8');
    assert.ok(await page.getByRole('button',{name:'Add',exact:true}).isDisabled());
    await page.getByLabel('Measurement type',{exact:true}).selectOption('CALC');
    await page.getByLabel('Unit',{exact:true}).fill('au');
    await page.getByLabel('Conditions',{exact:true}).fill('Synthetic only');
    await page.getByLabel('Measurement source').fill('Control CSV');
    await page.getByRole('button',{name:'Add',exact:true}).click();
    assert.equal(await page.getByLabel('Measurement source').inputValue(),'');
    await page.getByLabel('Conditions',{exact:true}).fill('Synthetic only');
    await page.getByLabel('Measurement source').fill('Replay CSV');
    await value.fill('0');
    await page.getByLabel('Unit',{exact:true}).fill('au');
    await page.getByRole('button',{name:'Add',exact:true}).click();
    await page.keyboard.press('Escape');
    await saved();
    await page.locator('#plotsTitle').filter({hasText:'1 reading · 1 missing'}).waitFor();
    await page.locator('#plotContainer svg.main-svg').first().waitFor();
    await page.getByLabel('Active sequence',{exact:true}).selectOption('atlas-1N8Z-A');
    await page.locator('.wv-footer').filter({hasText:'1N8Z'}).waitFor();
    assert.doesNotMatch(await page.locator('.wv-footer').innerText(),/vs/);
    assert.match(await page.locator('.wv-footer').innerText(),/IMGT/);
    assert.ok(await page.locator('#modeAlignBtn').isDisabled());
    checks.push('no heavy, target or untyped reference for light A');
    await range.waitFor({state:'hidden'});
    const labels = await context(page).locator('option').allTextContents();
    const control = labels.find(label => label.includes('Control CSV'));
    const replay = labels.find(label => label.includes('Replay CSV'));
    assert.ok(control && replay);
    assert.equal(await context(page).locator('option:checked').innerText(),replay);
    assert.match(replay,/^Trastuzumab · HER2 · Source: Replay CSV · Conditions: Synthetic only · Unit: au · Type: CALC$/);
    await cell(10).click();
    await cell(12).click({modifiers:['Shift']});
    await checkRange();
    await menu(/^Bookmarks/);
    await page.getByLabel('Bookmark name').fill('Zero reading');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByText('Zero reading',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await context(page).selectOption({label:control});
    await cell(13).click();
    await page.locator('.wv-footer').filter({hasText:'A:13'}).waitFor();
    await page.reload();
    await saved();
    await context(page).waitFor();
    assert.equal(await context(page).locator('option:checked').innerText(),control);
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).first().click();
    await checkRange();
    assert.equal(await context(page).locator('option:checked').innerText(),replay);
    await checkCard(page,menu,'combined');
    checks.push('same metric and conditions, distinct sources after add, reload, bookmark and card');
    checks.push('created editable structure copy and imported synthetic FASTA');
  });
  await withBrowser(async (page,menu,saved) => {
    await page.goto(blankUrl);
    await saved();
    await menu('Project note');
    assert.equal(await page.getByLabel('Project note',{exact:true}).inputValue(),note);
    await page.goto(origin+'/');
    await page.getByText('Local projects (2)').click();
    await page.locator('.atlas-copies a').filter({hasText:'1N8Z'}).click();
    await saved();
    assert.equal(page.url(),copyUrl);
    await page.locator('#plotsTitle').filter({hasText:'1 reading · 1 missing'}).waitFor();
    await page.getByTitle('Measurement records and provenance').click();
    await page.getByRole('row').filter({hasText:'Synthetic check'}).filter({hasText:'0 au'}).waitFor();
    assert.match(await page.locator('#projectTitle').innerText(),/2 candidates/);
    await page.getByRole('row').filter({hasText:'Replay CSV'}).getByTitle('Remove record').click();
    await page.keyboard.press('Escape');
    await saved();
    await page.locator('[data-sequence-cell="13"]').first().click();
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).first().click();
    await page.locator('.wv-footer').filter({hasText:'Bookmark unavailable'}).waitFor();
    assert.match(await page.locator('.wv-footer').innerText(),/A:13/);
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).last().click();
    await page.locator('.sequence-range-readout').filter({hasText:'10–12'}).waitFor();
    checks.push('deleted source leaves selection unchanged, pre-import sequence bookmark still opens');
    await page.goto(origin+'/?pdb=1N8Z');
    await openCopy(page);
    assert.notEqual(page.url(),copyUrl);
    assert.match(await page.locator('#projectTitle').innerText(),/1 candidate/);
    await page.goto(origin+'/?workspace=1&copy=atlas-1N8Z-1000000000000-aaaaaaaaaaaaaaaa');
    await page.getByText(/This local project is unavailable/).waitFor();
    await page.goto(copyUrl);
    await saved();
    assert.match(await page.locator('#projectTitle').innerText(),/2 candidates/);
    checks.push('restart, original project, second copy and missing copy isolated');
  });
  await withBrowser(async (page,menu,saved) => {
    await page.goto(origin+'/');
    const input = page.getByLabel('Web project and optional view');
    const data = {name:'project.json',mimeType:'application/json',buffer:projectJson};
    const view = {name:'observation.aiview',mimeType:'application/octet-stream',buffer:shared};
    const wrong = {...data,buffer:Buffer.from(JSON.stringify(legacy))};
    await input.setInputFiles(view);
    await page.getByRole('alert').filter({hasText:'no project data'}).waitFor();
    await input.setInputFiles([wrong,view]);
    await page.getByRole('alert').filter({hasText:'identical Web project'}).waitFor();
    await input.setInputFiles([data,wrong]);
    await page.getByRole('alert').filter({hasText:'one Web project'}).waitFor();
    await page.reload();
    assert.equal(await page.locator('.atlas-copies').count(),0);
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-home.png'});
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Open project…'}).waitFor();
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-home-mobile.png'});
    await input.setInputFiles([view,data]);
    await page.waitForURL(/copy=local-file-/);
    const received = page.url();
    await saved();
    await page.locator('.wv-footer').filter({hasText:'Shared view opened'}).waitFor();
    await page.locator('[data-sequence-cell="27"]').first().waitFor();
    if (process.env.VIEW_EVIDENCE) await page.screenshot({path:process.env.VIEW_EVIDENCE+'-received.png'});
    await page.setViewportSize({width:1440,height:900});
    await page.locator('#fitSummary').filter({hasText:'51 pairs'}).waitFor();
    await page.locator('.wv-footer').filter({hasText:'H:27 (I)'}).waitFor();
    await checkCard(page,menu,'pair');
    if(!await page.getByLabel('Fit last residue').isVisible())await page.locator('#fitSummary').click();
    await page.getByLabel('Fit last residue').fill('59');
    await page.locator('#fitSummary').filter({hasText:'50 pairs'}).waitFor();
    await menu('Open JSON…');
    await input.setInputFiles(data);
    await page.waitForURL(url=>url.href!==received && url.search.includes('copy=local-file-'));
    await saved();
    assert.equal(await page.locator('#fitSummary').count(),0);
    await page.goto(origin+'/');
    await page.getByText('Local projects (2)').click();
    await page.locator('.atlas-copies a').last().click();
    await saved();
    assert.equal(page.url(),received);
    await page.locator('#fitSummary').filter({hasText:'50 pairs'}).waitFor();
    await page.goto(origin+'/?workspace');
    await saved();
    await page.locator('#projectTitle').getByText('Legacy test',{exact:true}).waitFor();
    await menu('Project note');
    assert.equal(await page.getByLabel('Project note',{exact:true}).inputValue(),legacy.note);
    checks.push('Joint JSON and Web view open from home, invalid pairs rejected, separate copies retain edits and original note');
  },legacy,join(profile,'received-project'));
  const reference = JSON.parse(referenceBytes);
  const dist = reference.distributions.find(d => d.id === 'total-cdr-length');
  const refProject = {id:'reference-check', title:'Synthetic reference check',subtitle:'Synthetic only',note:'',
    structures:[],defaultComponentId:'part',defaultPosition:1,
    candidates:[{id:'a',label:'Example A'},{id:'b',label:'Example B'}],
    components:['a','b'].map(candidateId => ({id:candidateId === 'a'?'part':'missing',candidateId,
      label:'Part',kind:'AA',sequence:'MA'})),
    defaultMetric:dist.metric,
    measurements:[{id:'r',candidateId:'a',metric:dist.metric,kind:'CALC',unit:dist.unit,
      conditions:dist.conditions,source:'Synthetic replay',value:47}]};
  await withBrowser(async (page,menu,saved) => {
    const temp = page.locator('#tempCompareValue');
    const warning = page.locator('#referenceWarning');
    const refPath = '**/references/tap2-clinical-stage.aipref.json';
    await page.locator('#metric option:checked').filter({hasText:'TAP-2'}).waitFor({state:'attached'});
    const table = page.locator('.comparison-values');
    const exportValues = async () => {
      const [file] = await Promise.all([page.waitForEvent('download'),
        page.getByRole('button',{name:'Save visible candidate table as TSV'}).click()]);
      assert.match(file.suggestedFilename(),/-comparison.tsv$/);
      const [header,row] = (await readFile(await file.path(),'utf8')).split('\r\n');
      const fields = row.split('\t');
      return Object.fromEntries(header.split('\t').map((k,i) => [k,fields[i]]));
    };
    await page.getByTitle('Compare candidate values and sources').click();
    await table.locator('.metric-source').click();
    await table.locator('.comparison-detail').filter({hasText:referenceId}).waitFor();
    await table.getByRole('button',{name:'Plot Total CDR Length'}).click();
    assert.equal(await page.getByRole('button',{name:'Assay',exact:true}).getAttribute('aria-pressed'),'true');
    await temp.fill('51');
    await menu(/^Bookmarks/);
    await page.getByLabel('Bookmark name').fill('Original cohort');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByText('Original cohort',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await page.reload();
    await saved();
    assert.equal(await temp.inputValue(),'');
    await table.locator('.comparison-ref').waitFor();
    const row = await exportValues();
    assert.equal(row['Reference version'],reference.dataset.version);
    assert.equal(row['Reference SHA-256'],createHash('sha256').update(referenceBytes).digest('hex'));
    assert.equal(row['TAP-2 n'],'664');
    assert.equal(row['TAP-2 percentile'],'44');
    await checkCard(page,menu,'reference');
    checks.push('original TAP version and missing candidate restored without temporary point');
    await page.route(refPath,route => route.fulfill({status:404,body:''}));
    await page.reload();
    await saved();
    await warning.filter({hasText:'Saved reference unavailable'}).waitFor();
    assert.equal(await temp.count(),0);
    assert.equal(await warning.locator('button').count(),0);
    await table.waitFor();
    const missing = await exportValues();
    assert.equal(missing.Value,'47');
    for (const key of ['TAP-2 percentile','TAP-2 median','TAP-2 n','Reference SHA-256'])
      assert.equal(missing[key],'');
    assert.match(missing['Reference warning'],/Saved reference unavailable/);
    await checkCard(page,menu,'unavailable');
    checks.push('comparison table to distribution and TSV, missing reference never exports percentiles');
    await page.unroute(refPath);
    const changed = structuredClone(reference);
    changed.distributions[0].members[0].value += 1;
    await page.route(refPath,route => route.fulfill({json:changed}));
    await page.reload();
    await saved();
    const replace = warning.getByRole('button',{name:/Use installed version/});
    await replace.waitFor();
    assert.equal(await temp.count(),0);
    await replace.click();
    await page.getByTitle('Compare candidate values and sources').click();
    await table.waitFor({state:'hidden'});
    await temp.waitFor();
    await page.reload();
    await saved();
    await temp.waitFor();
    await menu(/^Bookmarks/);
    await page.getByRole('button',{name:'Open',exact:true}).click();
    await replace.waitFor();
    assert.equal(await temp.count(),0);
    await table.waitFor();
    await page.unroute(refPath);
    await page.reload();
    await saved();
    await temp.waitFor();
    assert.equal(await warning.count(),0);
    checks.push('missing and changed package paused, explicit replacement persisted, original bookmark retained');
  },refProject,join(profile,'reference-test'));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({checks,errors}));
} finally {
  await server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250});
}
