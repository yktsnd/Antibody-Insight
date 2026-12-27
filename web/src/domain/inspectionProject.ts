import type { ProjectDataset } from './webviewTypes';
import { isProjectDataset } from './webviewData';
import { overlayForPair, type WorkspaceSelection } from './workspaceSelection';

// Only an explicit copy/download converts a temporary inspection into project data.
export function inspectionProject(project:ProjectDataset, view:WorkspaceSelection, layers:string[]):ProjectDataset {
  const copy:ProjectDataset={
    ...project, defaultComponentId:view.componentId, defaultCompareComponentId:view.compareId||undefined,
    defaultPosition:view.position, sceneLayers:layers.slice(),
    inspection:{scheme:view.scheme,rangeAnchor:view.rangeAnchor,overlay:view.overlay},
    candidates:project.candidates.map(c=>{
      const binding=project.structures.find(s=>s.candidateId===c.id);
      return binding && !c.source ? {...c,source:binding.origin==='Unknown'?'Local coordinates · source unknown':'PDB '+binding.label}:c;
    }),
  };
  if(!isProjectDataset(copy))throw Error('Invalid project.');
  return copy;
}

export function initialInspection(p:ProjectDataset):WorkspaceSelection|undefined {
  const data=p.inspection;
  if(!data)return;
  const fixed=p.structures.find(s=>s.componentId===p.defaultComponentId);
  const moving=p.structures.find(s=>s.componentId===p.defaultCompareComponentId);
  const {rangeAnchor,scheme,overlay}=data;
  const length=p.components.find(c=>c.id===p.defaultComponentId)?.sequence.length??0;
  return {componentId:p.defaultComponentId,compareId:p.defaultCompareComponentId??'',position:p.defaultPosition,
    scheme:scheme==='kabat'?'kabat':'imgt',
    rangeAnchor:typeof rangeAnchor==='number'&&Number.isInteger(rangeAnchor)&&rangeAnchor>0&&rangeAnchor<=length?rangeAnchor:undefined,
    overlay:overlayForPair(overlay,fixed?.id,moving?.id)};
}
