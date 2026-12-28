import { classifyTapValue, findComparableTapDistribution, groupMeasurementsByContext, measurementSeries, quantile, sortedDistributionValues } from './webviewData';
import type { ProjectDataset, TapReferencePackage } from './webviewTypes';

export const sourceNames = { CALC: 'Calculated', EXP: 'Experimental', REF: 'Reference', EXT: 'External' };

export function comparisonRows(project: ProjectDataset, active: string, other: string | undefined, reference?: TapReferencePackage | null, digest?: string, warning?: string) {
  const ids = Array.from(new Set([active, other]));
  const columns = ids.flatMap(id => project.candidates.filter(c => c.id === id));
  const indexes = new Map(project.measurements.map((row,i)=>[row,i]));
  const groups = groupMeasurementsByContext(project.measurements);
  const counts = new Map<string, number>();
  for (const {rows:[first]} of groups) counts.set(first.metric,(counts.get(first.metric) ?? 0)+1);
  const rows = groups.flatMap(group => {
    const obs = group.rows[0];
    const distribution = findComparableTapDistribution(reference ?? null, obs.metric, group.rows);
    const values = sortedDistributionValues(distribution);
    const cells = measurementSeries(columns, group.rows).map(({cand, value, records}) => ({
      candidate: cand, value, count: records.length,
      sourceRows:records.flatMap(r=>r.sourceRow?[r.sourceRow]:[]).join(' | '),
      samples: [...new Set(records.map(r=>r.sample?.trim()).filter(Boolean))].join(', '),
      rank: value && classifyTapValue(values, value.mean),
    }));
    if (!cells.some(cell => cell.count)) return [];
    return [{
      key: group.key, obs, cells, index: indexes.get(obs)!, repeated: counts.get(obs.metric)! > 1,
      reference: values.length ? { n: values.length, median: quantile(values, 0.5) } : null,
    }];
  }).sort((a,b) => Number(!!b.reference) - Number(!!a.reference));
  const cohort = reference && rows.some(row=>row.reference)
    ? {version:reference.dataset.version,doi:reference.dataset.doi,digest} : undefined;
  return { columns, rows, cohort, warning };
}

export function comparisonTsv(data: ReturnType<typeof comparisonRows>) {
  const lines = [['Candidate ID','Candidate','Metric','Unit','Origin','Value','Basis','n','SD','SEM',
    'Sample','Conditions','Source','TAP-2 percentile','TAP-2 n','TAP-2 median','Status',
    'Reference version','Reference DOI','Reference SHA-256','Reference warning','Axis','X','X unit','Source rows']];
  for (const {obs,cells,reference} of data.rows) {
    for (const {candidate,value,count,rank,samples,sourceRows} of cells) {
      lines.push([candidate.id,candidate.label,obs.metric,obs.unit,sourceNames[obs.kind],
        value?.mean,value?.basis,value?.n,value?.sd,value?.sem,samples,obs.conditions,obs.source,rank?.percentile,
        reference?.n,reference?.median,value ? 'Available' : count ? 'Multiple or unsupported records' : 'Missing',
        reference ? data.cohort?.version : '',reference ? data.cohort?.doi : '',
        reference ? data.cohort?.digest : '',data.warning,obs.axisName,obs.axisValue,obs.axisUnit,sourceRows]
        .map(v => v == null ? '' : typeof v === 'number' ? String(v) :
          (/^\s*[=+@-]/.test(v) ? "'" : '') + v.replace(/[\t\r\n]+/g,' ')));
    }
  }
  return lines.map(line => line.join('\t')).join('\r\n');
}
