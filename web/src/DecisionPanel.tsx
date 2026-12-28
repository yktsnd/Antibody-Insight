import {isProjectDataset} from './domain/webviewData';
import React,{useEffect,useState} from 'react';
import type {ProjectDataset} from './domain/webviewTypes';
import type {WorkspaceSelection} from './domain/workspaceSelection';
import {additionalDecisions,decisionHistory,historyCsv,type HistoryRow,recordDecision,type Decision} from './domain/decisions';
import './decision.css';

export function saveLocalText(name:string, content:string, type='application/json'){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}

function History({project,restore}:{project:ProjectDataset;restore:(v:WorkspaceSelection)=>void}){
  const [filter,select]=useState('All');
  const [query,search]=useState('');
  const [data,setData]=useState<{project:ProjectDataset;rows:HistoryRow[]}>();
  useEffect(()=>{
    let live=true;
    void decisionHistory(project).then(rows=>{if(live)setData({project,rows})});
    return ()=>{live=false};
  },[project]);
  if(data?.project!==project)return <progress aria-label="Checking decisions"/>;
  const matches=data.rows.filter(({item})=>[item.subject,item.reason,item.date].some(
    text=>text.toLowerCase().includes(query.trim().toLowerCase())));
  const by=(key:string)=>matches.filter(r=>key==='All'||(key==='Recheck'?r.check:r.item.state===key));
  const shown=by(filter);
  return <>
    <div className="review-tools">
      <select aria-label="Filter decisions" value={filter} onChange={e=>select(e.target.value)}>
        {['All','Hold','Recheck','Reviewed','Exclude'].map(k=>
          <option key={k} value={k}>{k} · {by(k).length}</option>)}
      </select>
      <input type="search" aria-label="Search decisions" placeholder="Find…" value={query} onChange={e=>search(e.target.value)}/>
      <button disabled={!shown.length} aria-label="Export filtered decisions CSV"
        onClick={()=>saveLocalText('decisions-'+filter+'.csv','\uFEFF'+historyCsv(shown),'text/csv')}>CSV ↓</button>
    </div>
    {!shown.length&&<small>No matches</small>}
    {shown.map(({item,view,check},i)=><article key={item.date+i+filter}>
      <div className="review-line">
        <b>{item.state}</b><span title={item.subject}>{item.subject.split(' · ')[0]}</span>
        {view&&!check&&<button onClick={()=>restore(view)}>Reopen selection</button>}
      </div>
      {check&&<strong>Review changes · {check}</strong>}
      <details>
        <summary title={item.subject}>{item.reason}</summary>
        <small>{item.subject}</small><small>{item.date}</small>
      </details>
    </article>)}
  </>;
}

export function DecisionPanel({project,view,add,restore,backup,close}:{project:ProjectDataset;view:WorkspaceSelection;
  add:(item:Decision)=>void;restore:(v:WorkspaceSelection)=>void;backup:()=>Promise<void>;close:()=>void}){
  const [reason,write]=useState('');
  const [state,choose]=useState<Decision['state']>('Hold');
  const [busy,wait]=useState(false);
  const [error,report]=useState('');
  const refs=[view.componentId,view.compareId].filter(Boolean).map(id=>{
    const c=project.components.find(x=>x.id===id);
    return project.candidates.find(k=>k.id===c?.candidateId)?.label+' · '+c?.label;
  });
  const row=project.measurements[view.plot?.yRow??-1];
  return <dialog ref={React.useCallback((el:HTMLDialogElement|null)=>{if(el&&!el.open)el.showModal()},[])}
    className="decision-panel" aria-label="Review decisions" onCancel={close}>
    <header><h2>Review decisions</h2><button aria-label="Close review" onClick={close}>×</button></header>
    <p>{refs.join(' ↔ ')} · Position {view.position}</p>
    {row&&<small>{[row.metric,row.unit,row.conditions,row.source].filter(Boolean).join(' · ')}</small>}
    <form onSubmit={async e=>{
      e.preventDefault();
      if(!reason.trim()||busy)return;
      wait(true);report('');
      try{add(await recordDecision(project,view,state,reason));write('')}
      catch{report('Could not verify this selection. Check the structure files.')}
      finally{wait(false)}
    }}>
      <select aria-label="Decision" value={state} onChange={e=>choose(e.target.value as Decision['state'])}>
        <option>Hold</option><option>Reviewed</option><option>Exclude</option>
      </select>
      <textarea aria-label="Reason" placeholder="Reason or open question" required maxLength={2000} value={reason} onChange={e=>write(e.target.value)}/>
      <button disabled={!reason.trim()||busy}>Record decision</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <button onClick={async()=>{try{await backup()}catch{report('Could not save the snapshot. Check the selected files.')}}}>Save project + view</button>
    <details><summary>Compare earlier decisions</summary>
      <small>Project JSON · Decisions only</small>
      <input type="file" accept=".json" aria-label="Earlier project" onChange={async e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(!file)return;
        try{
          const old:unknown=JSON.parse(await file.text());
          if(!isProjectDataset(old)||!old.decisions?.length)throw Error();
          const unique=additionalDecisions(project.decisions??[],old.decisions);
          if(!unique.length){report('These decisions are already here.');return}
          if(window.confirm('Add '+unique.length+' earlier decisions from '+old.title+' for review? No records will be replaced.')){
            unique.forEach(add);report('');
          }
        }catch{report('Choose a project JSON with recorded decisions.')}
      }}/>
    </details>

    {!!project.receipts?.length&&<section><h3>Source records</h3>
      {project.receipts.map((text,i)=><details key={i}><summary>Receipt {i+1}</summary>
        <button onClick={()=>saveLocalText('receipt-'+(i+1)+'.csv',text,'text/csv')}>Download CSV</button>
        <pre>{text}</pre></details>)}</section>}
    {!!project.decisions?.length&&<History project={project} restore={restore}/>}
  </dialog>
}
