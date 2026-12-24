import type {ProjectDataset,SequenceComponent} from './webviewTypes';
import {alignedObservedPairs} from './atlas';
import {alignSequences} from './alignment';
import {atlasRole} from './atlasCatalog';
import {superposePdbStructures} from './structuralAlignment';

export const sceneColors=['#14847e','#e67d27','#8861d3','#277ecc','#c74489','#879f27'];

export function compatibleChain(a:SequenceComponent,b:SequenceComponent){
  const role=(c:SequenceComponent)=>atlasRole({...c,id:c.id.replace(/^atlas-manual-/,'')});
  return a.candidateId!==b.candidateId&&(!role(a)||!role(b)||role(a)===role(b));
}

// Register each explicit selection to the same fixed chain, never to the preceding fit.
export function fitLayer(project:ProjectDataset,base:SequenceComponent,id:string,first?:number,last?:number){
  const other=project.components.find(c=>c.id===id);
  const fixed=project.structures.find(s=>s.componentId===base.id);
  const moving=project.structures.find(s=>s.componentId===id);
  if(!other||!compatibleChain(base,other)||!fixed?.embeddedPdb||!moving?.embeddedPdb)return;
  const manual=(c:SequenceComponent)=>({...c,id:'atlas-manual-atlas-'+c.id});
  const alignment=alignSequences(manual(base),[manual(other)],'imgt',true);
  if(alignment.error||!alignment.tracks[1])return;
  const fit=superposePdbStructures(fixed.embeddedPdb,fixed.chain,moving.embeddedPdb,moving.chain,
    {observedPairs:alignedObservedPairs(alignment),first,last});
  if(fit.rmsd===null||!Number.isFinite(fit.rmsd)||fit.pairedCount<3)return;
  return {id,label:moving.label,chain:moving.chain,pdb:fit.transformedPdb,rmsd:fit.rmsd,count:fit.pairedCount,unique:alignment.tracks[1].unique};
}
export type AtlasLayer=NonNullable<ReturnType<typeof fitLayer>>&{color:string};
