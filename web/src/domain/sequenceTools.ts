import { comparisonRole } from './atlasCatalog';
import initImmunum, { Annotator, regionsFor } from '../vendor/immunum/immunum.js';
import type { NumberingScheme, SequenceComponent, SequenceKind } from './webviewTypes';

let numberingWasmReady = false;

export async function initializeNumberingEngine(wasmBytes?: BufferSource): Promise<void> {
  if (numberingWasmReady) return;
  if (wasmBytes) await initImmunum({ module_or_path: wasmBytes });
  else await initImmunum();
  numberingWasmReady = true;
}

export interface NumberedResidue {
  seqPos: number; // 1-based position in sequence
  aa: string;
  schemePos: string;
  region: 'FR1' | 'CDR1' | 'FR2' | 'CDR2' | 'FR3' | 'CDR3' | 'FR4' | 'Unassigned';
  isCdr: boolean;
  chain?: 'H' | 'K' | 'L';
  domainIndex?: number;
  confidence?: number;
  polymerPos?:number;
}

export interface DomainBandSummary {
  region: NumberedResidue['region'];
  startSeqPos: number;
  endSeqPos: number;
  length: number;
  diffCount: number;
  isCdr: boolean;
}

export interface RegionIdentityRow {
  region: string;
  length: number;
  matches: number;
  mismatches: number;
  gaps: number;
  identityPct: number;
}

export interface ProteinProperties {
  valid: boolean;
  length: number;
  molecularWeightDa: number;
  theoreticalPi: number | null;
  netCharge: number;
  gravy: number;
  extinctionReduced: number;
  extinctionCystine: number;
  aromaticPct: number;
  perResidueHydropathy: number[];
  perResidueCharge: number[];
}

export interface RestrictionHit {
  enzyme: string;
  site: string;
  position: number; // 1-based start
}

export const KD_HYDROPATHY: Record<string, number> = {
  A: 1.8, R: -4.5, N: -3.5, D: -3.5, C: 2.5,
  Q: -3.5, E: -3.5, G: -0.4, H: -3.2, I: 4.5,
  L: 3.8, K: -3.9, M: 1.9, F: 2.8, P: -1.6,
  S: -0.8, T: -0.7, W: -0.9, Y: -1.3, V: 4.2,
};

const AA_MW: Record<string, number> = {
  A: 89.0932, R: 174.201, N: 132.1179, D: 133.1027, C: 121.1582,
  Q: 146.1445, E: 147.1293, G: 75.0666, H: 155.1546, I: 131.1729,
  L: 131.1729, K: 146.1876, M: 149.2113, F: 165.1891, P: 115.1305,
  S: 105.0926, T: 119.1192, W: 204.2252, Y: 181.1885, V: 117.1463,
};

const CODON_TABLE: Record<string, string> = {
  TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L', CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
  ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M', GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
  TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S', CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
  ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T', GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
  TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*', CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
  AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K', GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
  TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W', CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
  AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R', GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G',
};

const HUMAN_PREFERRED_CODON: Record<string, string> = {
  A: 'GCC', C: 'TGC', D: 'GAC', E: 'GAG', F: 'TTC',
  G: 'GGC', H: 'CAC', I: 'ATC', K: 'AAG', L: 'CTG',
  M: 'ATG', N: 'AAC', P: 'CCC', Q: 'CAG', R: 'AGG',
  S: 'AGC', T: 'ACC', V: 'GTG', W: 'TGG', Y: 'TAC',
  '*': 'TGA',
};

const MOUSE_PREFERRED_CODON: Record<string, string> = {
  A: 'GCC', C: 'TGC', D: 'GAC', E: 'GAG', F: 'TTC',
  G: 'GGC', H: 'CAC', I: 'ATC', K: 'AAG', L: 'CTG',
  M: 'ATG', N: 'AAC', P: 'CCT', Q: 'CAG', R: 'AGA',
  S: 'AGC', T: 'ACC', V: 'GTG', W: 'TGG', Y: 'TAC',
  '*': 'TGA',
};

const RESTRICTION_ENZYMES: Array<{ enzyme: string; site: string }> = [
  { enzyme: 'EcoRI', site: 'GAATTC' },
  { enzyme: 'BamHI', site: 'GGATCC' },
  { enzyme: 'HindIII', site: 'AAGCTT' },
  { enzyme: 'XhoI', site: 'CTCGAG' },
  { enzyme: 'NotI', site: 'GCGGCCGC' },
  { enzyme: 'BsaI', site: 'GGTCTC' },
  { enzyme: 'BsmBI', site: 'CGTCTC' },
  { enzyme: 'NheI', site: 'GCTAGC' },
];

export function backTranslateToDna(aaSeq: string, host: 'human' | 'mouse' = 'human'): string {
  const table = host === 'mouse' ? MOUSE_PREFERRED_CODON : HUMAN_PREFERRED_CODON;
  return aaSeq
    .toUpperCase()
    .split('')
    .map((aa) => table[aa] ?? 'NNN')
    .join('');
}

export function translateDna(dna: string): string {
  const clean = dna.toUpperCase().replace(/\s/g, '').replace(/U/g, 'T');
  let out = '';
  for (let i = 0; i + 2 < clean.length; i += 3) {
    out += CODON_TABLE[clean.slice(i, i + 3)] ?? 'X';
  }
  if (clean.length % 3 !== 0) out += 'X';
  return out;
}

export function reverseComplement(dna: string): string {
  const map: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };
  return dna
    .toUpperCase()
    .split('')
    .reverse()
    .map((b) => map[b] ?? b)
    .join('');
}

/**
 * Segments an antibody heavy or light variable domain into FR1..CDR3..FR4 (+ Constant)
 * using the locally bundled Immunum WebAssembly engine. Residues outside confidently
 * numbered variable domains remain unassigned.
 */
const numberingCache = new Map<string, NumberedResidue[]>();

export function numberAntibodySequence(
  sequence: string,
  chainRole: 'H' | 'L' | 'Peptide' | 'Plasmid' | undefined,
  scheme: NumberingScheme
): NumberedResidue[] {
  const seq = sequence.toUpperCase();
  const unassigned = (): NumberedResidue[] => Array.from(seq, (aa, i) => ({
      seqPos: i + 1,
      aa,
      schemePos: '',
      region: 'Unassigned' as const,
      isCdr: false,
    }));

  if (!numberingWasmReady || seq.length < 30 || chainRole === 'Peptide' || chainRole === 'Plasmid') {
    return unassigned();
  }

  const cacheKey = `${scheme}:${chainRole ?? 'any'}:${seq}`;
  const cached = numberingCache.get(cacheKey);
  if (cached) return cached;

  const allowedChains = chainRole === 'H' ? ['H'] : chainRole === 'L' ? ['K', 'L'] : ['H', 'K', 'L'];
  const annotator = new Annotator(allowedChains, scheme);
  const output = unassigned();
  const domainIndices: Record<string, number> = {};
  const regionOrder = ['fr1', 'cdr1', 'fr2', 'cdr2', 'fr3', 'cdr3', 'fr4'] as const;

  try {
    for (const domain of annotator.numberDomains(seq)) {
      if (
        domain.error || !domain.numbering || !domain.chain ||
        domain.queryStart === null || domain.queryEnd === null ||
        domain.confidence === null || !['H', 'K', 'L'].includes(domain.chain)
      ) continue;

      const chain = domain.chain as 'H' | 'K' | 'L';
      const assignments = Array.from(domain.numbering.entries());
      const start = domain.queryStart;
      const end = domain.queryEnd;
      if (
        assignments.length === 0 || start < 0 || end < start || end >= seq.length ||
        assignments.length !== end - start + 1 ||
        assignments.map(([, aa]) => aa).join('') !== seq.slice(start, end + 1)
      ) continue;

      const spans = regionsFor(scheme, chain);
      const domainIndex = domainIndices[chain] ?? 0;
      domainIndices[chain] = domainIndex + 1;
      for (let offset = 0; offset < assignments.length; offset++) {
        const [schemePos, aa] = assignments[offset];
        const seqPos = start + offset + 1;
        const base = Number.parseInt(schemePos, 10);
        if (seq[seqPos - 1] !== aa || !Number.isInteger(base)) continue;
        const regionKey = regionOrder.find((key) => {
          const [first, last] = spans[key];
          return base >= first && base <= last;
        });
        if (!regionKey) continue;
        const region = regionKey.toUpperCase() as NumberedResidue['region'];
        output[seqPos - 1] = {
          seqPos,
          aa,
          schemePos,
          region,
          isCdr: region === 'CDR1' || region === 'CDR2' || region === 'CDR3',
          chain,
          domainIndex,
          confidence: domain.confidence,
        };
      }
    }
  } finally {
    annotator.free();
  }
  if (numberingCache.size > 400) numberingCache.clear();
  numberingCache.set(cacheKey, output);
  return output;
}

export function getCompleteVariableDomainSequence(
  sequence: string,
  chainRole: 'H' | 'L' | 'Peptide' | 'Plasmid' | undefined
): string | null {
  if (chainRole !== 'H' && chainRole !== 'L') return null;
  const rows = numberAntibodySequence(sequence, chainRole, 'imgt')
    .filter((row) => row.region !== 'Unassigned' && row.chain && row.domainIndex === 0)
    .sort((a, b) => a.seqPos - b.seqPos);
  if (rows.length === 0) return null;
  const byPosition = new Map(rows.map((row) => [row.schemePos, row.aa]));
  const terminal = chainRole === 'H' ? '128' : '127';
  if (
    rows[0].schemePos !== '1' ||
    byPosition.get('23') !== 'C' ||
    byPosition.get('104') !== 'C' ||
    !['F', 'W'].includes(byPosition.get('118') ?? '') ||
    rows[rows.length - 1].schemePos !== terminal
  ) return null;
  return rows.map((row) => row.aa).join('');
}

export function buildDomainBands(
  numbered: NumberedResidue[],
  diffPositions: Set<number>
): DomainBandSummary[] {
  const order: Array<NumberedResidue['region']> = [
    'FR1', 'CDR1', 'FR2', 'CDR2', 'FR3', 'CDR3', 'FR4',
  ];
  const out: DomainBandSummary[] = [];
  for (const reg of order) {
    const items = numbered.filter((r) => r.region === reg);
    if (items.length === 0) continue;
    const diffCount = items.filter((r) => diffPositions.has(r.seqPos)).length;
    out.push({
      region: reg,
      startSeqPos: items[0].seqPos,
      endSeqPos: items[items.length - 1].seqPos,
      length: items.length,
      diffCount,
      isCdr: reg === 'CDR1' || reg === 'CDR2' || reg === 'CDR3',
    });
  }
  return out;
}

export function computeRegionIdentities(
  primary: SequenceComponent,
  compare: SequenceComponent,
  scheme: NumberingScheme
): RegionIdentityRow[] {
  if (primary.kind !== 'AA' || compare.kind !== 'AA') return [];
  const primaryRows = numberAntibodySequence(primary.sequence, primary.chainRole, scheme)
    .filter((r) => r.region !== 'Unassigned' && r.chain && r.domainIndex !== undefined);
  const compareRows = numberAntibodySequence(compare.sequence, compare.chainRole, scheme)
    .filter((r) => r.region !== 'Unassigned' && r.chain && r.domainIndex !== undefined);
  const compareDomains = new Set(compareRows.map((r) => `${r.chain}:${r.domainIndex}`));
  const primaryDomains = new Set(primaryRows.map((r) => `${r.chain}:${r.domainIndex}`));
  const sharedDomains = new Set([...primaryDomains].filter((key) => compareDomains.has(key)));
  if (sharedDomains.size === 0) return [];

  const regions = ['FR1', 'CDR1', 'FR2', 'CDR2', 'FR3', 'CDR3', 'FR4'] as const;
  const rows: RegionIdentityRow[] = [];

  for (const region of regions) {
    const left = primaryRows.filter((r) => r.region === region && sharedDomains.has(`${r.chain}:${r.domainIndex}`));
    const right = compareRows.filter((r) => r.region === region && sharedDomains.has(`${r.chain}:${r.domainIndex}`));
    const leftByPosition = new Map(left.map((r) => [`${r.chain}:${r.domainIndex}:${r.schemePos}`, r]));
    const rightByPosition = new Map(right.map((r) => [`${r.chain}:${r.domainIndex}:${r.schemePos}`, r]));
    const positions = new Set([...leftByPosition.keys(), ...rightByPosition.keys()]);
    if (positions.size === 0) continue;

    let matches = 0;
    let mismatches = 0;
    let gaps = 0;
    for (const key of positions) {
      const a = leftByPosition.get(key);
      const b = rightByPosition.get(key);
      if (!a || !b) gaps++;
      else if (a.aa === b.aa) matches++;
      else mismatches++;
    }
    rows.push({
      region,
      length: positions.size,
      matches,
      mismatches,
      gaps,
      identityPct: Math.round((matches / positions.size) * 1000) / 10,
    });
  }
  return rows;
}

export function computeNumberedDiffPositions(
  primary: SequenceComponent,
  compare: SequenceComponent | undefined,
  scheme: NumberingScheme
): Set<number> {
  if (!compare || primary.kind !== 'AA' || compare.kind !== 'AA') {
    return computeDiffPositions(primary.sequence, compare?.sequence);
  }
  const left = numberAntibodySequence(primary.sequence, primary.chainRole, scheme)
    .filter((r) => r.region !== 'Unassigned' && r.chain && r.domainIndex !== undefined);
  const right = numberAntibodySequence(compare.sequence, compare.chainRole, scheme)
    .filter((r) => r.region !== 'Unassigned' && r.chain && r.domainIndex !== undefined);
  const rightByKey = new Map(right.map((r) => [`${r.chain}:${r.domainIndex}:${r.schemePos}`, r.aa]));
  const leftDomains = new Set(left.map((r) => `${r.chain}:${r.domainIndex}`));
  const rightDomains = new Set(right.map((r) => `${r.chain}:${r.domainIndex}`));
  const sharedDomains = new Set([...leftDomains].filter((key) => rightDomains.has(key)));
  if (sharedDomains.size === 0) return new Set();
  return new Set(left
    .filter((r) => sharedDomains.has(`${r.chain}:${r.domainIndex}`) &&
      rightByKey.get(`${r.chain}:${r.domainIndex}:${r.schemePos}`) !== r.aa)
    .map((r) => r.seqPos));
}

export function computeDiffPositions(seqA: string, seqB?: string | null): Set<number> {
  const diffs = new Set<number>();
  if (!seqB) return diffs;
  const a = seqA.toUpperCase();
  const b = seqB.toUpperCase();
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) diffs.add(i + 1);
  }
  return diffs;
}

export function findMotifMatches(
  sequence: string,
  query: string,
  rangeStart = 1,
  rangeEnd = sequence.length
): number[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const seq = sequence.toUpperCase();
  const hits: number[] = [];
  const lo = Math.max(0, rangeStart - 1);
  const hi = Math.min(seq.length, rangeEnd);
  for (let i = lo; i <= hi - q.length; i++) {
    if (seq.slice(i, i + q.length) === q) {
      hits.push(i + 1); // 1-based position
    }
  }
  return hits;
}

export function calculateProteinProperties(seq: string, pH = 7.4): ProteinProperties {
  const clean = seq.toUpperCase().replace(/\s/g, '');
  const valid = /^[ACDEFGHIKLMNPQRSTVWY]+$/.test(clean) && Number.isFinite(pH) && pH >= 0 && pH <= 14;
  if (!valid) {
    return {
      valid: false,
      length: clean.length,
      molecularWeightDa: Number.NaN,
      theoreticalPi: null,
      netCharge: Number.NaN,
      gravy: Number.NaN,
      extinctionReduced: Number.NaN,
      extinctionCystine: Number.NaN,
      aromaticPct: Number.NaN,
      perResidueHydropathy: [],
      perResidueCharge: [],
    };
  }
  const n = clean.length;
  let mw = -18.0153 * (n - 1);
  let hydroSum = 0;
  let cys = 0;
  let trp = 0;
  let tyr = 0;
  let aro = 0;

  const counts: Record<string, number> = {};
  const perResidueHydropathy: number[] = [];

  for (const aa of clean) {
    counts[aa] = (counts[aa] ?? 0) + 1;
    mw += AA_MW[aa];
    const h = KD_HYDROPATHY[aa] ?? 0;
    hydroSum += h;
    perResidueHydropathy.push(h);
    if (aa === 'C') cys++;
    if (aa === 'W') { trp++; aro++; }
    if (aa === 'Y') { tyr++; aro++; }
    if (aa === 'F') aro++;
  }

  const nTerminalPk: Record<string, number> = {
    A: 7.59, M: 7, S: 6.93, P: 8.36, T: 6.82, V: 7.44, E: 7.7,
  };
  const cTerminalPk: Record<string, number> = { D: 4.55, E: 4.75 };
  const nTermPk = nTerminalPk[clean[0]] ?? 7.5;
  const cTermPk = cTerminalPk[clean[n - 1]] ?? 3.55;
  const positivePk: Record<string, number> = { K: 10, R: 12, H: 5.98 };
  const negativePk: Record<string, number> = { D: 4.05, E: 4.45, C: 9, Y: 10 };
  const chargeAtPh = (testPh: number) => {
    let pos = 1 / (10 ** (testPh - nTermPk) + 1);
    let neg = 1 / (10 ** (cTermPk - testPh) + 1);
    for (const [aa, pk] of Object.entries(positivePk)) {
      pos += (counts[aa] ?? 0) / (10 ** (testPh - pk) + 1);
    }
    for (const [aa, pk] of Object.entries(negativePk)) {
      neg += (counts[aa] ?? 0) / (10 ** (pk - testPh) + 1);
    }
    return pos - neg;
  };

  let theoreticalPi: number | null = null;
  if (chargeAtPh(0) >= 0 && chargeAtPh(14) <= 0) {
    let lo = 0;
    let hi = 14;
    let ph = 7.775;
    while (hi - lo > 0.0001) {
      if (chargeAtPh(ph) > 0) lo = ph;
      else hi = ph;
      ph = (lo + hi) / 2;
    }
    theoreticalPi = ph;
  }

  const perResidueCharge = Array.from(clean, (aa, index) => {
    let charge = 0;
    if (positivePk[aa] !== undefined) charge += 1 / (10 ** (pH - positivePk[aa]) + 1);
    if (negativePk[aa] !== undefined) charge -= 1 / (10 ** (negativePk[aa] - pH) + 1);
    if (index === 0) charge += 1 / (10 ** (pH - nTermPk) + 1);
    if (index === n - 1) charge -= 1 / (10 ** (cTermPk - pH) + 1);
    return charge;
  });
  const extReduced = trp * 5500 + tyr * 1490;
  const extCystine = extReduced + Math.floor(cys / 2) * 125;

  return {
    valid: true,
    length: clean.length,
    molecularWeightDa: mw,
    theoreticalPi,
    netCharge: chargeAtPh(pH),
    gravy: hydroSum / n,
    extinctionReduced: extReduced,
    extinctionCystine: extCystine,
    aromaticPct: (aro / n) * 100,
    perResidueHydropathy,
    perResidueCharge,
  };
}

export function calculatePrimerTm(primerSeq: string): {
  length: number;
  gcPct: number | null;
  tmC: number | null;
} {
  const clean = primerSeq.toUpperCase().replace(/\s/g, '');
  if (clean.length < 2 || clean.length > 200 || !/^[ACGT]+$/.test(clean)) {
    return { length: clean.length, gcPct: null, tmC: null };
  }
  const gc = (clean.match(/[GC]/g) ?? []).length;
  const gcPct = (gc / clean.length) * 100;
  const nearestNeighbors: Record<string, [number, number]> = {
    'AA/TT': [-7.6, -21.3], 'AT/TA': [-7.2, -20.4], 'TA/AT': [-7.2, -21.3],
    'CA/GT': [-8.5, -22.7], 'GT/CA': [-8.4, -22.4], 'CT/GA': [-7.8, -21],
    'GA/CT': [-8.2, -22.2], 'CG/GC': [-10.6, -27.2], 'GC/CG': [-9.8, -24.4],
    'GG/CC': [-8, -19.9],
  };
  let enthalpy = 0.2;
  let entropy = -5.7;
  const ends = clean[0] + clean[clean.length - 1];
  enthalpy += 2.2 * (ends.match(/[AT]/g)?.length ?? 0);
  entropy += 6.9 * (ends.match(/[AT]/g)?.length ?? 0);
  const complement: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };
  for (let index = 0; index < clean.length - 1; index++) {
    const top = clean.slice(index, index + 2);
    const bottom = `${complement[top[0]]}${complement[top[1]]}`;
    const stack = nearestNeighbors[`${top}/${bottom}`] ?? nearestNeighbors[`${bottom.split('').reverse().join('')}/${top.split('').reverse().join('')}`];
    if (!stack) return { length: clean.length, gcPct: null, tmC: null };
    enthalpy += stack[0];
    entropy += stack[1];
  }
  const sodiumMolar = 50e-3;
  const saltEntropyCorrection = 0.368 * (clean.length - 1) * Math.log(sodiumMolar);
  entropy += saltEntropyCorrection;
  const strandConcentrationMolar = 250e-9;
  const tmC = (1000 * enthalpy) / (entropy + 1.987 * Math.log(strandConcentrationMolar)) - 273.15;
  return {
    length: clean.length,
    gcPct,
    tmC,
  };
}

export function findRestrictionSites(dnaSeq: string, circular = false): RestrictionHit[] {
  const seq = dnaSeq.toUpperCase();
  if (!/^[ACGT]+$/.test(seq)) return [];
  const longest = Math.max(...RESTRICTION_ENZYMES.map((enzyme) => enzyme.site.length));
  const searchable = circular ? seq + seq.slice(0, longest - 1) : seq;
  const hits: RestrictionHit[] = [];
  for (const { enzyme, site } of RESTRICTION_ENZYMES) {
    let idx = searchable.indexOf(site);
    while (idx >= 0 && idx < seq.length) {
      hits.push({ enzyme, site, position: idx + 1 });
      idx = searchable.indexOf(site, idx + 1);
    }
  }
  return hits.sort((a, b) => a.position - b.position);
}

export function applyNamedVariants(
  baseSequence: string,
  specText: string
): Array<{ name: string; sequence: string; mutations: string[]; warnings: string[] }> {
  const lines = specText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: Array<{
    name: string;
    sequence: string;
    mutations: string[];
    warnings: string[];
  }> = [];

  for (const line of lines) {
    const [rawName, rawMuts] = line.includes('|')
      ? line.split('|', 2)
      : [line, line];
    const name = rawName.trim();
    const tokens = (rawMuts ?? '')
      .split(/[,\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    const chars = baseSequence.toUpperCase().split('');
    const warnings: string[] = [];
    const applied: string[] = [];

    for (const tok of tokens) {
      const m = tok.match(/^([A-Z])(\d+)([A-Z])$/);
      if (!m) {
        warnings.push(`Skipped unrecognized token "${tok}"`);
        continue;
      }
      const fromAa = m[1];
      const pos = Number(m[2]);
      const toAa = m[3];
      if (pos < 1 || pos > chars.length) {
        warnings.push(`${tok}: position ${pos} out of bounds (1..${chars.length})`);
        continue;
      }
      if (chars[pos - 1] !== fromAa) {
        warnings.push(`${tok}: expected ${fromAa} at ${pos}, found ${chars[pos - 1]}`);
      }
      chars[pos - 1] = toAa;
      applied.push(tok);
    }
    results.push({
      name: name || 'Variant',
      sequence: chars.join(''),
      mutations: applied,
      warnings,
    });
  }
  return results;
}

export function formatFasta(header: string, sequence: string, kind: SequenceKind): string {
  const wrapped = sequence.match(/.{1,70}/g)?.join('\n') ?? sequence;
  return `>${header} [${kind}]\n${wrapped}`;
}

export function buildSequenceSvg(
  title: string,
  sequence: string,
  selectedPos: number,
  diffSet: Set<number>
): string {
  const chars = sequence.toUpperCase().split('');
  const cols = 30;
  const rows = Math.ceil(chars.length / cols);
  const cellW = 22;
  const cellH = 24;
  const padX = 52;
  const padY = 44;
  const width = padX + cols * cellW + 20;
  const height = padY + rows * cellH + 24;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<text x="16" y="24" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="14" font-weight="600" fill="#172a3b">${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
  ];

  for (let r = 0; r < rows; r++) {
    const startPos = r * cols + 1;
    const y = padY + r * cellH;
    parts.push(
      `<text x="44" y="${y + 15}" text-anchor="end" font-family="JetBrains Mono, Consolas, monospace" font-size="11" fill="#4b5f72">${startPos}</text>`
    );
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (idx >= chars.length) break;
      const pos = idx + 1;
      const x = padX + c * cellW;
      const isSel = pos === selectedPos;
      const isDiff = diffSet.has(pos);
      const fill = isSel ? '#126960' : isDiff ? '#fff0b6' : '#eaf3f0';
      const fg = isSel ? '#ffffff' : '#172a3b';
      parts.push(
        `<rect x="${x}" y="${y}" width="20" height="20" rx="2" fill="${fill}"/>` +
          `<text x="${x + 10}" y="${y + 14}" text-anchor="middle" font-family="JetBrains Mono, Consolas, monospace" font-size="12" font-weight="600" fill="${fg}">${chars[idx]}</text>`
      );
    }
  }
  parts.push('</svg>');
  return parts.join('');
}

export interface SequenceLiabilityHit {
  startPos: number;
  endPos: number;
  motif: string;
  code: 'Deam' | 'Isom' | 'Glyc' | 'Ox' | 'Cys';
  label: string;
}

export function detectSequenceLiabilities(
  sequence: string,
  chainRole: 'H' | 'L' | 'Peptide' | 'Plasmid' | undefined,
  scheme: NumberingScheme = 'imgt'
): SequenceLiabilityHit[] {
  const seq = sequence.toUpperCase();
  if (seq.length < 70 || chainRole === 'Peptide' || chainRole === 'Plasmid') {
    return [];
  }
  const numbered = numberAntibodySequence(seq, chainRole, scheme);
  const hits: SequenceLiabilityHit[] = [];

  for (let i = 0; i < numbered.length; i++) {
    const r = numbered[i];
    if (r.region === 'Unassigned') continue;
    const pos = r.seqPos;
    const di = seq.slice(i, i + 2);
    const tri = seq.slice(i, i + 3);

    if (tri.length === 3 && tri[0] === 'N' && tri[1] !== 'P' && (tri[2] === 'S' || tri[2] === 'T')) {
      hits.push({ startPos: pos, endPos: pos + 2, motif: tri, code: 'Glyc', label: 'N-Glycan' });
    }
    if (di === 'NG' || di === 'NS') {
      hits.push({ startPos: pos, endPos: pos + 1, motif: di, code: 'Deam', label: 'Deamidation' });
    }
    if (di === 'DG' || di === 'DS') {
      hits.push({ startPos: pos, endPos: pos + 1, motif: di, code: 'Isom', label: 'Isomerization' });
    }
    if (r.isCdr && (r.aa === 'M' || r.aa === 'W')) {
      hits.push({ startPos: pos, endPos: pos, motif: r.aa, code: 'Ox', label: 'Oxidation' });
    }
    if (r.isCdr && r.aa === 'C') {
      hits.push({ startPos: pos, endPos: pos, motif: 'C', code: 'Cys', label: 'Free Cys' });
    }
  }
  return hits;
}

export function describeMutationDelta(fromAa: string, toAa: string): string {
  const q = (aa: string) => ('KR'.includes(aa) ? '+1' : 'DE'.includes(aa) ? '−1' : aa === 'H' ? 'δ+' : '0');
  const cls = (aa: string) => {
    if ('FWY'.includes(aa)) return 'Arom';
    if ('AVILM'.includes(aa)) return 'Hydrophob';
    if ('KR'.includes(aa)) return 'Basic';
    if ('DE'.includes(aa)) return 'Acidic';
    if ('STNQ'.includes(aa)) return 'Polar';
    return 'Spec';
  };
  const qf = q(fromAa);
  const qt = q(toAa);
  if (qf !== qt) return `${qf}→${qt}`;
  const cf = cls(fromAa);
  const ct = cls(toAa);
  return cf === ct ? `${cf} (cons)` : `${cf}→${ct}`;
}

export interface FastaParsedEntry {
  header: string;
  sequence: string;
  kind: SequenceKind | 'ambiguous';
}

export function invalidFastaRecords(text:string):string[] {
  return text.trim().split(/^>/m).flatMap((block,i)=>{
    if(!i&&!block.trim())return [];
    const lines=block.split(/\r?\n/);
    const label=i?lines.shift()?.trim():'';
    const seq=lines.filter(l=>!l.trim().startsWith(';')).join('').replace(/\s/g,'');
    return /^[A-Za-z*]+$/.test(seq)?[]:[(label||'Record '+(i||1))+' · '+(seq?'invalid characters':'empty sequence')];
  });
}

export function parseFastaText(text: string): FastaParsedEntry[] {
  const entries: FastaParsedEntry[] = [];
  let currentHeader = '';
  let seqLines: string[] = [];

  const flush = () => {
    const raw = seqLines.join('').replace(/\s/g, '').toUpperCase();
    if (!raw || !/^[A-Z*]+$/.test(raw)) return;
    const dnaHeader = /\b(dna|cdna|rna|nucleotide|plasmid|construct)\b/i.test(currentHeader);
    const proteinHeader = /\b(aa|protein|peptide)\b/i.test(currentHeader);
    const isDna = !proteinHeader && ((dnaHeader && /^[ACGTRYSWKMBDHVN]+$/.test(raw)) ||
      (/^[ACGTUN]+$/.test(raw) && (raw.length >= 12 || /U/.test(raw))));
    const ambiguous = !isDna && /^[ACGTN]+$/.test(raw) && !/\b(aa|protein|peptide)\b/i.test(currentHeader);
    entries.push({
      header: currentHeader || `Imported ${entries.length + 1}`,
      sequence: raw,
      kind: isDna ? 'DNA' : ambiguous ? 'ambiguous' : 'AA',
    });
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';')) continue;
    if (trimmed.startsWith('>')) {
      flush();
      currentHeader = trimmed.slice(1).trim();
      seqLines = [];
    } else {
      seqLines.push(trimmed);
    }
  }
  flush();
  return entries;
}

/**
 * CAI is intentionally unavailable in the standalone browser build. The Python
 * application owns the checksummed CoCoPUTs reference; its redistribution
 * license review is still open, so this build must not bundle or approximate it.
 */
export function calculateHumanCai(_dnaSeq: string): number | null {
  return null;
}

function extractCdsMappingBases(dnaComp: SequenceComponent): Array<{ dnaPos: number; base: string }> {
  const seq = dnaComp.sequence.toUpperCase();
  const cdsFeatures = dnaComp.features?.filter((feature) => feature.type === 'CDS') ?? [];
  if (cdsFeatures.length !== 1) return [];
  const cds = cdsFeatures[0];
  if (cds.translationVerified !== true || (cds.translationTable ?? 1) !== 1) return [];
  const intervals = cds.intervals ?? [[cds.start, cds.end] as [number, number]];
  if (intervals.length === 0 || intervals.some(([start, end]) =>
    !Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > seq.length
  )) return [];
  const ordered: Array<{ dnaPos: number; base: string }> = [];
  if (cds?.strand === -1) {
    const revMap: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };
    for (let k = intervals.length - 1; k >= 0; k--) {
      const [s, e] = intervals[k];
      for (let p = e; p >= s; p--) {
        const b = seq[p - 1] ?? 'N';
        ordered.push({ dnaPos: p, base: revMap[b] ?? b });
      }
    }
  } else {
    for (const [s, e] of intervals) {
      for (let p = s; p <= e; p++) {
        ordered.push({ dnaPos: p, base: seq[p - 1] ?? 'N' });
      }
    }
  }
  const frameOffset = Math.max(0, Math.min(2, (cds?.codonStart ?? 1) - 1));
  return ordered.slice(frameOffset);
}

export function getCodingSequence(dnaComp: SequenceComponent): string {
  if (dnaComp.kind !== 'DNA') return '';
  return extractCdsMappingBases(dnaComp).map((entry) => entry.base).join('');
}

function verifiedCdsAaOffset(
  dnaComp: SequenceComponent,
  proteinSequence?: string
): { translation: string; offset: number } | null {
  const cds = dnaComp.features?.find((feature) => feature.type === 'CDS');
  if (!cds || cds.translationVerified !== true) return null;
  const translation = cds.verifiedTranslation;
  if (typeof translation !== 'string' || !translation || /[^ACDEFGHIKLMNPQRSTVWY*]/i.test(translation)) return null;
  if (!proteinSequence) return { translation, offset: 0 };
  const offset = translation.indexOf(proteinSequence);
  return offset >= 0 ? { translation, offset } : null;
}

export function dnaPosToAaPos(
  dnaComp: SequenceComponent,
  dnaPos: number,
  proteinSequence?: string
): { aaPos: number; codon: string; aa: string } | null {
  if (dnaComp.kind !== 'DNA') return null;
  const bases = extractCdsMappingBases(dnaComp);
  const idx = bases.findIndex((b) => b.dnaPos === dnaPos);
  if (idx < 0) return null;
  const tripletIdx = Math.floor(idx / 3);
  const codonStart = tripletIdx * 3;
  if (codonStart + 2 >= bases.length) return null;
  const codon =
    bases[codonStart].base + bases[codonStart + 1].base + bases[codonStart + 2].base;
  const aa = translateDna(codon);
  const verified = verifiedCdsAaOffset(dnaComp, proteinSequence);
  if (!verified || aa === '*' || verified.translation[tripletIdx] !== aa ||
    tripletIdx < verified.offset || tripletIdx >= verified.offset + (proteinSequence?.length ?? verified.translation.length)) return null;
  const aaPos = tripletIdx + 1 - verified.offset;
  if (aaPos < 1) return null;
  return { aaPos, codon, aa };
}

export function mappedCodon(dna: SequenceComponent, protein: SequenceComponent, position: number) {
  if (dna.candidateId !== protein.candidateId || protein.kind !== 'AA' || !protein.sequence ||
      protein.linkedCodingComponentId !== dna.id || (dna.linkedProteinComponentId && dna.linkedProteinComponentId !== protein.id)) return null;
  const translation = dna.features?.find(feature => feature.type === 'CDS')?.verifiedTranslation;
  if (!translation || translation.indexOf(protein.sequence) !== translation.lastIndexOf(protein.sequence)) return null;
  const first = aaPosToDnaPos(dna, position, protein.sequence);
  if (first === null) return null;
  const bases = extractCdsMappingBases(dna);
  const start = bases.findIndex(base => base.dnaPos === first);
  const triplet = bases.slice(start, start + 3);
  return { positions: triplet.map(base => base.dnaPos), codon: triplet.map(base => base.base).join('') };
}

export function aaPosToDnaPos(
  dnaComp: SequenceComponent,
  aaPos: number,
  proteinSequence?: string
): number | null {
  if (dnaComp.kind !== 'DNA' || !Number.isInteger(aaPos) || aaPos < 1) return null;
  const bases = extractCdsMappingBases(dnaComp);
  const verified = verifiedCdsAaOffset(dnaComp, proteinSequence);
  if (!verified || (proteinSequence && aaPos > proteinSequence.length) ||
    aaPos + verified.offset > verified.translation.length) return null;
  const codonIdx = (aaPos - 1 + verified.offset) * 3;
  const dnaPos = bases[codonIdx]?.dnaPos;
  if (!dnaPos) return null;
  const mapped = dnaPosToAaPos(dnaComp, dnaPos, proteinSequence);
  return mapped?.aaPos === aaPos ? dnaPos : null;
}

/**
 * Preserve a cursor only when its coordinate system is meaningful on the next
 * sequence. DNA/protein transitions require an explicit verified CDS link.
 */
export function mapPositionOnComponentSwitch(
  current: SequenceComponent,
  next: SequenceComponent,
  position: number
): number {
  if (next.sequence.length === 0) return 1;
  if (current.id === next.id || current.kind === next.kind) {
    return Math.max(1, Math.min(next.sequence.length, Math.trunc(position) || 1));
  }
  if (current.kind === 'DNA' && current.linkedProteinComponentId === next.id) {
    return dnaPosToAaPos(current, position, next.sequence)?.aaPos ?? 1;
  }
  if (current.kind === 'AA' && current.linkedCodingComponentId === next.id) {
    return aaPosToDnaPos(next, position, current.sequence) ?? 1;
  }
  // Different molecule coordinates are never carried over as if they matched.
  return 1;
}

export function comparisonChoices(components: SequenceComponent[], active: SequenceComponent, candidateId: string) {
  if (candidateId === active.candidateId || !active.sequence.length) return [];
  return components.filter(c => c.candidateId === candidateId && c.sequence.length > 0 && areComponentsComparable(active, c));
}

export function areComponentsComparable(
  a: SequenceComponent,
  b: SequenceComponent
): boolean {
  if (a.id === b.id || a.kind !== b.kind) return false;
  return comparisonRole(a) === comparisonRole(b);
}

export function parseGenBankText(text: string): {
  label: string;
  kind: SequenceKind;
  circular: boolean;
  sequence: string;
  features: NonNullable<SequenceComponent['features']>;
} | null {
  const lines = text.split(/\r?\n/);
  const locusLine = lines.find((l) => l.startsWith('LOCUS'));
  if (!locusLine && !lines.some((l) => l.startsWith('ORIGIN'))) return null;

  const locusParts = (locusLine ?? '').trim().split(/\s+/);
  const label = locusParts[1] || 'GenBank record';
  const circular = /circular/i.test(locusLine ?? '');
  const isAa = /\baa\b/i.test(locusLine ?? '') && !/\bbp\b/i.test(locusLine ?? '');

  const originIdx = lines.findIndex((l) => /^ORIGIN\b/.test(l));
  const endIdx = lines.findIndex((l, idx) => idx > originIdx && /^\/\//.test(l.trim()));
  const seqRaw =
    originIdx >= 0
      ? lines
          .slice(originIdx + 1, endIdx > originIdx ? endIdx : lines.length)
          .join('')
          .replace(/[^A-Za-z]/g, '')
          .toUpperCase()
      : '';
  if (!seqRaw) return null;

  const features: NonNullable<SequenceComponent['features']> = [];
  const featIdx = lines.findIndex((l) => /^FEATURES\b/.test(l));
  if (featIdx >= 0) {
    const featEnd = originIdx > featIdx ? originIdx : lines.length;
    let cur: {
      type: string;
      loc: string;
      label?: string;
      translation?: string;
      note?: string;
      direction?: 'both'|'unspecified';
      codonStart?: number;
      translationTable?: number;
    } | null = null;
    let activeTranslation = false;
    const flushFeat = () => {
      if (!cur) return;
      const strand: 1 | -1 = /complement\(/i.test(cur.loc) ? -1 : 1;
      const matches = Array.from(cur.loc.matchAll(/(\d+)\.\.(\d+)/g));
      if (matches.length > 0) {
        const intervals = matches.map((m) => [Number(m[1]), Number(m[2])] as [number, number]);
        if (intervals.some(([start, end]) => start < 1 || end < start ||
          start > seqRaw.length || end > seqRaw.length)) return;
        const requestedCodonStart = cur.codonStart ?? 1;
        const validCodonStart = [1, 2, 3].includes(requestedCodonStart);
        const codonStart = validCodonStart ? requestedCodonStart as 1 | 2 | 3 : 1;
        const translationTable = cur.translationTable ?? 1;
        const translation = cur.translation?.replace(/\s/g, '').toUpperCase();
        let verifiedTranslation: string | undefined;
        let translationVerified = false;
        const range = '\\d+\\.\\.\\d+';
        const joined = `join\\(${range}(?:,${range})*\\)`;
        const locationSupported = new RegExp(`^(?:${range}|${joined}|complement\\((?:${range}|${joined})\\))$`)
          .test(cur.loc);
        if (!cur.direction && cur.type === 'CDS' && !isAa && validCodonStart && translationTable === 1 &&
          locationSupported) {
          const bases: string[] = [];
          const complementBase: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C', U: 'A' };
          if (strand === -1) {
            for (let k = intervals.length - 1; k >= 0; k--) {
              const [start, end] = intervals[k];
              for (let pos = end; pos >= start; pos--) {
                const base = seqRaw[pos - 1] ?? 'N';
                bases.push(complementBase[base] ?? base);
              }
            }
          } else {
            for (const [start, end] of intervals) {
              for (let pos = start; pos <= end; pos++) bases.push(seqRaw[pos - 1] ?? 'N');
            }
          }
          const calculated = translateDna(bases.slice(codonStart - 1).join(''));
          const withoutStop = calculated.endsWith('*') ? calculated.slice(0, -1) : calculated;
          if (calculated && !calculated.includes('X') &&
            (!translation || translation === calculated || translation === withoutStop)) {
            verifiedTranslation = withoutStop;
            translationVerified = true;
          }
        }
        features.push({
          id: `gb-${features.length + 1}`,
          label: cur.label || cur.type,
          type: cur.type === 'sig_peptide' ? 'Signal peptide' : cur.type === 'CDS' ? 'CDS' : 'Feature',
          start: Math.min(...intervals.map(([s]) => s)),
          end: Math.max(...intervals.map(([, e]) => e)),
          intervals: intervals.length > 1 ? intervals : undefined,
          strand:cur.direction?undefined:strand,
          evidence: 'unknown',
          translation: translation ?? verifiedTranslation,
          verifiedTranslation,
          translationVerified,
          codonStart,
          translationTable,
          qualifierNote: [cur.note,cur.direction&&'Direction: '+cur.direction].filter(Boolean).join(' · ')||undefined,
        });
      }
    };

    for (let i = featIdx + 1; i < featEnd; i++) {
      const line = lines[i];
      const featureType = line.slice(5, 21).trim();
      const body = line.slice(21).trim();
      if (featureType) {
        flushFeat();
        cur = { type: featureType, loc: body };
        activeTranslation = false;
      } else if (cur && body.startsWith('/')) {
        const q = body;
        activeTranslation = false;
        const labelMatch = /^\/(?:label|product|gene)="?([^"]+)"?/.exec(q);
        if (labelMatch && !cur.label) cur.label = labelMatch[1];
        const trMatch = /^\/translation=(.*)$/.exec(q);
        if (trMatch) {
          const value = trMatch[1].trim();
          activeTranslation = value.startsWith('"') && !value.endsWith('"');
          cur.translation = value.replace(/^"/, '').replace(/"$/, '').replace(/\s/g, '').toUpperCase();
        }
        const direction=/^\/snapgene_direction="(both|unspecified)"$/.exec(q);
        if(direction)cur.direction=direction[1]==='both'?'both':'unspecified';
        const noteMatch = /^\/note="?(.+?)"?$/.exec(q);
        if (noteMatch) cur.note = noteMatch[1];
        const codonStartMatch = /^\/codon_start=(\d+)/.exec(q);
        if (codonStartMatch) cur.codonStart = Number(codonStartMatch[1]);
        const tableMatch = /^\/transl_table=(\d+)/.exec(q);
        if (tableMatch) cur.translationTable = Number(tableMatch[1]);
      } else if (cur && body && activeTranslation) {
        cur.translation = (cur.translation ?? '') + body.replace(/["\s]/g, '').toUpperCase();
        if (body.endsWith('"')) activeTranslation = false;
      } else if (cur && body) {
        cur.loc += body.replace(/\s/g, '');
      }
    }
    flushFeat();
  }

  return {
    label,
    kind: isAa ? 'AA' : 'DNA',
    circular,
    sequence: seqRaw,
    features,
  };
}

export interface ParsedMeasurementRow {
  candidateId: string;
  metric: string;
  value: number;
  unit: string;
  kind: 'EXP' | 'REF' | 'CALC' | 'EXT';
  sample?: string;
  conditions?: string;
  source?: string;
  axisName?: string;
  axisValue?: number;
  axisUnit?: string;
  sourceRow?: number;
  eventTime?: string;
  replicateSet?: string;
  statistic?: string;
  n?: number;
  sd?: number;
  sem?: number;
}

export interface MeasurementDelimitedParseResult {
  rows: ParsedMeasurementRow[];
  skippedRows: number;
  rejected?: number[];
  issues?: Array<{ record: number; column: string; reason: string }>;
  recordNumbers?: number[];
  ignored?: string[];
  error?: string;
}

export function parseMeasurementDelimitedTextDetailed(
  text: string,
  candidates: Array<{ id: string; label: string }>,
  recovery?: 'previous'|'canonical'
): MeasurementDelimitedParseResult {
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : ',';
  const table: string[][] = [];
  const tableNumbers: number[] = [];
  let recordNumber = 1;
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;
  const syntaxError = (reason: string): MeasurementDelimitedParseResult => ({
    rows: [], skippedRows: 0,
    error: `CSV record ${recordNumber}, column ${row.length + 1}: ${reason}. No records imported.`,
  });
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        cell += ch;
      }
    } else if (closedQuote && ch !== delimiter && ch !== '\r' && ch !== '\n') {
      return syntaxError('Unexpected character after closing quote');
    } else if (ch === '"' && cell.length === 0) {
      quoted = true;
    } else if (ch === '"') {
      return syntaxError('Unexpected quote in unquoted field');
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
      closedQuote = false;
    } else if (ch === '\r' || ch === '\n') {
      row.push(cell.trim());
      if (row.some((value) => value !== '')) { table.push(row); tableNumbers.push(recordNumber); }
      recordNumber++;
      row = [];
      cell = '';
      closedQuote = false;
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else {
      cell += ch;
    }
  }
  if (quoted) return syntaxError('Unclosed quoted field');
  row.push(cell.trim());
  if (row.some((value) => value !== '')) { table.push(row); tableNumbers.push(recordNumber); }
  if (table.length < 2) return { rows: [], skippedRows: 0, error: 'No measurement rows' };

  const headers = table[0].map((h) => h.replace(/^\uFEFF/, '').toLowerCase());
  const unique = (...aliases:string[]) => {
    const hits=headers.flatMap((h,i)=>aliases.includes(h)?[i]:[]);
    return hits.length>1 ? -2 : hits[0]??-1;
  };
  const previous=recovery==='previous';
  const canonical=recovery==='canonical';
  const idxCand=previous?headers.findIndex(h=>h.includes('cand')||['antibody','name','id'].includes(h)):
    canonical&&headers.includes('candidate')?headers.indexOf('candidate'):unique('candidate','candidate_id','candidate id','antibody','name','id');
  const idxMetric=previous?headers.findIndex(h=>h.includes('metric')||h.includes('assay')||h.includes('property')):
    canonical&&headers.includes('metric')?headers.indexOf('metric'):unique('metric','metric name','assay','property');
  const idxValue=previous?headers.findIndex(h=>['value','val','result','score'].includes(h)):
    canonical&&headers.includes('value')?headers.indexOf('value'):unique('value','val','result','score');
  const idxUnit=unique('unit','units');
  const idxKind=unique('kind','type');
  if([idxCand,idxMetric,idxValue,idxUnit,idxKind].includes(-2)||new Set(headers).size!==headers.length)
    return {rows:[],skippedRows:table.length-1,error:'Conflicting CSV columns. Keep one candidate, metric, value, unit and kind column each. Rename or remove competing aliases (id, name, assay, score, type).'};
  const idxTime=previous?-1:unique('event_time','event time');
  const idxError=previous?-1:unique('error');
  const idxErrorType=previous?-1:unique('error_type','error type');
  const idxSample=unique('sample','sample id','sample_id','sample name');
  const idxCond=unique('condition','conditions','assay conditions');
  const idxSrc=unique('source','source name','data source');
  const xName=unique('axis_name'), xUnit=unique('axis_unit'), xValue=unique('axis_value'), srcRow=unique('source_row');
  const idxReplicateSet=unique('replicate_set','replicate set','replicate group');
  const idxStatistic=unique('statistic','summary');
  const idxN=unique('n','count');
  const idxSd=unique('sd','standard deviation');
  const idxSem=unique('sem','standard error');
  if([idxTime,idxError,idxErrorType,idxSample,idxCond,idxSrc,idxReplicateSet,idxStatistic,idxN,idxSd,idxSem].includes(-2))
    return {rows:[],skippedRows:table.length-1,error:'Conflicting measurement metadata columns. Keep one column per field.'};
  if (idxCand < 0 || idxMetric < 0 || idxValue < 0) {
    return {
      rows: [],
      skippedRows: table.length - 1,
      error: 'Required columns are candidate, metric, and value',
    };
  }

  const out: ParsedMeasurementRow[] = [];
  const rejected:number[]=[],recordNumbers:number[]=[],issues:NonNullable<MeasurementDelimitedParseResult['issues']>=[];
  const reject = (record: number, column: number, reason: string) => {
    rejected.push(record);
    issues.push({record, column: column < 0 ? 'record' : headers[column], reason});
  };
  const used=new Set([xName,xUnit,xValue,srcRow,idxCand,idxMetric,idxValue,idxUnit,idxKind,idxTime,idxError,idxErrorType,idxSample,idxCond,idxSrc,idxReplicateSet,idxStatistic,idxN,idxSd,idxSem]);
  const ignored=headers.filter((_,i)=>!used.has(i));

  const underflows = (raw: string, value: number) =>
    value === 0 && /[1-9]/.test(raw.split(/[eE]/, 1)[0]);
  const parseOptionalNumber = (raw: string | undefined, integer = false): number | undefined | null => {
    if (raw === undefined || raw === '') return undefined;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || underflows(raw,value) || (integer && (!Number.isSafeInteger(value) || value < 1)) || (!integer && value < 0)) return null;
    return value;
  };

  for (let i = 1; i < table.length; i++) {
    const cols = table[i];
    if (cols.length !== headers.length) {
      reject(tableNumbers[i],-1,'Column count does not match the header');
      continue;
    }
    const rawCand = cols[idxCand] ?? '';
    const rawMetric = cols[idxMetric] ?? '';
    const rawValue = cols[idxValue] ?? '';
    if (!rawCand || !rawMetric || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(rawValue)) {
      reject(tableNumbers[i],!rawCand?idxCand:!rawMetric?idxMetric:idxValue,
        !rawCand||!rawMetric?'Required field is empty':'Expected a finite number');
      continue;
    }
    const numVal = Number(rawValue);
    if (!Number.isFinite(numVal) || underflows(rawValue,numVal)) {
      reject(tableNumbers[i],idxValue,underflows(rawValue,numVal)?'Nonzero number rounds to zero':'Expected a finite number');
      continue;
    }

    const lowerC = rawCand.toLowerCase();
    const idMatches = candidates.filter((c) => c.id.toLowerCase() === lowerC);
    const labelMatches = candidates.filter((c) =>
      c.label.toLowerCase() === lowerC || c.label.split(' · ')[0].toLowerCase() === lowerC
    );
    const matches = idMatches.length > 0 ? idMatches : labelMatches;
    if (matches.length !== 1) {
      reject(tableNumbers[i],idxCand,matches.length?'Ambiguous candidate':'Unknown candidate');
      continue;
    }
    const matched = matches[0];

    const label = (idxKind >= 0 ? cols[idxKind] : 'EXP').toUpperCase();
    const rawKind = label==='MEASURED'?'EXP':label;
    if (!['EXP', 'REF', 'CALC', 'EXT'].includes(rawKind)) {
      reject(tableNumbers[i],idxKind,'Unknown measurement kind');
      continue;
    }
    const n = parseOptionalNumber(idxN >= 0 ? cols[idxN] : undefined, true);
    const type=cols[idxErrorType]?.toUpperCase()??'';
    const error=cols[idxError]??'';
    if((error||type)&&(!error||!['SD','SEM'].includes(type)||cols[type==='SD'?idxSd:idxSem])){
      reject(tableNumbers[i],type?idxErrorType:idxError,'Invalid or conflicting error type and value');continue;
    }
    const sd=parseOptionalNumber(type==='SD'?error:cols[idxSd]);
    const sem=parseOptionalNumber(type==='SEM'?error:cols[idxSem]);
    if (n === null || sd === null || sem === null) {
      const column=n===null?idxN:sd===null?(type==='SD'?idxError:idxSd):(type==='SEM'?idxError:idxSem);
      reject(tableNumbers[i],column,'Invalid number or nonzero number rounds to zero');
      continue;
    }

    const axisName=cols[xName], axisUnit=cols[xUnit], rawX=cols[xValue];
    const hasAxis=Boolean(axisName || axisUnit || rawX);
    const axisValue=Number(rawX);
    if (hasAxis && (!axisName || !axisUnit || !rawX || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(rawX)
        || !Number.isFinite(axisValue) || underflows(rawX,axisValue))) {
      reject(tableNumbers[i],xValue,'Provide axis_name, numeric axis_value and axis_unit together');continue;
    }
    const sourceRow=parseOptionalNumber(cols[srcRow],true);
    if (sourceRow===null) {reject(tableNumbers[i],srcRow,'Invalid source row');continue;}
    recordNumbers.push(tableNumbers[i]);
    out.push({
      candidateId: matched.id,
      ...(hasAxis ? {axisName,axisValue,axisUnit}:{}),
      ...(sourceRow ? {sourceRow}:{}),
      eventTime:cols[idxTime]||undefined,
      metric: rawMetric,
      value: numVal,
      unit: idxUnit >= 0 ? cols[idxUnit] ?? '' : '',
      kind: rawKind as 'EXP' | 'REF' | 'CALC' | 'EXT',
      sample: idxSample >= 0 && cols[idxSample] ? cols[idxSample] : undefined,
      conditions: idxCond >= 0 && cols[idxCond] ? cols[idxCond] : undefined,
      source: idxSrc >= 0 && cols[idxSrc] ? cols[idxSrc] : undefined,
      replicateSet: idxReplicateSet >= 0 && cols[idxReplicateSet] ? cols[idxReplicateSet] : undefined,
      statistic: idxStatistic >= 0 && cols[idxStatistic] ? cols[idxStatistic] : undefined,
      n,
      sd,
      sem,
    });
  }
  return { rows: out, skippedRows:rejected.length, rejected, recordNumbers, ignored, issues };
}

export function parseMeasurementDelimitedText(
  text: string,
  candidates: Array<{ id: string; label: string }>
): ParsedMeasurementRow[] {
  return parseMeasurementDelimitedTextDetailed(text, candidates).rows;
}


