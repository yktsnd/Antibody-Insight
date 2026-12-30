import {useEffect,useState} from 'react';
import {begin,choice,enabled,setChoice} from './usage';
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
  if(!enabled)return null;
  const save=(next:'on'|'off')=>{setChoice(next);refresh(choice());setEdit(false)};
  return <aside aria-label="Usage privacy" className="usage-strip">
    {value && !edit ? <button onClick={()=>setEdit(true)}>Usage counts · {value==='on'?'On':'Off'} · Change</button> :
      <>
        <span>Share optional usage counts with Cloudflare? No file names or research data.</span>
        <button onClick={()=>save('off')}>No thanks</button>
        <button onClick={()=>save('on')}>Allow</button>
      </>}
    <a href={import.meta.env.BASE_URL+'privacy.html'} target="_blank" rel="noreferrer">Privacy</a>
  </aside>;
}
