import {count} from './usage';
import {compatibleChain,sceneColors} from './domain/atlasScene';
import {areComponentsComparable} from './domain/sequenceTools';
import {useMarket} from './Market';
import {openCoordinates} from './domain/localCoordinates';
import {useEffect, useRef, useMemo, useState, type ReactNode} from 'react';
import {entries,observedPair,atlasProject} from './domain/atlas';
import {getStructure,pdbCode} from './domain/pdbArchive';
import {atlasRole} from './domain/atlasCatalog';
import {parsePdbText} from './domain/structuralAlignment';
import {alignSequences, mappedPosition} from './domain/alignment';
import type {ProjectDataset, SequenceComponent} from './domain/webviewTypes';

export function AtlasComparison({route,render}:{route:URLSearchParams;render:(pair:ProjectDataset)=>ReactNode}) {
  const [pair,setPair]=useState<ProjectDataset>();
  const [available,setAvailable]=useState<string[]>([]);
  const [failed,setFailed]=useState('');
  const code=pdbCode(route.get('pdb')??'');
  useEffect(()=>{
    const stop=new AbortController();
    async function load(){
      const left=await getStructure(code,stop.signal);
      if(!stop.signal.aborted)setAvailable(left.parsed.chains);
      const chain=route.get('chain')??left.project.structures[0].chain;
      const residues=left.parsed.residuesByChain[chain];
      if(!Array.isArray(residues))throw Error('Unknown author chain.');
      const residue=route.get('residue')??residues[0].resiKey;
      if(route.has('vs')){
        const right=await getStructure(route.get('vs')!,stop.signal);
        const pair=observedPair(left,right,chain,route.get('other')??'',residue);
        const layers=route.getAll('also');
        if(layers.length>sceneColors.length-2)throw Error('At most six structures can be visible.');
        for(const token of layers){
          const entry=entries.find(e=>token.startsWith(e.id+':'));
          if(!entry||pair.candidates.some(c=>c.id==='atlas-'+entry.id))throw Error('Choose distinct bundled structures.');
          const item=(await getStructure(entry.id,stop.signal)).project;
          const extra=item.components.find(c=>c.id===item.id+'-'+token.slice(5));
          const ref=pair.components.find(c=>c.id===pair.defaultComponentId)!;
          if(!extra||!compatibleChain(ref,extra))throw Error('Check the additional chain.');
          pair.components.push(...item.components);pair.structures.push(...item.structures);
          pair.candidates.push(...item.candidates);
          pair.sceneLayers=[...(pair.sceneLayers??[]),extra.id];
          pair.title=pair.structures[0].label+' + '+(pair.candidates.length-1);
        }
        return pair;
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
    {available.length>0&&<p>Open chain {available.map(c=><a key={c} href={'?pdb='+encodeURIComponent(code)+'&chain='+encodeURIComponent(c)}> {c} </a>)}</p>}
    <a href="?">Back to examples</a> · <button onClick={()=>location.reload()}>Retry</button>
    {code&& <a href={'https://www.rcsb.org/structure/'+code} target="_blank" rel="noreferrer"> RCSB PDB ↗</a>}</main>;
  return pair ? render(pair) : <main className="pdb-error" role="status">Opening {code}… <a href="?">Cancel</a></main>;
}

export function PdbPanel({project,active,position,open,visible,scheme,editable=false}:{editable?:boolean;scheme:string;visible:string[];project:ProjectDataset;active:SequenceComponent;position:number;open:(p:ProjectDataset)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const source=project.structures.find(s=>s.componentId===active.id)!;
  const current=entries.find(e=>'atlas-'+e.id===active.candidateId);
  const single=useMemo(()=>{
    if(editable||project.candidates.length===1)return project;
    const chains=Object.fromEntries(parsePdbText(source.embeddedPdb!).chains.map(c=>[c,'Protein']));
    const entry=current??{id:active.candidateId.slice(6),topic:-1,title:source.label,chains,note:source.sourceNote??'',resolution:source.resolution?.split(' ')[0]??''};
    const item=atlasProject(entry,source.embeddedPdb!).project;
    item.subtitle=source.label;
    item.structures.forEach(s=>{s.origin=source.origin;s.label=source.label;s.pdbUrl=source.pdbUrl});
    return item;
  },[project,source,active.candidateId,current,editable]);
  const role=atlasRole({...active,id:active.id.replace(/^atlas-manual-/,'')});
  const {data}=useMarket();
  const [query,setQuery]=useState('');
  const [loaded,setLoaded]=useState<Awaited<ReturnType<typeof getStructure>>>();
  const [error,setError]=useState('');
  const request=useRef<AbortController|undefined>(undefined);
  const [busy,setBusy]=useState(false);
  const [chain,setChain]=useState('');
  const parsed=useMemo(()=>parsePdbText(source.embeddedPdb!),[source]);
  const key=parsed.residuesByChain[source.chain]?.[position-1]?.resiKey;
  const q=query.normalize('NFKC').trim().toLowerCase();
  const results=new Map<string,string>();
  if(q&&data)for(const p of [...data.products,...data.europe,...data.japan]){
    for(const n of p.names){
      const meta=data.links[n];
      if(!meta?.pdbs.length||![p.brand,p.proper,n,meta.target,...meta.pdbs].join(' ').normalize('NFKC').toLowerCase().includes(q))continue;
      for(const id of meta.pdbs)if(!results.has(id))results.set(id,n+' · '+meta.target);
    }
  }
  const options=entries.filter(e=>'atlas-'+e.id!==single.id).sort((a,b)=>Number(b.topic===current?.topic)-Number(a.topic===current?.topic));
  for(const e of options)if(!q||[e.id,e.title].join(' ').toLowerCase().includes(q))results.set(e.id,e.title);
  const id=pdbCode(query);
  if(id){const label=results.get(id)??'Public archive';results.clear();results.set(id,label)}
  const available=[...results].filter(([code])=>!project.candidates.some(c=>c.id==='atlas-'+code));
  const reset=()=>{request.current?.abort();setLoaded(undefined);setChain('');setError('');setBusy(false)};
  async function load(input:string|File){
    reset();
    const c=new AbortController();request.current=c;
    setBusy(true);
    try{
      const next=typeof input==='string'?await getStructure(input,c.signal):await openCoordinates(input).then(r=>{count('file_read');return r},e=>{count('file_error');throw e});
      if(c.signal.aborted)return;
      if(project.candidates.some(c=>c.id===next.project.id))throw Error('Already open. Pick a different structure.');
      setLoaded(next);
      const compatible=next.project.components.filter(comp=>role&&atlasRole(comp)===role);
      if(compatible.length===1)setChain(next.project.structures.find(s=>s.componentId===compatible[0].id)!.chain);
      else if(next.project.components.length===1&&!atlasRole(next.project.components[0]))setChain(next.project.structures[0].chain);
    }catch(e){if(!c.signal.aborted)setError((e as Error).message)}
    finally{if(!c.signal.aborted)setBusy(false)}
  }
  useEffect(()=>{
    function drop(e:DragEvent){
      if(!e.dataTransfer?.files.length || (editable&&!dialog.current?.open))return;
      e.preventDefault();e.stopPropagation();
      if(!dialog.current?.open)dialog.current?.showModal();
      if(e.dataTransfer.files.length!==1){reset();setError('Drop one PDB at a time.');return}
      void load(e.dataTransfer.files[0]);
    }
    window.addEventListener('drop',drop,true);
    return ()=>{window.removeEventListener('drop',drop,true);request.current?.abort()};
  },[active.id,editable]);
  function append(right:ProjectDataset,extra?:string){
    const title=project.structures[0].label+' + '+project.candidates.length;
    const selected=visible.slice(1);
    if(extra)selected.push(extra);
    const all=[...project.components,...right.components];
    const primary=selected[0]&&all.find(c=>c.id===selected[0]);
    const compare=primary&&areComponentsComparable(active,primary)?selected.shift():undefined;
    if(editable){
      const updated={...project,candidates:[...project.candidates,...right.candidates],
        components:all,structures:[...project.structures,...right.structures],
        defaultComponentId:active.id,defaultPosition:position,defaultCompareComponentId:compare,sceneLayers:selected};
      open(updated);
      reset();setQuery('');dialog.current?.close();
      return;
    }
    open({...project,id:project.id+'-with-'+right.id,title,subtitle:title,
      candidates:[...project.candidates,...right.candidates],components:all,structures:[...project.structures,...right.structures],
      defaultComponentId:active.id,defaultPosition:position,defaultCompareComponentId:compare,sceneLayers:selected});
  }
  function addAll(){
    if(!loaded)return;
    const right=loaded.project;
    const title=project.structures[0].label+' + '+(project.candidates.length);
    if(editable||project.candidates.length>1){
      append(right);
      return;
    }
    open({...single,id:single.id+'-with-'+right.id,title,subtitle:title,note:single.note+' '+right.note,
      candidates:[single,right].flatMap(p=>p.candidates.map(c=>({...c,label:p.subtitle+' · '+c.label}))),
      components:[...single.components,...right.components],structures:[...single.structures,...right.structures],
      defaultComponentId:single.id+'-'+source.chain,defaultPosition:position,defaultCompareComponentId:undefined});
  }
  function align(){
    if(!loaded||!chain)return;
    if(editable||project.candidates.length>1){
      if(visible.length>=sceneColors.length){setError('Hide a structure first (six visible).');return}
      append(loaded.project,loaded.project.id+'-'+chain);return
    }
    if(single.id.startsWith('atlas-local-')||loaded.entry.topic===-2){
      try{open(observedPair({project:single,parsed},loaded,source.chain,chain,key))}
      catch(e){setError((e as Error).message)}
    }else location.assign('?'+new URLSearchParams({pdb:source.label,chain:source.chain,residue:key,vs:loaded.entry.id,other:chain,scheme}));
  }
  return <><button className="add-structure" onClick={()=>dialog.current?.showModal()}>+ Compare</button>
    <dialog className="market-modal pdb-panel" ref={dialog} onDragOver={e=>e.preventDefault()}>
      <button onClick={()=>dialog.current?.close()}>Close</button>
      <h2>{source.label} · {active.label}</h2>
      {!loaded&&<form onSubmit={e=>{e.preventDefault();if(id)void load(id);else if(results.size===1)void load([...results.keys()][0])}}>
        <input type="search" value={query} placeholder="PDB, drug or target" aria-label="Find a structure" onChange={e=>{reset();setQuery(e.target.value)}}/>
        <label className="drop-pdb">Open .pdb / .cif<input type="file" accept=".pdb,.ent,.cif,.mmcif" onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value=''}}/></label>
      </form>}
      {error&&<p role="alert">{error}</p>}
      {busy?<p role="status">Opening…</p>:loaded?<section>
        <button onClick={reset}>← Results</button>
        <strong> {loaded.project.subtitle}</strong>

        <div className="fit-chains">{loaded.project.structures.map((s,i)=>{
          const c=loaded.project.components[i],other=atlasRole(c);
          const list=loaded.parsed.residuesByChain[s.chain];
          const description=loaded.entry.chains[s.chain];
          const short=/^heavy chain of /i.test(description)?'Heavy':/^light chain of /i.test(description)?'Light':description;
          return <button key={s.id} title={description+' · '+list[0].resiKey+'–'+list.at(-1)?.resiKey} disabled={!!role&&!!other&&role!==other} aria-pressed={chain===s.chain} onClick={()=>setChain(s.chain)}>
            <strong>{s.chain} · {short}</strong> {c.sequence.length} aa</button>;
        })}</div>
        <button disabled={!chain} onClick={align}>Overlay {chain&&source.chain+' ↔ '+chain}</button>
        <button onClick={addAll} title="Keep both structures without fitting">Add all chains</button>
      </section>:<div className="structure-results">
        {available.map(([code,label])=>
          <button key={code} onClick={()=>void load(code)}><strong>{code}</strong> {label}</button>)}
        {!available.length&&<small>{results.size?'Already open. Choose another structure.':'No linked structure.'}</small>}
      </div>}
      <details><summary>Details</summary>{single.note}<p>Local files stay on this device. Public IDs go to RCSB / PDBe.</p>
      {loaded&&<p>Overlay fits one chain pair. Add all chains keeps the original coordinates.</p>}
      {loaded?.project.structures.map(s=><p key={s.id}>{s.chain} · {loaded.entry.chains[s.chain]}</p>)}</details>
    </dialog></>;
}

export function DifferenceMap({active,other,position,select,close}:{close:()=>void;
  active:SequenceComponent;other?:SequenceComponent;position:number;select:(n:number)=>void
}){
  const alignment=useMemo(()=>alignSequences(active,other?[other]:[],'imgt',active.id.startsWith('atlas-')),[active,other]);
  const track=alignment.tracks[1];
  const rows=[...alignment.diffColumns];
  const [page,setPage]=useState(0);
  const size=12;
  const pages=Math.ceil(rows.length/size);
  const first=page*size;
  return <section className="diff-map">
    <button className="diff-close" aria-label="Close differences" onClick={close}>×</button>
    <h3>Differences · {rows.length}</h3>
    {!track || !other ? <p>{alignment.error || 'Choose a matching chain in Sequences.'}</p> : <>
      <p>{active.label} ↔ {other.label} · Sequence positions</p>
      {!track.unique && <p role="status">One of multiple alignments.</p>}
      <div className="diff-cells">{rows.slice(first,first+size).map(i=>{
        const a=alignment.tracks[0].positions[i], b=track.positions[i];
        const label=(a ? active.sequence[a-1]+a : '–')+' / '+(b ? other.sequence[b-1]+b : '–');
        return <button key={i} disabled={!a} aria-pressed={a===position}
          title={a && mappedPosition(alignment,1,a) ? 'Inspect in 3D' : 'No unique residue pair'}
          onClick={()=>a&&select(a)}>{label}</button>
      })}</div>
      {!alignment.diffColumns.size && <p>No differences in the aligned sequences.</p>}
      {pages>1&&<footer><button disabled={!page} aria-label="Previous differences" onClick={()=>setPage(page-1)}>←</button>
        <span>{first+1}–{Math.min(first+size,rows.length)} / {rows.length}</span>
        <button disabled={page===pages-1} aria-label="Next differences" onClick={()=>setPage(page+1)}>→</button></footer>}
    </>}
  </section>;
}
