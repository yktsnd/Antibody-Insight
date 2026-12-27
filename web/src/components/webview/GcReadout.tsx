import {useState} from 'react';
import {gcReading} from '../../domain/gcDisplay';

export function GcReadout({scope,sequence}:{scope:string;sequence:string}){
  const [expanded,setExpanded]=useState(false);
  const {gc,known,excluded,percent}=gcReading(sequence);
  return <button type="button" className="metric-number" aria-expanded={expanded}
    onClick={()=>setExpanded(!expanded)}>
    {scope} GC {percent==null?'—':percent.toFixed(1)+'%'}{excluded>0&&' *'}
    {expanded&&<small> · {gc}/{known} ACGT{excluded>0&&' · '+excluded+' excluded'}{known===0&&' · No known bases'}</small>}
  </button>;
}
