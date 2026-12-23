import { measurementContextKey } from './webviewData';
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
  const digest = digestKey(JSON.stringify(project));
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
    if (plot !== undefined && !validPlot(project, plot)) return;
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

function validPlot(project: ProjectDataset, plot: PlotView) {
  if (!plot || typeof plot !== 'object') return false;
  const validRow = (i: number) => Number.isInteger(i) && i >= 0 && i < project.measurements.length;
  if (project.measurements.length ? !validRow(plot.yRow) : plot.yRow !== -1) return false;
  if (plot.xRow !== -1 && (!validRow(plot.xRow) ||
      project.measurements[plot.xRow].metric === project.measurements[plot.yRow].metric)) return false;
  return ['bar','box','dist','profile'].includes(plot.plotStyle) &&
    ['tap','all'].includes(plot.profileScope) && ['SD','SEM','individual'].includes(plot.measureMode) &&
    [plot.logX,plot.logY,plot.showTapOverlay].every(flag => typeof flag === 'boolean');
}

// Bookmarks follow a series through new readings and reordered imports.
// Keep raw provenance and sequence strings out of bookmark storage.
export interface BookmarkPlot {
  view: PlotView;
  chain: string;
  x: string | null;
  y: string | null;
}

async function digestKey(key: string) {
  const bytes = new TextEncoder().encode(key);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}

function chainKey(project: ProjectDataset, id: string, compareId?: string) {
  return digestKey(JSON.stringify([id, compareId].map(key => {
    if (!key) return null;
    const c = project.components.find(item => item.id === key);
    if (!c) throw new Error('Missing component');
    return [c.id,c.candidateId,c.kind,c.sequence];
  })));
}

export async function bookmarkPlot(project: ProjectDataset, id: string, compareId: string | undefined,
    view: PlotView): Promise<BookmarkPlot> {
  if (!validPlot(project,view)) throw new Error('Invalid plot');
  const axis = (index: number) => index === -1 ? null :
    digestKey(measurementContextKey(project.measurements[index]));
  const [chain,x,y] = await Promise.all([chainKey(project,id,compareId),axis(view.xRow),axis(view.yRow)]);
  return {view,chain,x,y};
}

export async function resolveBookmarkPlot(project: ProjectDataset, id: string, compareId: string | undefined,
    saved: BookmarkPlot): Promise<PlotView | null | undefined> {
  if (saved.chain !== await chainKey(project,id,compareId)) return;
  // null = valid sequence bookmark made before the first reading.
  // undefined = a missing or unverified context. Do not change the live view.
  if (saved.y === null && project.measurements.length) {
    return saved.x === null && validPlot({...project, measurements: []}, saved.view) ? null : undefined;
  }
  const axis = async (hash: string | null, index: number) => {
    if (hash === null) return index === -1 ? -1 : undefined;
    if (!Number.isInteger(index) || index < 0) return;
    const original = project.measurements[index];
    if (original && await digestKey(measurementContextKey(original)) === hash) return index;
    const seen = new Set<string>();
    for (const [i,row] of project.measurements.entries()) {
      const key = measurementContextKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      if (await digestKey(key) === hash) return i;
    }
  };
  const [xRow,yRow] = await Promise.all([axis(saved.x,saved.view.xRow),axis(saved.y,saved.view.yRow)]);
  if (xRow === undefined || yRow === undefined) return;
  const view = {...saved.view,xRow,yRow};
  return validPlot(project,view) ? view : undefined;
}
