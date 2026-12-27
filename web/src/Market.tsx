import {metricText} from './domain/metricDisplay';
import {quantile} from './domain/webviewData';
import {FormatFilter} from './FormatFilter';
import {matchesFormats,productFormat} from './domain/formats';
import {useEffect,useRef,useState} from 'react';
import {marketCatalog,marketBins,matchedMetric,type Catalog,type MarketMetric} from './domain/market';
import type {MeasurementObservation,ProjectDataset} from './domain/webviewTypes';

export function useMarket(){
  const [data,setData]=useState<Catalog>();
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;
    marketCatalog().then(c=>{if(active)setData(c)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[]);
  return {data,error};
}

type Mark={id:string;value?:number;temporary?:boolean;color?:string;selectable?:boolean;selected?:boolean};
export function MarketPlot({metric,marks,onSelectMark}:{metric:MarketMetric;marks:Mark[];onSelectMark?:(index:number)=>void}){
  const {lo,hi,ratio,bins}=marketBins(metric,marks.flatMap(m=>m.value==null?[]:[m.value]));
  const peak=Math.max(1,...bins);
  const sorted=metric.members.map(m=>m.value).sort((a,b)=>a-b);
  const cuts=[.05,.5,.95].map(p=>quantile(sorted,p));
  const peers=marks.flatMap(m=>m.value==null?[]:[m.value]);
  const show=(n:number,others:number[])=>metricText(metric.metric,metric.unit,n,others);
  const x=cuts.map(n=>ratio(n)*448);
  return <section className="market-plot">
    <header><strong>{metric.metric}</strong> <span>{metric.unit} · n={metric.members.length}</span></header>
    <div>{marks.map((item,i)=>{
      const label=<>{item.id} · {item.value==null?'—':show(item.value,peers)}</>;
      const style=item.color?{color:item.color}:item.temporary?{color:"var(--secondary)"}:undefined;
      return item.selectable&&onSelectMark
        ? <button key={i} type="button" className="market-mark" style={style} aria-pressed={item.selected}
            onClick={()=>onSelectMark(i)}>{label}</button>
        : <b key={i} style={style}>{label}</b>;
    })}</div>
    <svg viewBox="-6 -43 460 160" role="img" aria-label={metric.metric+' · '+metric.members.length+' reference antibodies'}>
      <rect x={x[0]} width={x[2]-x[0]} y="0" height="92" fill="#139e88" opacity=".14"/>
      {cuts.map((n,i)=><g key={i} fill="currentColor">
        <text x={i*154+2} y="-24" fontSize="14">{['P5','Median','P95'][i]} {show(n,cuts)}</text>
        <path d={'M'+x[i]+' 0V92'} stroke="#169e89" strokeDasharray="4 3"/>
      </g>)}
      <text y="110" fontSize="13" fill="currentColor">Count · peak {peak}</text>
      {bins.map((n,i)=><rect key={i} x={i*14} width="13" y={92-n/peak*78} height={n/peak*78} fill="currentColor" opacity=".45">
        <title>{n} reference antibodies · {(lo+i*(hi-lo)/32).toFixed(3)} to {(lo+(i+1)*(hi-lo)/32).toFixed(3)}</title>
      </rect>)}
      {marks.map((m,i)=>m.value!=null&&<g key={i} transform={'translate('+ratio(m.value)*448+',0)'}
        role={m.selectable&&onSelectMark?'button':undefined} tabIndex={m.selectable&&onSelectMark?0:undefined}
        aria-label={m.selectable&&onSelectMark?'Select '+m.id:undefined}
        aria-pressed={m.selectable&&onSelectMark?m.selected:undefined}
        onClick={m.selectable&&onSelectMark?()=>onSelectMark(i):undefined}
        onKeyDown={m.selectable&&onSelectMark?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectMark(i)}}:undefined}
        style={m.selectable&&onSelectMark?{cursor:'pointer'}:undefined}
        strokeDasharray={m.temporary?"4 3":undefined} stroke={m.color?m.color:m.temporary?"#78828c":i?'#e07623':'#168ac3'} strokeWidth={2.5}>
        {!marks.slice(0,i).some(prev=>prev.value===m.value)&&<path d="M0 8V92"/>}<circle cy={8+i*78/Math.max(1,marks.length-1)} r="6" fill={m.color?m.color:m.temporary?'#78828c':i?'#e07623':'#168ac3'}/></g>)}
    </svg>
    <footer><span>{show(lo,[hi])}</span><span>{show(hi,[lo])}</span></footer>
    <details><summary>Method</summary>{metric.conditions} · {metric.source}. {metric.source.includes('TAP-2')?'Published reference Fvs.':'One entry per matched name. Missing domains excluded.'}</details>
  </section>;
}

function Sources({data}:{data:Catalog}){
  return <details className="market-sources"><summary>Sources</summary>
    <p>FDA Purple Book · Licensed + Rx presentations in the current table. One row per brand, proper name and BLA. Includes combinations and biosimilars. Excludes discontinued presentations. Name-based screen for antibody stems. This is not a worldwide register or confirmation of sales.</p>
    <p>EU · Authorised human medicines in EMA's 23 Dec 2026 report, one per EMA number. Japan · MHLW price-listed injections on 15 Dec 2026, one per code. Neither listing verifies sales. Japanese ingredient aliases are curated search aids.</p>
    <p>Formats use Thera-SAbDab component records and linked product or domain evidence. Tags may overlap. A linked PDB may contain only a fragment.</p>
    <p>Reference distributions use only matched 351(a) single-ingredient whole monoclonal antibody names and complete variable domains. These are calculated sequence properties, not measured product values or whole-IgG pI. PDB links are reported variable-domain sequence matches for the named component, not evidence that a formulation is identical.</p>
    <a href={data.sources[0].url}>FDA data CSV</a> · <a href={data.sources[2].url}>EMA XLSX</a> · <a href={data.sources[3].url}>MHLW XLSX</a> · <a href="https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/therasabdab" target="_blank" rel="noreferrer">Thera-SAbDab ↗</a> · <a href={import.meta.env.BASE_URL+'atlas/us-products.json'} download>Download data</a>
  </details>;
}

export function MarketReference({rows,project,selected,palette}:{palette:string[];rows:MeasurementObservation[];project:ProjectDataset;selected:string}){
  const ref=useRef<HTMLDialogElement>(null);
  const {data,error}=useMarket();
  if(error)return <small title={error}>US ref offline</small>;
  const metric=data&&matchedMetric(data,rows);
  if(!data||!metric)return null;
  const marks=project.candidates.flatMap((c,i)=>{
    const obs=rows.filter(row=>row.candidateId===c.id);
    return obs.length===1||c.id===selected?[{id:c.label,color:palette[i%palette.length],value:obs.length===1?obs[0].value:undefined,active:c.id===selected}]:[];
  }).sort((a,b)=>Number(b.active)-Number(a.active)).slice(0,2);
  if(!marks.length)return null;
  return <>
    <button className="btn-ghost" title="Compare with US antibody reference values" onClick={()=>ref.current?.showModal()}>US properties</button>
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
  // Keep filter text in this history entry, never in a URL.
  const [previous]=useState(()=>history.state?.catalog);
  const [region,setRegion]=useState<'US'|'EU'|'JP'>(()=>{if(previous?.region)return previous.region;const value=new URLSearchParams(location.search).get('market');return value==='JP'||value==='EU'?value:'US'});
  const [query,setQuery]=useState<string>(previous?.query??'');
  const [formats,setFormats]=useState<string[]>(previous?.formats??[]);
  const [pdbOnly,setPdbOnly]=useState<boolean>(previous?.pdbOnly??false);
  const [mode,setMode]=useState<'products'|'plots'>(previous?.mode??(new URLSearchParams(location.search).get('market')==='properties'?'plots':'products'));
  const requested=new URLSearchParams(location.search).get('highlight')?.toLowerCase();
  const [a,setA]=useState<string>(previous?.a??requested??'rituximab');
  const restored=useRef(false);
  useEffect(()=>{
    if(!data)return;
    const shell=document.querySelector('.atlas-shell');
    if(!restored.current){shell?.scrollTo(0,previous?.top??0);restored.current=true}
    const save=()=>history.replaceState({...history.state,catalog:{a,query,formats,pdbOnly,region,mode,top:shell?.scrollTop}},'');
    save();
    shell?.addEventListener('scroll',save);
    return ()=>shell?.removeEventListener('scroll',save);
  },[data,a,query,formats,pdbOnly,region,mode,previous]);
  if(!data)return <main className="atlas-directory" role="status">{error||'Opening product catalog…'}</main>;
  const names=[...new Set(data.metrics.flatMap(m=>m.members.map(v=>v.id)))].sort();
  const all=region==='US'?data.products:region==='EU'?data.europe:data.japan;
  const rows=all.map(p=>({p,...productFormat(p,data)})).filter(({p,tags})=>{
    const entries=p.names.map(n=>data.links[n]).filter(Boolean);
    return (!pdbOnly||entries.some(e=>e.pdbs.length))&&
      [p.brand,p.proper,...tags,...p.names,...('bla' in p?[p.bla,p.applicant]:[p.code,p.org]),...entries.flatMap(e=>[e.target,...e.pdbs])]
        .join(' ').normalize('NFKC').toLowerCase().includes(query.trim().normalize('NFKC').toLowerCase());
  });
  const results=rows.filter(row=>matchesFormats(row.tags,formats));
  return <main className="atlas-directory market" id="workspace">
    <h1>Antibody products</h1>
    <div className="market-tabs">
      <button onClick={()=>setMode('products')} aria-pressed={mode==='products'}>Product catalog</button>
      <button onClick={()=>setMode('plots')} aria-pressed={mode==='plots'}>US properties · {names.length}</button>
      <a href={mode==='plots'?'?tap=cohort&highlight='+encodeURIComponent(a):'?tap=cohort'}>TAP-2 cohort →</a>
    </div>
    <Sources data={data}/>
    {mode==='products'?<>
      <div className="market-tabs">
        {(['US','EU','JP'] as const).map((key,i)=><button key={key} aria-pressed={key===region} onClick={()=>setRegion(key)}>{key} · {[data.products,data.europe,data.japan][i].length}</button>)}
      </div>
      <p>{region==='US'?'FDA · Product records · Licensed Rx · Nov 2026':region==='EU'?'EMA · Product records · Authorised · 23 Dec 2026':'MHLW · Listed presentations · 15 Dec 2026'}</p>
      <div className="market-search"><input type="search" aria-label="Search products" placeholder="Brand, ingredient, target, code or PDB" value={query} onChange={e=>setQuery(e.target.value)}/>
        <FormatFilter rows={rows.map(r=>r.tags)} value={formats} onChange={setFormats}/>
        <label><input type="checkbox" checked={pdbOnly} onChange={e=>setPdbOnly(e.target.checked)}/> With PDB links</label>
        <span role="status">{results.length} of {all.length}</span></div>
      {(formats.includes('ADC')||query.trim().toLowerCase()==='adc')&&<p>
        <a href="?pdb=9YZZ&chain=H&feature=A1CZS">ADC research example · 9YZZ · Linker–payload →</a>
      </p>}
      {!results.length&&<p>No matching product in this list. <button onClick={()=>{setQuery('');setPdbOnly(false);setFormats([])}}>Clear filters</button></p>}
      <div className="market-list">{results.map(({p,tags,sources})=><article key={['bla' in p?p.bla:p.code,p.brand,p.proper].join('/')}>
        <div><strong>{p.brand}</strong><p>{p.proper}</p>
          <div className="format-tags">{tags.map(tag=><span key={tag}>{tag}</span>)}
            {sources.map(url=><a key={url} href={url} target="_blank" rel="noreferrer" aria-label="Format evidence">↗</a>)}
          </div>
        {'bla' in p?<details><summary>BLA {p.bla} · {p.pathway}</summary>{p.applicant} · {p.routes.join(', ')} · Presentation approval dates: {p.dates.join(', ')}</details>:
          <details><summary>{p.code}</summary>{p.org} · {p.detail}
          {p.url&&<a href={p.url} target="_blank" rel="noreferrer">EMA ↗</a>}</details>}</div>
        <div>{p.names.map(n=>{
          const meta=data.links[n];
          return <div key={n}><small>{n} · {meta?.target||'Target unavailable'}</small>
            {tags.includes('ADC')&&!!meta?.pdbs.length&&<small> · Antibody matches only</small>}
            <div className="market-links">{meta?.pdbs.length?meta.pdbs.map(id=><a key={id} href={'?pdb='+id}>{id}</a>):<small>No PDB match in this snapshot</small>}</div>
          </div>})}</div>
        {'bla' in p&&p.pathway==='351(a)'&&p.names.length===1&&names.includes(p.names[0])&&p.proper.split('-')[0].toLowerCase()===p.names[0] &&
          <button onClick={()=>{setA(p.names[0]);setMode('plots');document.querySelector('.atlas-shell')?.scrollTo(0,0)}}>View properties →</button>}
      </article>)}</div>
    </>:<>
      <p>US · {names.length} ingredient names · n counts matching domains or pairs · — unavailable</p>
      <div className="market-select"><label>Highlight <select aria-label="US reference antibody" value={a} onChange={e=>setA(e.target.value)}>
        {!names.includes(a)&&<option value={a}>{a} · no exact name match</option>}{names.map(n=><option key={n}>{n}</option>)}</select></label></div>
      <div className="tap-grid">{data.metrics.map(metric=><MarketPlot key={metric.metric} metric={metric} marks={[a].map(id=>({id,value:metric.members.find(m=>m.id===id)?.value}))}/>)}</div>
    </>}
  </main>;
}
