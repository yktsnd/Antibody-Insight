import { atlasRole } from './atlasCatalog';
import { areComponentsComparable, numberAntibodySequence, type NumberedResidue } from './sequenceTools';
import type { NumberingScheme, SequenceComponent } from './webviewTypes';

interface Track {
  component: SequenceComponent;
  /** Indexed by zero-based display column; every stored position is one-based in this record. */
  positions: (number | null)[];
  unique: boolean;
}

export interface SequenceAlignment {
  tracks: Track[];
  method: string;
  diffColumns: Set<number>;
  diffPositions: Set<number>;
  error?: string;
}

/** Never infer a corresponding residue from a gap, an ambiguous path or the raw offset. */
export function mappedPosition(alignment: SequenceAlignment, track: number, basePosition: number): number | null {
  const target = alignment.tracks[track];
  if (!target?.unique || !Number.isInteger(basePosition) || basePosition < 1) return null;
  const column = alignment.tracks[0].positions.indexOf(basePosition);
  return target.positions[column] ?? null;
}

// A gap, a non-unique alignment and a mapped sequence with no coordinates
// are three distinct observations, both on screen and in a saved card.
export function comparisonReadout(alignment: SequenceAlignment | null, position: number,
    coordinates?: {chain:string, resiKey:string, aa1:string}) {
  const track = alignment?.tracks[1];
  if (!alignment || alignment.error || !track?.unique ||
      !alignment.tracks[0].positions.includes(position)) return 'Correspondence unavailable';
  const target = mappedPosition(alignment,1,position);
  if (target === null) return 'Alignment gap';
  const seq = track.component.sequence[target-1].toUpperCase();
  const author = coordinates
    ? `PDB ${coordinates.chain}:${coordinates.resiKey} (${coordinates.aa1})` : 'No mapped coordinates';
  return `Seq ${seq}${target} · ${author}`;
}

// Same global scoring as antibody_insight/alignment.py. Only two score rows
// and a byte of traceback per pair; no data is sent outside the browser.
function pair(base: string, other: string) {
  const insertions = new Map<number, number[]>();
  const paired = new Array<number | null>(base.length).fill(null);
  if (base === other) return { paired: paired.map((_, i) => i + 1), insertions, unique: true };

  const width = base.length + 1;
  const best = new Int32Array(width);
  const up = new Int32Array(width).fill(-1e9);
  const trace = new Uint8Array(width * (other.length + 1));
  const DIAG = 1, UP = 2, LEFT = 4;
  const EXT_UP = 8, EXT_LEFT = 16, TIE_UP = 32, TIE_LEFT = 64;
  for (let j = 1; j < width; j++) {
    best[j] = -4 - j;
    trace[j] = LEFT;
  }
  for (let i = 1; i <= other.length; i++) {
    let previous = best[0], left = -1e9;
    best[0] = -4 - i;
    trace[i * width] = UP;
    for (let j = 1; j < width; j++) {
      const diagonal = previous + (other[i - 1] === base[j - 1] ? 2 : -1);
      previous = best[j];
      const openUp = previous - 5, extendUp = up[j] - 1;
      const openLeft = best[j - 1] - 5, extendLeft = left - 1;
      up[j] = Math.max(openUp, extendUp);
      left = Math.max(openLeft, extendLeft);
      const score = best[j] = Math.max(diagonal, up[j], left);
      trace[i * width + j] =
        (score === diagonal ? DIAG : 0) | (score === up[j] ? UP : 0) | (score === left ? LEFT : 0) |
        (extendUp > openUp ? EXT_UP : extendUp === openUp ? TIE_UP : 0) |
        (extendLeft > openLeft ? EXT_LEFT : extendLeft === openLeft ? TIE_LEFT : 0);
    }
  }

  let unique = true, direction = 0;
  for (let i = other.length, j = base.length; i || j;) {
    const flags = trace[i * width + j];
    if (!direction) {
      const options = flags & (DIAG | UP | LEFT);
      if (options & (options - 1)) unique = false;
      direction = options & -options; // prefer a diagonal on ties
    }
    if (direction === DIAG) {
      paired[--j] = i--;
      direction = 0;
    } else if (direction === UP) {
      if (flags & TIE_UP) unique = false;
      if (!insertions.has(j)) insertions.set(j, []);
      insertions.get(j)!.push(i--);
      direction = flags & EXT_UP ? UP : 0;
    } else {
      if (flags & TIE_LEFT) unique = false;
      j--;
      direction = flags & EXT_LEFT ? LEFT : 0;
    }
  }
  for (const values of insertions.values()) values.reverse();
  return { paired, insertions, unique };
}

interface Domain {
  key: string;
  start: number;
  end: number;
  labels: Map<string, number>;
}

function numberedDomains(residues: NumberedResidue[]) {
  const domains: Domain[] = [];
  for (const r of residues) {
    if (!r.chain || r.domainIndex === undefined || !r.schemePos) continue;
    const key = r.chain + ':' + r.domainIndex;
    let domain = domains.at(-1);
    if (!domain || domain.key !== key) {
      domain = { key, start: r.seqPos - 1, end: r.seqPos, labels: new Map() };
      domains.push(domain);
    }
    if (domain.labels.has(r.schemePos) || r.seqPos > domain.end + 1) return [];
    domain.labels.set(r.schemePos, r.seqPos);
    domain.end = r.seqPos;
  }
  return domains;
}

// IMGT CDR insertions on the right side of the center count backwards
// (e.g. 112.2, 112.1, 112), unlike Kabat. Match numbering.py:position_key.
function labelOrder(label: string, scheme: NumberingScheme) {
  const [, base, digits, letters] = /^(\d+)(?:\.(\d+)|([A-Z]+))?$/.exec(label) ?? [];
  let suffix = Number(digits ?? 0);
  for (const letter of letters ?? '') suffix = suffix * 26 + letter.charCodeAt(0) - 64;
  return [Number(base), scheme === 'imgt' && [33, 61, 112].includes(Number(base)) ? -suffix : suffix];
}

const MAX_DISPLAY_CELLS = 40_000;

interface Row {
  component: SequenceComponent;
  sequence: string;
  domains: Domain[];
}

/** Compare records with a shared domain layout, or a group without common numbering. */
function projectGroup(rows: Row[], scheme: NumberingScheme, numbered: boolean, budget: { remaining: number }) {
  const tracks: Track[] = rows.map(({ component }) => ({ component, positions: [], unique: true }));
  const domains = rows.map(row => row.domains);
  const sequences = rows.map(row => row.sequence);
  const starts = tracks.map(() => 0);
  for (let d = 0; d <= (numbered ? domains[0].length : 0); d++) {
    const parts = sequences.map((seq, i) => seq.slice(starts[i], numbered ? domains[i][d]?.start : undefined));
    const pairs: ReturnType<typeof pair>[] = [];
    for (let i = 1; i < parts.length; i++) {
      const cells = parts[i] === parts[0] ? 0 : parts[i].length * parts[0].length;
      budget.remaining -= cells;
      if (cells > 4_000_000 || budget.remaining < 0) return null;
      const path = pair(parts[0], parts[i]);
      tracks[i].unique &&= path.unique;
      pairs.push(path);
    }

    // At a given base gap, reserve the longest insertion only. A gap shared
    // by two rows is padding, not a difference or a selectable position.
    for (let j = 0; j <= parts[0].length; j++) {
      const width = Math.max(...pairs.map(p => p.insertions.get(j)?.length ?? 0));
      if ((tracks[0].positions.length + width) * tracks.length > MAX_DISPLAY_CELLS) return null;
      for (let k = 0; k < width; k++) {
        tracks[0].positions.push(null);
        pairs.forEach((path, i) => {
          const pos = path.insertions.get(j)?.[k];
          tracks[i + 1].positions.push(pos ? starts[i + 1] + pos : null);
        });
      }
      if (j < parts[0].length) {
        tracks[0].positions.push(starts[0] + j + 1);
        pairs.forEach((path, i) => {
          const pos = path.paired[j];
          tracks[i + 1].positions.push(pos ? starts[i + 1] + pos : null);
        });
      }
    }
    if (!numbered || !domains[0][d]) break;
    const labels = [...new Set(domains.flatMap(row => [...row[d].labels.keys()]))];
    labels.sort((a, b) => {
      const [x, i] = labelOrder(a, scheme), [y, j] = labelOrder(b, scheme);
      return x - y || i - j;
    });
    tracks.forEach((track, i) => {
      for (const label of labels) track.positions.push(domains[i][d].labels.get(label) ?? null);
      starts[i] = domains[i][d].end;
    });
  }

  return tracks;
}

// The groups have the same real base positions, but may reserve different
// insertion widths. Pad only before a shared anchor; never move a residue
// from its numbered column to a raw offset when a third track is added.
function mergeGroups(records: SequenceComponent[], numbered: Track[], plain: Track[]) {
  const merged = new Map<SequenceComponent, Track>();
  for (const row of [...numbered, ...plain.slice(1)]) merged.set(row.component, { ...row, positions: [] });
  let a = 0, b = 0;
  while (a < numbered[0].positions.length || b < plain[0].positions.length) {
    const gapA = numbered[0].positions[a] === null;
    const gapB = plain[0].positions[b] === null;
    const takeA = gapA || !gapB, takeB = gapB || !gapA;
    for (const row of numbered) merged.get(row.component)!.positions.push(takeA ? row.positions[a] : null);
    for (let i = 1; i < plain.length; i++) {
      const row = plain[i];
      merged.get(row.component)!.positions.push(takeB ? row.positions[b] : null);
    }
    if (takeA) a++;
    if (takeB) b++;
  }
  return records.map(record => merged.get(record)!);
}

/** Independent comparisons to one base, not an optimized multiple alignment.
 * Shared numbered domains align by scheme key; unnumbered spans align by letter. */
export function alignSequences(base: SequenceComponent, others: SequenceComponent[], scheme: NumberingScheme, coordinateOnly = false): SequenceAlignment {
  const records = [base, ...others];
  const empty = (error?: string): SequenceAlignment => ({
    tracks: [{ component: base, unique: true, positions: Array.from({ length: base.sequence.length }, (_, i) => i + 1) }],
    method: '', diffPositions: new Set(), diffColumns: new Set(), error,
  });
  if (!others.length) return empty();
  if (others.some(other => !areComponentsComparable(base, other)) || records.some(r => !r.sequence)) {
    return empty('Choose non-empty sequences of the same type and chain role.');
  }
  if (records.length > 24 || records.some(r => r.sequence.length > 20_000)) {
    return empty('Alignment limit: 24 records, 20,000 letters each.');
  }
  if (new Set(records.map(r => r.id)).size !== records.length) return empty('Choose distinct records.');
  const tooLarge = 'Alignment too large. Compare fewer or shorter records.';
  if (records.length * Math.max(...records.map(r => r.sequence.length)) > MAX_DISPLAY_CELLS) return empty(tooLarge);
  const pairwiseOnly = coordinateOnly || records.some(atlasRole);
  const rows = records.map(component => {
    const sequence = component.sequence.toUpperCase();
    const domains = numberedDomains(
      !pairwiseOnly && component.kind === 'AA' ? numberAntibodySequence(sequence, component.chainRole, scheme) : []
    );
    return { component, sequence, domains };
  });
  const [anchor, ...rest] = rows;
  const numbered = [anchor], plain = [anchor];
  for (const row of rest) {
    const shared = anchor.domains.length > 0 && row.domains.length === anchor.domains.length &&
      row.domains.every((domain, i) => domain.key === anchor.domains[i].key);
    (shared ? numbered : plain).push(row);
  }
  const budget = { remaining: 8_000_000 };
  const named = numbered.length > 1 ? projectGroup(numbered, scheme, true, budget) : [];
  const raw = plain.length > 1 ? projectGroup(plain, scheme, false, budget) : [];
  if (!named || !raw) return empty(tooLarge);
  const tracks = named.length && raw.length ? mergeGroups(records, named, raw) : [...named, ...raw];
  if (tracks.length * tracks[0].positions.length > MAX_DISPLAY_CELLS) return empty(tooLarge);
  const method = named.length ? scheme.toUpperCase() + (raw.length ? ' + pairwise' : '') : 'Pairwise';
  const sequences = rows.map(row => row.sequence);
  const diffColumns = new Set<number>(), diffPositions = new Set<number>();
  for (const track of tracks) {
    let previous = 0;
    for (const pos of track.positions) {
      if (pos !== null && pos !== ++previous) return empty('Cannot verify numbering order.');
    }
    if (previous !== track.component.sequence.length) return empty('Incomplete alignment.');
  }
  tracks[0].positions.forEach((pos, column) => {
    const baseLetter = pos === null ? null : sequences[0][pos - 1];
    if (tracks.some((track, i) => {
      const p = track.positions[column];
      return (p === null ? null : sequences[i][p - 1]) !== baseLetter;
    })) {
      diffColumns.add(column);
      if (pos !== null) diffPositions.add(pos);
    }
  });
  return { tracks, diffColumns, diffPositions, method };
}
