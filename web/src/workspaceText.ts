import type { PaneId } from './domain/webviewTypes';

const english = {
  antibodies: 'Antibodies', sequences: 'Sequences', plots: 'Plots', structures: 'Structures',
  project: 'Project', library: 'Library', design: 'Design', columns: 'Columns',
  local: 'Local', saving: 'Saving…', saved: 'Saved locally', failed: 'Local save failed',
  restore: 'Restore layout', maximize: 'Maximize', detach: 'Open in separate window',
  attach: 'Return to workspace', blocked: 'Allow pop-ups to open a separate pane.',
  focus: 'Show window', exportTable: 'Save visible candidate table as TSV',
  active: 'Active', compare: 'Compare', shortcuts: 'Keyboard shortcuts',
  preset: 'Column preset', custom: 'Custom', developability: 'Developability',
  expression: 'Expression', quality: 'Seq QC', noMetrics: 'No matching metrics in this project',
  candidate: 'candidate', candidates: 'candidates', all: 'All metrics',
};

type Message = keyof typeof english;
const catalogs: Record<string, Partial<Record<Message, string>>> = { en: english };

export function t(key: Message, language = document.documentElement.lang): string {
  return catalogs[language.split('-')[0]]?.[key] ?? english[key];
}

export const paneOrder: PaneId[] = ['antibodies', 'sequences', 'plots', 'structures'];
