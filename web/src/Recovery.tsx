import {useEffect,useMemo,useState,useRef} from 'react';
import {previews,protectedPart,reconcile,repairedCopy} from './domain/recovery';
import type {ProjectDataset} from './domain/webviewTypes';

export const recoveryLabels={csv:'Check against original CSV',sequences:'Exclude temporary sequences'};
export type RecoveryMode=keyof typeof recoveryLabels;

export function Recovery({project:p,onCopy,ready,mode,onClose}:{mode:RecoveryMode;onClose:()=>void;project:ProjectDataset;onCopy:(q:ProjectDataset)=>void;ready:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState(''),[ids,setIds]=useState(new Set<string>()),[error,setError]=useState('');
  const {matches,error:issue,ignored}=useMemo(()=>reconcile(p,text),[p,text]);
  const parts=previews(p);
  useEffect(()=>{dialog.current?.showModal()},[]);
  const title=recoveryLabels[mode];
  const name=(id:string)=>p.candidates.find(c=>c.id===id)?.label+' ['+id+']';
  function toggle(id:string){
    const next=new Set(ids);
    if(next.has(id))next.delete(id);else next.add(id);
    setIds(next);
  }
  const sequences=<>
      <p>Select temporary Library sequences to leave out of the copy.</p>
      {parts.map(c=><label key={c.id}><input type="checkbox" disabled={protectedPart(p,c.id)} checked={ids.has(c.id)} onChange={()=>toggle(c.id)}/>
        {name(c.candidateId)} · {c.label} · {c.sequence.length} {c.kind} {protectedPart(p,c.id)&&' · linked or only component'}</label>)}
  </>;
  const csv=<>
        <label htmlFor="original-csv">Paste the original CSV or TSV to compare candidates, metrics and values.</label>
        <textarea id="original-csv" style={{width:'100%'}} rows={4} aria-label="Original CSV" value={text} onChange={e=>{setText(e.target.value);setIds(new Set(parts.filter(c=>ids.has(c.id)).map(c=>c.id)));setError('')}}/>
        {text&&issue&&<p role="alert">{issue}</p>}
        {!!ignored?.length&&<p>Columns outside the corrected mapping · {ignored.join(', ')}</p>}
        {text.trim()&&!issue&&matches.map(({row,proposed,reason})=><label key={row.id}>
          <input type="checkbox" disabled={!proposed} checked={ids.has(row.id)} onChange={()=>toggle(row.id)}/>
          {name(row.candidateId)} · {row.metric} · {row.value} {row.unit} · {row.kind} · {row.conditions} {row.source}
          {proposed&&<strong> → {name(proposed.candidateId)} · {proposed.metric} · {proposed.value} {proposed.unit} {proposed.eventTime} {proposed.sd!=null&&' SD '+proposed.sd} {proposed.sem!=null&&' SEM '+proposed.sem}</strong>}
          <small> {reason}</small></label>)}
  </>;
  const other=mode==='csv'?'sequences':'csv';
  return <dialog ref={dialog} className="recovery" aria-label={title} onClose={onClose}>
      <button style={{float:'right'}} onClick={()=>dialog.current?.close()}>Close</button>
      <h2>{title}</h2>
      {mode==='csv'?csv:sequences}
      {!!parts.length&&!!matches.length&&<details>
        <summary>{recoveryLabels[other]}</summary>
        {mode==='csv'?sequences:csv}
      </details>}
      <p>Only the copy changes. Your original project stays intact.</p>
      {error&&<p role="alert">{error}</p>}
      <button disabled={!ids.size||!ready} onClick={()=>{try{
        const copy=repairedCopy(p,text,ids);dialog.current?.close();onCopy(copy);
      }catch(e){setError((e as Error).message)}}}>Save changes as a copy{ids.size>0?' ('+ids.size+')':''}</button>
    </dialog>;
}
