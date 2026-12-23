import { atlasRole } from './atlasCatalog';
import { areComponentsComparable } from './sequenceTools';
import { workspaceKey } from './demoMode';
import type { MeasureViewMode, NumberingScheme, ProjectDataset } from './webviewTypes';

export interface PlotView {
  // Index of a measurement in the exact serialized dataset, not a metric
  // label: two contexts of the same metric can have different meanings.
  xRow: number;
  yRow: number;
  plotStyle: 'bar' | 'box' | 'dist' | 'profile';
  measureMode: MeasureViewMode;
  profileScope: 'tap' | 'all';
  logX: boolean;
  logY: boolean;
  showTapOverlay: boolean;
}

export interface WorkspaceSelection {
  componentId: string;
  compareId: string;
  position: number;
  rangeAnchor?: number;
  scheme: NumberingScheme;
  plot?: PlotView;
}

const KEY = workspaceKey('antibody-insight-webview-selection-v1');
// Imported projects can reuse every ID. Hash once per immutable project
// revision, not on every residue click. No second copy of the research data.
const hashes = new WeakMap<ProjectDataset, Promise<string>>();
export function workspaceIdentity(project: ProjectDataset): Promise<string> {
  const existing = hashes.get(project);
  if (existing) return existing;
  const bytes = new TextEncoder().encode(JSON.stringify(project));
  const digest = crypto.subtle.digest('SHA-256', bytes).then(buffer =>
    Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join(''));
  hashes.set(project, digest);
  return digest;
}

export async function restoreWorkspaceSelection(
  project: ProjectDataset, storage?: Pick<Storage, 'getItem'>
): Promise<WorkspaceSelection | undefined> {
  try {
    const raw = (storage ?? localStorage).getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved?.digest !== await workspaceIdentity(project)) return;
    const { componentId, compareId, position, scheme, plot } = saved;
    const active = project.components.find(c => c.id === componentId);
    const compare = project.components.find(c => c.id === compareId);
    if (!active || !Number.isInteger(position) || position < 1 || position > Math.max(1, active.sequence.length) ||
        (compareId !== '' && !compare) ||
        (scheme !== 'imgt' && scheme !== 'kabat')) return;
    const { rangeAnchor } = saved;
    if (rangeAnchor !== undefined && (!Number.isInteger(rangeAnchor) || rangeAnchor < 1 ||
        rangeAnchor > active.sequence.length || rangeAnchor === position)) return;
    const range = rangeAnchor === undefined ? {} : {rangeAnchor};
    const validRow = (i: number) => Number.isInteger(i) && i >= 0 && i < project.measurements.length;
    if (plot && ((!validRow(plot.yRow) && !(plot.yRow === -1 && !project.measurements.length)) ||
        (plot.xRow !== -1 && (!validRow(plot.xRow) ||
          project.measurements[plot.xRow].metric === project.measurements[plot.yRow].metric)) ||
        !['bar', 'box', 'dist', 'profile'].includes(plot.plotStyle) ||
        !['tap', 'all'].includes(plot.profileScope) || !['SD', 'SEM', 'individual'].includes(plot.measureMode) ||
        ![plot.logX, plot.logY, plot.showTapOverlay].every(flag => typeof flag === 'boolean'))) return;
    if (compare && !areComponentsComparable(active, compare)) {
      // Older gallery copies could select the first unrelated chain on import.
      // Keep the verified active residue and plot while dropping that reference.
      if (active.id === compare.id || active.kind !== compare.kind ||
          !(atlasRole(active) || atlasRole(compare))) return;
      return { componentId, compareId: '', position, scheme, plot, ...range };
    }
    return { componentId, compareId, position, scheme, plot, ...range };
  } catch {
    // Storage unavailable, corrupt snapshot, or no secure digest: use project defaults.
    return;
  }
}

export function rememberWorkspaceSelection(project: ProjectDataset, selection: WorkspaceSelection) {
  let cancelled = false;
  if (globalThis.crypto?.subtle) {
    void workspaceIdentity(project).then(digest => {
      if (!cancelled) localStorage.setItem(KEY, JSON.stringify({ digest, ...selection }));
    }).catch(() => { /* Optional view only. Project storage has independent error handling. */ });
  }
  return () => { cancelled = true; };
}
