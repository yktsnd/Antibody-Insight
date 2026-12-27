// Run from web/: node scripts/adaptive-layout.mjs [build-directory]
import { preview } from 'vite';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.resolve(root, process.argv[2] || 'build/qa5-public');
const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
const base = html.includes('/Antibody-Insight/assets/') ? '/Antibody-Insight/' : '/';
const server = await preview({ configFile: false, base, build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
let browser;
const results = [];
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader'] });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port + base;
  for (const query of ['example=compare', 'pdb=1IGT&chain=B']) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const splitter = page.getByRole('button', { name: 'Resize top and bottom rows', exact: true });
      const ratio = async () => {
        await splitter.waitFor();
        return page.locator('#workspace').evaluate(el => {
          const rows = getComputedStyle(el).gridTemplateRows.split(/\s+/).map(parseFloat);
          if (rows.length !== 3 || !rows[0] || !rows[2]) throw Error('Invalid workspace rows: ' + rows);
          return 100 * rows[0] / (rows[0] + rows[2]);
        });
      };
      await page.goto(origin + '?' + query);
      const initial = await ratio();
      const expected = query === 'example=compare' ? 38 : 33;
      assert(Math.abs(initial - expected) < 0.8, `Initial: ${initial}, expected ${expected}`);
      await splitter.focus();
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
      const moved = await ratio();
      assert(Math.abs(moved - initial - 6) < 0.8, `ArrowDown: ${initial} -> ${moved}`);
      await page.reload();
      const reloaded = await ratio();
      assert(Math.abs(reloaded - moved) < 0.8, `Reload: ${moved} -> ${reloaded}`);
      await splitter.focus();
      await page.keyboard.press('Home');
      const reset = await ratio();
      assert(Math.abs(reset - initial) < 0.8, `Home: ${initial} -> ${reset}`);
      await page.reload();
      const resetReloaded = await ratio();
      assert(Math.abs(resetReloaded - initial) < 0.8, `Reset reload: ${initial} -> ${resetReloaded}`);
      results.push({ query, initial, moved, reloaded, reset, resetReloaded, pass: true });
    } catch (error) {
      results.push({ query, pass: false, error: error.message });
      process.exitCode = 1;
    } finally { await context.close(); }
  }
} finally {
  await browser?.close();
  await server.close();
  console.log(JSON.stringify(results, null, 2));
}

