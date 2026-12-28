import { inferFastaChainMetadata, makeAntibodyDerivedMetrics } from './webviewData';
import { parseFastaText, parseMeasurementDelimitedTextDetailed } from './sequenceTools';
import type { CandidateRecord, MeasurementObservation, ProjectDataset, SequenceComponent, SequenceKind } from './webviewTypes';

export type ReceiptChoice = { target: string; reason: string; component?: string; kind?: SequenceKind;
  allowDuplicate?: boolean; referenceId?: string; allowDefaultKind?: boolean; allowUncertainty?: boolean };
export type ReceiptRow = {
  sourceRow: number; cells: string[]; name: string; type: 'fasta' | 'sequence' | 'measurement' | 'ledger';
  sequence?: string; kind?: SequenceKind | 'ambiguous'; component?: string; inferredName?: string;
};
export type ReceiptInput = { headers: string[]; rows: ReceiptRow[]; error?: string };
export type ReviewedBatch = {
  candidates: CandidateRecord[];
  components: SequenceComponent[];
  measurements: Array<Omit<MeasurementObservation, 'id'> & { sourceRow?: number }>;
};
export type ReceiptDecision = {
  row: ReceiptRow; choice: ReceiptChoice; candidate?: CandidateRecord; status: 'Accepted' | 'Held';
  reason: string; evidence?: string[]; warning?: string; measurement?: Omit<MeasurementObservation, 'id'>;
};

export function csvCell(value: string): string {
  // Excel treats formula-like strings as formulas even when CSV-quoted.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
    ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function parseReceiptTable(text: string): { records: string[][]; error?: string } {
  text = text.replace(/^\uFEFF/, '');
  const delimiter = (text.split(/\r?\n/, 1)[0] ?? '').includes('\t') ? '\t' : ',';
  const records: string[][] = [];
  let row: string[] = [], cell = '', quoted = false, closed = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') { quoted = false; closed = true; }
      else cell += ch;
    } else if (ch === delimiter) { row.push(cell); cell = ''; closed = false; }
    else if (ch === '\r' || ch === '\n') {
      row.push(cell); records.push(row); row = []; cell = ''; closed = false;
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else if (closed || (ch === '"' && cell.length)) return { records: [], error: 'Invalid quoting at record ' + (records.length + 1) + '.' };
    else if (ch === '"') quoted = true;
    else cell += ch;
  }
  if (quoted) return { records: [], error: 'Unclosed quote at record ' + (records.length + 1) + '.' };
  if (row.length || cell || closed) { row.push(cell); records.push(row); }
  return { records };
}

export function receiptInput(text: string, format: 'fasta' | 'csv', fallback: string): ReceiptInput {
  if (!text.trim()) return { headers: [], rows: [] };
  if (format === 'fasta') {
    const normalized = text.includes('>') ? text : '>' + (fallback || 'Imported') + '\n' + text;
    const lines = normalized.split(/\r?\n/);
    const starts = lines.flatMap((line, index) => line.trim().startsWith('>') ? [index + 1] : []);
    const entries = parseFastaText(normalized);
    return {
      headers: ['header', 'sequence', 'kind'],
      rows: entries.map((entry, i) => {
        const kind = entry.kind === 'ambiguous' ? 'AA' : entry.kind;
        const meta = inferFastaChainMetadata(entry.header, entry.sequence, kind);
        return { sourceRow: starts[i] ?? i + 1, cells: [entry.header, entry.sequence, entry.kind],
          name: entry.header, type: 'fasta', sequence: entry.sequence, kind: entry.kind,
          component: meta.chainLabel, inferredName: meta.candidateName };
      }),
    };
  }
  const parsed = parseReceiptTable(text);
  if (parsed.error) return { headers: [], rows: [], error: parsed.error };
  const [headers = [], ...records] = parsed.records;
  const names = headers.map(h => h.trim().toLowerCase());
  const locate = (...aliases: string[]) => names.findIndex(h => aliases.includes(h));
  const nameIndex = locate('candidate', 'candidate_id', 'candidate id', 'antibody', 'name', 'id');
  const seqIndex = locate('sequence'), compIndex = locate('component'), kindIndex = locate('kind');
  const metricIndex = locate('metric', 'metric name', 'assay', 'property');
  const valueIndex = locate('value', 'val', 'result', 'score');
  if (nameIndex < 0) return { headers, rows: [], error: 'A candidate column is required.' };
  if (new Set(names).size !== names.length) return { headers, rows: [], error: 'Duplicate column headers are ambiguous.' };
  const type = seqIndex >= 0 ? 'sequence' : metricIndex >= 0 || valueIndex >= 0 ? 'measurement' : 'ledger';
  return { headers, rows: records.map((cells, index) => ({
    sourceRow: index + 2, cells, name: (cells[nameIndex] ?? '').trim(), type,
    sequence: seqIndex < 0 ? undefined : (cells[seqIndex] ?? '').replace(/\s/g, '').toUpperCase(),
    kind: kindIndex >= 0 && ['AA', 'DNA'].includes((cells[kindIndex] ?? '').trim().toUpperCase())
      ? (cells[kindIndex].trim().toUpperCase() as SequenceKind) : undefined,
    component: compIndex < 0 ? undefined : (cells[compIndex] ?? '').trim(),
  })) };
}

export function initialChoice(row: ReceiptRow, project: ProjectDataset): ReceiptChoice {
  const names = [row.name, row.inferredName].filter((v): v is string => !!v);
  for (const name of names) {
    const matches = project.candidates.filter(c => c.id === name || c.label === name);
    if (matches.length === 1) return { target: matches[0].id, reason: name === row.name ? 'Exact name or ID' : 'FASTA chain name' };
    if (matches.length > 1) return { target: '__hold__', reason: 'Multiple candidates share this name' };
    const idMatches = project.candidates.filter(c => c.id.toLowerCase() === name.toLowerCase());
    if (idMatches.length === 1) return { target: idMatches[0].id, reason: 'Unique candidate ID, ignoring case' };
    if (idMatches.length > 1) return { target: '__hold__', reason: 'Multiple candidate IDs match' };
    const shortMatches = project.candidates.filter(c => c.label.split(' · ')[0].toLowerCase() === name.toLowerCase());
    if (shortMatches.length === 1) return { target: shortMatches[0].id, reason: 'Unique short candidate label' };
    if (shortMatches.length > 1) return { target: '__hold__', reason: 'Multiple candidates share this short label' };
  }
  if (row.type === 'fasta' && row.inferredName)
    return { target: '__new__', reason: 'New candidate grouped by inferred FASTA name' };
  if (row.type === 'sequence' && row.name)
    return { target: '__new__', reason: 'New candidate grouped by supplied name' };
  return { target: '__hold__', reason: row.name ? 'No exact candidate match' : 'Candidate name is empty' };
}

export function sequenceDifference(sequence: string, reference: string): string {
  if (sequence === reference) return 'Identical sequence';
  let i = 0;
  while (i < sequence.length && i < reference.length && sequence[i] === reference[i]) i++;
  return 'First difference ' + (i + 1) + ' (' + (reference[i] ?? '–') + ' → ' + (sequence[i] ?? '–') + ') · ' +
    reference.length + ' / ' + sequence.length + ' positions';
}

export function reviewReceipt(input: ReceiptInput, choices: Record<number, ReceiptChoice>, project: ProjectDataset,
  newNames: Record<number, string>, fastaKind: 'auto' | SequenceKind): ReceiptDecision[] {
  const seenMeasurements = new Set<string>();
  const byComponent = new Map<string, ReceiptDecision[]>();
  const bySequence = new Map<string, ReceiptDecision[]>();
  const decisions = input.rows.map((row): ReceiptDecision => {
    const choice = choices[row.sourceRow] ?? initialChoice(row, project);
    const candidate = project.candidates.find(c => c.id === choice.target);
    const isSequence = row.type === 'fasta' || row.type === 'sequence';
    const kind = choice.kind ?? (row.type === 'fasta' && fastaKind !== 'auto' ? fastaKind : row.kind);
    const base: ReceiptDecision = { row, choice, candidate, status: 'Held', reason: choice.reason };
    if (isSequence && (kind === 'AA' || kind === 'DNA')) {
      base.choice = { ...choice, kind, component: (choice.component ?? row.component)?.trim() };
      if (choice.referenceId && !project.components.some(c => c.id === choice.referenceId && c.kind === kind)) {
        base.choice.referenceId = '';
        return { ...base, reason: 'Reference unavailable for this type' };
      }
    }
    if (choice.target === '__hold__') return base;
    if (!candidate && choice.target !== '__new__') return { ...base, reason: 'Choose a candidate' };
    if (choice.target === '__new__' && !(newNames[row.sourceRow] ?? row.inferredName ?? row.name).trim())
      return { ...base, reason: 'New candidate name is required' };
    if (row.type !== 'fasta' && row.cells.length !== input.headers.length)
      return { ...base, reason: 'Column count does not match header' };
    if (isSequence) {
      if (!kind || kind === 'ambiguous') return { ...base, reason: 'Choose AA or DNA' };
      const seq = row.sequence ?? '';
      const valid = kind === 'AA' ? /^[ACDEFGHIKLMNPQRSTVWYBXZJUO*]+$/ : /^[ACGTRYSWKMBDHVN]+$/;
      if (!valid.test(seq)) return { ...base, reason: 'Invalid ' + kind + ' sequence' };
      const component = base.choice.component;
      if (!component) return { ...base, reason: 'Component name is required' };
      const matches = project.components.filter(c => c.kind === kind && c.sequence === seq);
      const key = kind + ':' + seq;
      const warning = matches.length ? 'Identical sequence already present or in this receipt' : undefined;
      const componentKey = JSON.stringify([candidate?.id, candidate ? null :
        (newNames[row.sourceRow] ?? row.inferredName ?? row.name).trim(), component]);
      base.evidence = matches.map(c => c.candidateId + ' / ' + c.id + ' · Identical sequence');
      const existing = project.components.filter(c => c.candidateId === candidate?.id && c.label === component);
      for (const c of existing) {
        if (!matches.includes(c)) base.evidence.push(c.candidateId + ' / ' + c.id + ' · ' +
          (kind === c.kind ? sequenceDifference(seq, c.sequence) : c.kind + ' ≠ ' + kind));
      }
      if (!byComponent.has(componentKey)) byComponent.set(componentKey, []);
      byComponent.get(componentKey)!.push(base);
      if (!bySequence.has(key)) bySequence.set(key, []);
      bySequence.get(key)!.push(base);
      if (existing.length) return { ...base, reason: 'Component name already exists' };
      if (warning && !choice.allowDuplicate) return { ...base, warning, reason: 'Confirm the identical sequence or hold this row' };
      return { ...base, status: 'Accepted', reason: choice.reason || 'Candidate confirmed', warning };
    }
    if (row.type === 'measurement') {
      if (!candidate) return { ...base, reason: 'Choose an existing candidate for a measurement' };
      const nameIndex = input.headers.findIndex(h => ['candidate', 'candidate_id', 'candidate id', 'antibody', 'name', 'id'].includes(h.trim().toLowerCase()));
      const cells = [...row.cells]; cells[nameIndex] = candidate.id;
      const csv = [...[input.headers], cells].map(r => r.map(v => '"' + v.replace(/"/g, '""') + '"').join(',')).join('\n');
      const parsed = parseMeasurementDelimitedTextDetailed(csv, project.candidates);
      if (!parsed.rows.length) return { ...base, reason: parsed.error ?? parsed.issues?.[0]?.reason ?? 'Invalid measurement' };
      const measurement = parsed.rows[0];
      const kindColumn = input.headers.findIndex(h => ['kind', 'type'].includes(h.trim().toLowerCase()));
      if (kindColumn < 0 && !choice.allowDefaultKind)
        return { ...base, reason: 'Confirm that this reading is experimental (EXP)' };
      const signatureOf = (m: Omit<MeasurementObservation,'id'>) => JSON.stringify([
        m.candidateId, m.metric, m.value, m.unit, m.kind, m.sample ?? '', m.conditions ?? '', m.source ?? '',
        m.eventTime ?? '', m.replicateSet ?? '', m.statistic ?? '', m.n ?? '', m.sd ?? '', m.sem ?? '',
        m.axisName ?? '', m.axisValue ?? '', m.axisUnit ?? ''
      ]);
      const signature = signatureOf(measurement);
      const warning = seenMeasurements.has(signature) || project.measurements.some(m =>
        signatureOf(m) === signature)
        ? 'Possible duplicate measurement' : undefined;
      seenMeasurements.add(signature);
      if (warning && !choice.allowDuplicate) return { ...base, warning, reason: 'Confirm an independent reading or hold this row' };
      const uncertainty = measurement.sd != null && measurement.sem != null && measurement.n != null &&
          Math.abs(measurement.sd / Math.sqrt(measurement.n) - measurement.sem) > 1e-6;
      if (uncertainty && !choice.allowUncertainty)
        return { ...base, warning: 'SD and SEM differ from SD / √n', reason: 'Confirm the reported uncertainty method or hold this row' };
      return { ...base, status: 'Accepted', reason: choice.reason || 'Candidate confirmed',
        warning: uncertainty ? 'SD and SEM differ from SD / √n' : warning, measurement };
    }
    return { ...base, status: 'Accepted', reason: choice.reason || 'Candidate confirmed' };
  });

  // Resolve collisions after the entire receipt, including later pages, is known.
  const result = new Map(decisions.map(d => [d.row.sourceRow, d]));
  for (const group of byComponent.values()) {
    if (group.length < 2) continue;
    for (const item of group) {
      const d = result.get(item.row.sourceRow)!;
      const peer = item === group[0] ? group[1] : group[0];
      const diff = item.choice.kind === peer.choice.kind
        ? sequenceDifference(item.row.sequence!, peer.row.sequence!)
        : peer.choice.kind + ' ≠ ' + item.choice.kind;
      d.evidence!.push('Row ' + peer.row.sourceRow + ' · ' + diff);
      d.status = 'Held';
      d.reason = 'Same component · ' + group.length + ' rows';
      d.warning = undefined;
    }
  }
  for (const group of bySequence.values()) {
    if (group.length < 2) continue;
    for (const item of group) {
      const peer = item === group[0] ? group[1] : group[0];
      const link = 'Row ' + peer.row.sourceRow + ' · Identical sequence';
      if (!item.evidence!.includes(link)) item.evidence!.push(link);
      const d = result.get(item.row.sourceRow)!;
      if (d.status === 'Accepted') {
        d.warning = 'Identical sequence in receipt';
        if (!d.choice.allowDuplicate) {
          d.status = 'Held';
          d.reason = 'Confirm or hold';
        }
      }
    }
  }
  return decisions;
}

export function receiptCsv(input: ReceiptInput, decisions: ReceiptDecision[], metadata: { file: string; version: string; source: string; received: string }, project: ProjectDataset, newNames: Record<number,string>, batch?: ReviewedBatch): string {
  const headers = ['source_row', ...input.headers, 'receipt_file', 'receipt_version', 'receipt_source', 'received_date',
    'review_status', 'candidate_id', 'candidate_label', 'review_reason', 'review_warning', 'review_component', 'review_kind', 'reference_component_id', 'reference_difference', 'match_evidence', 'review_note', 'imported_component_id'];
  let imported = 0;
  const rows = decisions.map(d => [String(d.row.sourceRow), ...input.headers.map((_, i) => d.row.cells[i] ?? ''),
    metadata.file, metadata.version, metadata.source, metadata.received, d.status, d.candidate?.id ??
      (d.status === 'Accepted' && d.choice.target === '__new__' ? batch?.candidates.find(c => c.label === (newNames[d.row.sourceRow] ?? d.row.inferredName ?? d.row.name).trim())?.id ?? '' : ''),
    d.candidate?.label ?? (d.choice.target === '__new__' ? newNames[d.row.sourceRow] ?? d.row.inferredName ?? d.row.name : ''), d.reason, d.warning ?? '',
    d.choice.component ?? d.row.component ?? '', d.choice.kind ?? d.row.kind ?? '', d.choice.referenceId ?? '',
    d.choice.referenceId ? (() => {
      const ref = project.components.find(c => c.id === d.choice.referenceId);
      return ref && ref.kind === d.choice.kind && d.row.sequence ? sequenceDifference(d.row.sequence, ref.sequence) : '';
    })() : '', d.evidence?.join(' | ') ?? '', d.choice.reason,
    d.status === 'Accepted' && d.row.sequence ? batch?.components[imported++]?.id ?? '' : '']);
  return [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}

export function buildReviewedBatch(decisions: ReceiptDecision[], newNames: Record<number,string>,
  project: ProjectDataset, fastaKind: 'auto' | SequenceKind, timestamp = Date.now()): ReviewedBatch {
  const batch: ReviewedBatch = { candidates: [], components: [], measurements: [] };
  const groups = new Map<string, CandidateRecord>();
  const used = new Set([...project.candidates.map(c => c.id), ...project.components.map(c => c.id)]);
  let serial = 0;
  function id(prefix: string) {
    let value: string;
    do { value = prefix + '-' + timestamp + '-' + (++serial); } while (used.has(value));
    used.add(value); return value;
  }
  for (const d of decisions) {
    if (d.status !== 'Accepted' || d.row.type === 'ledger') continue;
    let candidate = d.candidate;
    if (!candidate && d.choice.target === '__new__') {
      const name = (newNames[d.row.sourceRow] ?? d.row.inferredName ?? d.row.name).trim();
      candidate = groups.get(name);
      if (!candidate) {
        candidate = { id: id('receipt-candidate'), label: name };
        groups.set(name, candidate); batch.candidates.push(candidate);
      }
    }
    if (!candidate) continue;
    if (d.measurement) {
      batch.measurements.push({ ...d.measurement, candidateId: candidate.id, sourceRow: d.row.sourceRow });
    } else if (d.row.sequence) {
      const kind = d.choice.kind ?? (d.row.type === 'fasta' && fastaKind !== 'auto' ? fastaKind : d.row.kind);
      if (kind !== 'AA' && kind !== 'DNA') continue;
      const label = d.choice.component ?? d.row.component ?? 'Imported';
      const chainRole = d.row.type === 'fasta' ? inferFastaChainMetadata(d.row.name, d.row.sequence, kind).chainRole : undefined;
      batch.components.push({ id: id('receipt-component'), candidateId: candidate.id, label, kind, sequence: d.row.sequence, chainRole });
    }
  }
  // Preserve the FASTA importer’s derived metrics for newly grouped H/L pairs.
  for (const candidate of batch.candidates.filter(c => decisions.some(d => d.row.type === 'fasta' &&
    d.choice.target === '__new__' && (newNames[d.row.sourceRow] ?? d.row.inferredName ?? d.row.name).trim() === c.label))) {
    const components = batch.components.filter(c => c.candidateId === candidate.id && c.kind === 'AA');
    const heavy = components.filter(c => c.chainRole === 'H');
    const light = components.filter(c => c.chainRole === 'L');
    if (heavy.length === 1 && light.length === 1) {
      for (const metric of makeAntibodyDerivedMetrics(candidate.id, heavy[0].sequence, light[0].sequence, true)) {
        const { id: _id, ...observation } = metric;
        batch.measurements.push(observation);
      }
    }
  }
  return batch;
}
