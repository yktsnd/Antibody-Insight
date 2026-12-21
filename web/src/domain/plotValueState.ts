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
