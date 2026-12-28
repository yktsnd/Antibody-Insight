import {fraction} from '../../domain/positionSeries';
import {useState} from 'react';
import {gcReading} from '../../domain/gcDisplay';

export function GcReadout({scope,sequence,fractional=false}:{scope:string;sequence:string;fractional?:boolean}){
  const [expanded,setExpanded]=useState(false);
  const {gc,known,excluded,percent}=gcReading(sequence);
  if(fractional){
    const n=[...sequence].reduce((v,b)=>v+(fraction[b.toUpperCase()]??NaN),0);
    return <button type="button" className="metric-number" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {scope} GC {sequence.length&&Number.isFinite(n)?(100*n/sequence.length).toFixed(1)+'%':'—'}
      {expanded&&<small> · {Number(n.toFixed(2))}/{sequence.length} nt · fractional IUPAC</small>}
    </button>;
  }
  return <button type="button" className="metric-number" aria-expanded={expanded}
    onClick={()=>setExpanded(!expanded)}>
    {scope} GC {percent==null?'—':percent.toFixed(1)+'%'}{excluded>0&&' *'}
    {expanded&&<small> · {gc}/{known} ACGT{excluded>0&&' · '+excluded+' excluded'}{known===0&&' · No known bases'}</small>}
  </button>;
}
