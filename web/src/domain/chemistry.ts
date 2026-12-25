import type {SequenceToPdbMapping} from './structuralAlignment';

export interface Feature {
  kind:'Linker–payload'|'SS'|'Glycan'|'Modification'|'Ligand';
  label:string;
  detail:string;
  positions:number[];
  keys:string[];
  bonds:[string,string][];
}
const sugars=new Set('NAG NDG BMA MAN FUC FUL GAL GLC BGC SIA SLB A2G NGA GLA XYS XYP FRU NGC'.split(' '));

// Only connect deposited endpoints. Author numbering includes insertion codes.
export function chemistry(pdb:string,chain:string,map:SequenceToPdbMapping|null){
  const residues=new Map<string,string>(), names=new Map<string,string>();
  const serials=new Map<number,[string,string]>(), sulphurs=new Set<string>();
  const longCodes=new Map<string,string>();
  const extras=new Set<string>(), modified=new Set<string>();
  const edges:[string,string,boolean,string?,string?][]=[];
  const ref=(s:string,i:number)=>s[i]+':'+s.slice(i+1,i+6).trim();
  for(const l of pdb.split(/\r?\n/)){
    const rec=l.slice(0,6);
    if(rec==='ATOM  '||rec==='HETATM'){
      if(l.slice(54,60).trim()&&Number(l.slice(54,60))<=0)continue;
      const key=ref(l,21),code=longCodes.get(key)??l.slice(17,20).trim();
      if(['HOH','DOD','WAT'].includes(code))continue;
      residues.set(key,code);
      serials.set(Number(l.slice(6,11)),[key,l.slice(12,16).trim()]);
      if(l.slice(12,16).trim()==='SG')sulphurs.add(key);
      if(rec==='HETATM')extras.add(key);
    }else if(l.startsWith('REMARK 951 ')){
      const [,,key,code]=l.split(' ');
      longCodes.set(key,code);
    }else if(l.startsWith('REMARK 952 ')){
      const [,,code,...name]=l.split(' ');
      names.set(code,name.join(' '));
    }else if(rec==='HETNAM'){
      const code=l.slice(11,14).trim();
      names.set(code,((names.get(code)??'')+' '+l.slice(15).trim()).trim());
    }else if(rec==='MODRES')modified.add(l[16]+':'+l.slice(18,23).trim());
    else if(rec==='LINK  '||rec==='SSBOND'){
      if([l.slice(59,65),l.slice(66,72)].some(v=>v.trim()&&v.trim()!=='1555'))continue;
      edges.push(rec==='LINK  '?[ref(l,21),ref(l,51),false,l.slice(12,16).trim(),l.slice(42,46).trim()]:
        [l[15]+':'+l.slice(17,22).trim(),l[29]+':'+l.slice(31,36).trim(),true]);
    }else if(/^REMARK 950 (SS|LINK) /.test(l)){
      const [,,kind,a,b,x,y]=l.split(' ');
      if(a&&b)edges.push([a,b,kind==='SS',x,y]);
    }else if(rec==='CONECT'){
      const a=serials.get(Number(l.slice(6,11)));
      for(let i=11;a&&i<31;i+=5){
        const b=serials.get(Number(l.slice(i,i+5)));
        if(b&&a[0]!==b[0])edges.push([a[0],b[0],a[1]==='SG'&&b[1]==='SG',a[1],b[1]]);
      }
    }
  }
  const features:Feature[]=[];
  const bondsByKey=new Map<string,Map<string,[string,string]>>();
  const links=new Map<string,Set<string>>();
  const seen=new Set<string>();
  const add=(kind:Feature['kind'],keys:string[],sites:string[],label:string,detail:string)=>{
    const positions=sites.flatMap(k=>k.startsWith(chain+':')?map?.resiKeyToSeqPos.get(k.slice(2))??[]:[]);
    const bonds:[string,string][]=[];
    const ids=new Set(keys);
    for(const key of keys)for(const [other,pair] of bondsByKey.get(key)??[]){
      if(ids.has(other))bonds.push(pair);
    }
    features.push({kind,keys,positions,label,detail,bonds});
  };
  for(const [a,b,ss,x,y] of edges){
    if(!residues.has(a)||!residues.has(b)||a===b)continue;
    if(!ss&&x&&y){
      if(!bondsByKey.has(a))bondsByKey.set(a,new Map());
      bondsByKey.get(a)!.set(b,[a+':'+x,b+':'+y]);
    }
    if(ss){
      if(!sulphurs.has(a)||!sulphurs.has(b)||![a,b].some(k=>k.startsWith(chain+':')))continue;
      const id=[a,b].sort().join('/');
      if(!seen.has(id))add('SS',[a,b],[a,b],a+'–'+b,'Disulfide · '+a+' – '+b);
      seen.add(id);
    }else for(const [u,v] of [[a,b],[b,a]]){
      if(!links.has(u))links.set(u,new Set());
      links.get(u)!.add(v);
    }
  }
  for(const k of modified)if(residues.has(k)&&!extras.has(k)&&!links.has(k))
    add('Modification',[k],[k],k+' · '+residues.get(k),'MODRES · '+k);
  const done=new Set<string>();
  for(const start of extras){
    if(done.has(start))continue;
    const group=new Set([start]),anchors=new Set<string>();
    for(const key of group){
      done.add(key);
      if(modified.has(key)||residues.get(key)==='MSE')anchors.add(key);
      for(const next of links.get(key)??[]){
        if(extras.has(next))group.add(next);else anchors.add(next);
      }
    }
    const parts=[...group],sites=[...anchors];
    const codes=parts.map(k=>residues.get(k)!);
    // RCSB 9YZZ reports A1CZS as a linker–payload. Never infer this from proximity.
    const kind=codes.includes('A1CZS')?'Linker–payload':codes.every(c=>sugars.has(c))?'Glycan':sites.length?'Modification':'Ligand';
    const label=(sites.join(', ')||start)+' · '+codes[0]+(parts.length>1?' +'+(parts.length-1):'');
    const detail=(kind==='Linker–payload'?'Deposited atoms only · ':'')+parts.map((k,i)=>codes[i]+' '+k).join(' · ')+' — '+
      [...new Set(codes.map(c=>names.get(c)).filter(Boolean))].join(' / ')+
      (sites.length?' · '+sites.join(', '):' · No mapped attachment');
    add(kind,[...new Set([...parts,...sites])],sites,label,detail);
  }
  return features;
}
