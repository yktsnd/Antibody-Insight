// Run the XML-dependent node:test cases in the actual Edge DOM.
import {after} from 'node:test';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const {outputFiles}=await build({entryPoints:['src/domain/importFile.ts'],bundle:true,
  write:false,define:{'import.meta.env.BASE_URL':'"/"'},format:'iife',globalName:'readers'});
const browser=await chromium.launch({channel:'msedge',headless:true});
after(()=>browser.close());
const page=await browser.newPage();
await page.addScriptTag({content:outputFiles[0].text});
globalThis.readInEdge=async file=>page.evaluate(async ({name,data})=>{
  return readers.readImportFile(new File([Uint8Array.from(data)],name));
},{name:file.name,data:Array.from(new Uint8Array(await file.arrayBuffer()))});
