import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { alignSequences, mappedPosition, comparisonReadout } from './alignment';
import { initializeNumberingEngine, numberAntibodySequence } from './sequenceTools';
import { createPublicMaturationProject } from './webviewData';
import type { SequenceComponent } from './webviewTypes';

await initializeNumberingEngine(fs.readFileSync('src/vendor/immunum/immunum_bg.wasm'));

const record = (id: string, sequence: string): SequenceComponent =>
  ({ id, candidateId: id, kind: 'AA', label: 'Same label', chainRole: 'H', sequence });

test('Stack aligns each record to the base; columns are not physical coordinates', () => {
  const stack = alignSequences(record('base', 'ACDEFG'), [record('ins', 'ACDMEFG'), record('del', 'ACDFG')], 'imgt');
  assert.equal(stack.error, undefined);
  assert.equal(stack.method, 'Pairwise');
  assert.deepEqual(stack.tracks.map(t => t.component.id), ['base', 'ins', 'del']);
  assert.deepEqual(stack.tracks.map(t => t.positions), [
    [1, 2, 3, null, 4, 5, 6],
    [1, 2, 3, 4, 5, 6, 7],
    [1, 2, 3, null, null, 4, 5],
  ]);
  assert.deepEqual([...stack.diffColumns], [3, 4]); // zero-based display indices
  assert.deepEqual([...stack.diffPositions], [4]); // only real base residues
  assert.equal(mappedPosition(stack, 1, 4), 5);
  assert.equal(mappedPosition(stack, 2, 4), null);
  assert.equal(mappedPosition(stack, 2, 5), 4);
  assert.equal(mappedPosition(stack, 1, 7), null);
});

test('N/C-terminal insertions and shared insertion columns keep every original residue', () => {
  const stack = alignSequences(record('base', 'ACDEFG'), [
    record('long', 'MACDQQEFGY'), record('short', 'ACDQEFG'), record('same', 'ACDEFG'),
  ], 'imgt');
  assert.deepEqual(stack.tracks.map(t => t.positions.map(p => p === null ? '-' : t.component.sequence[p - 1]).join('')),
    ['-ACD--EFG-', 'MACDQQEFGY', '-ACDQ-EFG-', '-ACD--EFG-']);
  assert.deepEqual([...stack.diffPositions], []);
  assert.deepEqual([...stack.diffColumns], [0, 4, 5, 9]);
  assert.equal(mappedPosition(stack, 2, 5), 6);
});

test('Ambiguous paths block transfer for the affected track, not direct inspection of others', () => {
  const stack = alignSequences(record('base', 'AAAA'), [record('tie', 'AAA'), record('unique', 'AAEA')], 'imgt');
  assert.equal(stack.tracks[1].unique, false);
  assert.equal(mappedPosition(stack, 1, 2), null);
  assert.equal(mappedPosition(stack, 2, 3), 3);
});

test('Numbered comparison respects IMGT and Kabat keys, including shifted sequence positions', () => {
  const components = createPublicMaturationProject().components;
  const a = components.find(c => c.id === 'c098-h')!;
  const b = components.find(c => c.id === 'c099-h')!;
  const shifted = { ...b, id: 'shifted', sequence: 'MM' + b.sequence };
  for (const scheme of ['imgt', 'kabat'] as const) {
    const stack = alignSequences(a, [shifted, b], scheme);
    assert.equal(stack.method, scheme.toUpperCase());
    assert.equal(mappedPosition(stack, 1, 27), 29);
    assert.equal(mappedPosition(stack, 2, 27), 27);
    assert.ok(stack.diffPositions.has(27));
    const left = numberAntibodySequence(a.sequence, 'H', scheme);
    const right = numberAntibodySequence(shifted.sequence, 'H', scheme);
    for (const row of left.filter(r => r.schemePos)) {
      const pos = mappedPosition(stack, 1, row.seqPos);
      assert.ok(pos);
      assert.equal(right[pos - 1].schemePos, row.schemePos);
    }
  }
});

test('DNA uses the same gapped mapping; incompatible or oversized comparisons never use raw offsets', () => {
  const dna = (id: string, sequence: string): SequenceComponent => ({ id, candidateId: id, kind: 'DNA', label: 'DNA', sequence });
  const pair = alignSequences(dna('a', 'ACGT'), [dna('b', 'ACTGT')], 'imgt');
  assert.deepEqual(pair.tracks[0].positions, [1, 2, null, 3, 4]);
  assert.equal(mappedPosition(pair, 1, 3), 4);
  const many = 'A'.repeat(2001);
  for (const other of [dna('b', 'ACGT'), { ...record('k', 'MLE'), chainRole: 'L' as const },
    record('b', many + 'M'), record('b', ''), record('b', 'M'.repeat(20001))]) {
    const result = alignSequences(record('a', many), [other], 'imgt');
    assert.ok(result.error);
    assert.equal(result.tracks.length, 1);
    assert.equal(result.diffColumns.size, 0);
    assert.equal(mappedPosition(result, 1, 1), null);
  }
});

test('Adding an unnumbered record cannot move an existing numbered gap or change its 3D target', () => {
  const components = createPublicMaturationProject().components;
  const base = components.find(c => c.id === 'c098-h')!;
  const c099 = components.find(c => c.id === 'c099-h')!;
  const ref = { ...c099, sequence: c099.sequence.slice(0, 26) + c099.sequence.slice(27) };
  const short = record('short', 'ACDMEFG');
  const selected = alignSequences(base, [ref], 'imgt');
  const mixed = alignSequences(base, [ref, short], 'imgt');
  const reordered = alignSequences(base, [short, ref], 'imgt');
  const window = (stack: typeof selected, index: number) =>
    [27, 28, 29, 30].map(p => mappedPosition(stack, index, p));
  assert.deepEqual(window(selected, 1), [27, 28, 29, null]);
  assert.deepEqual(window(mixed, 1), window(selected, 1));
  assert.deepEqual(window(reordered, 2), window(selected, 1));
  assert.deepEqual(reordered.tracks.map(t => t.component.id), ['c098-h', 'short', 'c099-h']);
  assert.equal(mixed.method, 'IMGT + pairwise');
  for (const [i, item] of [ref, short].entries()) {
    const single = alignSequences(base, [item], 'imgt');
    const columns = (stack: typeof single, track: number) => stack.tracks[0].positions
      .map((p, n) => [p, stack.tracks[track].positions[n]])
      .filter(([l, r]) => l !== null || r !== null);
    assert.deepEqual(columns(mixed, i + 1), columns(single, 1));
    assert.equal(mixed.tracks[i + 1].unique, single.tracks[1].unique);
  }
});

test('Track, computation and display limits also cover cheap identical and cumulative comparisons', () => {
  const dna = (id: string, n: number): SequenceComponent =>
    ({ id, candidateId: id, kind: 'DNA', label: 'DNA', sequence: 'A'.repeat(n) });
  const others = (count: number, n: number) => Array.from({ length: count }, (_, i) => dna(String(i), n));
  assert.ok(alignSequences(dna('base', 10), others(24, 10), 'imgt').error);
  assert.ok(alignSequences(dna('base', 2000), others(23, 2000), 'imgt').error);
  assert.ok(alignSequences(dna('base', 2000), others(3, 1999), 'imgt').error);
  assert.ok(alignSequences(dna('base', 4), [dna('ref', 4), dna('ref', 5)], 'imgt').error);
  const allowed = alignSequences(dna('base', 20000), others(1, 20000), 'imgt');
  assert.equal(allowed.error, undefined);
  assert.equal(mappedPosition(allowed, 1, 20000), 20000);
});

test('Comparison readout distinguishes gaps, ambiguity, missing coordinates and author insertions', () => {
  const base = record('base','ACDEFG');
  const gap = alignSequences(base,[record('del','ACDFG')],'imgt');
  const coordinate = {chain:'L',resiKey:'10A',aa1:'Y'};
  assert.equal(comparisonReadout(gap,4,coordinate),'Alignment gap');
  assert.equal(comparisonReadout(gap,5),'Seq F4 · No mapped coordinates');
  assert.equal(comparisonReadout(gap,5,coordinate),'Seq F4 · PDB L:10A (Y)');
  assert.equal(comparisonReadout(gap,7,coordinate),'Correspondence unavailable');
  const tie = alignSequences(record('a','AAAA'),[record('b','AAA')],'imgt');
  assert.equal(comparisonReadout(tie,2,coordinate),'Correspondence unavailable');
});
