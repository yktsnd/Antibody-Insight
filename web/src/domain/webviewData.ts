import {
  backTranslateToDna,
  calculateProteinProperties,
  numberAntibodySequence,
} from './sequenceTools';
import type {
  LibraryPart,
  ProjectDataset,
  SequenceComponent,
} from './webviewTypes';

const C098_HEAVY =
  'EVQLVESGGGLIQPGGSLRLSCAASGFTVSSNYMSWVRQAPGKGLEWVSVIYSGGSTYYADSVKGRFTISRDNSKNTLYLQMNSLRAEDTAVYYCARDLYSSGGTDIWGQGTMVTVSSASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKRVEPKSCDKTHHHHHH';
const C098_LIGHT =
  'EIVLTQSPGTLSLSPGERATLSCRASQSVSSSYLAWYQQKPGQAPRLLIYGASSRATGIPDRFSGSGSGTDFTLTISRLEPEDFAVYYCQQYGSSPGTFGQGTKVEIKRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC';
const C099_HEAVY =
  'EVQLVESGGGLIQPGGSLRLSCAASGITVSSNYMSWVRQAPGKGLEWVSVMYAGGSTFYADSVKGRFTISRDDSKNTLFLQMNSLRAEDTAIYYCARDLYSSGGTDIWGQGTMVTVSSASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKRVEPKSCDKTHHHHHH';
const C099_LIGHT =
  'EIVLTQSPGTLSLSPGERATLSCRASQSIGSSYLAWYQQKPGLAPRLLIYGASRRATGIPDKFSGSGSGADFTLTISRLEPEDFAVYYCQQYGSSPGTFGQGTKVEIKRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC';

function buildCodingPlasmidForAa(
  aaSeq: string,
  cdsLabel: string,
  leaderFlank = 'GAATTCGCCACCATGGACTGGACCTGGATCCTGTTCCTGGTGGCCGCCGCCACCAGGGTGCACAGC',
  trailerFlank = 'TGATGAGGATCCGAGCTCAAGCTTGCGGCCGC'
): { sequence: string; cdsStart: number; cdsEnd: number; label: string } {
  const cdsDna = backTranslateToDna(aaSeq, 'human');
  const full = leaderFlank + cdsDna + trailerFlank;
  const cdsStart = leaderFlank.length + 1;
  const cdsEnd = leaderFlank.length + cdsDna.length;
  return {
    sequence: full,
    cdsStart,
    cdsEnd,
    label: cdsLabel,
  };
}

export function makeAntibodyDerivedMetrics(
  candidateId: string,
  heavy: string,
  light: string
) {
  const vhProps = calculateProteinProperties(heavy.slice(0, 118), 7.4);
  const vlProps = calculateProteinProperties(light.slice(0, 107), 7.4);
  const sfvcsp = Math.round(vhProps.netCharge * vlProps.netCharge * 100) / 100;
  const numberedH = numberAntibodySequence(heavy, 'H', 'imgt');
  const numberedL = numberAntibodySequence(light, 'L', 'imgt');
  const cdrTotal =
    numberedH.filter((r) => r.isCdr).length +
    numberedL.filter((r) => r.isCdr).length;

  return [
    {
      id: `${candidateId}-sfvcsp`,
      candidateId,
      metric: 'SFvCSP',
      value: sfvcsp,
      unit: 'score',
      kind: 'CALC' as const,
      conditions: 'Q_VH × Q_VL (pH 7.4)',
      source: 'Fv sequence',
    },
    {
      id: `${candidateId}-cdrlen`,
      candidateId,
      metric: 'Total CDR Length',
      value: cdrTotal,
      unit: 'aa',
      kind: 'CALC' as const,
      conditions: 'IMGT H+L CDR1-3',
      source: 'Fv sequence',
    },
    {
      id: `${candidateId}-gravy`,
      candidateId,
      metric: 'VH Hydropathy (GRAVY)',
      value: vhProps.gravy,
      unit: 'KD',
      kind: 'CALC' as const,
      conditions: 'Kyte-Doolittle (VH)',
      source: 'Fv sequence',
    },
    {
      id: `${candidateId}-charge`,
      candidateId,
      metric: 'VH Net charge (pH 7.4)',
      value: vhProps.netCharge,
      unit: 'e',
      kind: 'CALC' as const,
      conditions: 'pH 7.4 (VH)',
      source: 'Fv sequence',
    },
    {
      id: `${candidateId}-vlcharge`,
      candidateId,
      metric: 'VL Net charge (pH 7.4)',
      value: vlProps.netCharge,
      unit: 'e',
      kind: 'CALC' as const,
      conditions: 'pH 7.4 (VL)',
      source: 'Fv sequence',
    },
    {
      id: `${candidateId}-vhpi`,
      candidateId,
      metric: 'VH pI',
      value: vhProps.theoreticalPi,
      unit: 'pI',
      kind: 'CALC' as const,
      conditions: 'Theoretical pI (VH)',
      source: 'Fv sequence',
    },
  ];
}

export function createPublicMaturationProject(): ProjectDataset {
  const c098HPlasmid = buildCodingPlasmidForAa(
    C098_HEAVY,
    'C098 Heavy Fab CDS'
  );
  const c099HPlasmid = buildCodingPlasmidForAa(
    C099_HEAVY,
    'C099 Heavy Fab CDS'
  );

  const c098H: SequenceComponent = {
    id: 'c098-h',
    candidateId: 'c098',
    label: 'Heavy chain',
    kind: 'AA',
    chainRole: 'H',
    sequence: C098_HEAVY,
    linkedCodingComponentId: 'c098-h-dna',
    features: [
      { id: 'c098-vh', label: 'VH', type: 'FR', start: 1, end: 118, evidence: 'experimental' },
      { id: 'c098-ch1', label: 'CH1 Fab', type: 'Feature', start: 119, end: 223, evidence: 'experimental' },
      { id: 'c098-his', label: 'His6', type: 'Tag', start: 224, end: 229, evidence: 'experimental' },
    ],
  };

  const c098L: SequenceComponent = {
    id: 'c098-l',
    candidateId: 'c098',
    label: 'Light chain',
    kind: 'AA',
    chainRole: 'L',
    sequence: C098_LIGHT,
    features: [
      { id: 'c098-vl', label: 'VL κ', type: 'FR', start: 1, end: 107, evidence: 'experimental' },
      { id: 'c098-cl', label: 'CL κ', type: 'Feature', start: 108, end: 214, evidence: 'experimental' },
    ],
  };

  const c098HDna: SequenceComponent = {
    id: 'c098-h-dna',
    candidateId: 'c098',
    label: 'pTT5 HC construct',
    kind: 'DNA',
    chainRole: 'Plasmid',
    sequence: c098HPlasmid.sequence,
    circular: true,
    linkedProteinComponentId: 'c098-h',
    features: [
      { id: 'c098-sp-dna', label: 'IgE SP', type: 'Signal peptide', start: 13, end: 69, strand: 1, evidence: 'inferred' },
      { id: 'c098-cds-dna', label: c098HPlasmid.label, type: 'CDS', start: c098HPlasmid.cdsStart, end: c098HPlasmid.cdsEnd, strand: 1, evidence: 'inferred', translation: C098_HEAVY },
    ],
  };

  const c099H: SequenceComponent = {
    id: 'c099-h',
    candidateId: 'c099',
    label: 'Heavy chain',
    kind: 'AA',
    chainRole: 'H',
    sequence: C099_HEAVY,
    linkedCodingComponentId: 'c099-h-dna',
    features: [
      { id: 'c099-vh', label: 'VH (SHM)', type: 'FR', start: 1, end: 118, evidence: 'experimental' },
      { id: 'c099-ch1', label: 'CH1 Fab', type: 'Feature', start: 119, end: 223, evidence: 'experimental' },
      { id: 'c099-his', label: 'His6', type: 'Tag', start: 224, end: 229, evidence: 'experimental' },
    ],
  };

  const c099L: SequenceComponent = {
    id: 'c099-l',
    candidateId: 'c099',
    label: 'Light chain',
    kind: 'AA',
    chainRole: 'L',
    sequence: C099_LIGHT,
    features: [
      { id: 'c099-vl', label: 'VL κ (SHM)', type: 'FR', start: 1, end: 107, evidence: 'experimental' },
      { id: 'c099-cl', label: 'CL κ', type: 'Feature', start: 108, end: 214, evidence: 'experimental' },
    ],
  };

  const c099HDna: SequenceComponent = {
    id: 'c099-h-dna',
    candidateId: 'c099',
    label: 'pTT5 HC construct',
    kind: 'DNA',
    chainRole: 'Plasmid',
    sequence: c099HPlasmid.sequence,
    circular: true,
    linkedProteinComponentId: 'c099-h',
    features: [
      { id: 'c099-sp-dna', label: 'IgE SP', type: 'Signal peptide', start: 13, end: 69, strand: 1, evidence: 'inferred' },
      { id: 'c099-cds-dna', label: c099HPlasmid.label, type: 'CDS', start: c099HPlasmid.cdsStart, end: c099HPlasmid.cdsEnd, strand: 1, evidence: 'inferred', translation: C099_HEAVY },
    ],
  };

  return {
    id: 'public-maturation-pair',
    title: 'C098 / C099 · SARS-CoV-2 Fab',
    subtitle: 'Immunity 54 (2021) · 7N3G / 7N3H',
    note: 'C098 (1.3 mo, 7N3G 1.42 Å) → C099 (6.2 mo, 7N3H 1.26 Å). F27I_HC in CDRH1 (pos 27 / IMGT 28). WT(B) IC50: 1551 → 27 ng/mL (n=2).',
    candidates: [
      {
        id: 'c098',
        label: 'C098 · 1.3 mo',
        format: 'Fab (HC-His6 / LC κ)',
        source: '7N3G · Immunity 54 (2021)',
        conditions: 'WT (B) pseudovirus',
        notes: 'Early ancestor · IC50 1,551 ng/mL',
      },
      {
        id: 'c099',
        label: 'C099 · 6.2 mo',
        format: 'Fab (HC-His6 / LC κ)',
        source: '7N3H · Immunity 54 (2021)',
        conditions: 'WT (B) pseudovirus',
        notes: 'Matured · F27I_HC · IC50 27 ng/mL',
      },
    ],
    components: [c098H, c098L, c098HDna, c099H, c099L, c099HDna],
    measurements: [
      {
        id: 'obs-c098-ic50',
        candidateId: 'c098',
        metric: 'SARS-CoV-2 pseudovirus neutralization IC50',
        value: 1551,
        unit: 'ng/mL',
        kind: 'REF',
        sample: 'WT (B)',
        conditions: 'HT1080/ACE2cl.14',
        source: 'Immunity 54 (2021) Fig. 2A',
        statistic: 'Mean',
        n: 2,
      },
      {
        id: 'obs-c099-ic50',
        candidateId: 'c099',
        metric: 'SARS-CoV-2 pseudovirus neutralization IC50',
        value: 27,
        unit: 'ng/mL',
        kind: 'REF',
        sample: 'WT (B)',
        conditions: 'HT1080/ACE2cl.14',
        source: 'Immunity 54 (2021) Fig. 2A',
        statistic: 'Mean',
        n: 2,
      },
      ...makeAntibodyDerivedMetrics('c098', C098_HEAVY, C098_LIGHT),
      ...makeAntibodyDerivedMetrics('c099', C099_HEAVY, C099_LIGHT),
    ],
    structures: [
      {
        id: 'str-c098-h',
        candidateId: 'c098',
        componentId: 'c098-h',
        label: '7N3G',
        pdbUrl: '/structures/7N3G.pdb',
        origin: 'Experimental',
        chain: 'H',
        partnerChain: 'L',
        defaultStyle: 'Cartoon',
        resolution: '1.42 Å',
        sourceNote: 'RCSB 7N3G',
      },
      {
        id: 'str-c098-l',
        candidateId: 'c098',
        componentId: 'c098-l',
        label: '7N3G',
        pdbUrl: '/structures/7N3G.pdb',
        origin: 'Experimental',
        chain: 'L',
        partnerChain: 'H',
        defaultStyle: 'Cartoon',
        resolution: '1.42 Å',
        sourceNote: 'RCSB 7N3G',
      },
      {
        id: 'str-c099-h',
        candidateId: 'c099',
        componentId: 'c099-h',
        label: '7N3H',
        pdbUrl: '/structures/7N3H.pdb',
        origin: 'Experimental',
        chain: 'H',
        partnerChain: 'L',
        defaultStyle: 'Cartoon',
        resolution: '1.26 Å',
        sourceNote: 'RCSB 7N3H',
      },
      {
        id: 'str-c099-l',
        candidateId: 'c099',
        componentId: 'c099-l',
        label: '7N3H',
        pdbUrl: '/structures/7N3H.pdb',
        origin: 'Experimental',
        chain: 'L',
        partnerChain: 'H',
        defaultStyle: 'Cartoon',
        resolution: '1.26 Å',
        sourceNote: 'RCSB 7N3H',
      },
    ],
    defaultComponentId: 'c099-h',
    defaultCompareComponentId: 'c098-h',
    defaultPosition: 27,
    defaultMetric: 'SARS-CoV-2 pseudovirus neutralization IC50',
  };
}

export function createSyntheticExampleProject(): ProjectDataset {
  return {
    id: 'synthetic-example',
    title: 'Example A / B · Plasmid',
    subtitle: 'Circular plasmid & peptide fixture',
    note: 'Example A / B, spliced reverse-complement circular plasmid, replicate Demo signal, synthetic-peptide.pdb.',
    candidates: [
      {
        id: 'ex-a',
        label: 'Example A',
        format: 'Synthetic peptide / reporter construct',
        source: 'Synthetic demonstration',
        conditions: 'synthetic condition',
      },
      {
        id: 'ex-b',
        label: 'Example B',
        format: 'Synthetic variant',
        source: 'Synthetic demonstration',
        conditions: 'synthetic condition',
      },
    ],
    components: [
      {
        id: 'ex-a-pep',
        candidateId: 'ex-a',
        label: 'Peptide',
        kind: 'AA',
        chainRole: 'Peptide',
        sequence: 'MA',
        linkedCodingComponentId: 'ex-a-rep',
      },
      {
        id: 'ex-a-rep',
        candidateId: 'ex-a',
        label: 'Reporter',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGGCTTAA',
        linkedProteinComponentId: 'ex-a-pep',
        features: [
          { id: 'ex-a-cds', label: 'Reporter CDS', type: 'CDS', start: 1, end: 9, strand: 1, evidence: 'experimental', translation: 'MA' },
        ],
      },
      {
        id: 'ex-a-plasmid',
        candidateId: 'ex-a',
        label: 'Example plasmid',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'TTAACCCGCCAT',
        circular: true,
        features: [
          {
            id: 'ex-a-spliced',
            label: 'Example CDS',
            type: 'CDS',
            start: 1,
            end: 12,
            strand: -1,
            intervals: [[1, 4], [8, 12]],
            evidence: 'inferred',
            translation: 'MA',
          },
        ],
      },
      {
        id: 'ex-a-precursor',
        candidateId: 'ex-a',
        label: 'Annotated precursor',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGCCTATGGCTTAA',
        features: [
          { id: 'ex-a-pre', label: 'Example precursor', type: 'CDS', start: 1, end: 15, strand: 1, evidence: 'experimental', translation: 'MPMA' },
          { id: 'ex-a-mat', label: 'Example mature peptide', type: 'Feature', start: 7, end: 12, strand: 1, evidence: 'experimental' },
        ],
      },
      {
        id: 'ex-b-pep',
        candidateId: 'ex-b',
        label: 'Peptide',
        kind: 'AA',
        chainRole: 'Peptide',
        sequence: 'MK',
        linkedCodingComponentId: 'ex-b-rep',
      },
      {
        id: 'ex-b-rep',
        candidateId: 'ex-b',
        label: 'Reporter',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGAAATAA',
        linkedProteinComponentId: 'ex-b-pep',
        features: [
          { id: 'ex-b-cds', label: 'Reporter CDS', type: 'CDS', start: 1, end: 9, strand: 1, evidence: 'experimental', translation: 'MK' },
        ],
      },
    ],
    measurements: [
      {
        id: 'ex-a-rec',
        candidateId: 'ex-a',
        metric: 'Example recovery',
        value: 0,
        unit: '%',
        kind: 'EXP',
        sample: 'Demo sample A',
        conditions: 'synthetic condition',
        source: 'Synthetic demonstration',
      },
      {
        id: 'ex-b-rec',
        candidateId: 'ex-b',
        metric: 'Example recovery',
        value: 12.5,
        unit: '%',
        kind: 'EXP',
        sample: 'Demo sample B',
        conditions: 'synthetic condition',
        source: 'Synthetic demonstration',
      },
      {
        id: 'ex-a-sig-1',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 0,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A1',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-a-sig-2',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 2,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A2',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-a-sig-3',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 4,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A3',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-b-sig',
        candidateId: 'ex-b',
        metric: 'Demo signal',
        value: 5,
        unit: 'AU',
        kind: 'EXP',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Submitted result',
        statistic: 'Mean',
        sem: 0.5,
      },
    ],
    structures: [
      {
        id: 'ex-a-str',
        candidateId: 'ex-a',
        componentId: 'ex-a-pep',
        label: 'Synthetic peptide (Chain A)',
        pdbUrl: '/structures/synthetic-peptide.pdb',
        origin: 'Example',
        chain: 'A',
        defaultStyle: 'Stick',
        sourceNote: 'examples/synthetic-peptide.pdb',
      },
      {
        id: 'ex-b-str',
        candidateId: 'ex-b',
        componentId: 'ex-b-pep',
        label: 'Synthetic peptide (Chain A)',
        pdbUrl: '/structures/synthetic-peptide.pdb',
        origin: 'Example',
        chain: 'A',
        defaultStyle: 'Stick',
        sourceNote: 'examples/synthetic-peptide.pdb',
      },
    ],
    defaultComponentId: 'ex-a-pep',
    defaultCompareComponentId: 'ex-b-pep',
    defaultPosition: 1,
    defaultMetric: 'Example recovery',
  };
}

export function createInitialLibraryParts(): LibraryPart[] {
  return [
    {
      id: 'lib-sp-ige',
      name: 'IgE Signal Peptide (J00227)',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens · IMGT',
      sequence: 'MDWTWILFLVAAATRVHS',
      notes: 'Secretory leader',
      sha256Short: '8b2e4c19a7f3',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1',
      name: 'Vκ1 Signal Peptide',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens · IMGT',
      sequence: 'MDMRVPAQLLGLLLLWLPGARC',
      notes: 'WT Vκ1 leader',
      sha256Short: '4c10f82d9e04',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1-p18r',
      name: 'Vκ1 P18R Variant',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens',
      sequence: 'MDMRVPAQLLGLLLLWLRGARC',
      notes: 'Pro18Arg variant',
      sha256Short: 'd7a491c308b2',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1-p18s',
      name: 'Vκ1 P18S Variant',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens',
      sequence: 'MDMRVPAQLLGLLLLWLSGARC',
      notes: 'Pro18Ser variant',
      sha256Short: '91ef3b7c54d1',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-c099-vh',
      name: 'C099 VH (F27I_HC)',
      category: 'Variable heavy (VH)',
      kind: 'AA',
      origin: '7N3H · Homo sapiens',
      sequence: C099_HEAVY.slice(0, 118),
      notes: 'F27I_HC · CDR2 SHM',
      sha256Short: 'e32b19a8f0c7',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-his6',
      name: 'C-terminal His6 Tag',
      category: 'Purification tag',
      kind: 'AA',
      origin: 'Synthetic tag',
      sequence: 'CDKTHHHHHH',
      notes: '7N3G/7N3H Fab C-term tag',
      sha256Short: 'a17f5e842c90',
      createdAt: '2026-11-26',
    },
  ];
}
