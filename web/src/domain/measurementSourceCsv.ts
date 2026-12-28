import {csvCell} from './receiptReview';
import type {TraceEntry} from './measurementPlotTrace';
import type {CandidateRecord} from './webviewTypes';

export function sourceTable(entries: TraceEntry[], candidates: CandidateRecord[]) {
  const labels = new Map(candidates.map(c => [c.id,c.label]));
  const seen = new Set(entries.map(e => e.row.candidateId));
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const {label} of candidates) {
    if (names.has(label)) duplicates.add(label);
    names.add(label);
  }
  const missing = candidates.filter(c => !seen.has(c.id));
  return {labels,duplicates,missing};
}

export function measurementSourceCsv(metric: string, entries: TraceEntry[], table: ReturnType<typeof sourceTable>) {
  const columns = ['candidate_id','label','metric','status','basis','record_id','source_row','value','unit',
    'kind','sample','conditions','source','replicate_set','statistic','n','sd','sem','event_time',
    'axis_name','axis_value','axis_unit'];
  const lines = [columns.join(',')];
  function append(...fields: (string | number | undefined)[]) {
    lines.push(columns.map((_,i) => csvCell(String(fields[i] ?? ''))).join(','));
  }
  for (const {row:r,included,reason} of entries) {
    append(r.candidateId,table.labels.get(r.candidateId),r.metric,included?'Included':'Excluded',reason,
      r.id,r.sourceRow,r.value,r.unit,r.kind,r.sample,r.conditions,r.source,r.replicateSet,r.statistic,
      r.n,r.sd,r.sem,r.eventTime,r.axisName,r.axisValue,r.axisUnit);
  }
  for (const c of table.missing) append(c.id,c.label,metric,'Missing','No record');
  return '\uFEFF'+lines.join('\r\n');
}
