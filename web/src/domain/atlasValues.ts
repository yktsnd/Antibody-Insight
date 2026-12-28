import {calculateProteinProperties,getCompleteVariableDomainSequence,numberAntibodySequence} from './sequenceTools';
import {parsePdbText} from './structuralAlignment';
import {makeAntibodyDerivedMetrics} from './webviewData';
import {atlasRole} from './atlasCatalog';
import type {ProjectDataset,SequenceComponent} from './webviewTypes';

export function coordinateDomains(project:ProjectDataset,candidate:string,allowMissingFirst=false){
  const bindings=project.structures.filter(s=>s.candidateId===candidate);
  const pdb=bindings[0]?.embeddedPdb;
  if(!pdb)return [];
  const chains=parsePdbText(pdb).residuesByChain;
  return bindings.flatMap(s=>{
    const c=project.components.find(v=>v.id===s.componentId);
    if(!c||atlasRole(c)?.startsWith('target:'))return [];
    const ca=chains[s.chain];
    if(!ca||ca.map(r=>r.aa1).join('')!==c.sequence||s.embeddedPdb!==pdb)return [];
    const prefix='REMARK 953 '+s.chain+' ';
    const record=pdb.split(/\r?\n/).find(line=>line.startsWith(prefix))?.slice(prefix.length);
    let seq=c.sequence;
    let observed:number[]|undefined;
    if(record){
      const [declared,pairs]=record.split(' ');
      if(!/^[A-Z]{1,4096}$/.test(declared)||!pairs)return [];
      const map=new Map(pairs.split(',').map(pair=>{const [key,n]=pair.split('=');return [key,Number(n)]}));
      if(map.size!==ca.length||pairs.split(',').length!==map.size)return [];
      observed=ca.map(r=>map.get(r.resiKey)??0);
      if(observed.some((n,i,a)=>!Number.isInteger(n)||n<1||declared[n-1]!==c.sequence[i]||(i>0&&n<=a[i-1])))return [];
      seq=declared;
    }
    const rows=numberAntibodySequence(seq,undefined,'imgt').filter(r=>r.chain);
    if(!rows.length||rows.some(r=>r.domainIndex!==0||r.chain!==rows[0].chain))return [];
    const role=rows[0].chain==='H'?'H':'L';
    let domain=getCompleteVariableDomainSequence(seq,role);
    // Only coordinate scores can carry explicit missing-atom metadata.
    if(!domain&&allowMissingFirst&&rows[0].schemePos==='2'&&rows[0].seqPos===1&&
        rows.at(-1)?.schemePos===(role==='H'?'128':'127')&&
        ['23','104'].every(pos=>rows.find(r=>r.schemePos===pos)?.aa==='C')&&
        ['F','W'].includes(rows.find(r=>r.schemePos==='118')?.aa??'')){
      domain=rows.map(r=>r.aa).join('');
    }
    if(!domain||domain!==rows.map(r=>r.aa).join(''))return [];
    if(observed&&!observed.some(n=>n>=rows[0].seqPos&&n<=rows[rows.length-1].seqPos))return [];
    if(!observed)for(let i=1;i<rows.length;i++){
      const a=ca[rows[i-1].seqPos-1].ca,b=ca[rows[i].seqPos-1].ca;
      if(rows[i].seqPos!==rows[i-1].seqPos+1||Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>4.5)return [];
    }
    return [{id:c.id,role,chain:s.chain,seq,domain,observed}];
  });
}

export function coordinateValues(domains:ReturnType<typeof coordinateDomains>,active:SequenceComponent,chosen:string){
  const primary=domains.find(d=>d.id===active.id);
  const options=domains.filter(d=>primary&&d.role!==primary.role);
  const partner=options.find(d=>d.id===chosen)??(options.length===1?options[0]:undefined);
  const heavy=primary?.role==='H'?primary:partner;
  const light=primary?.role==='L'?primary:partner;
  const metrics=primary?makeAntibodyDerivedMetrics(active.candidateId,heavy?.seq??'',light?.seq??'',true):[];
  return {primary,partner,options,metrics,observed:calculateProteinProperties(active.sequence)};
}
