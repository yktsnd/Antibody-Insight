import {numberAntibodySequence} from './sequenceTools';
import {parsePdbText} from './structuralAlignment';
import {modelScores} from './modelScores';
import type {coordinateDomains} from './atlasValues';

type Domain=ReturnType<typeof coordinateDomains>[number];
const names=['Total CDR Length','CDR-vicinity PSH','CDR-vicinity PPC','CDR-vicinity PNC','SFvCSP'];

export function observedTap(text:string,a:Domain,b:Domain){
  const [h,l]=a.role==='H'?[a,b]:[b,a];
  if(h.role!=='H'||l.role!=='L'||h.chain===l.chain)throw Error('Select distinct VH and VL chains.');
  const chains=parsePdbText(text).residuesByChain;
  const atoms=new Map<string,string[]>();
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith('ENDMDL'))break;
    if(!line.startsWith('ATOM  ')||![h.chain,l.chain].includes(line[21]))continue;
    const key=line[21]+':'+line.slice(22,27).trim();
    if(!atoms.has(key))atoms.set(key,[]);
    atoms.get(key)!.push(line);
  }
  const lines:string[]=[],mapping:string[]=[],missing:string[]=[];
  function append(d:Domain){
    const ca=chains[d.chain]??[];
    const seq=ca.map(r=>r.aa1).join('');
    const rows=numberAntibodySequence(d.seq,undefined,'imgt').filter(r=>r.chain);
    if(!rows.length||rows.some(r=>r.domainIndex!==0||(r.chain==='H'?'H':'L')!==d.role))
      throw Error('Check variable domain assignment.');
    const offset=rows[0]?.schemePos==='1'&&rows[1]?.schemePos==='2'&&seq.startsWith(d.domain.slice(1))&&!seq.includes(d.domain)?1:0;
    if(offset||rows[0]?.schemePos==='2')missing.push(d.role+':1 residue');
    const fragment=d.domain.slice(offset);
    const start=seq.indexOf(fragment);
    if(start<0||seq.lastIndexOf(fragment)!==start||rows.map(r=>r.aa).join('')!==d.domain)
      throw Error('Incomplete or mismatched V'+d.role+' coordinates on '+d.chain+'.');
    return {fragment,points:rows.slice(offset).map((row,i)=>{
      const r=ca[start+i],p=r.ca,prev=ca[start+i-1]?.ca;
      if((d.observed&&d.observed[start+i]!==row.seqPos)||(i&&Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)>4.5))
        throw Error('Coordinate gap at '+d.chain+':'+r.resiKey+'.');
      const key=d.chain+':'+r.resiKey;
      const id=/^(\d+)([A-Z]?)$/.exec(row.schemePos);
      if(!id)throw Error('Unsupported IMGT insertion.');
      mapping.push(key+'='+d.role+':'+row.schemePos);
      for(const line of atoms.get(key)??[]){
        const element=line.slice(76,78).trim()||line.slice(12,16).trim().replace(/^\d/,'')[0];
        if(element==='H'||element==='D'||![' ','A'].includes(line[16]))continue;
        const atom=line.slice(0,16)+' '+line.slice(17,21)+d.role+id[1].padStart(4)+(id[2]||' ')+line.slice(27,76);
        lines.push(atom.padEnd(76)+element.padStart(2));
      }
      return p;
    })};
  }
  const vh=append(h),vl=append(l);
  if(!vh.points.some(p=>vl.points.some(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<8)))throw Error('No VH–VL contact. Check the partner chain.');
  const pdb=lines.join('\n')+'\nEND\n';
  const scores=modelScores(pdb,vh.fragment,vl.fragment,missing);
  return {pdb,mapping,missing,pair:h.chain+'+'+l.chain,metrics:names.map((metric,i)=>({metric,unit:i?'score':'aa',value:scores[i]}))};
}
