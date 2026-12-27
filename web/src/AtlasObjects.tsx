import {Eye,EyeOff} from 'lucide-react';
import type {ProjectDataset,SequenceComponent} from './domain/webviewTypes';
import {sceneColors,compatibleChain} from './domain/atlasScene';
import {useState} from 'react';

export function AtlasObjects({onValues,project,active,visible,toggle,select,changeChain,error}:{
  onValues:()=>void;project:ProjectDataset;active:SequenceComponent;visible:string[];
  changeChain:(id:string)=>void;toggle:(id:string)=>void;select:(id:string)=>void;error:string;
}){
  const [choices,setChoices]=useState<Record<string,string>>({});
  return <section id="antibodies" className="pane-section objects">
    <div className="pane-heading"><h1>Antibodies <small>{visible.length} / {project.candidates.length} visible</small></h1><button onClick={onValues}>Values</button></div>
    <div className="object-list">
      {project.candidates.map(c=>{
        const chains=project.components.filter(comp=>comp.candidateId===c.id);
        const actual=chains.find(comp=>visible.includes(comp.id));
        const current=actual??chains.find(comp=>comp.id===choices[c.id])??chains.find(comp=>compatibleChain(active,comp))??chains[0];
        const source=project.structures.find(s=>s.componentId===current.id)!;
        const index=visible.indexOf(current.id),base=index===0;
        const canFit=compatibleChain(active,current);
        const name=source.label;
        return <div key={c.id} className="object-row" data-active={base} style={{borderLeftColor:sceneColors[index]??'transparent'}}>
          <button disabled={base||(!actual&&!canFit)} aria-label={(actual?'Hide ':'Show ')+name} aria-pressed={!!actual}
            title={base?'Selected chain':canFit?'Toggle overlay':'Choose a matching chain'} onClick={()=>toggle(current.id)}
            style={{color:sceneColors[index]??'var(--secondary)'}}>{actual?<Eye size={16}/>:<EyeOff size={16}/>}</button>
          <div className="object-name" title={source.sourceNote}><strong>{name}</strong>
          <small>{base?'Selected':actual?'Shown':'Hidden'}</small></div>
          <select aria-label={'Chain for '+name} value={current.id} onChange={e=>{
            const id=e.target.value;setChoices({...choices,[c.id]:id});
            if(base)changeChain(id);else if(actual)toggle(id);
          }}>{chains.map(comp=><option key={comp.id} value={comp.id} disabled={!!actual&&!base&&!compatibleChain(active,comp)}>
            {project.structures.find(s=>s.componentId===comp.id)?.chain} · {comp.label.split(' · ')[0]} · {comp.sequence.length} aa
          </option>)}</select>
          <button aria-label={'Solo '+name} onClick={()=>select(current.id)}>Solo</button>
        </div>
      })}
      {error&&<small role="status">{error}</small>}
    </div>
  </section>
}
