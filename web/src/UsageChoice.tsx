import {useEffect,useState} from 'react';
import {begin,choice,enabled,setChoice,excludedDevice} from './usage';
import './usage.css';

export function UsageChoice(){
  const [value,refresh]=useState(choice);
  const [edit,setEdit]=useState(false);
  useEffect(()=>{
    if(!enabled)return;
    begin();
    const sync=()=>refresh(choice());
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  const save=(next:'on'|'off'|'history')=>{setChoice(next);refresh(choice());setEdit(false)};
  const show=edit||value===null;
  useEffect(()=>{
    if(!enabled||!show)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(value===null)save('on');else setEdit(false)}};
    window.addEventListener('keydown',close);
    return ()=>window.removeEventListener('keydown',close);
  },[value,show]);
  if(excludedDevice)return <aside className="usage-strip">This browser is excluded from usage counts. <a href={import.meta.env.BASE_URL}>Open app</a></aside>;
  if(!enabled)return null;
  const privacy=<a href={import.meta.env.BASE_URL+'privacy.html'} target="_blank" rel="noreferrer">Privacy details</a>;
  return <aside aria-label="Usage privacy" className="usage-strip">
    <button onClick={()=>setEdit(true)}>Usage · {value==='history'?'Steps':value==='off'?'Off':'Counts'} · Change</button>
    {privacy}
    {show&&<section className="usage-pop" role="dialog" aria-labelledby="usage-heading" aria-describedby="usage-info">
      <button className="usage-close" aria-label="Close settings" onClick={()=>value===null?save('on'):setEdit(false)}>×</button>
      <strong id="usage-heading">Help improve Antibody Insight</strong>
      <p id="usage-info">No files or sequences are shared. {value===null?'Usage counts are on. ':''}Sharing steps also shows us the order of your actions during a visit. {privacy}</p>
      <div>
        <button onClick={()=>save('on')}>Counts only</button>
        <button onClick={()=>save('history')}>Share steps</button>
        <button onClick={()=>save('off')}>Turn off</button>
      </div>
    </section>}
  </aside>;
}
