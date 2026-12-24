import {sceneColors} from './domain/atlasScene';
import {percentileRank} from './domain/webviewData';
import {coordinateDomains,coordinateValues} from './domain/atlasValues';
import type {ProjectDataset,SequenceComponent} from './domain/webviewTypes';
import {useMemo,useState} from 'react';
import {MarketPlot,useMarket} from './Market';
import type {TapReferencePackage} from './domain/webviewTypes';

export function ReferencePlots({tap,project,active,visible}:{visible:string[];tap:TapReferencePackage|null;project:ProjectDataset;active:SequenceComponent}){
  const {data,error}=useMarket();
  const [us,setUS]=useState(false);
  const [field,setField]=useState('');
  const [highlight,setHighlight]=useState('');
  const [chosen,setChosen]=useState('');
  const domains=useMemo(()=>coordinateDomains(project,active.candidateId),[project,active.candidateId]);
  const {primary,partner,options,metrics:own,observed}=useMemo(()=>coordinateValues(domains,active,chosen),[domains,active,chosen]);
  const source=project.structures.find(s=>s.componentId===active.id)!;
  const fallback=us?(primary?.role==='L'?'VL pI':'VH pI'):'Total CDR Length';
  const metrics=us?data?.metrics:tap?.distributions.map(m=>({...m,source:'Raybould et al. · TAP-2'}));
  const metric=metrics?.find(m=>m.metric===(field||fallback))??metrics?.[0];
  const models=useMemo(()=>visible.map((id,i)=>{
    const c=project.components.find(comp=>comp.id===id)!;
    const s=project.structures.find(binding=>binding.componentId===id)!;
    const result=i===0?{primary,partner,metrics:own}:coordinateValues(coordinateDomains(project,c.candidateId),c,'');
    return {...result,source:s,color:sceneColors[i]};
  }),[visible,project,primary,partner,own]);
  const points=models.map(({primary,partner,metrics,source,color})=>{
    const calc=metrics.find(m=>m.metric===metric?.metric&&m.unit===metric.unit&&
      (!us||(metric.conditions===m.conditions&&'source' in metric&&metric.source===m.source)));
    const chain=metric?.metric==='Total CDR Length'?source.chain+(partner?'+'+partner.chain:''):
      metric?.metric.startsWith('V'+primary?.role+' ')?source.chain:partner?.chain??source.chain;
    return {id:source.label+' · '+chain,value:calc?.value,color};
  });
  const value=points[0].value,calc=value!=null;
  const marks=points.some(p=>p.value!=null)?points:[];
  const mark=metric?.members.find(m=>m.id===highlight);
  if(highlight)marks.push({id:highlight,value:mark?.value,color:'#768496'});
  const point=value;
  const rank=metric?.members.length&&point!=null&&Number.isFinite(point)?percentileRank(metric.members.map(m=>m.value).sort((a,b)=>a-b),point):undefined;
  return <section className="pane-section reference-plots" id="plots">
    <div className="pane-heading"><h1>Plots</h1>
      <div className="seg-group">{['TAP-2','US properties'].map((label,i)=>
        <button key={label} aria-pressed={us===!!i} onClick={()=>{setUS(!!i);setField('');setHighlight('');}}>{label}</button>)}</div>
      <a href={us?'?market=properties':'?tap=cohort'} target="_blank" rel="noreferrer">All ↗</a>
    </div>
    {metric?<><div className="strip">
      <select aria-label="Reference metric" value={metric.metric} onChange={e=>{setField(e.target.value);}}>
        {metrics?.map(m=><option key={m.metric}>{m.metric}</option>)}</select>
      <select aria-label="Highlight reference" value={highlight} onChange={e=>{setHighlight(e.target.value);}}>
        <option value="">Antibody…</option>
        {[...new Set(metrics?.flatMap(m=>m.members.map(v=>v.id)))].sort().map(n=><option key={n}>{n}</option>)}
      </select>
      {options.length>1&&<select aria-label="Partner chain" value={partner?.id??''} onChange={e=>setChosen(e.target.value)}>
        <option value="">Pair with…</option>{options.map(d=><option key={d.id} value={d.id}>{d.chain} · V{d.role}</option>)}
      </select>}
    </div>
    <MarketPlot metric={metric} marks={marks}/>
    {rank!==undefined&&<small title="Fraction at or below this value, rounded and limited to P1–P99">{source.label} · P{rank}</small>}
    <small>{calc?'Calculated · '+(us?'US reference':'TAP-2') :!us&&metric.metric!=='Total CDR Length'?'Reference only · requires TAP structural model':!primary?'No complete variable domain':!partner?'Select a complete partner chain':'Unavailable'}</small>
    {observed.valid&&<details className="chain-properties" open={!calc}><summary>{source.label} · {source.chain} · observed chain</summary>
      <span>{active.sequence.length} aa · pI {observed.theoreticalPi?.toFixed(2)??'—'} · {observed.molecularWeightDa.toFixed(0)} Da · GRAVY {observed.gravy.toFixed(2)}</span>
    </details>}
    </>:<p>{us?error||'Loading…':'TAP-2 unavailable or loading'}</p>}
  </section>
}
