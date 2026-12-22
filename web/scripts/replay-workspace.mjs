/** PR-02. Run from web/ after a normal npm run build. Requires Node 22+, playwright-core and Edge. */
import { createRequire } from 'node:module';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const built = await readFile('dist/index.html','utf8');
assert.ok(built.includes('src="/assets/'), 'Use a normal build, not the public preview');
const server = await preview({configFile:false, preview:{host:'127.0.0.1',port:0,open:false}});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const profile = await mkdtemp(join(tmpdir(), 'ai-local-replay-'));
const note = 'Synthetic test only / PR-02';
const checks = [];
const errors = [];
async function withBrowser(run) {
  const context = await chromium.launchPersistentContext(profile, {
    channel:'msedge',headless:true,serviceWorkers:'block',viewport:{width:1440,height:900},
  });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    const page = context.pages()[0];
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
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
try {
  await withBrowser(async (page,menu,saved) => {
    await menu('New project');
    await page.getByText('Untitled antibody project',{exact:true}).waitFor();
    await menu('Project note');
    await page.getByLabel('Project note',{exact:true}).fill(note);
    await page.getByRole('button',{name:'Save note'}).click();
    await saved();
    checks.push('new project saved');
    await page.goto(origin+'/?example=synthetic');
    await page.getByText('Example A / B · Plasmid',{exact:true}).waitFor();
    await Promise.all([page.waitForEvent('load'),page.getByRole('button',{name:'Reset example'}).click()]);
    await page.getByText('Example · Unsaved',{exact:true}).waitFor();
    assert.equal(await page.locator('#projectTitle .storage-dot').count(),0);
    assert.equal(await page.getByRole('button',{name:'Menu',exact:true}).count(),0);
    assert.ok(!(await page.locator('body').innerText()).includes(note));
    checks.push('read-only example reset');
  });
  await withBrowser(async (page,menu) => {
    await page.getByText('Untitled antibody project',{exact:true}).waitFor();
    await menu('Project note');
    assert.equal(await page.getByLabel('Project note',{exact:true}).inputValue(),note);
    checks.push('local note restored after browser restart');
  });
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({checks,errors}));
} finally {
  await server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250});
}
