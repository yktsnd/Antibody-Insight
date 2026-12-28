import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewedBatch, csvCell, receiptCsv, receiptInput, reviewReceipt } from './receiptReview';
import { createSyntheticExampleProject } from './webviewData';

test('CSV keeps original records, zero, unresolved names and missing values', () => {
  const project = createSyntheticExampleProject();
  const input = receiptInput(['candidate,metric,value,unit,kind', 'Example A,Signal,0,AU,EXP',
    'Alias,Signal,2,AU,EXP', 'Example B,Signal,,AU,EXP'].join('\n'), 'csv', '');
  const decisions = reviewReceipt(input, { 3: { target: 'ex-a', reason: 'Alias verified' } }, project, {}, 'auto');
  assert.deepEqual(decisions.map(d => [d.row.sourceRow, d.status]), [[2, 'Accepted'], [3, 'Accepted'], [4, 'Held']]);
  const batch = buildReviewedBatch(decisions, {}, project, 'auto', 1);
  assert.deepEqual(batch.measurements.map(m => [m.sourceRow, m.value]), [[2, 0], [3, 2]]);
  const csv = receiptCsv(input, decisions, { file: 'a.csv', version: 'v1', source: '', received: '' }, project, {});
  assert.match(csv, /Alias verified/);
  assert.match(csv, /Expected a finite number/);
});

test('FASTA retains header positions and holds repeated component names', () => {
  const project = createSyntheticExampleProject();
  const input = receiptInput(['>New_H', 'MELK', '>New_H', 'MELR', '>New_L', 'QWER'].join('\n'), 'fasta', '');
  const decisions = reviewReceipt(input, {}, project, {}, 'AA');
  assert.deepEqual(decisions.map(d => [d.row.sourceRow, d.status]), [[1, 'Accepted'], [3, 'Held'], [5, 'Accepted']]);
  const batch = buildReviewedBatch(decisions, {}, project, 'AA', 2);
  assert.equal(batch.candidates.length, 1);
  assert.equal(batch.components.length, 2);
});

test('ledger can link without creating measurements; CSV protects spreadsheet formulas', () => {
  const project = createSyntheticExampleProject();
  const input = receiptInput('candidate,lot\nExample A,L1\nOther,L2', 'csv', '');
  assert.deepEqual(reviewReceipt(input, {}, project, {}, 'auto').map(d => d.status), ['Accepted', 'Held']);
  assert.equal(csvCell('=1+1'), '"\'=1+1"');
  assert.equal(csvCell('-2'), '"-2"');
});

test('short candidate labels resolve uniquely and distinct axis values are independent', () => {
  const project = createSyntheticExampleProject();
  project.candidates[0].label = 'Example A · version 1';
  const input = receiptInput([
    'candidate,metric,value,unit,kind,axis_name,axis_value,axis_unit',
    'Example A,Signal,1,AU,EXP,Time,0,s',
    'Example A,Signal,1,AU,EXP,Time,1,s',
    'Example A,Signal,1,AU,EXP,Time,1,s'
  ].join('\n'), 'csv', '');
  const decisions = reviewReceipt(input, {}, project, {}, 'auto');
  assert.deepEqual(decisions.map(d => d.status), ['Accepted', 'Accepted', 'Held']);
});
