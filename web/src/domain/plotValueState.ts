import type { measurementSeries } from './webviewData';

export type PlotIssue = 'missing' | 'ambiguous' | 'no individual readings' | 'no summary';
type CandidateValues = ReturnType<typeof measurementSeries>;

export function valueIssue(candidate: CandidateValues[number] | undefined, mode: 'individual' | 'summary' | 'candidate'): PlotIssue | null {
  if (!candidate?.records.length) return 'missing';
  if (mode === 'individual') return candidate.individuals.length ? null : 'no individual readings';
  if (mode === 'summary' && !candidate.summaryRows.length) return 'no summary';
  return (mode === 'summary' ? candidate.summary : candidate.value) ? null : 'ambiguous';
}

export function issueDescription(issue: PlotIssue, metric: string): string {
  if (issue === 'missing') return `No data available for ${metric}`;
  if (issue === 'ambiguous') return `Multiple or unsupported values for ${metric}`;
  return `${issue === 'no summary' ? 'No summary' : 'No individual readings'} for ${metric}`;
}

// A log axis requires positive finite observations and positive error bounds.
export function canUseLogScale(values: readonly number[], lowerBounds: readonly number[] = []): boolean {
  return values.length > 0 && values.every(v => Number.isFinite(v) && v > 0)
    && lowerBounds.every(v => Number.isFinite(v) && v > 0);
}

// Below 5% of the largest bar, a positive bar is difficult to see on a
// linear scale. This only suggests a control; the reader chooses the scale.
export function shouldSuggestLogY(barValues: readonly number[]): boolean {
  if (barValues.length < 2 || !canUseLogScale(barValues)) return false;
  const min = Math.min(...barValues);
  const max = Math.max(...barValues);
  return min / max <= 0.05;
}
