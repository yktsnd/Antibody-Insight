import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  aaPosToDnaPos,
  applyNamedVariants,
  buildDomainBands,
  calculateHumanCai,
  calculatePrimerTm,
  calculateProteinProperties,
  computeDiffPositions,
  computeRegionIdentities,
  describeMutationDelta,
  detectSequenceLiabilities,
  dnaPosToAaPos,
  findMotifMatches,
  findRestrictionSites,
  numberAntibodySequence,
  parseFastaText,
  parseGenBankText,
  parseMeasurementDelimitedText,
} from './sequenceTools';
import {
  computeStaticSap,
  findInterfaceContacts,
  mapSequenceToPdb,
  parsePdbText,
  superposePdbStructures,
} from './structuralAlignment';
import {
  createPublicMaturationProject,
  createSyntheticExampleProject,
} from './webviewData';

const ROOT = process.cwd();

test('Real 7N3G and 7N3H PDB parsing, sequence mapping, Kabsch superposition, and H-L contacts', () => {
  const pdb7n3g = fs.readFileSync(path.join(ROOT, 'public/structures/7N3G.pdb'), 'utf8');
  const pdb7n3h = fs.readFileSync(path.join(ROOT, 'public/structures/7N3H.pdb'), 'utf8');

  const parsedG = parsePdbText(pdb7n3g);
  const parsedH = parsePdbText(pdb7n3h);

  assert.ok(parsedG.chains.includes('H') && parsedG.chains.includes('L'));
  assert.ok(parsedH.chains.includes('H') && parsedH.chains.includes('L'));
  assert.ok(parsedG.residuesByChain['H'].length >= 210);
  assert.ok(parsedH.residuesByChain['H'].length >= 210);

  const project = createPublicMaturationProject();
  const c098H = project.components.find((c) => c.id === 'c098-h')!;
  const c099H = project.components.find((c) => c.id === 'c099-h')!;

  const mapG = mapSequenceToPdb(c098H.sequence, parsedG.residuesByChain['H']);
  const mapH = mapSequenceToPdb(c099H.sequence, parsedH.residuesByChain['H']);

  // Position 27: F in C098 (7N3G) -> I in C099 (7N3H)
  assert.equal(mapG.seqPosToResiKey.get(27), '27');
  assert.equal(mapH.seqPosToResiKey.get(27), '27');
  const res27G = parsedG.residuesByChain['H'].find((r) => r.resiKey === '27');
  const res27H = parsedH.residuesByChain['H'].find((r) => r.resiKey === '27');
  assert.equal(res27G?.aa1, 'F');
  assert.equal(res27H?.aa1, 'I');

  // C-terminal His-tag should remain unobserved in crystal coordinates
  assert.ok(mapG.unobservedSeqPositions.includes(229));

  // Exact rigid-body recovery test on rotated+translated 7N3G copy
  const rotatedG = pdb7n3g
    .split(/\r?\n/)
    .map((l) => {
      if (!l.startsWith('ATOM  ') && !l.startsWith('HETATM')) return l;
      const x = Number(l.slice(30, 38));
      const y = Number(l.slice(38, 46));
      const z = Number(l.slice(46, 54));
      const nx = 0.6 * x - 0.8 * y + 15.0;
      const ny = 0.8 * x + 0.6 * y - 40.0;
      const nz = z + 22.5;
      return `${l.slice(0, 30)}${nx.toFixed(3).padStart(8, ' ')}${ny.toFixed(3).padStart(8, ' ')}${nz.toFixed(3).padStart(8, ' ')}${l.slice(54)}`;
    })
    .join('\n');
  const supSelf = superposePdbStructures(pdb7n3g, 'H', rotatedG, 'H');
  assert.ok(supSelf.rmsd < 0.005, `Self-superposition RMSD must be ~0, got ${supSelf.rmsd}`);

  // Kabsch 3D superposition of 7N3G (moving) onto 7N3H (fixed) Chain H (full Fab & VH domain)
  const supFull = superposePdbStructures(pdb7n3h, 'H', pdb7n3g, 'H');
  assert.ok(supFull.pairedCount >= 200, `Expected >=200 paired CA, got ${supFull.pairedCount}`);
  assert.ok(supFull.rmsd > 0 && supFull.rmsd < 2.2, `Expected Fab RMSD < 2.2A, got ${supFull.rmsd}`);
  assert.ok(supFull.transformedPdb.includes('ATOM  '));

  const supVh = superposePdbStructures(pdb7n3h, 'H', pdb7n3g, 'H', { first: 1, last: 120 });
  assert.ok(supVh.pairedCount >= 110);
  assert.ok(supVh.rmsd > 0 && supVh.rmsd < 2.0, `Expected VH RMSD < 2.0A, got ${supVh.rmsd}`);

  // H <-> L interface contacts within 4.5 A
  const contacts = findInterfaceContacts(parsedH, 'H', 'L', mapH, 4.5);
  assert.ok(contacts.length >= 15, `Expected >=15 H-L interface residues, got ${contacts.length}`);

  // Static SAP scores
  const sap = computeStaticSap(parsedH, 'H', 'L');
  assert.ok(sap.totalPositiveSap > 5);
  assert.ok(typeof sap.scoresByResiKey['27'] === 'number');
});

test('IMGT antibody numbering, C098 vs C099 SHM region identity, and sequence analysis tools', () => {
  const project = createPublicMaturationProject();
  const c098H = project.components.find((c) => c.id === 'c098-h')!;
  const c099H = project.components.find((c) => c.id === 'c099-h')!;

  const numbered = numberAntibodySequence(c099H.sequence, 'H', 'imgt');
  const pos27 = numbered.find((r) => r.seqPos === 27)!;
  assert.equal(pos27.aa, 'I');
  assert.equal(pos27.region, 'CDR1');
  assert.equal(pos27.schemePos, '28');

  const diffs = computeDiffPositions(c099H.sequence, c098H.sequence);
  assert.ok(diffs.has(27), 'F27I must be flagged as a sequence difference');
  const bands = buildDomainBands(numbered, diffs);
  const cdr1Band = bands.find((b) => b.region === 'CDR1');
  assert.ok(cdr1Band && cdr1Band.diffCount >= 1);

  const regionRows = computeRegionIdentities(c099H, c098H, 'imgt');
  const totalMatches = regionRows.reduce((s, r) => s + r.matches, 0);
  const totalMismatches = regionRows.reduce((s, r) => s + r.mismatches, 0);
  assert.equal(totalMatches + totalMismatches, c099H.sequence.length);
  assert.ok(totalMismatches >= 6, `Expected C098 vs C099 heavy SHM >= 6, got ${totalMismatches}`);

  const motifHits = findMotifMatches(c099H.sequence, 'GITVSS');
  assert.deepEqual(motifHits, [26]);

  const props = calculateProteinProperties(c099H.sequence, 7.4);
  assert.ok(props.molecularWeightDa > 23000 && props.molecularWeightDa < 26000);
  assert.ok(props.theoreticalPi > 6.5 && props.theoreticalPi < 9.5);

  const tm = calculatePrimerTm('GAATTCGCCACCATGGACTGG');
  assert.equal(tm.length, 21);
  assert.ok(tm.tmC > 50);

  const dna = project.components.find((c) => c.id === 'c099-h-dna')!;
  const sites = findRestrictionSites(dna.sequence);
  assert.ok(sites.some((s) => s.enzyme === 'EcoRI'));
  assert.ok(sites.some((s) => s.enzyme === 'BamHI'));

  const variants = applyNamedVariants(c098H.sequence, 'Reversion test | F27I, I51M');
  assert.equal(variants[0].name, 'Reversion test');
  assert.equal(variants[0].sequence[26], 'I');
  assert.equal(variants[0].mutations.length, 2);

  const liabilities = detectSequenceLiabilities(c099H.sequence, 'H', 'imgt');
  assert.ok(liabilities.some((h) => h.code === 'Ox' && h.motif === 'M'));
  assert.equal(describeMutationDelta('D', 'N'), '−1→0');

  const fastaEntries = parseFastaText('>Test_HC\nEVQLVESGGG\nLIQPGGSLRL\n>Test_DNA\nATGGACTGGACCTGGAGGATC');
  assert.equal(fastaEntries.length, 2);
  assert.equal(fastaEntries[0].kind, 'AA');
  assert.equal(fastaEntries[1].kind, 'DNA');

  // Bidirectional DNA <-> AA mapping & CAI
  const dnaPos27 = aaPosToDnaPos(dna, 27, c099H.sequence);
  assert.ok(dnaPos27 !== null && dnaPos27 > 60);
  const mappedBack = dnaPosToAaPos(dna, dnaPos27!, c099H.sequence);
  assert.equal(mappedBack?.aaPos, 27);
  assert.equal(mappedBack?.aa, 'I');
  const cai = calculateHumanCai(dna.sequence.slice(66, 66 + 354));
  assert.ok(cai > 0.7 && cai <= 1.0, `Expected high human CAI, got ${cai}`);

  // GenBank & delimited measurement parsing
  const gbSample = `LOCUS       TestPlasmid 12 bp ds-DNA circular\nFEATURES\n     CDS             1..9\n                     /label="Reporter CDS"\nORIGIN\n        1 ATGGCTTAA\n//`;
  const gbParsed = parseGenBankText(gbSample);
  assert.equal(gbParsed?.circular, true);
  assert.equal(gbParsed?.sequence, 'ATGGCTTAA');
  assert.equal(gbParsed?.features[0].label, 'Reporter CDS');

  const csvRows = parseMeasurementDelimitedText(
    'candidate,metric,value,unit,kind\nC098,Titer,145,mg/L,EXP\nC099,Titer,210,mg/L,EXP',
    project.candidates
  );
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[1].candidateId, 'c099');
  assert.equal(csvRows[1].value, 210);
});

test('Bundled TAP-2 reference dataset, derived Fv metrics, and Synthetic example fixture integrity', () => {
  const tapJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/references/tap2-clinical-stage.aipref.json'), 'utf8')
  );
  assert.ok(Array.isArray(tapJson.distributions));
  const cdrLenDist = tapJson.distributions.find((d: { metric: string }) =>
    d.metric === 'Total CDR Length'
  );
  const sfvcspDist = tapJson.distributions.find((d: { metric: string }) =>
    d.metric === 'SFvCSP'
  );
  assert.ok(cdrLenDist && cdrLenDist.members.length === 664);
  assert.ok(sfvcspDist && sfvcspDist.members.length === 664);

  const pub = createPublicMaturationProject();
  const c098Sfvcsp = pub.measurements.find(
    (m) => m.candidateId === 'c098' && m.metric === 'SFvCSP'
  );
  const c099Sfvcsp = pub.measurements.find(
    (m) => m.candidateId === 'c099' && m.metric === 'SFvCSP'
  );
  const c099Pi = pub.measurements.find(
    (m) => m.candidateId === 'c099' && m.metric === 'VH pI'
  );
  assert.ok(c098Sfvcsp && c098Sfvcsp.value > -6 && c098Sfvcsp.value < 12.4);
  assert.ok(c099Sfvcsp && c099Sfvcsp.value > -6 && c099Sfvcsp.value < 12.4);
  assert.ok(c099Pi && c099Pi.value > 4 && c099Pi.value < 10);

  const syn = createSyntheticExampleProject();
  assert.equal(syn.candidates.length, 2);
  const plasmid = syn.components.find((c) => c.id === 'ex-a-plasmid')!;
  assert.equal(plasmid.circular, true);
  assert.equal(plasmid.features?.[0].strand, -1);
});
