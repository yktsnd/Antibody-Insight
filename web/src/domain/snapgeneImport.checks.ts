import assert from 'node:assert/strict';
import test from 'node:test';
import { snapgeneToGenbank as nativeRead } from './snapgeneImport';
const edge=(globalThis as typeof globalThis & {readInEdge?:typeof nativeRead}).readInEdge;
const snapgeneToGenbank=edge??nativeRead;


// Normal and boundary cases for local read-only import. XML cases run in a browser
// with DOMParser. The fixture contains only synthetic, nonfunctional sequence.
function packet(type: number, data: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(5 + data.length);
  bytes[0] = type;
  new DataView(bytes.buffer).setUint32(1, data.length, false);
  bytes.set(data, 5);
  return bytes;
}
const encode = (s: string) => new TextEncoder().encode(s);
const cookie = packet(9, new Uint8Array([...encode('SnapGene'), 0, 1, 0, 1, 0, 1]));
function file(...parts: Uint8Array[]): File {
  return new File(parts.map(p => p.slice().buffer), 'fixture.dna');
}
const dna = (circular = true) => packet(0, new Uint8Array([+circular, ...encode('ACGTRYSWKMBDHVN')]));

test('preserves the supplied sequence and topology', async () => {
  const result = await snapgeneToGenbank(file(cookie, dna()));
  assert.match(result, /LOCUS\s+fixture\s+15 bp\s+DNA\s+circular/);
  assert.match(result, /1 acgtryswkm bdhvn/);
  assert.match(await snapgeneToGenbank(file(cookie, dna(false))), /15 bp\s+DNA\s+linear/);
});

test('rejects invalid cookies, truncated packets, duplicate DNA and invalid bases', async () => {
  await assert.rejects(snapgeneToGenbank(file(dna())), /SnapGene file/);
  await assert.rejects(snapgeneToGenbank(file(cookie, dna().slice(0, -1))), /Truncated/);
  await assert.rejects(snapgeneToGenbank(file(cookie, dna(), dna())), /one SnapGene DNA/);
  await assert.rejects(snapgeneToGenbank(file(cookie, packet(0, new Uint8Array([0, ...encode('AX')])))), /Invalid SnapGene DNA/);
  await assert.rejects(snapgeneToGenbank(file(cookie, dna(), packet(10, encode('<!DOCTYPE Features><Features/>')))), /XML declaration/);
});

test('retains joined, reverse, origin-spanning features and source qualifiers', { skip: !edge && typeof DOMParser === 'undefined' }, async () => {
  const features = '<Features><Feature name="Example" type="misc_feature" directionality="2">' +
    '<Segment range="13-3"/><Segment range="6-8"/><Q name="note"><V text="A &amp; B"/></Q>' +
    '</Feature></Features>';
  const result = await snapgeneToGenbank(file(cookie, dna(), packet(10, encode(features))));
  assert.match(result, /complement\(join\(13\.\.15,1\.\.3,6\.\.8\)\)/);
  assert.match(result, /\/label="Example"/);
  assert.match(result, /\/note="A & B"/);
});

test('rejects out-of-bounds annotations instead of clipping them', { skip: !edge && typeof DOMParser === 'undefined' }, async () => {
  const features = '<Features><Feature type="CDS"><Segment range="1-16"/></Feature></Features>';
  await assert.rejects(snapgeneToGenbank(file(cookie, dna(), packet(10, encode(features)))), /outside the sequence/);
});
