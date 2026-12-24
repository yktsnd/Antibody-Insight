import {useEffect,useRef,useState} from 'react';
import {marketCatalog,marketBins,matchedMetric,type Catalog,type MarketMetric} from './domain/market';
import type {MeasurementObservation,ProjectDataset} from './domain/webviewTypes';

function useMarket(){
  const [data,setData]=useState<Catalog>();
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;
    marketCatalog().then(c=>{if(active)setData(c)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[]);
  return {data,error};
}

type Mark={id:string;value?:number};
function MarketPlot({metric,marks}:{metric:MarketMetric;marks:Mark[]}){
  const {lo,hi,ratio,bins}=marketBins(metric,marks.flatMap(m=>m.value==null?[]:[m.value]));
  const peak=Math.max(...bins);
  return <section className="market-plot">
    <header><strong>{metric.metric}</strong> <span>{metric.unit} · n={metric.members.length}</span></header>
    <div>{marks.map((item,i)=><b key={i}>{item.id} · {item.value==null?'—':Number(item.value.toFixed(4))}</b>)}</div>
    <svg viewBox="-6 0 460 100" role="img" aria-label={metric.metric+' · '+metric.members.length+' reference antibodies'}>
      {bins.map((n,i)=><rect key={i} x={i*14} width="13" y={92-n/peak*78} height={n/peak*78} fill="currentColor" opacity=".45">
        <title>{n} reference antibodies · {(lo+i*(hi-lo)/32).toFixed(3)} to {(lo+(i+1)*(hi-lo)/32).toFixed(3)}</title>
      </rect>)}
      {marks.map((m,i)=>m.value!=null&&<g key={i} transform={'translate('+ratio(m.value)*448+',0)'} stroke={i?'#e07623':'#168ac3'} strokeWidth={2.5}>
        <path d="M0 8V92"/><circle cy={i?92:8} r="4" fill={i?'#e07623':'#168ac3'}/></g>)}
    </svg>
    <footer><span>{Number(lo.toFixed(3))}</span><span>{Number(hi.toFixed(3))}</span></footer>
    <details><summary>Method &amp; coverage</summary>{metric.conditions} · {metric.source}. One entry per matched name. Missing domains excluded.</details>
  </section>;
}

function Sources({data}:{data:Catalog}){
  return <details className="market-sources"><summary>Coverage &amp; data sources</summary>
    <p>FDA Purple Book · Licensed + Rx presentations in the current table. One row per brand, proper name and BLA. Includes combinations and biosimilars. Excludes discontinued presentations. Name-based screen for antibody stems. This is not a worldwide register or confirmation of sales.</p>
    <p>EU · Authorised human medicines in EMA's 23 Dec 2026 report, one per EMA number. Japan · MHLW price-listed injections on 15 Dec 2026, one per code. Neither listing verifies sales. Japanese ingredient aliases are curated search aids.</p>
    <p>Reference distributions use only matched 351(a) single-ingredient whole monoclonal antibody names and complete variable domains. These are calculated sequence properties, not measured product values or whole-IgG pI. PDB links are reported variable-domain sequence matches for the named component, not evidence that a formulation is identical.</p>
    <a href={data.sources[0].url}>FDA data CSV</a> · <a href={data.sources[2].url}>EMA XLSX</a> · <a href={data.sources[3].url}>MHLW XLSX</a> · <a href="https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/therasabdab" target="_blank" rel="noreferrer">Thera-SAbDab ↗</a> · <a href={import.meta.env.BASE_URL+'atlas/us-products.json'} download>Download data</a>
  </details>;
}

export function MarketReference({rows,project,selected}:{rows:MeasurementObservation[];project:ProjectDataset;selected:string}){
  const ref=useRef<HTMLDialogElement>(null);
  const {data,error}=useMarket();
  if(error)return <small title={error}>US ref offline</small>;
  const metric=data&&matchedMetric(data,rows);
  if(!data||!metric)return null;
  const marks=project.candidates.flatMap(c=>{
    const obs=rows.filter(row=>row.candidateId===c.id);
    return obs.length===1||c.id===selected?[{id:c.label,value:obs.length===1?obs[0].value:undefined,active:c.id===selected}]:[];
  }).sort((a,b)=>Number(b.active)-Number(a.active)).slice(0,2);
  if(!marks.length)return null;
  return <>
    <button className="btn-ghost" title="Compare with US antibody reference values" onClick={()=>ref.current?.showModal()}>US ref</button>
    <dialog ref={ref} className="market-modal">
      <button onClick={()=>ref.current?.close()}>Close</button><h2>US antibody reference</h2>
      <MarketPlot metric={metric} marks={marks}/>
      <p>Markers show up to two candidates with a single matching value. Reference only · US {data.month}.</p>
      <Sources data={data}/><a href="?market=1" target="_blank" rel="noreferrer">Browse products ↗</a>
    </dialog>
  </>;
}

export function Market(){
  const {data,error}=useMarket();
  const [region,setRegion]=useState<'US'|'EU'|'JP'>(()=>{const value=new URLSearchParams(location.search).get('market');return value==='JP'||value==='EU'?value:'US'});
  const [query,setQuery]=useState('');
  const [pdbOnly,setPdbOnly]=useState(false);
  const [mode,setMode]=useState<'products'|'plots'>(new URLSearchParams(location.search).get('market')==='properties'?'plots':'products');
  const [a,setA]=useState('rituximab'),[b,setB]=useState('obinutuzumab');
  if(!data)return <main className="atlas-directory" role="status">{error||'Opening product catalog…'}</main>;
  const names=[...new Set(data.metrics.flatMap(m=>m.members.map(v=>v.id)))].sort();
  const all=region==='US'?data.products:region==='EU'?data.europe:data.japan;
  const results=all.filter(p=>{
    const entries=p.names.map(n=>data.links[n]).filter(Boolean);
    return (!pdbOnly||entries.some(e=>e.pdbs.length))&&
      [p.brand,p.proper,...p.names,...('bla' in p?[p.bla,p.applicant]:[p.code,p.org]),...entries.flatMap(e=>[e.target,...e.pdbs])]
        .join(' ').normalize('NFKC').toLowerCase().includes(query.trim().normalize('NFKC').toLowerCase());
  });
  return <main className="atlas-directory market" id="workspace">
    <h1>Antibody products</h1>
    <div className="market-tabs">
      <button onClick={()=>setMode('products')} aria-pressed={mode==='products'}>Product catalog</button>
      <button onClick={()=>setMode('plots')} aria-pressed={mode==='plots'}>US sequence properties · {names.length}</button>
      <a href="?tap=cohort">TAP-2 cohort →</a>
    </div>
    <Sources data={data}/>
    {mode==='products'?<>
      <div className="market-tabs">
        {(['US','EU','JP'] as const).map((key,i)=><button key={key} aria-pressed={key===region} onClick={()=>setRegion(key)}>{key} · {[data.products,data.europe,data.japan][i].length}</button>)}
      </div>
      <p>{region==='US'?'FDA Purple Book · Licensed / Rx · November 2026 · Brand and BLA records':region==='EU'?'EMA · Authorised human medicines · 23 Dec 2026 · Sales not verified':'Japan · MHLW price-listed injections · 15 Dec 2026 · One row per code, not sales'}</p>
      <div className="market-search"><input type="search" aria-label="Search products" placeholder="Brand, ingredient, target, code or PDB" value={query} onChange={e=>setQuery(e.target.value)}/>
        <label><input type="checkbox" checked={pdbOnly} onChange={e=>setPdbOnly(e.target.checked)}/> With PDB links</label>
        <span role="status">{results.length} of {all.length}</span></div>
      {!results.length&&<p>No matching product in this list. <button onClick={()=>{setQuery('');setPdbOnly(false)}}>Clear filters</button></p>}
      <div className="market-list">{results.map(p=><article key={['bla' in p?p.bla:p.code,p.brand,p.proper].join('/')}>
        <div><strong>{p.brand}</strong><p>{p.proper}</p>
        {'bla' in p?<details><summary>BLA {p.bla} · {p.pathway}</summary>{p.applicant} · {p.routes.join(', ')} · Presentation approval dates: {p.dates.join(', ')}</details>:
          <details><summary>{p.code}</summary>{p.org} · {p.detail}
          {p.url&&<a href={p.url} target="_blank" rel="noreferrer">EMA ↗</a>}</details>}</div>
        <div>{p.names.map(n=>{
          const meta=data.links[n];
          return <div key={n}><small>{n} · {meta?.target||'Target unavailable'}</small>
            <div className="market-links">{meta?.pdbs.length?meta.pdbs.map(id=><a key={id} href={'?pdb='+id}>{id}</a>):<small>No PDB match in this snapshot</small>}</div>
          </div>})}</div>
        {'bla' in p&&p.pathway==='351(a)'&&p.names.length===1&&names.includes(p.names[0])&&p.proper.split('-')[0].toLowerCase()===p.names[0] &&
          <button onClick={()=>{setA(p.names[0]);setB(p.names[0]==='rituximab'?'obinutuzumab':'rituximab');setMode('plots');document.querySelector('.atlas-shell')?.scrollTo(0,0)}}>View properties →</button>}
      </article>)}</div>
    </>:<>
      <p>US reference · complete variable domains only. Calculated values, one per matched name. A missing marker means no matching value.</p>
      <div className="market-select">{[a,b].map((id,i)=><select key={i} aria-label={'US antibody '+(i?'B':'A')} value={id} onChange={e=>(i?setB:setA)(e.target.value)}>
        {names.map(n=><option key={n}>{n}</option>)}</select>)}</div>
      <div className="tap-grid">{data.metrics.map(metric=><MarketPlot key={metric.metric} metric={metric} marks={[a,b].map(id=>({id,value:metric.members.find(m=>m.id===id)?.value}))}/>)}</div>
    </>}
  </main>;
}
