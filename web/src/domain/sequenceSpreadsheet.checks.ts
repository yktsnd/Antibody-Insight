import assert from 'node:assert/strict';
import test from 'node:test';
import { sequenceSpreadsheet } from './sequenceSpreadsheet';
import type { ProjectDataset } from './webviewTypes';

const project: ProjectDataset = {
  id: 'p', title: 'Test', subtitle: '', note: '', defaultComponentId: 'old', defaultPosition: 1,
  defaultMetric: '', candidates: [{ id: 'c1', label: 'Existing' }],
  components: [{ id: 'old', candidateId: 'c1', label: 'Original', kind: 'AA', sequence: 'ACD' }],
  measurements: [], structures: [],
};
const header = 'candidate,component,kind,sequence';

test('Windows template imports explicit records for new and uniquely named existing candidates', () => {
  const before = structuredClone(project);
  const result = sequenceSpreadsheet('\ufeff"candidate","component","kind","sequence"\r\n' +
    'Existing,Heavy chain,AA,ac d\r\n"New, A","Light ""chain""",AA,EFG\r\n"New, A",Plasmid,DNA,acgtn\r\n', project)!;
  assert.deepEqual(result.candidates.map(c => c.label), ['New, A']);
  assert.deepEqual(result.components.map(c => [c.candidateId, c.label, c.kind, c.sequence]), [
    ['c1', 'Heavy chain', 'AA', 'ACD'], [result.candidates[0].id, 'Light "chain"', 'AA', 'EFG'],
    [result.candidates[0].id, 'Plasmid', 'DNA', 'ACGTN'],
  ]);
  assert.equal(new Set(result.components.map(c => c.id)).size, 3);
  assert.deepEqual(project, before);
});

test('measurement CSV and unrelated files are left to their own importer', () => {
  assert.equal(sequenceSpreadsheet('candidate,metric,value,unit,kind\nExisting,IC50,0,nM,EXP', project), undefined);
  assert.equal(sequenceSpreadsheet('position,metric,unit\n1,Charge,e', project), undefined);
});

test('rejects malformed templates, rows, kinds and invalid sequences atomically', () => {
  for (const text of [
    'candidate,kind,component,sequence\nA,AA,H,ACD',
    header + '\nA,H,AA', header + '\nA,H,aa,ACD', header + '\nA,H,DNA,ACGE',
    header + '\nA,H,AA,AC-\n', header + '\n,H,AA,ACD', header + '\nA,,AA,ACD',
    header + '\nA,H,AA,"ACD', header + '\n',
  ]) assert.throws(() => sequenceSpreadsheet(text, project));
  assert.deepEqual(project.components.map(c => c.id), ['old']);
});

test('rejects duplicate components and ambiguous candidate names', () => {
  assert.throws(() => sequenceSpreadsheet(header + '\nExisting,Original,AA,ACD', project), /duplicate component/);
  assert.throws(() => sequenceSpreadsheet(header + '\nNew,H,AA,ACD\nNew,h,DNA,ACG', project), /duplicate component/);
  assert.throws(() => sequenceSpreadsheet(header + '\nexisting,H,AA,ACD', project), /ambiguous candidate/);
  const ambiguous = { ...project, candidates: [...project.candidates, { id: 'c2', label: 'Existing' }] };
  assert.throws(() => sequenceSpreadsheet(header + '\nExisting,H,AA,ACD', ambiguous), /ambiguous candidate/);
});

test('preserves multiline quoted labels and avoids existing ID collisions', () => {
  const p = { ...project, candidates: [...project.candidates, { id: 'sheet-candidate-1', label: 'Other' }] };
  const result = sequenceSpreadsheet(header + '\n"New\nname",H,AA,ACDEFGHIKLMNPQRSTVWYBXZJUO*', p)!;
  assert.equal(result.candidates[0].label, 'New\nname');
  assert.notEqual(result.candidates[0].id, 'sheet-candidate-1');
  assert.equal(result.components[0].sequence, 'ACDEFGHIKLMNPQRSTVWYBXZJUO*');
});
