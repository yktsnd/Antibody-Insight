import {hosts,type Host} from './codonReadout';
import { coordinateKey } from './coordinateSource';
import { measurementContextKey, findComparableTapDistribution, groupMeasurementsByContext } from './webviewData';
import { atlasRole } from './atlasCatalog';
import { areComponentsComparable } from './sequenceTools';
import { workspaceKey } from './demoMode';
import type { TapReferencePackage, MeasureViewMode, NumberingScheme, ProjectDataset } from './webviewTypes';

export interface PlotView {
  measurementAxis?: {name:string;unit:string};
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

export interface ReferencePin {
  version: string;
  digest: string;
}

// Desktop references use the exact .aipref.json bytes as their identity.
export async function readReference(bytes: ArrayBuffer) {
  const pkg: TapReferencePackage = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if (!pkg?.dataset?.version?.trim() || !Array.isArray(pkg.distributions) || !pkg.distributions.length ||
      pkg.distributions.some(d => !d.metric?.trim() || !d.unit?.trim() || !d.kind?.trim() ||
        !d.conditions?.trim() || !Array.isArray(d.members) || !d.members.length ||
        d.members.some(m => !Number.isFinite(m.value)))) throw new Error('Invalid reference package');
  const pin = {version:pkg.dataset.version, digest:await digestBytes(bytes)};
  return {pkg,pin};
}

export function validPin(pin: ReferencePin) {
  return typeof pin?.version === 'string' && Boolean(pin.version.trim()) &&
    typeof pin.digest === 'string' && /^[0-9a-f]{64}$/.test(pin.digest);
}

export function sameReference(pin: ReferencePin, installed?: ReferencePin) {
  return validPin(pin) && pin.version === installed?.version && pin.digest === installed.digest;
}

export function usesReference(project: ProjectDataset, pkg: TapReferencePackage) {
  return groupMeasurementsByContext(project.measurements).some(({rows}) =>
    findComparableTapDistribution(pkg,rows[0].metric,rows));
}

export interface OverlayView {
  fixed: string;
  moving: string;
  layout: 'overlay' | 'parallel';
  first: string;
  last: string;
}

// Author numbers belong to the fixed structure. Never reuse bounds after a reversal.
export function overlayForPair(saved: OverlayView | undefined, fixed?: string, moving?: string): OverlayView | undefined {
  if (!saved || !fixed || !moving || fixed === moving ||
      !['overlay','parallel'].includes(saved.layout) ||
      ![saved.first,saved.last].every(v => typeof v === 'string' && /^-?\d{0,8}$/.test(v) && v !== '-')) return;
  if (saved.fixed === fixed && saved.moving === moving) return saved;
  if (saved.fixed === moving && saved.moving === fixed && !saved.first && !saved.last)
    return {...saved,fixed,moving};
}

export type PlotSource='sequence'|'structure'|'assay'|'tap';
export type PlotPrefs={
  dnaPreset?:string; aaPreset?:string; source?:PlotSource; species?:Host; dnaSummary?:boolean; aaProfile?:boolean;
  dnaField?:string; aaField?:string; structureField?:string;
  dnaMetric?:string; aaMetric?:string; dnaX?:string; aaX?:string; gcWidth?:number; codonWidth?:number; aaWidth?:number;
};
export interface InspectionPlotState {
  prefs?:PlotPrefs;
  mode:'measurements'|'reference';
  distribution:NonNullable<NonNullable<ProjectDataset['inspection']>['distribution']>;
}
export function readInspectionPlot(value:InspectionPlotState|undefined):InspectionPlotState|undefined {
  if(!value || (value.mode!=='measurements' && value.mode!=='reference'))return;
  const d=value.distribution;
  if(!d || typeof d.us!=='boolean' || ![d.chosen,d.field,d.highlight].every(v=>typeof v==='string'&&v.length<=512))return;
  const prefs:PlotPrefs={};
  const p=value.prefs;
  if(p){
    if(p.source&&['sequence','structure','assay','tap'].includes(p.source))prefs.source=p.source;
    if(p.species&&hosts.includes(p.species))prefs.species=p.species;
    for(const key of ['dnaSummary','aaProfile'] as const)if(typeof p[key]==='boolean')prefs[key]=p[key];
    for(const key of ['dnaPreset','aaPreset','dnaField','aaField','structureField','dnaMetric','aaMetric','dnaX','aaX'] as const)
      if(typeof p[key]==='string'&&p[key]!.length<200)prefs[key]=p[key];
    for(const key of ['gcWidth','codonWidth','aaWidth'] as const)
      if([1,3,5,9,11,15,17,21,25,31,51,101].includes(p[key]!)||(key==="codonWidth"&&p[key]===18))prefs[key]=p[key];
  }
  return {mode:value.mode,...(p?{prefs}:{}),distribution:{us:d.us,field:d.field,highlight:d.highlight,chosen:d.chosen,...(typeof d.owner==="string"?{owner:d.owner}:{})}};
}

export interface WorkspaceSelection {
  inspectionPlot?:InspectionPlotState;
  overlay?: OverlayView;
  reference?: ReferencePin;
  showValues?: boolean;
  showDomains?: boolean;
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
  project: ProjectDataset, storage?: Pick<Storage, 'getItem'>, onCoordinateMismatch?: () => void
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
    try {
      const coordinates = await coordinateKey(project,componentId,saved.overlay ? compareId : undefined);
      if (saved.coordinates !== coordinates) { onCoordinateMismatch?.(); return; }
    } catch { onCoordinateMismatch?.(); return; }
    const { rangeAnchor } = saved;
    if (rangeAnchor !== undefined && (!Number.isInteger(rangeAnchor) || rangeAnchor < 1 ||
        rangeAnchor > active.sequence.length || rangeAnchor === position)) return;
    const range = rangeAnchor === undefined ? {} : {rangeAnchor};
    const inspectionPlot=readInspectionPlot(saved.inspectionPlot);
    const table = { ...(inspectionPlot?{inspectionPlot}:{}), ...(saved.showDomains === false ? {showDomains:false} : {}),
      ...(saved.showValues === true ? {showValues:true} : {}),
      ...(saved.overlay && compare ? {overlay:saved.overlay} : {}) };
    const reference = saved.reference === undefined ? {} :
      {reference:validPin(saved.reference) ? saved.reference : {version:'',digest:''}};
    if (plot !== undefined && !validPlot(project, plot)) return;
    if (compare && !areComponentsComparable(active, compare)) {
      // Older gallery copies could select the first unrelated chain on import.
      // Keep the verified active residue and plot while dropping that reference.
      if (active.id === compare.id || active.kind !== compare.kind ||
          !(atlasRole(active) || atlasRole(compare))) return;
      return { componentId, compareId: '', position, scheme, plot, ...range, ...reference, ...table };
    }
    return { componentId, compareId, position, scheme, plot, ...range, ...reference, ...table };
  } catch {
    // Storage unavailable, corrupt snapshot, or no secure digest: use project defaults.
    return;
  }
}

export async function serializeSelection(project: ProjectDataset, selection: WorkspaceSelection) {
  const [digest,coordinates] = await Promise.all([workspaceIdentity(project),coordinateKey(project,selection.componentId,
    selection.overlay ? selection.compareId : undefined)]);
  return JSON.stringify({digest,coordinates,...selection});
}

export function rememberWorkspaceSelection(project: ProjectDataset, selection: WorkspaceSelection) {
  let cancelled = false;
  if (globalThis.crypto?.subtle) {
    void serializeSelection(project,selection).then(raw => {
      if (!cancelled) localStorage.setItem(KEY,raw);
    }).catch(() => { /* Optional view only. Project storage has independent error handling. */ });
  }
  return () => { cancelled = true; };
}

export function validPlot(project: ProjectDataset, plot: PlotView) {
  if (!plot || typeof plot !== 'object') return false;
  const validRow = (i: number) => Number.isInteger(i) && i >= 0 && i < project.measurements.length;
  if (project.measurements.length ? !validRow(plot.yRow) : plot.yRow !== -1) return false;
  if(plot.measurementAxis!==undefined){
    const row=project.measurements[plot.yRow], axis=plot.measurementAxis;
    if(!axis || plot.xRow!==-1 || !row?.axisName || axis.name!==row.axisName || axis.unit!==row.axisUnit) return false;
  }
  if (plot.xRow !== -1 && (!validRow(plot.xRow) ||
      project.measurements[plot.xRow].metric === project.measurements[plot.yRow].metric)) return false;
  return ['bar','box','dist','profile'].includes(plot.plotStyle) &&
    ['tap','all'].includes(plot.profileScope) && ['SD','SEM','individual'].includes(plot.measureMode) &&
    [plot.logX,plot.logY,plot.showTapOverlay].every(flag => typeof flag === 'boolean');
}

// Bookmarks follow a series through new readings and reordered imports.
// Keep raw provenance and sequence strings out of bookmark storage.
export interface BookmarkPlot {
  inspectionPlot?:InspectionPlotState;
  coordinates?: string;
  overlay?: OverlayView;
  reference?: ReferencePin;
  showValues?: boolean;
  view: PlotView;
  chain: string;
  x: string | null;
  y: string | null;
}

async function digestKey(key: string) {
  return digestBytes(new TextEncoder().encode(key).buffer);
}

async function digestBytes(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}

function chainKey(project: ProjectDataset, id: string, compareId?: string, overlay?: OverlayView) {
  return digestKey(JSON.stringify([id, compareId].map((key,index) => {
    if (!key) return null;
    const c = project.components.find(item => item.id === key);
    if (!c) throw new Error('Missing component');
    const identity = [c.id,c.candidateId,c.kind,c.sequence];
    const binding = project.structures.find(s => s.componentId === key && s.candidateId === c.candidateId);
    if (overlay && (!binding || binding.id !== (index ? overlay.moving : overlay.fixed)))
      throw new Error('Different structure');
    if (binding && (overlay || !index))
      identity.push(binding.id,binding.chain,binding.pdbUrl,binding.embeddedPdb ?? '',binding.origin);
    return identity;
  })));
}

export async function bookmarkPlot(project: ProjectDataset, id: string, compareId: string | undefined,
    view: PlotView, overlay?: OverlayView): Promise<BookmarkPlot> {
  if (!validPlot(project,view)) throw new Error('Invalid plot');
  const axis = (index: number) => index === -1 ? null :
    digestKey(measurementContextKey(project.measurements[index]));
  const [chain,x,y] = await Promise.all([chainKey(project,id,compareId,overlay),axis(view.xRow),axis(view.yRow)]);
  return {view,chain,x,y,overlay,coordinates:await coordinateKey(project,id,overlay ? compareId : undefined)};
}

export async function resolveBookmarkPlot(project: ProjectDataset, id: string, compareId: string | undefined,
    saved: BookmarkPlot): Promise<PlotView | null | undefined> {
  if (saved.chain !== await chainKey(project,id,compareId,saved.overlay)) return;
  if (saved.coordinates !== await coordinateKey(project,id,saved.overlay ? compareId : undefined)) return;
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
