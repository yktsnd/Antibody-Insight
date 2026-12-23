import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {coordinateKey,coordinateSource} from './coordinateSource';
import { boundStructure, candidatePosition, referenceForComponent, resolveCandidateComponent } from './candidateSelection';
import { createPublicMaturationProject, createSyntheticExampleProject } from './webviewData';
import { bookmarkPlot, overlayForPair, resolveBookmarkPlot, restoreWorkspaceSelection, workspaceIdentity } from './workspaceSelection';
import type { SequenceComponent } from './webviewTypes';

const records = createPublicMaturationProject().components;
const byId = (id: string) => records.find(c => c.id === id)!;

test('Parent and Plot selection keeps the exact current record or the corresponding component in either direction', () => {
  for (const role of ['h', 'l', 'h-dna']) {
    const a = byId('c098-' + role);
    const b = byId('c099-' + role);
    for (const [current, target] of [[a, b], [b, a]]) {
      assert.equal(resolveCandidateComponent(records, current, current.candidateId), current);
      assert.equal(resolveCandidateComponent(records, current, target.candidateId), target);
      assert.equal(resolveCandidateComponent([...records].reverse(), current, target.candidateId), target);
    }
  }
});

test('Exact type and label are preferred; a renamed H or L requires an unambiguous role', () => {
  const a = byId('c098-l');
  const b = { ...byId('c099-l'), label: 'LC' };
  const other = { ...b, id: 'other', label: 'Other LC' };
  const named = { ...b, label: a.label };
  assert.equal(resolveCandidateComponent([a, b], a, 'c099'), b);
  assert.equal(resolveCandidateComponent([a, b], b, 'c098'), a);
  assert.equal(resolveCandidateComponent([a, named, other], a, 'c099'), named);
  assert.equal(resolveCandidateComponent([a, b, other], a, 'c099'), undefined);
  assert.equal(resolveCandidateComponent([a, b, other], other, 'c098'), undefined);
  assert.equal(resolveCandidateComponent([a, named, { ...named, id: 'dup' }], a, 'c099'), undefined);
  assert.equal(resolveCandidateComponent([a, b, { ...named, id: 'bad', chainRole: 'H' }], a, 'c099'), undefined);
  assert.equal(resolveCandidateComponent(records, a, 'not-a-candidate'), undefined);
});

test('DNA and untyped components never fall through to the first record or a generic role', () => {
  const parts = createSyntheticExampleProject().components;
  const dna = parts.find(c => c.id === 'ex-a-rep')!;
  const reporter = parts.find(c => c.id === 'ex-b-rep')!;
  const other = parts.find(c => c.id === 'ex-a-plasmid')!;
  assert.equal(resolveCandidateComponent(parts, dna, 'ex-b'), reporter);
  assert.equal(resolveCandidateComponent(parts, reporter, 'ex-a'), dna);
  assert.equal(resolveCandidateComponent(parts, other, 'ex-b'), undefined);
  assert.equal(resolveCandidateComponent([dna, { ...reporter, kind: 'AA' }], dna, 'ex-b'), undefined);
  const unlabeled = { ...dna, label: '', chainRole: undefined };
  assert.equal(resolveCandidateComponent([unlabeled, { ...reporter, label: '', chainRole: undefined }], unlabeled, 'ex-b'), undefined);
  const conflict = records.map(c => c.id === 'c099-h-dna' ? { ...c, linkedProteinComponentId: 'c099-l' } : c);
  assert.equal(resolveCandidateComponent(conflict, byId('c098-h-dna'), 'c099'), undefined);
});

test('Automatic reference follows the current candidate pair, not another generic plasmid', () => {
  const all = createSyntheticExampleProject().components;
  const get = (id: string) => all.find(c => c.id === id)!;
  const a = get('ex-a-rep'), b = get('ex-b-rep');
  assert.equal(referenceForComponent(all, get('ex-a-pep'), a, get('ex-b-pep')), b);
  assert.equal(referenceForComponent(all, a, b, b), a);
  assert.equal(referenceForComponent(all, a, get('ex-a-plasmid'), b), undefined);
  assert.equal(referenceForComponent(all, get('ex-a-pep'), get('ex-a-plasmid'), get('ex-b-pep')), undefined);
  assert.equal(referenceForComponent(all, a, b, get('ex-a-plasmid')), get('ex-a-plasmid'));
});

test('A missing structure never falls through to a sibling, even on identical sequences', () => {
  const { structures } = createPublicMaturationProject();
  const light = byId('c098-l');
  assert.equal(boundStructure(structures, light)?.chain, 'L');
  assert.equal(boundStructure(structures, { ...light, id: 'unbound-duplicate' }), undefined);
  assert.equal(boundStructure(structures, { ...light, candidateId: 'c099' }), undefined);
  assert.equal(boundStructure(structures, byId('c098-h-dna')), undefined);
});

test('Candidate navigation transfers a uniquely aligned position, never a gap, tie or mismatched chain', () => {
  const a: SequenceComponent = { id: 'a', candidateId: 'A', kind: 'AA', label: 'Sample', sequence: 'ACDEFG' };
  const b: SequenceComponent = { ...a, id: 'b', candidateId: 'B', sequence: 'ACDMEFG' };
  assert.equal(candidatePosition(a, b, 4, 'imgt'), 5);
  assert.equal(candidatePosition(b, a, 5, 'imgt'), 4);
  assert.equal(candidatePosition(b, a, 4, 'imgt'), null);
  assert.equal(candidatePosition({ ...a, sequence: 'AAAA' }, { ...b, sequence: 'AAA' }, 2, 'imgt'), null);
  assert.equal(candidatePosition(byId('c098-l'), byId('c099-h'), 27, 'imgt'), null);
});

const sample = createSyntheticExampleProject();
for (const binding of sample.structures) binding.embeddedPdb = fs.readFileSync('public'+binding.pdbUrl,'utf8');

test('Reload requires the exact dataset, not just a reusable project or component ID', async () => {
  const plot = { plotStyle: 'dist', measureMode: 'SD', profileScope: 'all', logX: false, logY: false,
    showTapOverlay: true, xRow: -1, yRow: 2 };
  const selection = { componentId: 'ex-b-pep', compareId: 'ex-a-pep', position: 2, rangeAnchor: 1, scheme: 'imgt', plot };
  const raw = JSON.stringify({ digest: await workspaceIdentity(sample), ...selection });
  const stored = { getItem: () => raw };
  assert.deepEqual(await restoreWorkspaceSelection(structuredClone(sample), stored), selection);
  const differentRecord = structuredClone(sample);
  differentRecord.components.find(c => c.id === selection.componentId)!.sequence = 'MA';
  assert.equal(await restoreWorkspaceSelection(differentRecord, stored), undefined);
  const differentValue = structuredClone(sample);
  differentValue.measurements[2].value++;
  assert.equal(await restoreWorkspaceSelection(differentValue, stored), undefined);
});

test('Missing or corrupt selection, invalid position, mismatched reference or invalid axis uses project defaults', async () => {
  const view = { digest: await workspaceIdentity(sample), componentId: 'ex-b-pep', compareId: 'ex-a-pep', position: 1, scheme: 'imgt' };
  for (const patch of [
    { rangeAnchor: 1 }, { rangeAnchor: 0 }, { rangeAnchor: 1.5 }, { rangeAnchor: 1000 },
    { componentId: 'missing' }, { position: 0 }, { position: 1000 }, { position: 1.5 },
    { compareId: 'ex-b-pep' }, { compareId: 'ex-a-rep' }, { plot: { yRow: 1000 } },
  ]) {
    const getItem = () => JSON.stringify({ ...view, ...patch });
    assert.equal(await restoreWorkspaceSelection(sample, { getItem }), undefined);
  }
  assert.equal(await restoreWorkspaceSelection(sample, { getItem: () => '{' }), undefined);
  assert.equal(await restoreWorkspaceSelection(sample, { getItem: () => null }), undefined);
});

test('Bookmarks follow both series across row changes and reject a missing source or changed chain', async () => {
  const base = sample.measurements[0];
  const project = {...sample, measurements:['Input','Input','Output','Output'].map((metric,i) => ({
    ...base, metric, id:String(i), source:i%2 ? 'Source B' : 'Source A', conditions:'Lab test', value:i,
  }))};
  const view = { plotStyle:'dist', measureMode:'SEM', profileScope:'all', logX:true, logY:false,
    showTapOverlay:false, xRow:1, yRow:2 } as const;
  const id = project.components[0].id;
  const saved = await bookmarkPlot(project,id,undefined,view);
  assert.doesNotMatch(JSON.stringify(saved),/Source B|Lab test/);
  const shuffled = structuredClone(project);
  shuffled.measurements.reverse();
  assert.deepEqual(await resolveBookmarkPlot(shuffled,id,undefined,saved),{...view,xRow:2,yRow:1});
  for (const key of ['source','unit','conditions','metric','kind'] as const) {
    const changed = structuredClone(project);
    Object.assign(changed.measurements[1],{[key]:'other'});
    assert.equal(await resolveBookmarkPlot(changed,id,undefined,saved),undefined);
  }
  shuffled.components[0].sequence += 'A';
  assert.equal(await resolveBookmarkPlot(shuffled,id,undefined,saved),undefined);
  const empty = {...project,measurements:[]};
  const prior = await bookmarkPlot(empty,id,undefined,{...view,xRow:-1,yRow:-1});
  assert.equal(await resolveBookmarkPlot(project,id,undefined,prior),null);
  assert.equal(await resolveBookmarkPlot(project,id,undefined,{...saved,y:null}),undefined);
});

test('Overlay restoration checks both models and never transfers author bounds to a different chain', async () => {
  const project = createPublicMaturationProject();
  for (const binding of project.structures) binding.embeddedPdb = fs.readFileSync('public'+binding.pdbUrl,'utf8');
  const fixed = project.structures.find(s => s.componentId === 'c099-h')!.id;
  const moving = project.structures.find(s => s.componentId === 'c098-h')!.id;
  const overlay = {fixed,moving,first:'10',last:'60',layout:'parallel'} as const;
  assert.equal(overlayForPair(overlay,fixed,moving),overlay);
  assert.equal(overlayForPair(overlay,moving,fixed),undefined);
  assert.equal(overlayForPair(overlay,fixed,'other'),undefined);
  assert.equal(overlayForPair({...overlay,first:'bad'},fixed,moving),undefined);
  const unbounded = {...overlay,first:'',last:''};
  assert.deepEqual(overlayForPair(unbounded,moving,fixed),{...unbounded,fixed:moving,moving:fixed});
  const view = {plotStyle:'dist',measureMode:'SD',profileScope:'all',logX:false,logY:false,
    showTapOverlay:true,xRow:-1,yRow:0} as const;
  const saved = await bookmarkPlot(project,'c099-h','c098-h',view,overlay);
  assert.deepEqual(await resolveBookmarkPlot(project,'c099-h','c098-h',saved),view);
  project.structures.find(s=>s.id===moving)!.chain = 'L';
  assert.equal(await resolveBookmarkPlot(project,'c099-h','c098-h',saved),undefined);
});

test('Viewer and verifier share one local response, retry failures and never fetch an imported URL',async t => {
  const project = createSyntheticExampleProject();
  const binding = project.structures[0];
  const raw = fs.readFileSync('public'+binding.pdbUrl);
  let requests = 0;
  t.mock.method(globalThis,'fetch',async () => ++requests === 1
    ? new Response('missing',{status:404}) : new Response(raw));
  for (const pdbUrl of ['https://example.invalid/a.pdb','/structures/../other.pdb','/structures/x.pdb?secret']) {
    await assert.rejects(coordinateSource({...binding,pdbUrl}));
  }
  assert.equal(requests,0);
  await assert.rejects(coordinateSource(binding));
  const [loaded,key] = await Promise.all([coordinateSource(binding),coordinateKey(project,binding.componentId)]);
  assert.equal(requests,2);
  assert.equal(loaded.text,raw.toString());
  assert.equal(key,(await loaded.digest)+'.');
  const changed = {...binding,embeddedPdb:loaded.text+'REMARK different'};
  assert.notEqual(await (await coordinateSource(changed)).digest,await loaded.digest);
  assert.equal(requests,2);
});
