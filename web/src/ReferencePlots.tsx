import {percentileRank} from './domain/webviewData';
import {useState} from 'react';
import {MarketPlot,useMarket} from './Market';
import type {TapReferencePackage} from './domain/webviewTypes';

export function ReferencePlots({tap}:{tap:TapReferencePackage|null}){
  const {data,error}=useMarket();
  const [us,setUS]=useState(false);
  const [field,setField]=useState('');
  const [highlight,setHighlight]=useState('');
  const [custom,setCustom]=useState('');
  const metrics=us?data?.metrics:tap?.distributions.map(m=>({...m,source:'Raybould et al. · TAP-2'}));
  const metric=metrics?.find(m=>m.metric===field)??metrics?.[0];
  const value=custom.trim()?Number(custom):NaN;
  const mark=metric?.members.find(m=>m.id===highlight);
  const point=highlight?mark?.value:value;
  const rank=metric?.members.length&&point!=null&&Number.isFinite(point)?percentileRank(metric.members.map(m=>m.value).sort((a,b)=>a-b),point):undefined;
  return <section className="pane-section reference-plots" id="plots">
    <div className="pane-heading"><h1>Plots</h1>
      <div className="seg-group">{['TAP-2','US properties'].map((label,i)=>
        <button key={label} aria-pressed={us===!!i} onClick={()=>{setUS(!!i);setField('');setHighlight('');setCustom('')}}>{label}</button>)}</div>
      <a href={us?'?market=properties':'?tap=cohort'} target="_blank" rel="noreferrer">All ↗</a>
    </div>
    {metric?<><div className="strip">
      <select aria-label="Reference metric" value={metric.metric} onChange={e=>{setField(e.target.value);setCustom('')}}>
        {metrics?.map(m=><option key={m.metric}>{m.metric}</option>)}</select>
      <select aria-label="Highlight reference" value={highlight} onChange={e=>{setHighlight(e.target.value);setCustom('')}}>
        <option value="">Antibody…</option>
        {[...new Set(metrics?.flatMap(m=>m.members.map(v=>v.id)))].sort().map(n=><option key={n}>{n}</option>)}
      </select>
      <input type="number" aria-label="Temporary comparison value" placeholder="Your value" step="any" value={custom}
        onChange={e=>{setHighlight('');setCustom(e.target.value)}}/>
    </div>
    <MarketPlot metric={metric} marks={highlight?[{id:highlight,value:mark?.value}]:Number.isFinite(value)?[{id:'Temporary',value,temporary:true}]:[]}/>
    {rank!==undefined&&<small title="Fraction at or below this value, rounded and limited to P1–P99">P{rank} · {metric.members.length} values</small>}
    <small>{us?'US · calculated VH/VL':'TAP-2 · clinical Fvs'} · Reference only</small>
    </>:<p>{us?error||'Loading…':'TAP-2 unavailable or loading'}</p>}
  </section>
}
