import {useEffect,useState} from 'react';
import {loadReference} from './domain/openProject';
import type {TapDistributionItem, TapReferencePackage} from './domain/webviewTypes';

function Distribution({row,left}:{row:TapDistributionItem;left:string}) {
  const values=row.members.map(m=>m.value);
  const min=Math.min(...values),max=Math.max(...values);
  const x=(v:number)=>max===min?0.5:(v-min)/(max-min);
  const bins=Array<number>(40).fill(0);
  for(const v of values) bins[Math.min(39,Math.floor(x(v)*40))]++;
  const peak=Math.max(...bins);
  const pair=[left].map(name=>row.members.find(m=>m.id===name)?.value);
  return <section>
    <div><strong>{row.metric}</strong><span>{row.unit}</span>
      {pair.map((v,i)=><b key={i} title={left}>{left} {v??'—'}</b>)}</div>
    <svg viewBox="-6 0 492 70" role="img" aria-label={row.metric+' · '+row.members.length+' Fvs'}>
      {bins.map((n,i)=><rect key={i} x={i*12} width={11} y={65-n/peak*54} height={n/peak*54} fill="currentColor" opacity=".38">
        <title>{n} Fvs · bin {i+1} of 40</title></rect>)}
      {pair.map((v,i)=>v!==undefined&&<g key={i} transform={'translate('+x(v)*480+',0)'} stroke={i?'#d16b13':'#087db6'} strokeWidth={2.5}>
        <path d="M0 8V65"/><circle cy={i?59:8} r="4" fill={i?'#d16b13':'#087db6'}/></g>)}
    </svg>
    <div><small>{min}</small><small>{max}</small></div>
    <details><summary>{row.conditions.split('; ').at(-1)}</summary>{row.conditions} · {row.members.length} Fvs</details>
  </section>
}

export function TapGallery(){
  const [pkg,setPkg]=useState<TapReferencePackage|null>();
  const [left,setLeft]=useState(new URLSearchParams(location.search).get('highlight')||'Rituximab');
  useEffect(()=>{
    const ctrl=new AbortController();
    loadReference(ctrl.signal).then(data=>setPkg(data?.pkg??null)).catch(()=>{if(!ctrl.signal.aborted)setPkg(null)});
    return ()=>ctrl.abort();
  },[]);
  if(!pkg)return <main role="status">{pkg===null?'Reference unavailable. Reload to retry.':'Opening TAP-2…'}</main>;
  const names=[...new Set(pkg.distributions.flatMap(d=>d.members.map(m=>m.id)))].sort();
  const match=names.find(n=>n.toLowerCase()===left.toLowerCase());
  return <main id="workspace" className="atlas-directory tap-gallery">
    <h1>TAP-2 · {names.length} clinical-stage Fvs</h1>
    <a href={'?market=properties&highlight='+encodeURIComponent(match??left)}>Product catalog &amp; US sequence properties →</a>
    <p>Phase II+ · Published reference values</p>
    <div><label>Highlight
      <select aria-label="TAP-2 antibody" value={match??left} onChange={e=>setLeft(e.target.value)}>
        {!match&&<option value={left}>{left} · no exact name match</option>}{names.map(n=><option key={n}>{n}</option>)}
      </select></label></div>
    <div className="tap-grid">{pkg.distributions.map(row=><Distribution key={row.id} row={row} left={match??left}/>)}</div>
    <p><a href={'https://doi.org/'+pkg.dataset.doi} target="_blank" rel="noreferrer">Raybould et al. · TAP-2 source ↗</a> · {pkg.dataset.version}</p>
    <a href="?example=compare&plot=tap2">Open separate example · C098 vs C099 · Total CDR length only →</a>
  </main>;
}
