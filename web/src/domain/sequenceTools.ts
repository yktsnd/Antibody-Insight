import type { NumberingScheme, SequenceComponent, SequenceKind } from './webviewTypes';

export interface NumberedResidue {
  seqPos: number; // 1-based position in sequence
  aa: string;
  schemePos: string;
  region: 'FR1' | 'CDR1' | 'FR2' | 'CDR2' | 'FR3' | 'CDR3' | 'FR4' | 'Constant';
  isCdr: boolean;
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
  length: number;
  molecularWeightDa: number;
  theoreticalPi: number;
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
  A: 89.09, R: 174.2, N: 132.12, D: 133.1, C: 121.16,
  Q: 146.15, E: 147.13, G: 75.07, H: 155.16, I: 131.17,
  L: 131.17, K: 146.19, M: 149.21, F: 165.19, P: 115.13,
  S: 105.09, T: 119.12, W: 204.23, Y: 181.19, V: 117.15,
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
  const clean = dna.toUpperCase().replace(/[^ACGT]/g, '');
  let out = '';
  for (let i = 0; i + 2 < clean.length; i += 3) {
    out += CODON_TABLE[clean.slice(i, i + 3)] ?? 'X';
  }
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
 * using conserved Cys22-23, Trp36-41, Cys88-96, and WGxG / FGxG motifs.
 */
export function numberAntibodySequence(
  sequence: string,
  chainRole: 'H' | 'L' | 'Peptide' | 'Plasmid' | undefined,
  scheme: NumberingScheme
): NumberedResidue[] {
  const seq = sequence.toUpperCase();
  if (seq.length < 70 || chainRole === 'Peptide' || chainRole === 'Plasmid') {
    return seq.split('').map((aa, i) => ({
      seqPos: i + 1,
      aa,
      schemePos: String(i + 1),
      region: 'FR1',
      isCdr: false,
    }));
  }

  // Detect conserved Cys1 (around 18..26), Trp (32..42), Cys2 (82..98), and J-motif (WG.G or FG.G)
  let c1 = seq.indexOf('C', 16);
  if (c1 < 0 || c1 > 28) c1 = 21;

  let w1 = seq.indexOf('W', c1 + 8);
  if (w1 < 0 || w1 > c1 + 22) w1 = c1 + 14;

  let c2 = seq.indexOf('C', Math.max(75, w1 + 35));
  if (c2 < 0 || c2 > 105) c2 = 91;

  // Find WGxG (heavy) or FGxG (light) after c2
  let jStart = -1;
  for (let i = c2 + 4; i < Math.min(seq.length - 3, c2 + 28); i++) {
    if ((seq[i] === 'W' || seq[i] === 'F') && seq[i + 1] === 'G' && seq[i + 3] === 'G') {
      jStart = i;
      break;
    }
  }
  if (jStart < 0) jStart = Math.min(seq.length - 10, c2 + 12);

  const fr4End = Math.min(seq.length - 1, jStart + 10);
  const cdr1Start = scheme === 'imgt' ? c1 + 4 : c1 + 4;
  const cdr1End = w1 - 1;
  const cdr2Start = w1 + 15;
  const cdr2End = Math.min(c2 - 20, cdr2Start + (chainRole === 'L' ? 6 : 10));
  const cdr3Start = scheme === 'imgt' ? c2 + 1 : c2 + 3;
  const cdr3End = jStart - 1;

  return seq.split('').map((aa, idx) => {
    const pos = idx + 1;
    let region: NumberedResidue['region'] = 'Constant';
    if (idx < cdr1Start) region = 'FR1';
    else if (idx <= cdr1End) region = 'CDR1';
    else if (idx < cdr2Start) region = 'FR2';
    else if (idx <= cdr2End) region = 'CDR2';
    else if (idx < cdr3Start) region = 'FR3';
    else if (idx <= cdr3End) region = 'CDR3';
    else if (idx <= fr4End) region = 'FR4';

    const isCdr = region === 'CDR1' || region === 'CDR2' || region === 'CDR3';
    // Strict monotonic IMGT mapping: pos 27 -> IMGT 28 (CDR1) without non-monotonic steps
    let schemePos = String(pos);
    if (scheme === 'imgt') {
      if (pos >= 25 && pos <= 52) schemePos = String(pos + 1);
      else if (pos >= 53 && pos <= 104) schemePos = String(pos + 4);
      else if (pos > 104) schemePos = String(pos + 4);
    }
    return { seqPos: pos, aa, schemePos, region, isCdr };
  });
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
  const numbered = numberAntibodySequence(primary.sequence, primary.chainRole, scheme);
  const compSeq = compare.sequence.toUpperCase();
  const regions = ['FR1', 'CDR1', 'FR2', 'CDR2', 'FR3', 'CDR3', 'FR4', 'Constant'] as const;
  const rows: RegionIdentityRow[] = [];

  for (const reg of regions) {
    const items = numbered.filter((r) => r.region === reg);
    if (items.length === 0) continue;
    let matches = 0;
    let mismatches = 0;
    let gaps = 0;
    for (const item of items) {
      const other = compSeq[item.seqPos - 1];
      if (!other) gaps++;
      else if (other === item.aa) matches++;
      else mismatches++;
    }
    rows.push({
      region: reg,
      length: items.length,
      matches,
      mismatches,
      gaps,
      identityPct: Math.round((matches / items.length) * 1000) / 10,
    });
  }
  return rows;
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
  const clean = seq.toUpperCase().replace(/[^ACDEFGHIKLMNPQRSTVWY]/g, '');
  const n = Math.max(1, clean.length);
  let mw = 18.015;
  let hydroSum = 0;
  let cys = 0;
  let trp = 0;
  let tyr = 0;
  let aro = 0;

  const counts: Record<string, number> = {};
  const perResidueHydropathy: number[] = [];
  const perResidueCharge: number[] = [];

  for (const aa of clean) {
    counts[aa] = (counts[aa] ?? 0) + 1;
    mw += (AA_MW[aa] ?? 110) - 18.015;
    const h = KD_HYDROPATHY[aa] ?? 0;
    hydroSum += h;
    perResidueHydropathy.push(h);
    if (aa === 'C') cys++;
    if (aa === 'W') { trp++; aro++; }
    if (aa === 'Y') { tyr++; aro++; }
    if (aa === 'F') aro++;

    const q =
      aa === 'K' || aa === 'R'
        ? 1
        : aa === 'H'
        ? 1 / (1 + Math.pow(10, pH - 6.0))
        : aa === 'D' || aa === 'E'
        ? -1
        : 0;
    perResidueCharge.push(Math.round(q * 100) / 100);
  }

  const chargeAtPh = (testPh: number) => {
    const pos =
      1 / (1 + Math.pow(10, testPh - 8.0)) + // N-term
      (counts['K'] ?? 0) / (1 + Math.pow(10, testPh - 10.5)) +
      (counts['R'] ?? 0) / (1 + Math.pow(10, testPh - 12.5)) +
      (counts['H'] ?? 0) / (1 + Math.pow(10, testPh - 6.0));
    const neg =
      1 / (1 + Math.pow(10, 3.6 - testPh)) + // C-term
      (counts['D'] ?? 0) / (1 + Math.pow(10, 3.9 - testPh)) +
      (counts['E'] ?? 0) / (1 + Math.pow(10, 4.3 - testPh)) +
      (counts['C'] ?? 0) / (1 + Math.pow(10, 8.3 - testPh)) +
      (counts['Y'] ?? 0) / (1 + Math.pow(10, 10.1 - testPh));
    return pos - neg;
  };

  // Bisection for theoretical pI
  let lo = 0;
  let hi = 14;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (chargeAtPh(mid) > 0) lo = mid;
    else hi = mid;
  }

  const extReduced = trp * 5500 + tyr * 1490;
  const extCystine = extReduced + Math.floor(cys / 2) * 125;

  return {
    length: clean.length,
    molecularWeightDa: Math.round(mw * 10) / 10,
    theoreticalPi: Math.round(((lo + hi) / 2) * 100) / 100,
    netCharge: Math.round(chargeAtPh(pH) * 100) / 100,
    gravy: Math.round((hydroSum / n) * 1000) / 1000,
    extinctionReduced: extReduced,
    extinctionCystine: extCystine,
    aromaticPct: Math.round((aro / n) * 1000) / 10,
    perResidueHydropathy,
    perResidueCharge,
  };
}

export function calculatePrimerTm(primerSeq: string): {
  length: number;
  gcPct: number;
  tmC: number;
} {
  const clean = primerSeq.toUpperCase().replace(/[^ACGT]/g, '');
  if (clean.length === 0) return { length: 0, gcPct: 0, tmC: 0 };
  const gc = (clean.match(/[GC]/g) ?? []).length;
  const at = clean.length - gc;
  const gcPct = Math.round((gc / clean.length) * 1000) / 10;
  const tmC =
    clean.length < 14
      ? 2 * at + 4 * gc
      : 64.9 + (41 * (gc - 16.4)) / clean.length;
  return {
    length: clean.length,
    gcPct,
    tmC: Math.round(tmC * 10) / 10,
  };
}

export function findRestrictionSites(dnaSeq: string): RestrictionHit[] {
  const seq = dnaSeq.toUpperCase();
  const hits: RestrictionHit[] = [];
  for (const { enzyme, site } of RESTRICTION_ENZYMES) {
    let idx = seq.indexOf(site);
    while (idx >= 0) {
      hits.push({ enzyme, site, position: idx + 1 });
      idx = seq.indexOf(site, idx + 1);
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
    `<text x="16" y="24" font-family="Segoe UI, sans-serif" font-size="14" font-weight="600" fill="#172a3b">${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
  ];

  for (let r = 0; r < rows; r++) {
    const startPos = r * cols + 1;
    const y = padY + r * cellH;
    parts.push(
      `<text x="44" y="${y + 15}" text-anchor="end" font-family="Consolas, monospace" font-size="11" fill="#4b5f72">${startPos}</text>`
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
          `<text x="${x + 10}" y="${y + 14}" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="600" fill="${fg}">${chars[idx]}</text>`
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
    if (r.region === 'Constant') continue;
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

export function parseFastaText(
  text: string
): Array<{ header: string; sequence: string; kind: SequenceKind }> {
  const entries: Array<{ header: string; sequence: string; kind: SequenceKind }> = [];
  let currentHeader = '';
  let seqLines: string[] = [];

  const flush = () => {
    const raw = seqLines.join('').replace(/[^A-Za-z*]/g, '').toUpperCase();
    if (!raw) return;
    const isDna = raw.length >= 12 && /^[ACGTUN]+$/.test(raw);
    entries.push({
      header: currentHeader || `Imported ${entries.length + 1}`,
      sequence: raw,
      kind: isDna ? 'DNA' : 'AA',
    });
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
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

const HUMAN_CODON_FREQ: Record<string, number> = {
  TTT: 0.45, TTC: 0.55, TTA: 0.07, TTG: 0.13, CTT: 0.13, CTC: 0.20, CTA: 0.07, CTG: 0.41,
  ATT: 0.36, ATC: 0.48, ATA: 0.16, ATG: 1.00, GTT: 0.18, GTC: 0.24, GTA: 0.11, GTG: 0.47,
  TCT: 0.18, TCC: 0.22, TCA: 0.15, TCG: 0.06, CCT: 0.28, CCC: 0.33, CCA: 0.27, CCG: 0.11,
  ACT: 0.24, ACC: 0.36, ACA: 0.28, ACG: 0.12, GCT: 0.26, GCC: 0.40, GCA: 0.23, GCG: 0.11,
  TAT: 0.43, TAC: 0.57, TAA: 0.28, TAG: 0.20, CAT: 0.41, CAC: 0.59, CAA: 0.25, CAG: 0.75,
  AAT: 0.46, AAC: 0.54, AAA: 0.42, AAG: 0.58, GAT: 0.46, GAC: 0.54, GAA: 0.42, GAG: 0.58,
  TGT: 0.45, TGC: 0.55, TGA: 0.52, TGG: 1.00, CGT: 0.08, CGC: 0.19, CGA: 0.11, CGG: 0.21,
  AGT: 0.15, AGC: 0.24, AGA: 0.20, AGG: 0.20, GGT: 0.16, GGC: 0.34, GGA: 0.25, GGG: 0.25,
};

const HUMAN_AA_MAX_FREQ: Record<string, number> = {
  F: 0.55, L: 0.41, I: 0.48, M: 1.00, V: 0.47, S: 0.24, P: 0.33, T: 0.36, A: 0.40,
  Y: 0.57, H: 0.59, Q: 0.75, N: 0.54, K: 0.58, D: 0.54, E: 0.58, C: 0.55, W: 1.00,
  R: 0.21, G: 0.34, '*': 0.52,
};

export function calculateHumanCai(dnaSeq: string): number {
  const clean = dnaSeq.toUpperCase().replace(/[^ACGT]/g, '');
  let logSum = 0;
  let count = 0;
  for (let i = 0; i + 2 < clean.length; i += 3) {
    const codon = clean.slice(i, i + 3);
    const aa = CODON_TABLE[codon];
    if (!aa || aa === '*') continue;
    const f = HUMAN_CODON_FREQ[codon] ?? 0.1;
    const maxF = HUMAN_AA_MAX_FREQ[aa] ?? 1.0;
    const w = Math.max(0.01, f / maxF);
    logSum += Math.log(w);
    count++;
  }
  if (count === 0) return 0;
  return Math.round(Math.exp(logSum / count) * 1000) / 1000;
}

function extractCdsMappingBases(dnaComp: SequenceComponent): Array<{ dnaPos: number; base: string }> {
  const seq = dnaComp.sequence.toUpperCase();
  const cds = dnaComp.features?.find((f) => f.type === 'CDS');
  const intervals = cds?.intervals ?? (cds ? [[cds.start, cds.end] as [number, number]] : [[1, seq.length] as [number, number]]);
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
  return ordered;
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
  if (aa === '*') return null;

  const cds = dnaComp.features?.find((f) => f.type === 'CDS');
  let aaOffset = 0;
  if (cds?.translation && proteinSequence && proteinSequence.length < cds.translation.length) {
    const posInTrans = cds.translation.indexOf(proteinSequence);
    if (posInTrans > 0) aaOffset = posInTrans;
  }
  const aaPos = tripletIdx + 1 - aaOffset;
  if (aaPos < 1) return null;
  return { aaPos, codon, aa };
}

export function aaPosToDnaPos(
  dnaComp: SequenceComponent,
  aaPos: number,
  proteinSequence?: string
): number | null {
  if (dnaComp.kind !== 'DNA' || aaPos < 1) return null;
  const bases = extractCdsMappingBases(dnaComp);
  const cds = dnaComp.features?.find((f) => f.type === 'CDS');
  let aaOffset = 0;
  if (cds?.translation && proteinSequence && proteinSequence.length < cds.translation.length) {
    const posInTrans = cds.translation.indexOf(proteinSequence);
    if (posInTrans > 0) aaOffset = posInTrans;
  }
  const codonIdx = (aaPos - 1 + aaOffset) * 3;
  return bases[codonIdx]?.dnaPos ?? null;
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
    let cur: { type: string; loc: string; label?: string; translation?: string } | null = null;
    const flushFeat = () => {
      if (!cur) return;
      const strand: 1 | -1 = /complement\(/i.test(cur.loc) ? -1 : 1;
      const matches = Array.from(cur.loc.matchAll(/(\d+)\.\.(\d+)/g));
      if (matches.length > 0) {
        const intervals = matches.map((m) => [Number(m[1]), Number(m[2])] as [number, number]);
        features.push({
          id: `gb-${features.length + 1}`,
          label: cur.label || cur.type,
          type: cur.type === 'sig_peptide' ? 'Signal peptide' : cur.type === 'CDS' ? 'CDS' : 'Feature',
          start: intervals[0][0],
          end: intervals[intervals.length - 1][1],
          intervals: intervals.length > 1 ? intervals : undefined,
          strand,
          evidence: 'experimental',
          translation: cur.translation,
        });
      }
    };

    for (let i = featIdx + 1; i < featEnd; i++) {
      const line = lines[i];
      const topMatch = /^ {5}(\S+)\s+(.+)$/.exec(line);
      if (topMatch) {
        flushFeat();
        cur = { type: topMatch[1], loc: topMatch[2].trim() };
      } else if (cur && /^ {21}\//.test(line)) {
        const q = line.trim();
        const labelMatch = /^\/(?:label|product|gene)="?([^"]+)"?/.exec(q);
        if (labelMatch && !cur.label) cur.label = labelMatch[1];
        const trMatch = /^\/translation="?([A-Za-z*]+)/.exec(q);
        if (trMatch) cur.translation = trMatch[1].toUpperCase();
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

export function parseMeasurementDelimitedText(
  text: string,
  candidates: Array<{ id: string; label: string }>
): Array<{
  candidateId: string;
  metric: string;
  value: number;
  unit: string;
  kind: 'EXP' | 'REF' | 'CALC' | 'EXT';
  sample?: string;
  conditions?: string;
  source?: string;
}> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const delim = lines[0].includes('\t') ? '\t' : ',';
  const splitRow = (row: string) =>
    row.split(delim).map((cell) => cell.trim().replace(/^"(.*)"$/, '$1').trim());

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const idxCand = headers.findIndex((h) => h.includes('cand') || h === 'antibody' || h === 'name' || h === 'id');
  const idxMetric = headers.findIndex((h) => h.includes('metric') || h.includes('assay') || h.includes('property'));
  const idxValue = headers.findIndex((h) => h === 'value' || h === 'val' || h === 'result' || h === 'score');
  const idxUnit = headers.findIndex((h) => h === 'unit' || h === 'units');
  const idxKind = headers.findIndex((h) => h === 'kind' || h === 'type');
  const idxSample = headers.findIndex((h) => h.includes('sample'));
  const idxCond = headers.findIndex((h) => h.includes('cond'));
  const idxSrc = headers.findIndex((h) => h.includes('source'));
  if (idxCand < 0 || idxMetric < 0 || idxValue < 0) return [];

  const out: Array<{
    candidateId: string;
    metric: string;
    value: number;
    unit: string;
    kind: 'EXP' | 'REF' | 'CALC' | 'EXT';
    sample?: string;
    conditions?: string;
    source?: string;
  }> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const rawCand = cols[idxCand] ?? '';
    const rawMetric = cols[idxMetric] ?? '';
    const numVal = Number(cols[idxValue]);
    if (!rawCand || !rawMetric || !Number.isFinite(numVal)) continue;

    const lowerC = rawCand.toLowerCase();
    const matched = candidates.find(
      (c) =>
        c.id.toLowerCase() === lowerC ||
        c.label.toLowerCase() === lowerC ||
        c.label.split(' · ')[0].toLowerCase() === lowerC
    );
    if (!matched) continue;

    const rawKind = (idxKind >= 0 ? cols[idxKind] : 'EXP').toUpperCase();
    const kind: 'EXP' | 'REF' | 'CALC' | 'EXT' =
      rawKind === 'REF' || rawKind === 'CALC' || rawKind === 'EXT' ? rawKind : 'EXP';

    out.push({
      candidateId: matched.id,
      metric: rawMetric,
      value: numVal,
      unit: idxUnit >= 0 ? cols[idxUnit] ?? '' : '',
      kind,
      sample: idxSample >= 0 && cols[idxSample] ? cols[idxSample] : undefined,
      conditions: idxCond >= 0 && cols[idxCond] ? cols[idxCond] : undefined,
      source: idxSrc >= 0 && cols[idxSrc] ? cols[idxSrc] : undefined,
    });
  }
  return out;
}


