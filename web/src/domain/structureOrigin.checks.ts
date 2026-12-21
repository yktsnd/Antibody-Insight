import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPublicMaturationProject,
  isProjectDataset,
  normalizeStructureOrigins,
  structureOriginLabel,
} from './webviewData';
import type { StructureBinding } from './webviewTypes';

test('Legacy local PDB imports have unknown origin unless explicitly reported', () => {
  const project = createPublicMaturationProject();
  const original = project.structures[0];
  const legacy: StructureBinding = { ...original, id: 'str-imp-123', pdbUrl: 'mem://imported-123.pdb', origin: 'Experimental' };
  const dropped: StructureBinding = { ...legacy, id: 'str-drop-123', pdbUrl: 'mem://drop-123.pdb' };
  const declared: StructureBinding = { ...legacy, id: 'str-imp-456', originDeclared: true };
  const normalized = normalizeStructureOrigins({ ...project, structures: [legacy, dropped, declared, original] });
  assert.deepEqual(normalized.structures.map(s => s.origin), ['Unknown', 'Unknown', 'Experimental', original.origin]);
  assert.equal(structureOriginLabel(normalized.structures[0]), 'Unknown');
  assert.equal(structureOriginLabel(normalized.structures[2]), 'Experimental (user reported)');
  assert.equal(normalizeStructureOrigins(normalized), normalized);
  assert.equal(legacy.origin, 'Experimental');
});

test('Unknown and user-reported origins survive project JSON validation and reopening', () => {
  const project = createPublicMaturationProject();
  const base = project.structures[0];
  for (const origin of ['Unknown', 'Experimental', 'Predicted'] as const) {
    const binding: StructureBinding = {
      ...base, id: 'str-imp-123', pdbUrl: 'mem://imported-123.pdb',
      embeddedPdb: 'ATOM local fixture', origin, originDeclared: origin !== 'Unknown',
    };
    const saved = JSON.parse(JSON.stringify({ ...project, structures: [binding] }));
    assert.equal(isProjectDataset(saved), true);
    const reopened = normalizeStructureOrigins(saved).structures[0];
    assert.equal(reopened.origin, origin);
    assert.equal(reopened.embeddedPdb, binding.embeddedPdb);
    assert.equal(structureOriginLabel(reopened), origin === 'Unknown' ? 'Unknown' : `${origin} (user reported)`);
  }
  assert.equal(isProjectDataset({ ...project, structures: [{ ...base, origin: 'Inferred' }] }), false);
  assert.equal(isProjectDataset({ ...project, structures: [{ ...base, originDeclared: 'yes' }] }), false);
});
