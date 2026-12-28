import { displayedMeasurement } from './webviewData';
import type { CandidateRecord, MeasurementObservation } from './webviewTypes';

// UI-01, DA-01, PR-02. Export the filtered, ordered candidates and visible metrics.
// Each metric has a numeric value column and separate context columns. When
// records cannot be summarized, emit each record on its own row. Other metrics
// are emitted only once, so expanding a row cannot duplicate their values.
const fields = ['Value', 'Unit', 'Kind', 'Basis', 'n', 'SD', 'SEM', 'Sample',
  'Conditions', 'Source', 'Replicate set', 'Event time', 'Record IDs', 'Status', 'Axis', 'X', 'X unit', 'Source rows'] as const;
type CsvCell = string | number | null | undefined;

function csvCell(value: CsvCell): string {
  if (value == null || (typeof value === 'number' && !Number.isFinite(value))) return '';
  if (typeof value === 'number') return String(value);
  // Quote text for CSV and prevent spreadsheet formula interpretation. Numeric
  // values remain numbers, including negative values and zero.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value)
    ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function distinct(rows: MeasurementObservation[], key: 'sample' | 'replicateSet' | 'eventTime' | 'id'): string {
  return [...new Set(rows.map(row => row[key]).filter((v): v is string => Boolean(v)))].join(' | ');
}

function metricCells(rows: MeasurementObservation[]): CsvCell[][] {
  if (!rows.length) return [fields.map(f=>f==='Status'?'Missing':'')];
  const summary = displayedMeasurement(rows);
  if (summary) {
    const first = rows[0];
    return [[summary.mean, first.unit, first.kind, summary.basis, summary.n, summary.sd, summary.sem,
      distinct(rows, 'sample'), first.conditions, first.source, distinct(rows, 'replicateSet'),
      distinct(rows, 'eventTime'), distinct(rows, 'id'), 'Available', first.axisName,first.axisValue,first.axisUnit,rows.flatMap(r=>r.sourceRow?[r.sourceRow]:[]).join(' | ')]];
  }
  return rows.map(row => [row.value, row.unit, row.kind, row.statistic || 'Unaggregated', row.n,
    row.sd, row.sem, row.sample, row.conditions, row.source, row.replicateSet, row.eventTime,
    row.id, 'Unaggregated record',row.axisName,row.axisValue,row.axisUnit,row.sourceRow]);
}

export function visibleCandidateCsv(candidates: CandidateRecord[], metrics: string[], observations: MeasurementObservation[]): string {
  const groups = new Map<string, MeasurementObservation[]>();
  const visible = new Set(metrics);
  for (const row of observations) {
    if (!visible.has(row.metric)) continue;
    const key = JSON.stringify([row.candidateId, row.metric]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const lines: CsvCell[][] = [['Candidate ID', 'Candidate', ...metrics.flatMap(metric =>
    fields.map(field => metric + ' · ' + field))]];
  for (const candidate of candidates) {
    const cells = metrics.map(metric => metricCells(groups.get(JSON.stringify([candidate.id, metric])) ?? []));
    const count = Math.max(1, ...cells.map(rows => rows.length));
    for (let i = 0; i < count; i++) {
      lines.push([candidate.id, candidate.label, ...cells.flatMap(rows => rows[i] ?? fields.map(() => ''))]);
    }
  }
  return '\ufeff' + lines.map(line => line.map(csvCell).join(',')).join('\r\n');
}
