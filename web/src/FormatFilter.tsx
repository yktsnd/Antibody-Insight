import {useRef,useState} from 'react';
import './format-filter.css';

export function FormatFilter({rows,value,onChange}:{
  rows:string[][];value:string[];onChange:(tags:string[])=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [draft,setDraft]=useState<string[]>([]);
  const [edited,setEdited]=useState(false);
  const [query,setQuery]=useState('');
  const options=[...new Set([...rows.flat(),...value])].sort();
  const visible=options.filter(tag=>tag.toLowerCase().includes(query.trim().toLowerCase()));
  const checked=query.trim()&&!edited?visible:draft;
  const update=(tags:string[])=>{setEdited(true);setDraft(tags)};
  return <>
    <button className="btn-ghost format-trigger" type="button" aria-haspopup="dialog"
      aria-label="Filter by molecular format" aria-pressed={!!value.length}
      title={value.join(', ')||'Molecular format'} onClick={()=>{
        setEdited(false);setDraft(value.length?value:options);setQuery('');dialog.current?.showModal();
      }}>{value.length===1?value[0]:value.length?'Format · '+value.length:'Format'} ▾</button>
    <dialog ref={dialog} className="format-dialog" aria-label="Molecular format">
      <strong>Molecular format</strong>
      <input type="search" aria-label="Search formats" placeholder="Search formats" value={query}
        onChange={e=>setQuery(e.target.value)}/>
      <div>
        <button type="button" onClick={()=>update([...new Set([...checked,...visible])])}>Select all</button>
        <button type="button" onClick={()=>update(checked.filter(t=>!visible.includes(t)))}>Clear</button>
      </div>
      <section>
        {!visible.length&&<small>No matches</small>}
        {visible.map(tag=><label key={tag}>
          <input type="checkbox" aria-label={tag} checked={checked.includes(tag)}
            onChange={e=>update(e.target.checked?[...checked,tag]:checked.filter(t=>t!==tag))}/>
          {tag}<small>{rows.filter(tags=>tags.includes(tag)).length}</small>
        </label>)}
      </section>
      <div>
        <button type="button" onClick={()=>dialog.current?.close()}>Cancel</button>
        <button type="button" disabled={!checked.length} onClick={()=>{
          onChange(checked.length===options.length?[]:checked);dialog.current?.close();
        }}>Apply</button>
      </div>
    </dialog>
  </>;
}
