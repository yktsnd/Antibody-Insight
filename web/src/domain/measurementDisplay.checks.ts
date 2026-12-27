import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMeasurementDelimitedTextDetailed } from './sequenceTools';
import {
  createSyntheticExampleProject,
  groupMeasurementsByContext,
  isIndividualMeasurement,
  measurementCsv,
  measurementSeries,
  measurementSortBlocks,
  tapBarRange,
  summarizeMeasurementRows,
} from './webviewData';
import type { MeasurementObservation } from './webviewTypes';

// Q28/30, R18/27, AC09/10, V04/17: the source rows and the plotted unit
// (readings, submitted summaries or one value per candidate) are different.
const project = createSyntheticExampleProject();
const signal = project.measurements.filter((row) => row.metric === 'Demo signal');
const recovery = project.measurements.filter((row) => row.metric === 'Example recovery');
const [a1, a2, a3, b] = signal;

test('An aliquot identifies a reading, not a new measurement context', () => {
  assert.equal(groupMeasurementsByContext(signal).length, 1);
  assert.equal(groupMeasurementsByContext(recovery).length, 1);
  for (const changed of [
    { unit: 'au' }, { conditions: 'other' }, { source: 'other' },
    { kind: 'EXT' as const }, { metric: 'Other metric' },
  ]) {
    const rows = [a1, { ...a2, ...changed }];
    assert.equal(groupMeasurementsByContext(rows).length, 2);
    assert.equal(summarizeMeasurementRows(rows), null);
  }
});

test('Numeric column sorting is safe for separate samples but not unlike contexts or units', () => {
  assert.equal(measurementSortBlocks(project.measurements).size, 0);
  for (const changed of [{ conditions: 'other' }, { source: 'other' }, { kind: 'EXT' as const }]) {
    const blocks = measurementSortBlocks([a1, a2, a3, { ...b, ...changed }, ...recovery]);
    assert.equal(blocks.get(b.metric), 'Mixed contexts');
    assert.equal(blocks.has(recovery[0].metric), false);
  }
  for (const unit of ['µM', 'MM']) {
    const blocks = measurementSortBlocks([...signal.slice(0, 3).map(row => ({ ...row, unit: 'mM' })), { ...b, unit }]);
    assert.equal(blocks.get(b.metric), 'Mixed units');
  }
});

test('A signed Bar axis includes the whole reference band, negative readings and visible error bars', () => {
  const signed = tapBarRange([{ value: -8 }, { value: 2 }], -6, 12.4);
  assert.ok(signed[0] < -8 && signed[1] > 12.4);
  const positive = tapBarRange([{ value: 1 }, { value: 2 }], -6, 12.4);
  assert.ok(positive[0] < -6 && positive[1] > 12.4);
  const errors = tapBarRange([{ value: -8, error: 5 }, { value: 2, error: 17 }], -6, 12.4);
  assert.ok(errors[0] < -13 && errors[1] > 19);
  assert.equal(tapBarRange([{ value: 42 }], 42, 55)[0], 0);
});

test('Explicit individual replicates produce one sample mean; unknown n or SD stays unknown', () => {
  const mean = summarizeMeasurementRows([a1, a2, a3]);
  assert.equal(mean?.mean, 2);
  assert.equal(mean?.n, 3);
  assert.equal(mean?.sd, 2);
  assert.equal(mean?.sem, 2 / Math.sqrt(3));
  const reported = summarizeMeasurementRows([b]);
  assert.equal(reported?.mean, 5);
  assert.equal(reported?.n, null);
  assert.equal(reported?.sd, null);
  assert.equal(reported?.sem, 0.5);
  assert.equal(summarizeMeasurementRows([{ ...b, sem: 0 }])?.sem, 0);
  for (const statistic of ['Mean', 'Reported', undefined]) {
    const candidates = [project.candidates[1]];
    const [semResult] = measurementSeries(candidates, [{ ...b, statistic, n: 4, sem: 0.25 }]);
    const semOnly = semResult.summary;
    assert.equal(semResult.value?.sd, null);
    assert.equal(semOnly?.sem, 0.25);
    assert.equal(semOnly?.sd, null);
    const [sdResult] = measurementSeries(candidates, [{ ...b, statistic, n: 4, sd: 0.5, sem: undefined }]);
    const sdOnly = sdResult.summary;
    assert.equal(sdResult.value?.sem, null);
    assert.equal(sdOnly?.sd, 0.5);
    assert.equal(sdOnly?.sem, null);
  }
  assert.equal(summarizeMeasurementRows([recovery[0]])?.mean, 0);
});

test('No implicit pooling across candidate IDs, groups, ungrouped readings or reported values', () => {
  const legacy = { ...a1, sample: undefined, statistic: undefined };
  for (const other of [
    { ...legacy, candidateId: 'ex-b' }, { ...legacy, replicateSet: 'second' },
    { ...legacy, replicateSet: undefined }, { ...legacy, statistic: 'Reported' },
    { ...legacy, statistic: 'Mean' }, { ...legacy, n: 1 }, { ...legacy, value: NaN },
  ]) assert.equal(summarizeMeasurementRows([legacy, { ...other, id: 'other' }]), null);
  assert.equal(summarizeMeasurementRows([a1, a2, { ...b, candidateId: a1.candidateId }]), null);
  assert.equal(summarizeMeasurementRows([a1, { ...a2, replicateSet: undefined }]), null);
  assert.equal(summarizeMeasurementRows([a1, { ...a2, replicateSet: 'second' }]), null);
  assert.equal(summarizeMeasurementRows([a1, a2].map(row => ({ ...row, replicateSet: '' }))), null);
});

test('Individual and Box inputs exclude supplied summaries even when n or error is absent', () => {
  const cases: MeasurementObservation[] = [
    ...signal, { ...b, sem: undefined }, { ...b, sem: undefined, statistic: 'Reported' },
    { ...b, statistic: undefined }, { ...a1, n: 1, statistic: undefined },
    { ...a1, sd: 0, statistic: undefined }, { ...a1, statistic: 'Median' },
  ];
  assert.deepEqual(cases.filter(isIndividualMeasurement), [a1, a2, a3]);
  assert.deepEqual(recovery.filter(isIndividualMeasurement), recovery);
});

test('Results CSV round-trips sample, replicate set, statistic, uncertainty and unknowns', () => {
  const measurements = [...project.measurements,
    { ...b, id: 'extra', source: 'source, "quoted"', n: 5, sd: 0, sem: undefined },
  ];
  const result = parseMeasurementDelimitedTextDetailed(
    measurementCsv({ ...project, measurements }), project.candidates
  );
  assert.equal(result.skippedRows, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(result.rows)), measurements.map(({ id, ...row }) =>
    JSON.parse(JSON.stringify(row))));
});

test('Results CSV preserves candidate identity across ambiguous labels and ID collisions', () => {
  for (const [first, second] of [['EX-B', 'Other'], ['Twin', 'TWIN'], ['Twin', 'Twin · second']]) {
    const candidates = [{ id: 'ex-a', label: first }, { id: 'ex-b', label: second }];
    const csv = measurementCsv({ ...project, candidates, measurements: recovery });
    assert.match(csv, /\n"ex-a",/);
    const result = parseMeasurementDelimitedTextDetailed(csv, candidates);
    assert.equal(result.skippedRows, 0);
    assert.deepEqual(result.rows.map(row => row.candidateId), ['ex-a', 'ex-b']);
  }
  assert.ok(measurementCsv(project).includes('"' + project.candidates[0].label + '",'));
});

test('A summary-only bar ignores a separate raw record; Dist and Profile cannot choose between them', () => {
  const extra = { ...a1, id: 'extra', candidateId: b.candidateId, replicateSet: undefined };
  const missing = { ...project.candidates[0], id: 'missing' };
  const [left, right, empty] = measurementSeries([...project.candidates, missing], [...signal, extra]);
  assert.deepEqual(left.individuals.map(row => row.value), [0, 2, 4]);
  assert.equal(left.summary?.basis, 'Calculated mean');
  assert.equal(left.value?.mean, 2);
  assert.deepEqual(right.individuals, [extra]);
  assert.equal(right.summary?.mean, 5);
  assert.equal(right.summary?.basis, 'Reported mean');
  assert.equal(right.value, null);
  assert.equal(empty.records.length, 0);
  assert.equal(empty.value, null);
  const [multi] = measurementSeries(project.candidates, [a1, { ...a2, replicateSet: 'second' }]);
  assert.equal(multi.summary, null);
  assert.equal(multi.value, null);
  const [singleton] = measurementSeries(project.candidates, recovery);
  assert.equal(singleton.summary, null);
  assert.equal(singleton.value?.mean, 0);
  assert.equal(singleton.value?.basis, 'Individual');
});

test('Reject competing headers before any row is assigned',()=>{
  for(const header of ['id,candidate,assay,metric,value,unit','candidate,id,metric,assay,value,unit']){
    const result=parseMeasurementDelimitedTextDetailed(header+'\nC098,C099,Plate7,KD,123,nM',project.candidates);
    assert.match(result.error??'',/Conflicting/);
    assert.equal(result.rows.length,0);
  }
});

import {reconcile,repairedCopy} from './recovery';
test('Legacy recovery requires unique evidence, retains original',()=>{
 const p=structuredClone(project);
 const [a,b]=p.candidates;
 p.measurements=[{candidateId:a.id,id:'csv-1-0',metric:'Plate7',unit:'nM',kind:'EXP',value:123}];
 p.components.push({candidateId:a.id,kind:'AA',sequence:'MA',id:'lib-cmp-a',label:'Library: test'});
 const raw='id,candidate,assay,metric,value,unit,kind\n'+[a.id,b.id,'Plate7','KD',123,'nM','EXP'].join(',');
 const baseline=JSON.stringify(p);
 assert.equal(reconcile(p,raw).matches[0].proposed?.candidateId,b.id);
 assert.equal(reconcile(p,raw+'\n'+raw.split('\n')[1]).matches[0].proposed,undefined);
 assert.throws(()=>repairedCopy(p,'',new Set(['csv-1-0'])));
 const copy=repairedCopy(p,raw,new Set(['csv-1-0','lib-cmp-a']));
 assert.equal(copy.measurements[0].metric,'KD');
 assert.equal(copy.components.length,p.components.length-1);
 assert.equal(JSON.stringify(p),baseline);
});

test('Desktop timestamps and uncertainty survive CSV review',()=>{
 const id=project.candidates[0].id;
 const csv='candidate,metric,value,unit,kind,event_time,error_type,error,n,statistic\n'+id+',Signal,2,AU,Measured,2026-01-01,SD,1.2,3,mean';
 const r=parseMeasurementDelimitedTextDetailed(csv,project.candidates).rows[0];
 assert.equal(r.sd,1.2);assert.equal(r.kind,'EXP');assert.equal(r.eventTime,'2026-01-01');
 assert.match(measurementCsv({...project,measurements:[{...r,id:'1'}]}),/2026-01-01/);
 assert.equal(parseMeasurementDelimitedTextDetailed(csv.replace('SD','unknown'),project.candidates).rows.length,0);
});
