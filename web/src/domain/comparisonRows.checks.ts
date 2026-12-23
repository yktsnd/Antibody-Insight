import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { readReference, sameReference, usesReference } from './workspaceSelection';
import { comparisonRows, comparisonTsv } from './comparisonRows';
import { createPublicMaturationProject } from './webviewData';
import type { MeasurementObservation, TapReferencePackage } from './webviewTypes';

const ref: TapReferencePackage = JSON.parse(fs.readFileSync('public/references/tap2-clinical-stage.aipref.json','utf8'));

test('comparison keeps direction and matched TAP-2 evidence, without exporting sequences', () => {
  const project = createPublicMaturationProject();
  const data = comparisonRows(project,'c099','c098',ref);
  const first = data.rows[0];
  assert.equal(first.obs.metric,'Total CDR Length');
  assert.deepEqual(first.reference,{n:664,median:48});
  assert.deepEqual(first.cells.map(c=>[c.candidate.id,c.value?.mean,c.rank?.percentile]),
    [['c099',46,35],['c098',46,35]]);
  assert.equal(data.rows.filter(row=>row.reference).length,1);
  assert.equal(comparisonRows(project,'c098','c099',ref).columns[0].id,'c098');
  assert.equal(comparisonRows(project,'c098','c098',ref).columns.length,1);
  const text = comparisonTsv(data);
  assert.ok(text.includes('WT (B)') && text.includes('Reported mean\t2'));
  assert.ok(!text.includes(project.components[0].sequence));
  assert.ok(text.includes(first.obs.conditions!) && text.includes(first.obs.source!));
  assert.ok(!comparisonRows(project,'c098',undefined,null).rows.some(row=>row.reference));
});

test('different contexts, zero, missing and conflicting records are distinct in view and export',()=>{
  const project = createPublicMaturationProject();
  const row: MeasurementObservation = {id:'obs1',candidateId:'c099',metric:'Example',kind:'EXP',conditions:'A',unit:'AU',value:0,source:'lab'};
  project.measurements = [row, {...row,id:'obs2',candidateId:'c098',conditions:'B',value:2},
    {...row,id:'obs3',unit:'%',value:1}, {...row,id:'obs4',unit:'%',value:5},
    {...row,id:'obs5',source:'=unsafe',value:-1}];
  const data = comparisonRows(project,'c099','c098',ref);
  assert.equal(data.rows.length,4);
  assert.equal(data.rows[0].cells[0].value?.mean,0);
  assert.equal(data.rows[0].cells[1].count,0);
  assert.equal(data.rows[2].cells[0].value,null);
  assert.equal(data.rows[2].cells[0].count,2);
  assert.ok(data.rows.every(r=>project.measurements[r.index]===r.obs && !r.reference));
  const text = comparisonTsv(data);
  assert.ok(text.includes('Experimental\t0\t') && text.includes('\tMissing'));
  assert.ok(text.includes('Multiple or unsupported records') && text.includes("'=unsafe") && text.includes('\t-1\t'));
  assert.deepEqual(comparisonRows({...project,measurements:[]},'c099','c098',ref).rows,[]);
});

test('Reference identity is byte exact and only comparable rows carry cohort details',async () => {
  const file = fs.readFileSync('public/references/tap2-clinical-stage.aipref.json');
  const {pkg,pin} = await readReference(Uint8Array.from(file).buffer);
  assert.ok(sameReference(pin,pin));
  assert.ok(!sameReference(pin,undefined));
  assert.ok(!sameReference(pin,{...pin,version:'Different version'}));
  const formatted = await readReference(new TextEncoder().encode(JSON.stringify(pkg)+'  ').buffer);
  assert.ok(!sameReference(pin,formatted.pin));
  const project = createPublicMaturationProject();
  assert.ok(usesReference(project,pkg));
  assert.ok(!usesReference({...project,measurements:[]},pkg));
  const data = comparisonRows(project,'c099','c098',pkg,pin.digest);
  const [header,...rows] = comparisonTsv(data).split('\r\n').map(line => line.split('\t'));
  for (const row of rows) {
    const matched = Boolean(row[header.indexOf('TAP-2 n')]);
    assert.equal(row[header.indexOf('Reference SHA-256')],matched ? pin.digest : '');
    assert.equal(row[header.indexOf('Reference DOI')],matched ? pkg.dataset.doi : '');
  }
  const broken = structuredClone(pkg);
  broken.distributions[0].members[0].value = NaN;
  await assert.rejects(readReference(new TextEncoder().encode(JSON.stringify(broken)).buffer));
});
