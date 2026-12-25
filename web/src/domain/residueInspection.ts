import {coordinateDomains} from './atlasValues';
import {numberAntibodySequence} from './sequenceTools';
import type {NumberedResidue} from './sequenceTools';
import type {NumberingScheme,ProjectDataset,SequenceComponent} from './webviewTypes';
import type {ParsedPdbStructure} from './structuralAlignment';

// Use the same continuity and domain checks as the reference plots. Neither
// numbering scheme changes observed indices, author IDs or alignment columns.
const byProject=new WeakMap<ProjectDataset,Map<string,NumberedResidue[]>>();
export function atlasNumbering(project:ProjectDataset,c:SequenceComponent,scheme:NumberingScheme){
  let cache=byProject.get(project);
  if(!cache){cache=new Map();byProject.set(project,cache)}
  const key=c.id+'|'+scheme;
  const cached=cache.get(key);
  if(cached)return cached;
  const domain=coordinateDomains(project,c.candidateId).find(d=>d.id===c.id);
  const rows=domain?numberAntibodySequence(domain.seq,domain.role==='H'?'H':'L',scheme):[];
  const mapped=domain?.observed?domain.observed.map((n,i)=>({...rows[n-1],seqPos:i+1,polymerPos:n})):rows;
  const single=mapped.map(r=>r.domainIndex===0?r:{...r,schemePos:'',region:'Unassigned' as const,isCdr:false});
  cache.set(key,single);
  return single;
}

const palette:Record<string,string>={
  C:'#64748b',N:'#2557e8',O:'#e02a31',S:'#ebbb13',P:'#ef8223',H:'#eef2f7',
  SE:'#dc8420',CL:'#21ab56',F:'#71bf59',BR:'#9d463c',I:'#9853c6'
};
export function elementColor(symbol?:string){
  return palette[symbol?.trim().toUpperCase()??'']??'#9a76bb';
}
export function residueAtoms(pdb:ParsedPdbStructure|null,chain?:string,key?:string){
  if(!pdb||!chain||!key)return [];
  return pdb.atoms.filter(a=>a.chain===chain&&a.resiKey===key)
    .map(a=>({...a,backbone:['N','CA','C','O','OXT'].includes(a.name)}));
}
