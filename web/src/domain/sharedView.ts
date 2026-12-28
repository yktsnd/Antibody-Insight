import { coordinateKey } from './coordinateSource';
import { boundStructure } from './candidateSelection';
import { areComponentsComparable } from './sequenceTools';
import { overlayForPair, validPin, validPlot, workspaceIdentity } from './workspaceSelection';
import type { ReferencePin, WorkspaceSelection } from './workspaceSelection';
import type { ProjectDataset } from './webviewTypes';

const format = 'antibody-insight-web-view/1';
const pinnedFormat = 'antibody-insight-web-view/2';
export const viewLimit = 4096;
type View = WorkspaceSelection & {showDomains: boolean};

// Only indexes into the exact dataset travel. IDs may contain private names.
// Rebuild the allowlist on both paths, including nested plot and fit controls.
export async function encodeView(project: ProjectDataset, view: View) {
  const {position, rangeAnchor, scheme, plot, showValues, showDomains, overlay, reference} = view;
  const active = project.components.findIndex(c => c.id === view.componentId);
  const other = view.compareId ? project.components.findIndex(c => c.id === view.compareId) : -1;
  const chain = project.components[active], partner = project.components[other];
  const inside = (i: number) => Number.isInteger(i) && i >= 1 && i <= chain.sequence.length;
  if (!chain || !inside(position) || (rangeAnchor !== undefined && (!inside(rangeAnchor) || rangeAnchor === position)) ||
      (view.compareId && (!partner || !areComponentsComparable(chain,partner))) ||
      (scheme !== 'imgt' && scheme !== 'kabat') || !plot || !validPlot(project,plot) ||
      typeof showDomains !== 'boolean' || typeof showValues !== 'boolean' ||
      (reference !== undefined && !validPin(reference))) throw new Error('Invalid view');
  if (overlay) {
    const fixed = boundStructure(project.structures,chain)?.id;
    const moving = partner && boundStructure(project.structures,partner)?.id;
    if (!fixed || !moving || overlayForPair(overlay,fixed,moving) !== overlay)
      throw new Error('Invalid structure pair');
  }
  const {xRow,yRow,plotStyle,measureMode,profileScope,logX,logY,showTapOverlay} = plot;
  const coordinates = await coordinateKey(project,view.componentId,overlay ? view.compareId : undefined)
    .catch(() => { throw Error('Structure files differ or are unavailable.'); });
  return JSON.stringify({
    format:coordinates ? pinnedFormat : format, coordinates, dataset:await workspaceIdentity(project), reference:reference?.digest ?? null,
    active, other, position, rangeAnchor, scheme, showValues, showDomains,
    plot:{xRow,yRow,plotStyle,measureMode,profileScope,logX,logY,showTapOverlay},
    numericAxis:plot.measurementAxis ? true : undefined,
    fit:overlay && {layout:overlay.layout,first:overlay.first,last:overlay.last},
  });
}

export async function decodeView(project: ProjectDataset, text: string, reference?: ReferencePin): Promise<View> {
  if (text.length > viewLimit) throw new Error('Invalid file');
  const item = JSON.parse(text);
  if (![format,pinnedFormat].includes(item?.format) || item.dataset !== await workspaceIdentity(project))
    throw new Error('Open the identical Web project first.');
  if (item.reference !== (reference?.digest ?? null)) throw new Error('TAP-2 reference differs.');
  const {active,other,position,rangeAnchor,scheme,showDomains,showValues,fit} = item;
  const plot={...item.plot};
  if (fit !== undefined && (!fit || typeof fit !== 'object')) throw new Error('Invalid fit');
  const chain = project.components[active], partner = project.components[other];
  if (item.numericAxis===true) {
    const row=project.measurements[plot.yRow];
    if(!row?.axisName || !row.axisUnit) throw Error('Invalid axis');
    plot.measurementAxis={name:row.axisName,unit:row.axisUnit};
  }
  const view: View = {
    componentId:chain.id, compareId:partner?.id ?? '', position, rangeAnchor, scheme,
    plot, showDomains, showValues, reference,
    overlay:fit && {
      fixed:boundStructure(project.structures,chain)?.id,
      moving:partner && boundStructure(project.structures,partner)?.id,
      layout:fit.layout, first:fit.first, last:fit.last,
    },
  };
  // The writer defines the canonical field order. Reject extra fields and coercions.
  const expected = await encodeView(project,view);
  if (expected !== JSON.stringify(item)) {
    const actual = JSON.parse(expected).coordinates;
    if (actual && item.format === format) throw Error('This older view has no structure fingerprint.');
    if (actual !== item.coordinates) throw Error('Structure files differ or are unavailable.');
    throw Error('Invalid view');
  }
  return view;
}
