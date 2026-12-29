import {translationTrack,substitution,profileRegions} from './translationTrack';
import './measurementPlotTrace.checks';
import './comparisonEvidence.test';
import './receiptReview.test';
import './decisions.checks';
import './sequenceSpreadsheet.checks';
import './xlsxImport.checks';
import './snapgeneImport.checks';
import './visibleCandidateCsv.checks';
import { encodeView, decodeView, viewLimit } from './sharedView';
import './structureOrigin.checks';
import './atlas.checks';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import './measurementDisplay.checks';
import './plotValueState.checks';
import './alignment.checks';
import './candidateSelection.checks';
import {
  aaPosToDnaPos,
  mappedCodon,
  applyNamedVariants,
  areComponentsComparable, comparisonChoices,
  buildDomainBands,
  calculateHumanCai,
  calculatePrimerTm,
  calculateProteinProperties,
  computeNumberedDiffPositions,
  computeDiffPositions,
  computeRegionIdentities,
  describeMutationDelta,
  detectSequenceLiabilities,
  dnaPosToAaPos,
  findRestrictionSites,
  findMotifMatches,
  getCodingSequence,
  mapPositionOnComponentSwitch,
  numberAntibodySequence,
  initializeNumberingEngine,
  parseFastaText, invalidFastaRecords,
  parseGenBankText,
  parseMeasurementDelimitedText,
  parseMeasurementDelimitedTextDetailed,
  translateDna,
} from './sequenceTools';
import {
  computeStaticSap,
  findInterfaceContacts,
  mapSequenceToPdb,
  parsePdbText,
  superposePdbStructures,
} from './structuralAlignment';
import {
  buildFastaImportBatch,
  classifyTapValue,
  createPublicMaturationProject,
  createSyntheticExampleProject,
  findComparableTapDistribution,
  getMetricGlossaryEntry,
  groupMeasurementsByContext,
  inferFastaChainMetadata,
  isProjectDataset,
  sortedDistributionValues,
  summarizeMeasurementRows,
} from './webviewData';

const ROOT = process.cwd();
await initializeNumberingEngine(
  fs.readFileSync(path.join(ROOT, 'src/vendor/immunum/immunum_bg.wasm'))
);

// The real comparison fixture requires the WASM numbering engine above.
await import('./comparisonRows.checks');

function pdbAtomLine(
  serial: number, name: string, altLoc: string, resn: string, chain: string,
  resi: number, x: number, occupancy: number, element = 'C'
): string {
  return `ATOM  ${String(serial).padStart(5)} ${name.padStart(4)}${altLoc || ' '}${resn.padStart(3)} ${chain}${String(resi).padStart(4)}    ${x.toFixed(3).padStart(8)}${'0.000'.padStart(8)}${'0.000'.padStart(8)}${occupancy.toFixed(2).padStart(6)}${'20.00'.padStart(6)}          ${element.padStart(2)}`;
}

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

  assert.equal(mapSequenceToPdb(c099H.sequence,parsedH.residuesByChain['H'],true).seqPosToResiKey.get(27),'27');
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
  assert.ok(supSelf.rmsd !== null && supSelf.rmsd < 0.005, `Self-superposition RMSD must be ~0, got ${supSelf.rmsd}`);

  // Kabsch 3D superposition of 7N3G (moving) onto 7N3H (fixed) Chain H (full Fab & VH domain)
  const supFull = superposePdbStructures(pdb7n3h, 'H', pdb7n3g, 'H');
  assert.ok(supFull.pairedCount >= 200, `Expected >=200 paired CA, got ${supFull.pairedCount}`);
  assert.ok(supFull.rmsd !== null && supFull.rmsd > 0 && supFull.rmsd < 2.2, `Expected Fab RMSD < 2.2A, got ${supFull.rmsd}`);
  assert.ok(supFull.transformedPdb.includes('ATOM  '));

  const supVh = superposePdbStructures(pdb7n3h, 'H', pdb7n3g, 'H', { first: 1, last: 120 });
  assert.ok(supVh.pairedCount >= 110);
  assert.ok(supVh.rmsd !== null && supVh.rmsd > 0 && supVh.rmsd < 2.0, `Expected VH RMSD < 2.0A, got ${supVh.rmsd}`);

  // H <-> L interface contacts within 4.5 A
  const contacts = findInterfaceContacts(parsedH, 'H', 'L', mapH, 4.5);
  assert.ok(contacts.length >= 15, `Expected >=15 H-L interface residues, got ${contacts.length}`);

  // Static SAP scores
  const sap = computeStaticSap(parsedH, 'H', c099H.sequence, mapH, 'L');
  assert.ok(sap.totalPositiveSap > 0);
  assert.ok(sap.scoredPositions > 0);
  assert.ok(typeof sap.scoresByResiKey['27'] === 'number');
});

test('PDB alternate locations, B-only conformers, and model boundaries', () => {
  const pdb = [
    pdbAtomLine(1, 'CA', 'A', 'ALA', 'H', 1, 1, 0.25),
    pdbAtomLine(2, 'CA', 'B', 'ALA', 'H', 1, 2, 0.75),
    pdbAtomLine(3, 'CA', 'B', 'GLY', 'H', 2, 3, 1),
  ].join('\n');
  const parsed = parsePdbText(pdb);
  assert.equal(parsed.residuesByChain.H.length, 2);
  assert.equal(parsed.residuesByChain.H[0].ca.altLoc, 'B');
  assert.equal(parsed.residuesByChain.H[0].ca.x, 2);
  assert.equal(parsed.residuesByChain.H[1].ca.altLoc, 'B');

  const models = [
    'MODEL        1',
    pdbAtomLine(1, 'CA', '', 'ALA', 'H', 1, 4, 1),
    'ENDMDL',
    'MODEL        2',
    pdbAtomLine(1, 'CA', '', 'ALA', 'H', 1, 9, 1),
    'ENDMDL',
  ].join('\n');
  const firstModel = parsePdbText(models);
  assert.equal(firstModel.modelCount, 2);
  assert.equal(firstModel.residuesByChain.H[0].ca.x, 4);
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
  const totalGaps = regionRows.reduce((s, r) => s + r.gaps, 0);
  assert.equal(totalMatches + totalMismatches + totalGaps, regionRows.reduce((s, r) => s + r.length, 0));
  assert.ok(totalMismatches >= 6, `Expected C098 vs C099 heavy SHM >= 6, got ${totalMismatches}`);
  assert.ok(computeNumberedDiffPositions(c099H, c098H, 'imgt').has(27));

  const nonAntibody = numberAntibodySequence('A'.repeat(120), 'H', 'imgt');
  assert.ok(nonAntibody.every((r) => r.region === 'Unassigned' && r.schemePos === ''));

  const motifHits = findMotifMatches(c099H.sequence, 'GITVSS');
  assert.deepEqual(motifHits, [26]);

  const props = calculateProteinProperties('ACDEFGHIKLMNPQRSTVWY', 7.4);
  assert.equal(props.valid, true);
  assert.ok(Math.abs(props.molecularWeightDa - 2395.7134) < 1e-9);
  assert.ok(props.theoreticalPi !== null && Math.abs(props.theoreticalPi - 6.784528636932373) < 1e-9);
  assert.ok(Math.abs(props.netCharge - -0.3835436869159081) < 1e-12);
  assert.ok(Math.abs(props.gravy - -0.49) < 1e-12);
  assert.equal(props.extinctionReduced, 6990);
  assert.ok(Math.abs(props.perResidueCharge.reduce((sum, value) => sum + value, 0) - props.netCharge) < 1e-12);

  const tm = calculatePrimerTm('GAATTCGCCACCATGGACTGG');
  assert.equal(tm.length, 21);
  assert.ok(tm.tmC !== null && Math.abs(tm.tmC - 59.67597482420547) < 1e-9);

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
  assert.equal(mapPositionOnComponentSwitch(dna, c099H, dnaPos27!), 27,
    'Switching from a linked DNA construct back to its protein restores the mapped residue coordinate.');
  assert.equal(mapPositionOnComponentSwitch(c099H, dna, 27), dnaPos27,
    'Switching from protein to DNA lands at the first base of the verified codon.');
  assert.equal(mapPositionOnComponentSwitch(dna, c098H, dnaPos27!), 1,
    'Do not interpret a DNA base index as a protein residue when no verified link exists.');
  assert.ok(Math.abs(calculateHumanCai(dna.sequence.slice(66, 66 + 354))!-.99909477285)<1e-9);
  // GenBank & delimited measurement parsing
  const gbSample = `LOCUS       TestPlasmid 12 bp ds-DNA circular\nFEATURES\n     CDS             1..9\n                     /label="Reporter CDS"\nORIGIN\n        1 ATGGCTTAA\n//`;
  const gbParsed = parseGenBankText(gbSample);
  assert.equal(gbParsed?.circular, true);
  assert.equal(gbParsed?.sequence, 'ATGGCTTAA');
  assert.equal(gbParsed?.features[0].label, 'Reporter CDS');
  assert.equal(gbParsed?.features[0].translation, 'MA');
  assert.equal(gbParsed?.features[0].translationVerified, true);
  assert.equal(getCodingSequence({
    id: 'gb', candidateId: 'candidate', label: 'GenBank', kind: 'DNA',
    sequence: gbParsed!.sequence, features: gbParsed!.features,
  }), 'ATGGCTTAA');

  const csvRows = parseMeasurementDelimitedText(
    'candidate,metric,value,unit,kind\nC098,Titer,145,mg/L,EXP\nC099,Titer,210,mg/L,EXP',
    project.candidates
  );
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[1].candidateId, 'c099');
  assert.equal(csvRows[1].value, 210);
  const csvWithUnsupportedRows = parseMeasurementDelimitedTextDetailed(
    'candidate,metric,value,unit,kind\nC098,IC50,100,nM,EXP\nC099,IC50,ND,nM,EXP\nC099,IC50,<0.1,nM,EXP\nunknown,IC50,2,nM,EXP',
    project.candidates
  );
  assert.equal(csvWithUnsupportedRows.rows.length, 1);
  assert.equal(csvWithUnsupportedRows.skippedRows, 3,
    'ND, censored values, and unknown candidates must not become measurements silently.');
  assert.match(parseMeasurementDelimitedTextDetailed(
    'candidate,metric,value\nC098,IC50,"100', project.candidates
  ).error ?? '', /Unclosed/);
});

test('Bundled TAP-2 reference dataset, derived Fv metrics, and Synthetic example fixture integrity', () => {
  const tapJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/references/tap2-clinical-stage.aipref.json'), 'utf8')
  );
  assert.ok(Array.isArray(tapJson.distributions));
  const cdrLenDist = tapJson.distributions.find((d: { metric: string }) =>
    d.metric === 'Total CDR Length'
  );
  assert.ok(cdrLenDist && cdrLenDist.members.length === 664);

  const pub = createPublicMaturationProject();
  assert.equal(isProjectDataset(pub), true);
  assert.equal(isProjectDataset(JSON.parse(JSON.stringify(pub))), true,
    'A JSON export and reload must preserve the project data contract.');
  assert.equal(isProjectDataset({ ...pub, defaultComponentId: 'missing' }), false);
  assert.equal(isProjectDataset({
    ...pub,
    measurements: [{ ...pub.measurements[0], value: Number.NaN }],
  }), false);
  assert.equal(isProjectDataset({
    ...pub,
    structures: [{ ...pub.structures[0], componentId: 'missing' }],
  }), false);
  const firstComponent = pub.components[0];
  assert.equal(isProjectDataset({
    ...pub,
    components: pub.components.map((component) => component.id === firstComponent.id
      ? { ...component, positionMetrics: { SAP: { 0: 2 } } }
      : component),
  }), false, 'Stored position metrics must use valid 1-based residue positions.');
  assert.equal(isProjectDataset({
    ...pub,
    candidates: [{ ...pub.candidates[0], notes: 17 }, ...pub.candidates.slice(1)],
  }), false, 'Old or malformed candidate records must fall back safely.');
  const cdrLength = pub.measurements.find(
    (m) => m.candidateId === 'c099' && m.metric === 'Total CDR Length'
  );
  const c099Pi = pub.measurements.find(
    (m) => m.candidateId === 'c099' && m.metric === 'VH pI'
  );
  assert.ok(cdrLength);
  assert.equal(cdrLength?.unit, cdrLenDist.unit);
  assert.equal(cdrLength?.conditions, cdrLenDist.conditions);
  assert.ok(findComparableTapDistribution(tapJson, 'Total CDR Length', [cdrLength]));
  assert.equal(findComparableTapDistribution(tapJson, 'Total CDR Length', [
    cdrLength,
    { ...cdrLength, candidateId: 'c098', conditions: 'different assay conditions' },
  ]), undefined);
  assert.equal(pub.measurements.some((m) => m.metric === 'SFvCSP'), false);
  assert.ok(c099Pi && c099Pi.value > 4 && c099Pi.value < 10);

  const reportedMean = summarizeMeasurementRows([{
    id: 'reported-mean', candidateId: 'c099', metric: 'Binding', value: 2,
    unit: 'nM', kind: 'EXP', n: 4,
  }]);
  assert.equal(reportedMean?.sd, null);
  assert.equal(reportedMean?.sem, null,
    'A mean and sample count do not imply zero variability when no uncertainty was reported.');
  const reportedSem = summarizeMeasurementRows([{
    id: 'reported-sem', candidateId: 'c099', metric: 'Binding', value: 2,
    unit: 'nM', kind: 'EXP', n: 4, sem: 0.25,
  }]);
  assert.equal(reportedSem?.sem, 0.25);
  assert.equal(reportedSem?.sd, 0.5);
  const replicates = summarizeMeasurementRows([1, 2, 3].map((value, index) => ({
    id: `replicate-${index}`, candidateId: 'c099', metric: 'Binding', value,
    unit: 'nM', kind: 'EXP' as const, replicateSet: 'run-1',
  })));
  assert.equal(replicates?.mean, 2);
  assert.equal(replicates?.sd, 1);
  assert.ok(Math.abs((replicates?.sem ?? 0) - Math.sqrt(1 / 3)) < 1e-12);

  const syn = createSyntheticExampleProject();
  assert.equal(syn.candidates.length, 2);
  const plasmid = syn.components.find((c) => c.id === 'ex-a-plasmid')!;
  const synPep = syn.components.find((c) => c.id === 'ex-a-pep')!;
  assert.equal(plasmid.circular, true);
  assert.equal(plasmid.features?.[0].strand, -1);
  assert.equal(plasmid.linkedProteinComponentId, 'ex-a-pep');
  assert.equal(dnaPosToAaPos(plasmid, 12, synPep.sequence)?.aaPos, 1);
  assert.equal(dnaPosToAaPos(plasmid, 12, synPep.sequence)?.aa, 'M');

  // Outside-CDS DNA base still maps safely to pos 1 when jumping back to linked protein
  const c099Dna = pub.components.find((c) => c.id === 'c099-h-dna')!;
  const c099HComp = pub.components.find((c) => c.id === 'c099-h')!;
  assert.equal(dnaPosToAaPos(c099Dna, 1, c099HComp.sequence), null);
  assert.equal(mapPositionOnComponentSwitch(c099Dna, c099HComp, 1), 1);

  // Repeated multi-antibody numbering calls return identical cached assignments
  const firstRun = numberAntibodySequence(c099HComp.sequence, 'H', 'imgt');
  const secondRun = numberAntibodySequence(c099HComp.sequence, 'H', 'imgt');
  assert.deepEqual(secondRun, firstRun);
});

test('FASTA, GenBank, DNA frame and circular restriction boundaries reject unsupported inference', () => {
  const fasta = parseFastaText('>short DNA construct\nATG\n>ambiguous protein\nMXX\n>gap sequence\nAC-D');
  assert.equal(fasta.length, 2);
  assert.equal(fasta[0].kind, 'DNA');
  assert.equal(fasta[1].kind, 'AA');
  assert.equal(fasta[1].sequence, 'MXX');
  assert.equal(translateDna('ATGN'), 'MX');
  assert.equal(calculateHumanCai('ATGNNN'), null);
  assert.deepEqual(calculatePrimerTm('ACGTN'), { length: 5, gcPct: null, tmC: null });
  assert.equal(calculateProteinProperties('ACX').valid, false);
  assert.ok(findRestrictionSites('TTCGAA', true).some((hit) => hit.enzyme === 'EcoRI' && hit.position === 4));
  assert.deepEqual(findRestrictionSites('TTCGAA', false).filter((hit) => hit.enzyme === 'EcoRI'), []);

  const reverseCds = {
    id: 'reverse-cds', candidateId: 'candidate', label: 'Reverse CDS', kind: 'DNA' as const,
    sequence: 'TTAACGAGCCAT', features: [{
      id: 'cds', label: 'Joined CDS', type: 'CDS' as const, start: 1, end: 12,
      intervals: [[1, 3], [7, 12]] as Array<[number, number]>, strand: -1 as const,
      codonStart: 1 as const, translation: 'MA', verifiedTranslation: 'MA',
      translationVerified: true, translationTable: 1,
    }],
  };
  const track=translationTrack(reverseCds,[],'imgt');
  assert.deepEqual(track.get(11)?.positions,[12,11,10]);
  assert.deepEqual(track.get(7)?.positions,[9,8,7]);
  assert.equal(track.size,6);
  assert.equal(translationTrack({...reverseCds,features:[]},[],'imgt').size,0);
  const shifted=translationTrack({...reverseCds,features:[{...reverseCds.features[0],codonStart:2,verifiedTranslation:'WL'}]},[],'imgt');
  assert.deepEqual(shifted.get(3)?.positions,[8,7,3]);
  assert.equal(shifted.has(12),false);
  assert.equal(getCodingSequence(reverseCds), 'ATGGCTTAA');
  assert.equal(getCodingSequence({
    ...reverseCds,
    features: [{ ...reverseCds.features[0], codonStart: 2 as const }],
  }), 'TGGCTTAA');
  assert.equal(getCodingSequence({ ...reverseCds, features: [] }), '');
  assert.equal(getCodingSequence({
    ...reverseCds,
    features: [{ ...reverseCds.features[0], translationVerified: false }],
  }), '');
  assert.equal(aaPosToDnaPos(reverseCds, 1, 'M'), 12);
  const protein = { id: 'translated', candidateId: 'candidate', label: 'Translated', kind: 'AA' as const,
    sequence: 'MA', linkedCodingComponentId: reverseCds.id };
  assert.deepEqual(mappedCodon(reverseCds, protein, 1), { positions: [12, 11, 10], codon: 'ATG' });
  assert.equal(mappedCodon(reverseCds, { ...protein, candidateId: 'other' }, 1), null);
  assert.equal(mappedCodon(reverseCds, { ...protein, sequence: 'VA' }, 1), null);
  assert.equal(mappedCodon(reverseCds, protein, 3), null);
  const repeated = { ...reverseCds, features: [{ ...reverseCds.features[0], verifiedTranslation: 'MAMA' }] };
  assert.equal(mappedCodon(repeated, protein, 1), null);
  assert.equal(aaPosToDnaPos(reverseCds, 1, 'V'), null,
    'A selected protein must be an exact region of its verified CDS translation.');
  assert.equal(aaPosToDnaPos(reverseCds, 1.5, 'MA'), null);
  const inconsistentCds = {
    ...reverseCds,
    sequence: reverseCds.sequence.slice(0, 9) + 'A' + reverseCds.sequence.slice(10),
  };
  assert.equal(dnaPosToAaPos(inconsistentCds, 10, 'MA'), null,
    'A nucleotide that no longer translates to the verified CDS must not inherit an amino acid mapping.');
  assert.equal(aaPosToDnaPos(inconsistentCds, 1, 'MA'), null);

  const genbank = [
    'LOCUS       ReverseJoined 12 bp DNA linear',
    'FEATURES             Location/Qualifiers',
    '     CDS             complement(join(1..3,7..12))',
    '                     /codon_start=1',
    '                     /transl_table=1',
    '                     /product="Joined reporter"',
    '                     /translation="M',
    '                     A"',
    'ORIGIN',
    '        1 TTAACGAGCCAT',
    '//',
  ].join('\n');
  const parsed = parseGenBankText(genbank);
  const cds = parsed?.features.find((feature) => feature.type === 'CDS');
  assert.equal(parsed?.sequence, 'TTAACGAGCCAT');
  assert.equal(cds?.label, 'Joined reporter');
  assert.equal(cds?.strand, -1);
  assert.equal(cds?.translation, 'MA');
  assert.equal(cds?.translationVerified, true);
  const wrongTranslation = parseGenBankText(genbank.replace('                     A"', '                     V"'));
  assert.equal(wrongTranslation?.features[0].translationVerified, false);
  const outOfBounds = parseGenBankText(genbank.replace('complement(join(1..3,7..12))', 'complement(join(1..3,7..13))'));
  assert.equal(outOfBounds?.features.length, 0);
});

test('Multi-FASTA import groups paired heavy/light antibodies and computes Fv metrics cleanly', () => {
  const pub = createPublicMaturationProject();
  const c099H = pub.components.find((c) => c.id === 'c099-h')!;
  const c099L = pub.components.find((c) => c.id === 'c099-l')!;
  const c098H = pub.components.find((c) => c.id === 'c098-h')!;
  const c098L = pub.components.find((c) => c.id === 'c098-l')!;

  const metaPipe = inferFastaChainMetadata('mAb_Alpha | Heavy chain', c099H.sequence, 'AA');
  assert.equal(metaPipe.candidateName, 'mAb_Alpha');
  assert.equal(metaPipe.chainRole, 'H');

  const metaSuffix = inferFastaChainMetadata('mAb_Alpha_LC', c099L.sequence, 'AA');
  assert.equal(metaSuffix.candidateName, 'mAb_Alpha');
  assert.equal(metaSuffix.chainRole, 'L');

  // Without suffix, Immunum detects heavy vs light variable domain unambiguously
  const metaAuto = inferFastaChainMetadata('CloneX_seq1', c099H.sequence, 'AA');
  assert.equal(metaAuto.chainRole, 'H');

  const multiFasta = [
    `>mAbA_HC\n${c098H.sequence}`,
    `>mAbA_LC\n${c098L.sequence}`,
    `>mAbB_HC\n${c099H.sequence}`,
    `>mAbB_LC\n${c099L.sequence}`,
  ].join('\n');
  const parsed = parseFastaText(multiFasta);
  assert.equal(parsed.length, 4);

  const batch = buildFastaImportBatch(parsed, {
    targetCandidateId: '__auto__',
    kindOverride: 'auto',
    timestamp: 12345,
  });
  assert.equal(batch.candidates.length, 2);
  assert.deepEqual(batch.candidates.map((c) => c.label), ['mAbA', 'mAbB']);
  assert.equal(batch.components.length, 4);
  assert.equal(batch.components.filter((c) => c.chainRole === 'H').length, 2);
  assert.equal(batch.components.filter((c) => c.chainRole === 'L').length, 2);
  assert.ok(batch.measurements.some((m) => m.metric === 'Total CDR Length'));
  assert.ok(batch.measurements.some((m) => m.metric === 'VH Hydropathy (GRAVY)'));

  const mergedDataset = {
    ...pub,
    candidates: [...pub.candidates, ...batch.candidates],
    components: [...pub.components, ...batch.components],
    measurements: [...pub.measurements, ...batch.measurements],
  };
  assert.equal(isProjectDataset(mergedDataset), true);
});

test('FASTA grouping never pairs different full names sharing a display prefix', () => {
  const prefix = 'X'.repeat(48);
  const { components } = createPublicMaturationProject();
  const heavy = components.find((c) => c.id === 'c099-h')!.sequence;
  const light = components.find((c) => c.id === 'c099-l')!.sequence;
  const options = { targetCandidateId: '__auto__', timestamp: 12345 };
  const split = buildFastaImportBatch(parseFastaText(
    `>${prefix}A_H\n${heavy}\n>${prefix}B | Light chain\n${light}`
  ), options);
  assert.deepEqual(split.candidates.map((c) => c.label), [prefix + 'A', prefix + 'B']);
  assert.notEqual(split.components[0].candidateId, split.components[1].candidateId);
  assert.deepEqual(split.measurements, []);

  const paired = buildFastaImportBatch(parseFastaText(
    `>${prefix}A_H\n${heavy}\n>${prefix}A | Light chain\n${light}`
  ), options);
  assert.deepEqual(paired.candidates.map((c) => c.label), [prefix + 'A']);
  assert.ok(paired.measurements.length > 0);
  assert.ok(paired.measurements.every((m) => m.candidateId === paired.candidates[0].id));
});

test('Short ambiguous FASTA needs an explicit type; Auto never imports just part of the file', () => {
  const entries = parseFastaText('>fragment\nACGT\n>short DNA construct\nACGY\n>peptide\nACGT');
  assert.deepEqual(entries.map((entry) => entry.kind), ['ambiguous', 'DNA', 'AA']);
  const options = { targetCandidateId: '__auto__' };
  assert.throws(() => buildFastaImportBatch(entries, options), /AA or DNA/);
  for (const kind of ['AA', 'DNA'] as const) {
    const batch = buildFastaImportBatch([entries[0]], { ...options, kindOverride: kind });
    assert.equal(batch.components[0].kind, kind);
    assert.equal(batch.components[0].sequence, 'ACGT');
  }
});

test('Chain comparability prevents Heavy/Light/DNA cross-alignment and metric glossary covers TAP-2 & biophysical terms', () => {
  const pub = createPublicMaturationProject();
  const c099H = pub.components.find((c) => c.id === 'c099-h')!;
  const c098H = pub.components.find((c) => c.id === 'c098-h')!;
  const c099L = pub.components.find((c) => c.id === 'c099-l')!;
  const c098L = pub.components.find((c) => c.id === 'c098-l')!;
  const c099Dna = pub.components.find((c) => c.id === 'c099-h-dna')!;
  const c098Dna = pub.components.find((c) => c.id === 'c098-h-dna')!;

  const duplicate = { ...c098H, id: 'second-heavy' };
  assert.deepEqual(comparisonChoices([c098H, c098L, c098Dna], c099H, c098H.candidateId), [c098H]);
  assert.deepEqual(comparisonChoices([c098L, c098Dna], c099H, c098H.candidateId), []);
  assert.deepEqual(comparisonChoices([c098H, duplicate], c099H, c098H.candidateId), [c098H, duplicate]);
  assert.deepEqual(comparisonChoices([c099H], c099H, c099H.candidateId), []);
  assert.equal(areComponentsComparable(c099H, c099H), false);
  assert.equal(areComponentsComparable(c099H, c098H), true);
  assert.equal(areComponentsComparable(c099L, c098L), true);
  assert.equal(areComponentsComparable(c099H, c099L), false);
  assert.equal(areComponentsComparable(c099H, c098L), false);
  assert.equal(areComponentsComparable(c099H, c099Dna), false);
  assert.equal(areComponentsComparable(c099Dna, c098Dna), true);

  const tapJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/references/tap2-clinical-stage.aipref.json'), 'utf8')
  );
  assert.equal(tapJson.distributions.length, 5);
  for (const dist of tapJson.distributions as Array<{ metric: string; kind: string }>) {
    const entry = getMetricGlossaryEntry(dist.metric);
    assert.ok(entry.shortLabel.length > 0);
    assert.ok(entry.summary.length > 20);
    assert.equal(
      entry.tapStatus,
      dist.kind.toLowerCase() === 'computed' ? 'sequence' : 'structure'
    );
  }
  assert.match(getMetricGlossaryEntry('VH Hydropathy (GRAVY)').summary, /water-repelling/i);
  assert.match(getMetricGlossaryEntry('VH pI').shortLabel, /Isoelectric/i);
  assert.equal(getMetricGlossaryEntry('Custom Binding KD').shortLabel, 'Custom Binding KD');

  const cdrDist = (tapJson.distributions as Array<{ metric: string; members: Array<{ id: string; value: number }> }>)
    .find((d) => d.metric === 'Total CDR Length')!;
  const sortedCdr = sortedDistributionValues(cdrDist as never);
  assert.equal(sortedCdr.length, 664);

  // C099 Total CDR Length is 46 -> inside 5th..95th (42..55) -> Normal
  const norm = classifyTapValue(sortedCdr, 46)!;
  assert.equal(norm.zone, 'normal');
  assert.equal(norm.zoneLabel, 'Normal');
  assert.equal(norm.q05, 42);
  assert.equal(norm.q50, 48);
  assert.equal(norm.q95, 55);

  // Extreme 5% tails inside min..max -> Borderline
  const lowTail = classifyTapValue(sortedCdr, norm.min)!;
  assert.equal(lowTail.zone, 'borderline');
  assert.match(lowTail.detailLabel, /low 5% tail/i);
  const highTail = classifyTapValue(sortedCdr, norm.max)!;
  assert.equal(highTail.zone, 'borderline');
  assert.match(highTail.detailLabel, /high 5% tail/i);

  // Outside observed clinical min..max -> Flag
  assert.equal(classifyTapValue(sortedCdr, norm.min - 1)?.zone, 'flag');
  assert.equal(classifyTapValue(sortedCdr, norm.max + 1)?.zone, 'flag');
  assert.equal(classifyTapValue([], 46), null);
});


test('Web handoff keeps private identifiers out and requires exact local data and reference bytes',async () => {
  const project = createPublicMaturationProject();
  project.note = 'Private notes';
  for (const binding of project.structures) binding.embeddedPdb = fs.readFileSync('public'+binding.pdbUrl,'utf8');
  const reference = {version:'Internal cohort',digest:'a'.repeat(64)};
  const view = {
    componentId:project.defaultComponentId, compareId:'', position:12, rangeAnchor:8,
    scheme:'kabat' as const, showValues:true, showDomains:false, reference,
    plot:{xRow:-1,yRow:0,plotStyle:'bar' as const,measureMode:'SEM' as const,profileScope:'tap' as const,
      logX:false,logY:true,showTapOverlay:true,privateField:'Private data'},
  };
  const text = await encodeView(project,view);
  for (const secret of [project.title,project.note,view.componentId,reference.version,'Private data',
    project.components[0].sequence]) assert.equal(text.includes(secret),false);
  const decoded = await decodeView(structuredClone(project),text,reference);
  assert.equal(decoded.rangeAnchor,8);
  assert.equal(decoded.position,12);
  assert.equal(decoded.scheme,'kabat');
  assert.equal(decoded.showDomains,false);
  assert.equal(decoded.plot?.measureMode,'SEM');
  assert.equal(decoded.plot?.logY,true);
  await assert.rejects(decodeView(project,text));
  await assert.rejects(decodeView(project,text,{...reference,digest:'b'.repeat(64)}));
  const changed = structuredClone(project);
  changed.measurements[0].value += 1;
  await assert.rejects(decodeView(changed,text,reference));
  await assert.rejects(decodeView(project,' '.repeat(viewLimit)+text,reference));
  const valid = JSON.parse(text);
  for (const bad of [{active:-1},{other:valid.active},{other:9999},{rangeAnchor:12},{position:0},
    {position:1.5},{fit:null},{fit:{layout:'overlay',first:'',last:''}},{scheme:'other'},
    {plot:{...valid.plot,yRow:9999}},{plot:{...valid.plot,extra:1}},{format:'future'}])
    await assert.rejects(decodeView(project,JSON.stringify({...valid,...bad}),reference));
});

test('Review all FASTA headers and respect explicit protein labels',()=>{
  const text='>Alpha protein\nACGTACGTACGT\n>Beta protein\nMPEP-TIDE\n>Gamma protein\nMQELVK';
  assert.deepEqual(invalidFastaRecords(text),['Beta protein · invalid characters']);
  assert.equal(parseFastaText(text)[0].kind,'AA');
});

import {metricText} from './metricDisplay';
test('Scientific display retains signs, tiny signals, close comparisons and missingness',()=>{
  assert.equal(metricText('VL Extinction (oxidized)','M⁻¹ cm⁻¹',17085),'17085');
  assert.equal(metricText('Count','',1234567890),'1234567890');
  assert.equal(metricText('Chain pI','pI',6.78912),'6.79');
  assert.equal(metricText('GC','%',67.182),'67.2');
  assert.equal(metricText('Chain mass','Da',49241.263),'49241');
  assert.equal(metricText('Chain GRAVY','KD',-.38181),'-0.382');
  assert.equal(metricText('x','%',0),'0');
  assert.equal(metricText('x','%',undefined),'—');
  assert.equal(metricText('x','%',NaN),'—');
  assert.equal(metricText('x','%',-0.000001),'-1e-6');
  const peers=[7.001,7.002,7.001];
  assert.deepEqual(peers.map(n=>metricText('pI','pI',n,peers)),['7.001','7.002','7.001']);
});

import {gcReading,gcWindow} from './gcDisplay';
test('GC denominator and one-based inspection window retain linear and circular scope',()=>{
  assert.deepEqual(gcReading('aGCtNN'),{gc:2,known:4,excluded:2,percent:50});
  assert.equal(gcReading('NN').percent,null);
  assert.equal(gcReading('AT').percent,0);
  assert.equal(gcWindow('A'.repeat(30),1).length,11);
  assert.equal(gcWindow('A'.repeat(30),30).length,11);
  assert.equal(gcWindow('A'.repeat(30),11).length,21);
  assert.equal(gcWindow('ACGT',1,true),'GTAC');
  assert.equal(gcWindow('A'.repeat(24)+'C',1,true)[9],'C');
  assert.equal(gcWindow('AC',0),'');
});

import {dnaTable} from './chainTable';
test('Full and CDS GC are separate transient measurements and never overwrite observations',()=>{
  const p=createSyntheticExampleProject();
  const c={...p.components[0],kind:'DNA' as const,sequence:'ACGTNN',features:[]};
  const original=p.measurements;
  const view=dnaTable({...p,components:[c]},c);
  assert.equal(view.measurements.find(m=>m.metric==='Full GC')?.value,50);
  assert.equal(view.measurements.some(m=>m.metric==='CDS GC'),false);
  assert.equal(p.measurements,original);
});

test('Imported features with an unspecified direction stay unstranded',()=>{
  const parsed=parseGenBankText('LOCUS       record 3 bp DNA linear\nFEATURES             Location/Qualifiers\n     CDS             1..3\n                     /snapgene_direction="unspecified"\nORIGIN\n  1 acg\n//');
  assert.equal(parsed?.features[0].strand,undefined);
  assert.equal(parsed?.features[0].translationVerified,false);
});

import {cai,hosts,minMax} from './codonReadout';
import {series,windows} from './positionSeries';
import {dnaMass} from './chainTable';
test('Kazusa CAI and window profiles agree with independent counts',()=>{
  const p=createPublicMaturationProject();
  const c=p.components.find(c=>c.id==='c099-h-dna')!;
  assert.equal(dnaTable(p,c).measurements.filter(m=>m.metric==='CAI').length,2);
  for(const [i,h] of hosts.entries()){
    const v=dnaTable(p,c,h).measurements.find(m=>m.metric==='CAI'&&m.candidateId===c.candidateId)!;
    assert.ok(Math.abs(v.value-[.999471851,.999583925,.999486350][i])<1e-9);
    assert.equal(series(c,'%MinMax',18,h).filter(n=>n!=null).length,639);
    assert.deepEqual(minMax('TTC'.repeat(18),h,18).map((x,i)=>x===null?null:i+1).filter(Boolean),[10]);
    assert.ok(minMax('TTC'.repeat(17),h,18).every(x=>x===null));
    assert.equal(series(c,'%MinMax',11,h).filter(n=>n!=null).length,660);
    assert.equal(series(c,'%MinMax',17,h).filter(n=>n!=null).length,642);
    for(const dna of ['','ATG','ATGTGG','CCCNAATAG','ACGT','TAACTG'])assert.equal(cai(dna,h),null);
    assert.equal(cai('ATGTTCTAA',h),1);
    assert.deepEqual(minMax('TTCTTT',h,1),[100,-100]);
    assert.deepEqual(minMax('ATGTGG',h,1),[null,null]);
  }
  assert.deepEqual(windows([0,1,0],3),[.5,1/3,.5]);
  assert.deepEqual(windows([0,1,0],3,true),[1/3,1/3,1/3]);
  assert.ok(Math.abs(dnaMass('ACGT',false)!-2507.6054)<1e-8);
  assert.deepEqual(series({...c,sequence:'NSWA'},'GC%',1,'Human'),[50,100,0,0]);
});

test('structure metrics only use matching residue pairs shared by every optimal alignment',()=>{
  const aligned=(seq:string,obs:string)=>[...mapSequenceToPdb(seq,[...obs].map((aa1,i)=>({
    aa1,resiKey:String(i+1)
  })) as Parameters<typeof mapSequenceToPdb>[1],true).seqPosToResiKey];
  assert.deepEqual(aligned('CAAG','CAG'),[[1,'1'],[4,'3']]);
  assert.deepEqual(aligned('CAG','CAAG'),[[1,'1'],[3,'4']]);
  assert.deepEqual(aligned('CAG','CTG'),[[1,'1'],[3,'3']]);
  assert.deepEqual(aligned('AAA','AA'),[]);
  assert.deepEqual(aligned('AA','AA'),[[1,'1'],[2,'2']]);
});

test('translation tracks classify complete pairs and leave gaps unclassified',()=>{
  const project=createPublicMaturationProject();
  const [left,right]=['c099-h-dna','c098-h-dna'].map(id=>translationTrack(project.components.find(c=>c.id===id)!,project.components,'imgt'));
  const a=left.get(146)!,b=right.get(146)!;
  assert.deepEqual([a.aa,a.aaPos,a.region,b.aa],['I',27,'CDR1','F']);
  assert.ok(left.get(145)===a&&left.get(147)===a&&!left.has(1));
  const index=new Map([[145,0],[146,1],[147,2]]);
  assert.equal(substitution(a,b,index,b.positions),'Missense');
  assert.equal(substitution(a,b,index,[145,null,147]),'');
  assert.equal(substitution(a,{...a,codon:'ATT'},index,a.positions),'Synonymous');
  assert.equal(substitution(a,a,index,a.positions),'');
});

test('profile bands follow the selected numbering and original CDS positions',()=>{
  const project=createPublicMaturationProject();
  const dna=project.components.find(c=>c.id==='c099-h-dna')!;
  const protein=project.components.find(c=>c.id===dna.linkedProteinComponentId)!;
  for(const scheme of ['imgt','kabat'] as const){
    const aa=profileRegions(project,protein,scheme);
    const nt=profileRegions(project,dna,scheme);
    assert.deepEqual(aa.spans.map(s=>s.name),['FR1','CDR1','FR2','CDR2','FR3','CDR3','FR4']);
    assert.equal(nt.labels[0],'');
    assert.deepEqual(nt.labels.slice(144,147),Array(3).fill(aa.labels[26]));
    for(const span of aa.spans){
      assert.equal(span.name,numberAntibodySequence(protein.sequence,protein.chainRole,scheme)[span.start-1].region);
      assert.equal(span.name,aa.labels[span.end-1]);
    }
  }
});
