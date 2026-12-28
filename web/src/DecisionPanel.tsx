import {isProjectDataset} from './domain/webviewData';
import React,{useEffect,useState} from 'react';
import type {ProjectDataset} from './domain/webviewTypes';
import type {WorkspaceSelection} from './domain/workspaceSelection';
import {inspectDecision,recordDecision,type Decision} from './domain/decisions';
import './decision.css';

export function saveLocalText(name:string, content:string, type='application/json'){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}

function DecisionRow({project,item,restore}:{project:ProjectDataset;item:Decision;restore:(v:WorkspaceSelection)=>void}){
  const [result,setResult]=useState<Awaited<ReturnType<typeof inspectDecision>>>();
  useEffect(()=>{
    let live=true;
    setResult(undefined);
    inspectDecision(project,item).then(r=>{if(live)setResult(r)}).catch(()=>{
      if(live)setResult({changes:['Cannot verify evidence'],view:undefined})
    });
    return ()=>{live=false};
  },[project,item]);
  return <article>
    <b>{item.state}</b> · {item.date.slice(0,10)}
    <p>{item.reason}</p><small>{item.subject}</small>
    {result && <div>{result.changes.length>0 && <strong>Review changes · {result.changes.join(', ')}</strong>}
      {result.view && !result.changes.length ? <button onClick={()=>restore(result.view!)}>Reopen selection</button> :
        <p>Project or coordinates changed. Check the original snapshot before reusing this decision.</p>}</div>}
  </article>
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
    <details><summary>Check decisions from an earlier project</summary>
      <p>Choose an earlier project JSON to compare its decisions with the open records. The project data stays separate.</p>
      <input type="file" accept=".json" aria-label="Earlier project" onChange={async e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(!file)return;
        try{
          const old:unknown=JSON.parse(await file.text());
          if(!isProjectDataset(old)||!old.decisions?.length)throw Error();
          const unique=old.decisions.filter(d=>!project.decisions?.some(o=>o.view===d.view&&o.date===d.date&&o.reason===d.reason));
          if(!unique.length){report('These decisions are already here.');return}
          if(window.confirm('Add '+unique.length+' earlier decisions from '+old.title+' for review? No records will be replaced.')){
            unique.forEach(add);report('');
          }
        }catch{report('Choose a project JSON with recorded decisions.')}
      }}/>
    </details>
    <small>Local JSON · Includes sequences, measurements, source records and decisions.</small>
    {!!project.receipts?.length&&<section><h3>Source records</h3>
      {project.receipts.map((text,i)=><details key={i}><summary>Receipt {i+1}</summary>
        <button onClick={()=>saveLocalText('receipt-'+(i+1)+'.csv',text,'text/csv')}>Download CSV</button>
        <pre>{text}</pre></details>)}</section>}
    {project.decisions?.slice().reverse().map((item,i)=><DecisionRow key={item.date+i} project={project} item={item} restore={restore}/>)}
  </dialog>
}
