import {extractCdsMappingBases,translateDna,numberAntibodySequence} from './sequenceTools';
import {atlasNumbering} from './residueInspection';
import type {ProjectDataset,SequenceComponent} from './webviewTypes';

type Scheme=Parameters<typeof numberAntibodySequence>[2];
export type Triplet={aa:string;aaPos:number;codon:string;positions:number[];region:string;reverse:boolean};
export function translationTrack(dna:SequenceComponent,components:SequenceComponent[],scheme:Scheme){
  const result=new Map<number,Triplet>();
  if(dna.kind!=='DNA')return result;
  const bases=extractCdsMappingBases(dna);
  const cds=dna.features?.find(f=>f.type==='CDS');
  const translation=cds?.verifiedTranslation;
  if(!bases.length||!translation||!/^[ACDEFGHIKLMNPQRSTVWY*]+$/.test(translation))return result;
  const protein=components.find(c=>c.id===dna.linkedProteinComponentId);
  if(dna.linkedProteinComponentId&&(!protein||protein.kind!=='AA'||protein.candidateId!==dna.candidateId||
    (protein.linkedCodingComponentId&&protein.linkedCodingComponentId!==dna.id)))return result;
  const seq=protein?.sequence??translation;
  const offset=translation.indexOf(seq);
  if(!seq||offset<0||offset!==translation.lastIndexOf(seq))return result;
  if(new Set(bases.map(b=>b.dnaPos)).size!==bases.length)return result;
  const regions=protein?numberAntibodySequence(seq,protein.chainRole,scheme):[];
  for(let i=0;i<seq.length;i++){
    const first=3*(offset+i),group=bases.slice(first,first+3);
    if(group.length!==3)break;
    const codon=group.map(b=>b.base).join(''),aa=translateDna(codon);
    if(aa==='*'||aa!==seq[i])continue;
    const region=regions[i]?.region??'';
    const triplet={aa,aaPos:i+1,codon,positions:group.map(b=>b.dnaPos),region:/^(CDR|FR)/.test(region)?region:'',reverse:cds?.strand===-1};
    for(const pos of triplet.positions)result.set(pos,triplet);
  }
  return result;
}

// All three bases must be paired, in coding order, in a unique alignment.
export function substitution(a:Triplet,b:Triplet,columns:Map<number,number>,other:(number|null)[]){
  if(a.codon===b.codon||!a.positions.every((p,i)=>other[columns.get(p)??-1]===b.positions[i]))return '';
  return a.aa===b.aa?'Synonymous':'Missense';
}

export function profileRegions(project:ProjectDataset,c:SequenceComponent,scheme:Scheme){
  const labels=new Array<string>(c.sequence.length).fill('');
  if(c.kind==='DNA'){
    for(const [pos,triplet] of translationTrack(c,project.components,scheme))labels[pos-1]=triplet.region;
  }else{
    const atlas=project.structures.some(s=>s.componentId===c.id&&s.id.startsWith('atlas-'));
    const numbered=atlas?atlasNumbering(project,c,scheme):numberAntibodySequence(c.sequence,c.chainRole,scheme);
    for(const r of numbered)if(/^(FR|CDR)/.test(r.region))labels[r.seqPos-1]=r.region;
  }
  const spans:{start:number;end:number;name:string}[]=[];
  labels.forEach((name,i)=>{
    if(!name)return;
    const last=spans.at(-1);
    if(last?.name===name&&last.end===i)last.end++;
    else spans.push({start:i+1,end:i+1,name});
  });
  return {labels,spans};
}
