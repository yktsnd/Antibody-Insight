import type { CandidateRecord, ProjectDataset, SequenceComponent, SequenceKind } from './webviewTypes';

// Windows sequence template: candidate,component,kind,sequence. UI-01 / ID-01 /
// PR-02. Import explicit records only, with no inferred chain pairing or metrics.
const headings = ['candidate', 'component', 'kind', 'sequence'];
const alphabet: Record<SequenceKind, RegExp> = {
  AA: /^[ACDEFGHIKLMNPQRSTVWYBXZJUO*]+$/,
  DNA: /^[ACGTRYSWKMBDHVN]+$/,
};

function* records(text: string): Generator<string[]> {
  let row: string[] = [], cell = '', quoted = false, closed = false, record = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') { quoted = false; closed = true; }
      else cell += ch;
    } else if (ch === ',') { row.push(cell); cell = ''; closed = false; }
    else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); yield row; row = []; cell = ''; closed = false; record++;
    } else if (closed || (ch === '"' && cell.length)) {
      throw new Error(`CSV record ${record}: invalid quoting.`);
    } else if (ch === '"') quoted = true;
    else cell += ch;
  }
  if (quoted) throw new Error(`CSV record ${record}: unclosed quote.`);
  if (row.length || cell || closed) { row.push(cell); yield row; }
}

export function sequenceSpreadsheet(text: string, project: ProjectDataset):
  { candidates: CandidateRecord[]; components: SequenceComponent[] } | undefined {
  text = text.replace(/^\uFEFF/, '');
  // A measurement CSV is handled by the measurement importer. Only recognize
  // the Windows sequence headings, and report a damaged sequence template.
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  if (!/\b(?:component|sequence)\b/i.test(firstLine) || firstLine.includes('\t')) return undefined;
  const input = records(text);
  const header = input.next().value?.map((s: string) => s.trim().toLowerCase());
  if (!header || header.length !== headings.length || header.some((s: string, i: number) => s !== headings[i]))
    throw new Error('Sequence template headings must be candidate, component, kind, sequence.');

  const candidates: CandidateRecord[] = [], components: SequenceComponent[] = [];
  const byLabel = new Map<string, CandidateRecord[]>();
  for (const c of project.candidates) {
    const key = c.label.trim().toLowerCase();
    byLabel.set(key, [...(byLabel.get(key) ?? []), c]);
  }
  const usedIds = new Set([...project.candidates.map(c => c.id), ...project.components.map(c => c.id)]);
  let serial = 0;
  function id(prefix: string): string {
    let next: string;
    do { next = `${prefix}-${++serial}`; } while (usedIds.has(next));
    usedIds.add(next); return next;
  }
  const labelsByCandidate = new Map<string, Set<string>>();
  for (const c of project.components) {
    const labels = labelsByCandidate.get(c.candidateId) ?? new Set<string>();
    labels.add(c.label.trim().toLowerCase()); labelsByCandidate.set(c.candidateId, labels);
  }
  let number = 1;
  for (const row of input) {
    number++;
    if (row.every(s => !s.trim())) continue;
    if (row.length !== 4) throw new Error(`CSV record ${number}: expected four columns.`);
    const [label, component, kind, raw] = row.map(s => s.trim());
    if (!label || !component) throw new Error(`CSV record ${number}: candidate and component are required.`);
    if (kind !== 'AA' && kind !== 'DNA') throw new Error(`CSV record ${number}: kind must be AA or DNA.`);
    const sequence = raw.replace(/\s/g, '').toUpperCase();
    if (!alphabet[kind].test(sequence)) throw new Error(`CSV record ${number}: invalid ${kind} sequence.`);
    const key = label.toLowerCase(), matches = byLabel.get(key) ?? [];
    if (matches.length > 1 || (matches.length === 1 && matches[0].label.trim() !== label))
      throw new Error(`CSV record ${number}: ambiguous candidate name ${label}.`);
    let candidate = matches[0];
    if (!candidate) {
      candidate = { id: id('sheet-candidate'), label };
      candidates.push(candidate); byLabel.set(key, [candidate]);
    }
    const labels = labelsByCandidate.get(candidate.id) ?? new Set<string>();
    const componentKey = component.toLowerCase();
    if (labels.has(componentKey)) throw new Error(`CSV record ${number}: duplicate component ${component} for ${label}.`);
    labels.add(componentKey); labelsByCandidate.set(candidate.id, labels);
    components.push({ id: id('sheet-component'), candidateId: candidate.id, label: component, kind, sequence });
  }
  if (!components.length) throw new Error('No sequence records found.');
  return { candidates, components };
}
