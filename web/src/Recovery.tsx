import {useMemo,useState,useRef} from 'react';
import {previews,protectedPart,reconcile,repairedCopy} from './domain/recovery';
import type {ProjectDataset} from './domain/webviewTypes';

export function Recovery({project:p,onCopy,ready}:{project:ProjectDataset;onCopy:(q:ProjectDataset)=>void;ready:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState(''),[ids,setIds]=useState(new Set<string>()),[error,setError]=useState('');
  const {matches,error:issue,ignored}=useMemo(()=>reconcile(p,text),[p,text]);
  const parts=previews(p);
  if(!parts.length&&!matches.length)return null;
  const name=(id:string)=>p.candidates.find(c=>c.id===id)?.label+' ['+id+']';
  function toggle(id:string){
    const next=new Set(ids);
    if(next.has(id))next.delete(id);else next.add(id);
    setIds(next);
  }
  return <>
    <button type="button" onClick={()=>dialog.current?.showModal()}>Review legacy data ({parts.length+matches.length})</button>
    <dialog ref={dialog} className="recovery" aria-label="Review legacy data">
      <button style={{float:'right'}} onClick={()=>dialog.current?.close()}>Close</button>
      <h2>Review legacy data</h2>
      <p>Check against the originals. Only checked changes go into a new local copy. The original stays intact.</p>
      {!!parts.length&&<h3>Exclude temporary Library comparisons</h3>}
      {parts.map(c=><label key={c.id}><input type="checkbox" disabled={protectedPart(p,c.id)} checked={ids.has(c.id)} onChange={()=>toggle(c.id)}/>
        {name(c.candidateId)} · {c.label} · {c.sequence.length} {c.kind} {protectedPart(p,c.id)&&' · linked or only component'}</label>)}
      {!!matches.length&&<>
        <h3>Earlier CSV imports</h3>
        <p>Paste the original CSV or TSV. Verify candidate, metric and value against the earlier column choices. An older import alone does not imply an error.</p>
        <textarea style={{width:'100%'}} rows={4} aria-label="Original CSV" value={text} onChange={e=>{setText(e.target.value);setIds(new Set());setError('')}}/>
        {text&&issue&&<p role="alert">{issue}</p>}
        {!!ignored?.length&&<p>Columns outside the corrected mapping · {ignored.join(', ')}</p>}
        {matches.map(({row,proposed,reason})=><label key={row.id}>
          <input type="checkbox" disabled={!proposed} checked={ids.has(row.id)} onChange={()=>toggle(row.id)}/>
          {name(row.candidateId)} · {row.metric} · {row.value} {row.unit} · {row.kind} · {row.conditions} {row.source}
          {proposed&&<strong> → {name(proposed.candidateId)} · {proposed.metric} · {proposed.value} {proposed.unit} {proposed.eventTime} {proposed.sd!=null&&' SD '+proposed.sd} {proposed.sem!=null&&' SEM '+proposed.sem}</strong>}
          <small> {reason} · {row.id}</small></label>)}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button disabled={!ids.size||!ready} onClick={()=>{try{
        const copy=repairedCopy(p,text,ids);dialog.current?.close();onCopy(copy);
      }catch(e){setError((e as Error).message)}}}>Create reviewed copy ({ids.size})</button>
    </dialog>
  </>;
}
