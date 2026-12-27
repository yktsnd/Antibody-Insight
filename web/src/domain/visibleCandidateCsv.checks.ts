import assert from 'node:assert/strict';
import test from 'node:test';
import { visibleCandidateCsv } from './visibleCandidateCsv';
import type { MeasurementObservation } from './webviewTypes';

// P18 acceptance: UI-01 / DA-01 / PR-02. Filtered and sorted candidates,
// selected metrics, numeric values, provenance, missing and conflicting records.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === ',') { row.push(cell); cell = ''; }
    else if (!quoted && c === '\n') {
      row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows;
}

const base: MeasurementObservation = { id: 'r1', candidateId: 'a', metric: 'KD', value: -2.5,
  unit: 'nM', kind: 'EXP', conditions: 'pH 7, 25 °C', source: 'Lab "A"', sample: 'S1' };
const candidates = [{ id: 'b', label: 'B' }, { id: 'a', label: '=SUM(1,2)' }];

test('exports only filtered candidates and visible metrics in their displayed order', () => {
  const csv = visibleCandidateCsv(candidates, ['KD', 'Yield'], [base,
    { ...base, id: 'r2', candidateId: 'b', value: 0 },
    { ...base, id: 'r3', metric: 'Hidden', value: 42 }]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const [header, b, a] = parseCsv(csv);
  const at = (row: string[], name: string) => row[header.indexOf(name)];
  assert.deepEqual([b[0], a[0]], ['b', 'a']);
  assert.equal(at(b, 'KD · Value'), '0');
  assert.equal(at(a, 'KD · Value'), '-2.5');
  assert.equal(at(a, 'KD · Unit'), 'nM');
  assert.equal(at(a, 'KD · Conditions'), 'pH 7, 25 °C');
  assert.equal(at(a, 'KD · Source'), 'Lab "A"');
  assert.equal(at(a, 'Yield · Status'), 'Missing');
  assert.equal(a[1], "'=SUM(1,2)");
  assert.ok(!header.some(h => h.startsWith('Hidden')));
  assert.equal(parseCsv(visibleCandidateCsv([candidates[1]], [], [base])).length, 2);
});

test('unaggregatable records retain each value and its own context without duplicating other metrics', () => {
  const [header, first, second] = parseCsv(visibleCandidateCsv([candidates[1]], ['KD', 'Yield'], [base,
    { ...base, id: 'r2', value: 4, unit: 'µM', conditions: 'B', source: ' +unsafe' },
    { ...base, id: 'r3', metric: 'Yield', value: 8 } ]));
  const at = (row: string[], name: string) => row[header.indexOf(name)];
  assert.equal(at(first, 'KD · Value'), '-2.5');
  assert.equal(at(second, 'KD · Value'), '4');
  assert.equal(at(second, 'KD · Unit'), 'µM');
  assert.equal(at(second, 'KD · Conditions'), 'B');
  assert.equal(at(second, 'KD · Source'), "' +unsafe");
  assert.equal(at(second, 'KD · Record IDs'), 'r2');
  assert.equal(at(first, 'Yield · Value'), '8');
  assert.equal(at(second, 'Yield · Value'), '');
});

test('uses the displayed replicate summary and protects text fields and headers', () => {
  const [header, row] = parseCsv(visibleCandidateCsv([{ id: 'a', label: '\tbad' }], ['=metric'], [
    { ...base, metric: '=metric', value: 1, replicateSet: 'set' },
    { ...base, id: 'r2', metric: '=metric', value: 3, replicateSet: 'set' } ]));
  assert.equal(row[1], "'\tbad");
  assert.equal(row[header.indexOf("'=metric · Value")], '2');
  assert.equal(row[header.indexOf("'=metric · Basis")], 'Calculated mean');
  assert.equal(row[header.indexOf("'=metric · n")], '2');
  assert.equal(row[header.indexOf("'=metric · Record IDs")], 'r1 | r2');
});
