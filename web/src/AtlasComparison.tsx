import {useEffect, useRef, useMemo, useState, type ReactNode} from 'react';
import {entries,observedPair} from './domain/atlas';
import {getStructure,pdbCode} from './domain/pdbArchive';
import {atlasRole} from './domain/atlasCatalog';
import {parsePdbText} from './domain/structuralAlignment';
import {alignSequences, mappedPosition} from './domain/alignment';
import type {ProjectDataset, SequenceComponent} from './domain/webviewTypes';

export function AtlasComparison({route,render}:{route:URLSearchParams;render:(pair:ProjectDataset)=>ReactNode}) {
  const [pair,setPair]=useState<ProjectDataset>();
  const [failed,setFailed]=useState('');
  const code=pdbCode(route.get('pdb')??'');
  useEffect(()=>{
    const stop=new AbortController();
    async function load(){
      const left=await getStructure(code,stop.signal);
      const chain=route.get('chain')??left.project.structures[0].chain;
      const residues=left.parsed.residuesByChain[chain];
      if(!Array.isArray(residues))throw Error('Unknown author chain.');
      const residue=route.get('residue')??residues[0].resiKey;
      if(route.has('vs')){
        const right=await getStructure(route.get('vs')!,stop.signal);
        return observedPair(left,right,chain,route.get('other')??'',residue);
      }
      const pos=residues.findIndex(r=>r.resiKey===residue);
      if(pos<0)throw Error('This residue has no observed coordinates.');
      return {...left.project,defaultComponentId:left.project.id+'-'+chain,defaultPosition:pos+1,
        title:left.entry.topic<0?code:code+' · '+left.entry.title};
    }
    load().then(data=>{if(!stop.signal.aborted)setPair(data)}).catch(e=>{
      if(!stop.signal.aborted)setFailed(e instanceof Error?e.message:'Failed to open structure.');
    });
    return ()=>stop.abort();
  },[route,code]);
  if(failed)return <main className="pdb-error" role="alert"><h2>{code||'PDB'} · Cannot open structure</h2><p>{failed}</p>
    <a href="?">Back to examples</a> · <button onClick={()=>location.reload()}>Retry</button>
    {code&& <a href={'https://www.rcsb.org/structure/'+code} target="_blank" rel="noreferrer"> RCSB PDB ↗</a>}</main>;
  return pair ? render(pair) : <main className="pdb-error" role="status">Opening {code}… <a href="?">Cancel</a></main>;
}

export function PdbPanel({project,active,position,select}:{project:ProjectDataset;active:SequenceComponent;position:number;select:(p:number)=>void}){
  const source=project.structures.find(s=>s.componentId===active.id)!;
  const id=source.label;
  const current=entries.find(e=>e.id===id);
  const options=entries.filter(e=>e.id!==id).sort((a,b)=>Number(b.topic===current?.topic)-Number(a.topic===current?.topic))
    .flatMap(e=>Object.entries(e.chains).filter(([c])=>!atlasRole(active)||atlasRole({...active,id:'atlas-'+e.id+'-'+c,candidateId:'atlas-'+e.id})===atlasRole(active))
      .map(([c,label])=>({key:e.id+':'+c,title:e.id+' · '+label+' '+c})));
  const [choice,setChoice]=useState('');
  const [code,setCode]=useState('');
  const [loaded,setLoaded]=useState<Awaited<ReturnType<typeof getStructure>>>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [chain,setChain]=useState('');
  const list=useMemo(()=>parsePdbText(source.embeddedPdb!).residuesByChain[source.chain],[source]);
  const selected=list[position-1];
  const track=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const strip=track.current;
    const button=strip?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if(strip&&button)strip.scrollLeft+=button.getBoundingClientRect().left-strip.getBoundingClientRect().left+(button.offsetWidth-strip.clientWidth)/2;
  },[selected]);
  const link=(vs:string,other:string)=>'?'+new URLSearchParams({pdb:id,chain:source.chain,residue:selected.resiKey,vs,other});
  const [vs,other]=(options.find(o=>o.key===choice)??(current?options[0]:undefined))?.key.split(':')??[];
  async function check(){
    const input=pdbCode(code);
    if(!input||input===id){setError('Enter a different PDB ID.');return}
    setBusy(true);setError('');
    try{
      const data=await getStructure(input,new AbortController().signal);
      setLoaded(data);setChain('');
    } catch(e){setError((e as Error).message)} finally{setBusy(false)}
  }
  return <section className="pdb-panel">
    <h3><a href={'https://www.rcsb.org/structure/'+id} target="_blank" rel="noreferrer">{id} ↗</a> · {source.chain}:{selected.resiKey} {selected.resn}</h3>
    <p>{project.note}</p>
    <input type="range" aria-label="Observed residue" min={1} max={list.length} value={position} onChange={e=>select(Number(e.target.value))}/>
    <div className="pdb-track" ref={track}>{list.slice(Math.max(0,position-8),position+7).map(r=><button key={r.resiKey} aria-pressed={selected===r} onClick={()=>select(list.indexOf(r)+1)}>{r.aa1}<small>{r.resiKey}</small></button>)}</div>
    {options.length>0 && <div><label>Compare with <select value={vs?vs+':'+other:''} onChange={e=>setChoice(e.target.value)}>{!current&&<option value="">Choose a chain</option>}{options.map(o=><option key={o.key} value={o.key}>{o.title}</option>)}</select></label>
      {vs&&<a href={link(vs,other)}>Align &amp; overlay →</a>}</div>}
    <form onSubmit={e=>{e.preventDefault();void check()}}>
      <input aria-label="Second PDB ID" placeholder="Another PDB ID" value={code} disabled={busy} onChange={e=>{setCode(e.target.value);setLoaded(undefined);setError('')}}/>
      <button disabled={busy}>{busy?'Loading…':'Find chains'}</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {loaded&&<div><select aria-label="Second chain" value={chain} onChange={e=>setChain(e.target.value)}><option value="">Choose a chain</option>
      {loaded.project.structures.map((s,i)=>{
        const c=loaded.project.components[i];
        return <option key={s.id} value={s.chain} disabled={!!atlasRole(active)&&!!atlasRole(c)&&atlasRole(active)!==atlasRole(c)}>{s.label} · {c.label} · {c.sequence.length} aa</option>;
      })}</select>
      {chain&&<a href={link(loaded.entry.id,chain)}>Align &amp; overlay →</a>}</div>}
    <small>Observed residues only · Archive requests send the ID to RCSB / PDBe. Pick biologically comparable chains.</small>
  </section>;
}

export function DifferenceMap({active,other,position,select}:{
  active:SequenceComponent;other?:SequenceComponent;position:number;select:(n:number)=>void
}){
  const alignment=useMemo(()=>alignSequences(active,other?[other]:[],'imgt',true),[active,other]);
  const track=alignment.tracks[1];
  return <section className="diff-map">
    <h3>Sequence differences</h3>
    {!track || !other ? <p>{alignment.error || 'Choose a matching chain in Sequences.'}</p> : <>
      <p>{active.label} vs {other.label} · Observed sequence positions</p>
      {!track.unique && <p role="status">Multiple optimal alignments. Differences below describe one alignment only.</p>}
      <div>{[...alignment.diffColumns].map(i=>{
        const a=alignment.tracks[0].positions[i], b=track.positions[i];
        const label=(a ? active.sequence[a-1]+a : '–')+' / '+(b ? other.sequence[b-1]+b : '–');
        return <button key={i} disabled={!a} aria-pressed={a===position}
          title={a && mappedPosition(alignment,1,a) ? 'Inspect in 3D' : 'No unique residue pair'}
          onClick={()=>a&&select(a)}>{label}</button>
      })}</div>
      {!alignment.diffColumns.size && <p>No differences in the aligned sequences.</p>}
      <small>– alignment gap · No quantitative measurements in these PDB examples.</small>
    </>}
  </section>;
}
