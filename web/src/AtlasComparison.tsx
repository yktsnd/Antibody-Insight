import {useEffect, useMemo, useState, type ReactNode} from 'react';
import {atlasProject, entries, observedPair} from './domain/atlas';
import {alignSequences, mappedPosition} from './domain/alignment';
import type {ProjectDataset, SequenceComponent} from './domain/webviewTypes';

export function AtlasComparison({route,render}:{route:URLSearchParams;render:(pair:ProjectDataset)=>ReactNode}) {
  const [pair,setPair]=useState<ProjectDataset>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const stop=new AbortController();
    async function load(key:string) {
      const entry=entries.find(e=>e.id===route.get(key));
      if(!entry) throw Error();
      const r=await fetch(import.meta.env.BASE_URL+'structures/atlas/'+entry.id+'.pdb',{signal:stop.signal});
      if(!r.ok) throw Error();
      return atlasProject(entry,await r.text());
    }
    Promise.all([load('pdb'),load('vs')]).then(([left,right])=>{
      if(!stop.signal.aborted)setPair(observedPair(left,right,route.get('chain')??'',route.get('other')??'',route.get('residue')??''));
    }).catch(()=>{if(!stop.signal.aborted)setFailed(true)});
    return ()=>stop.abort();
  },[route]);
  if(failed)return <main role="alert">Cannot open this chain pair or residue. <a href="?">Choose structures</a></main>;
  return pair ? render(pair) : <main role="status">Aligning observed chains…</main>;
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
