import {useEffect,useRef} from 'react';
import {observeSwitch} from '../../usage';
import type {NumberingScheme} from '../../domain/webviewTypes';

export function NumberingSwitch({scheme,change}:{scheme:NumberingScheme;change:(s:NumberingScheme)=>void}){
  const control=useRef<HTMLDivElement>(null);
  useEffect(()=>observeSwitch(control.current),[]);
  return <div ref={control} className="scheme-switch" role="group" aria-label="Numbering scheme">
    {(['imgt','kabat'] as const).map(s=><button key={s} type="button" aria-pressed={s===scheme}
      onClick={()=>change(s)}>{s==='imgt'?'IMGT':'Kabat'}</button>)}
  </div>
}
