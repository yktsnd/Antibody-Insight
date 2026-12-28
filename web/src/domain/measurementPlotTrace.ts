import { isIndividualMeasurement, measurementContextKey, measurementSeries } from './webviewData';
import type { MeasurementObservation, ProjectDataset } from './webviewTypes';

export type MeasurementAxis = { name: string; unit: string };
export type TraceMode = 'individual' | 'summary' | 'candidate' | 'axis';
export type TraceEntry = { row: MeasurementObservation; included: boolean; reason: string };

export function axisKey(axis: MeasurementAxis): string {
  return JSON.stringify([axis.name, axis.unit]);
}

export function rowAxis(row: MeasurementObservation): MeasurementAxis | undefined {
  const name = row.axisName?.trim();
  return name ? { name, unit: row.axisUnit?.trim() ?? '' } : undefined;
}

// Only the coordinate varies within an explicitly chosen numeric series.
// All other fields still have the same meaning as in the ordinary plot.
export function axisContextKey(row: MeasurementObservation): string {
  return measurementContextKey({ ...row, axisValue: undefined });
}

export function axisContexts(rows: MeasurementObservation[], axis: MeasurementAxis) {
  const groups = new Map<string, MeasurementObservation[]>();
  for (const row of rows) {
    const a = rowAxis(row);
    if (!a || axisKey(a) !== axisKey(axis)) continue;
    const key = axisContextKey(row);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, rows]) => ({ key, rows }));
}

export function availableAxes(rows: MeasurementObservation[]): MeasurementAxis[] {
  const axes = new Map<string, MeasurementAxis>();
  for (const row of rows) {
    const axis = rowAxis(row);
    if (axis) axes.set(axisKey(axis), axis);
  }
  return Array.from(axes.values());
}

// Trace every received row for the metric, including records not used in the
// current view. A supplied summary is never treated as a raw measurement.
export function measurementPlotTrace(
  project: ProjectDataset, metric: string, context: string | readonly string[], mode: TraceMode,
  pairedCandidates?: ReadonlySet<string>,
): TraceEntry[] {
  const rows = project.measurements.filter(row => row.metric === metric);
  const contextOf = mode === 'axis' ? axisContextKey : measurementContextKey;
  const contexts = new Set(typeof context === 'string' ? [context] : context);
  const grouped = new Map<string, MeasurementObservation[]>();
  for (const row of rows) {
    const key = contextOf(row);
    if (!contexts.has(key)) continue;
    const group = grouped.get(key) ?? [];
    group.push(row);
    grouped.set(key,group);
  }
  const byContext = new Map(Array.from(grouped, ([key, group]) => [key, new Map(
    measurementSeries(project.candidates, group).map(c => [c.cand.id,c]),
  )]));
  return rows.map(row => {
    const result = (included: boolean, reason: string): TraceEntry => ({ row, included, reason });
    const byId = byContext.get(contextOf(row));
    if (!byId) return result(false, 'Other measurement context');
    if (!Number.isFinite(row.value)) return result(false, 'Non-finite value');
    const candidate = byId.get(row.candidateId);
    if (!candidate) return result(false, 'Candidate unavailable');
    if (pairedCandidates && !pairedCandidates.has(row.candidateId)) return result(false, 'Other axis unavailable or ambiguous');
    if (mode === 'axis') {
      if (!isIndividualMeasurement(row)) return result(false, 'Summary or reported value only');
      if (row.axisValue == null || !Number.isFinite(row.axisValue)) return result(false, 'Numeric X value unavailable');
      return result(true, 'Individual reading');
    }
    if (mode === 'individual') return isIndividualMeasurement(row)
      ? result(true, 'Individual reading') : result(false, 'Summary or reported value only');
    if (mode === 'summary') {
      if (!candidate.summaryRows.includes(row)) return result(false, 'Individual reading outside summary');
      return candidate.summary ? result(true, candidate.summary.basis) : result(false, 'Ambiguous summary');
    }
    return candidate.value ? result(true, candidate.value.basis) : result(false, 'Ambiguous or unsupported values');
  });
}
