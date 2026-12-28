import {metricText} from './domain/metricDisplay';

import {CoordinateDetails,useCoordinateTap} from './CoordinateTap';
import {TapModel,tapInput} from './TapModel';
import {getCompleteVariableDomainSequence} from './domain/sequenceTools';
import {sceneColors} from './domain/atlasScene';
import {percentileRank,quantile} from './domain/webviewData';
import {coordinateDomains,coordinateValues} from './domain/atlasValues';
import {parsePdbText} from './domain/structuralAlignment';
import type {ProjectDataset,SequenceComponent} from './domain/webviewTypes';
import {useEffect,useImperativeHandle,useMemo,useRef,useState,type Ref} from 'react';
import type {PanelCapture} from './domain/observationCard';
import {MarketPlot,useMarket} from './Market';
import type {TapReferencePackage} from './domain/webviewTypes';
import {PaneActions} from './components/webview/PaneActions';

export type ReferenceDistributionState = NonNullable<NonNullable<ProjectDataset['inspection']>['distribution']>;

// Only use chains from the selected coordinate file with matching observed sequences.
export function domainsFor(project:ProjectDataset,componentId:string,registered=false,allowMissingFirst=false):ReturnType<typeof coordinateDomains>{
  if(registered){
    const id=project.components.find(c=>c.id===componentId)?.candidateId;
    return project.components.flatMap(c=>{
      const role=c.chainRole;
      if(c.candidateId!==id||c.kind!=='AA'||(role!=='H'&&role!=='L'))return [];
      const domain=getCompleteVariableDomainSequence(c.sequence,role);
      return domain?[{id:c.id,seq:c.sequence,domain,chain:role,role,observed:undefined}]:[];
    });
  }
  const source=project.structures.find(s=>s.componentId===componentId);
  if(!source?.embeddedPdb)return [];
  const chains=parsePdbText(source.embeddedPdb).residuesByChain;
  const structures=project.structures.filter(s=>s.candidateId===source.candidateId &&
    s.embeddedPdb===source.embeddedPdb && chains[s.chain]?.map(r=>r.aa1).join('')===
      project.components.find(c=>c.id===s.componentId)?.sequence);
  return coordinateDomains({...project,structures},source.candidateId,allowMissingFirst);
}

// Include the same interpretation when the chart is exported or captured.
function annotatedChart(svg:SVGSVGElement,annotation:string):SVGSVGElement{
  const ns='http://www.w3.org/2000/svg';
  const outer=document.createElementNS(ns,'svg');
  outer.setAttribute('viewBox','0 0 460 185');
  const label=document.createElementNS(ns,'text');
  label.setAttribute('x','6');label.setAttribute('y','15');
  label.setAttribute('font-size','11');label.setAttribute('fill','#354b5e');
  label.textContent=annotation;outer.appendChild(label);
  const chart=svg.cloneNode(true) as SVGSVGElement;
  chart.setAttribute('x','0');chart.setAttribute('y','22');
  chart.setAttribute('width','460');chart.setAttribute('height','160');
  chart.setAttribute('color','#354b5e');outer.appendChild(chart);
  return outer;
}

async function captureDistribution(svg:SVGSVGElement,annotation:string):Promise<string>{
  const clone=annotatedChart(svg,annotation);
  clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
  clone.setAttribute('color','#354b5e');
  clone.setAttribute('width','920');
  clone.setAttribute('height','370');
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml'}));
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=920;canvas.height=370;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Canvas unavailable');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,920,370);
    ctx.drawImage(image,0,0,920,370);
    return canvas.toDataURL('image/png');
  }finally{URL.revokeObjectURL(url);}
}

export function ReferencePlots({registered=false,palette=sceneColors,tap,project,active,visible,captureRef,embedded=false,onDistribution,distribution,onPickComponent,isMaximized=false,onToggleMaximize}:{registered?:boolean;palette?:string[];onDistribution?:(state:ReferenceDistributionState)=>void;distribution?:ReferenceDistributionState;onPickComponent?:(id:string)=>void;isMaximized?:boolean;onToggleMaximize?:()=>void;visible:string[];tap:TapReferencePackage|null;project:ProjectDataset;active:SequenceComponent;captureRef?:Ref<PanelCapture>;embedded?:boolean}){
  const {data,error}=useMarket();
  const plotRoot=useRef<HTMLDivElement>(null);
  const saved=project.inspection?.distribution;
  const [local,setLocal]=useState<ReferenceDistributionState>(()=>({
    us:saved?.us===true,field:typeof saved?.field==='string'?saved.field:'',
    highlight:typeof saved?.highlight==='string'?saved.highlight:
      active.candidateId==='atlas-9YZZ'&&/trastuzumab/i.test(active.label)?'Trastuzumab':'',
    chosen:typeof saved?.chosen==='string'?saved.chosen:'',
  }));
  const {us,field,highlight,chosen}=distribution??local;
  function update(patch:Partial<ReferenceDistributionState>){
    const next={...(distribution??local),...patch};
    if(!distribution)setLocal(next);
    onDistribution?.(next);
  }
  useEffect(()=>{if(!distribution)onDistribution?.(local)},[distribution,local,onDistribution]);
  const domains=useMemo(()=>domainsFor(project,active.id,registered,!us),[project,active.id,registered,us]);
  const {primary,partner,options,metrics:own,observed}=useMemo(()=>coordinateValues(domains,active,chosen),[domains,active,chosen]);
  function binding(c:SequenceComponent){
    return registered?{componentId:c.id,chain:c.chainRole??c.label,label:project.candidates.find(v=>v.id===c.candidateId)?.label,sourceNote:'Registered sequence',embeddedPdb:undefined}:project.structures.find(s=>s.componentId===c.id);
  }
  const source=binding(active);
  const [,refresh]=useState(0);
  const input=!registered&&!us?tapInput(project,active.id):undefined;
  const model=input?.result;
  const distances=useMemo(()=>{
    const values=new Map<string,string>();
    if(!source?.embeddedPdb||!primary||options.length<2)return values;
    const chains=parsePdbText(source.embeddedPdb).residuesByChain;
    for(const d of options){
      let min=Infinity;
      const a=chains[primary.chain],b=chains[d.chain];
      if(a.length*b.length>1000000)continue;
      for(const u of a)for(const v of b)min=Math.min(min,Math.hypot(u.ca.x-v.ca.x,u.ca.y-v.ca.y,u.ca.z-v.ca.z));
      if(Number.isFinite(min))values.set(d.id,min.toFixed(1)+' Å');
    }
    return values;
  },[source?.embeddedPdb,options,primary]);
  const fallback=us?(primary?.role==='L'?'VL pI':'VH pI'):'Total CDR Length';
  const metrics=us?data?.metrics:tap?.distributions.map(m=>({...m,source:'Raybould et al. · TAP-2'}));
  const metric=metrics?.find(m=>m.metric===field)??metrics?.find(m=>m.metric===fallback)??metrics?.[0];
  const models=useMemo(()=>[...new Set([active.id,...visible])].flatMap((id,i)=>{
    const c=project.components.find(comp=>comp.id===id);
    const s=c&&binding(c);
    if(!c||!s)return [];
    const result=i===0?{primary,partner,metrics:own}:coordinateValues(domainsFor(project,c.id,registered,!us),c,'');
    return [{...result,source:s,color:registered?palette[project.candidates.findIndex(v=>v.id===c.candidateId)%palette.length]:sceneColors[i%sceneColors.length]}];
  }),[visible,project,active.id,primary,partner,own,registered,palette,us]);
  const entries=useCoordinateTap(project,models,us||!!input);
  const fv=entries[0]?.result;
  const structural=!us&&metric?.metric!=='Total CDR Length';
  const raw=structural&&!!fv;
  const modelNote=model?'TAP '+model.version+' · ABodyBuilder2 · '+model.model_version+' · '+model.pdb_sha256.slice(0,12)+' · 2024 reference, calculation versions may differ':fv?'TAP 2.0.1 · input Fv '+fv.pair+(fv.missing.length?' · incomplete coordinates':''):'';
  const shownMetrics=model?.metrics??fv?.metrics??own;
  const points=models.map(({primary,partner,metrics,source,color},i)=>{
    const coords=entries[i]?.result;
    if(coords&&structural)return {id:source.label+' · '+coords.pair+' · '+(coords.missing.length?'partial Fv':'input Fv'),
      value:coords.metrics.find(m=>m.metric===metric?.metric)?.value,color,componentId:source.componentId};
    const local=model&&source.componentId===active.id?model.metrics.find(m=>m.metric===metric?.metric&&m.unit===metric.unit):undefined;
    const calc=local??coords?.metrics.find(m=>m.metric===metric?.metric&&m.unit===metric.unit)??metrics.find(m=>m.metric===metric?.metric&&m.unit===metric.unit&&
      (!us||(metric.conditions===m.conditions&&'source' in metric&&metric.source===m.source)));
    const chain=local?'H+L':metric?.metric==='Total CDR Length'?source.chain+(partner?'+'+partner.chain:''):
      metric?.metric.startsWith('V'+primary?.role+' ')?source.chain:partner?.chain??source.chain;
    return {id:source.label+' · '+chain,value:calc?.value,color,componentId:source.componentId};
  });
  const value=points[0]?.value,calc=value!=null&&Number.isFinite(value);
  const marks:Array<{id:string;value?:number;color:string;componentId?:string;selectable?:boolean;selected?:boolean}>=
    points.flatMap((p,i)=>p.value!=null&&Number.isFinite(p.value)?[{...p,selectable:!!onPickComponent,selected:i===0}]:[]);
  const mark=metric?.members.find(m=>m.id===highlight);
  if(highlight&&mark)marks.push({id:highlight,value:mark.value,color:'#768496'});
  const point=value;
  const sorted=metric?.members.map(m=>m.value).sort((a,b)=>a-b)??[];
  const rank=!raw&&sorted.length&&point!=null&&Number.isFinite(point)?percentileRank(sorted,point):undefined;
  const interval=raw||!calc||point==null||!sorted.length?'':point<quantile(sorted,.05)?'Below P5':point>quantile(sorted,.95)?'Above P95':'Within P5–P95';
  const reason=!primary?'No complete variable domain · check sequence and coordinate gaps':!partner?(options.length?'Choose the partner chain':'Partner domain unavailable'):
    input?'Run the model for all five metrics':entries[0]?.error??'Checking Fv coordinates…';
  const unavailableReason=structural||!primary||!partner?reason:'No value for this metric';
  const cutoff95=sorted.length?metricText(metric!.metric,metric!.unit,quantile(sorted,.95),point==null?[]:[point]):undefined;
  const annotation=raw?(fv.missing.length?'Partial Fv':'Input Fv')+' · No model-based rank':calc?`${interval}${cutoff95===undefined?'':` · P95 cutoff ${cutoff95} ${metric?.unit??''}`}${rank===undefined?'':` · Rank P${rank}`}`:
    `Reference only · ${unavailableReason}`;
  const [exportError,setExportError]=useState(false);
  async function exportChart(format:'svg'|'png'){
    const svg=plotRoot.current?.querySelector('svg');
    if(!svg||!metric)return;
    const ns='http://www.w3.org/2000/svg';
    const out=document.createElementNS(ns,'svg');
    const provenance=[annotation,modelNote,rank!=null?'Rank: fraction at or below value, ties included':undefined,options.length>1&&partner?'User-selected pair · unverified':undefined,primary?.observed?'Sequence values from deposited PDB polymer':undefined,metric.source,metric.conditions,!us?tap?.dataset.version:undefined].filter(Boolean).join(' · ');
    const lines=provenance.match(/.{1,70}(?:\s|$)|.{1,70}/g)??[];
    const height=200+(marks.length+lines.length)*16;
    out.setAttribute('xmlns',ns);out.setAttribute('viewBox','0 0 460 '+height);
    out.setAttribute('width','920');out.setAttribute('height',String(height*2));
    const addText=(label:string,y:number)=>{
      const text=document.createElementNS(ns,'text');
      text.setAttribute('x','6');text.setAttribute('y',String(y));text.setAttribute('font-size','11');
      text.setAttribute('fill','#354b5e');text.textContent=label;out.appendChild(text);
    };
    addText(metric.metric+' · '+metric.unit+' · n='+metric.members.length,15);
    const chart=svg.cloneNode(true) as SVGSVGElement;
    chart.setAttribute('x','0');chart.setAttribute('y','23');chart.setAttribute('width','460');
    chart.setAttribute('height','160');chart.setAttribute('color','#354b5e');out.appendChild(chart);
    marks.forEach((m,i)=>addText(m.id+' · '+(m.value??'Unavailable'),196+i*16));
    lines.forEach((line,i)=>addText(line.trim(),196+(marks.length+i)*16));
    setExportError(false);
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)],{type:'image/svg+xml'}));
    try{
      const link=document.createElement('a');link.href=url;
      if(format==='png'){
        const img=new Image();img.src=url;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=920;canvas.height=height*2;
        const ctx=canvas.getContext('2d')!;
        ctx.fillStyle='white';ctx.fillRect(0,0,920,height*2);ctx.drawImage(img,0,0);
        link.href=canvas.toDataURL();
      }
      link.download=[us?'US':'TAP-2',metric.metric,source?.label,source?.chain,highlight].filter(Boolean).join('_')
        .replace(/[^a-zA-Z0-9._-]+/g,'-').slice(0,150)+'.'+format;link.click();
    }catch{setExportError(true)}
    finally{window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
  }
  useImperativeHandle(captureRef,()=>async()=>{
    const caption=metric
      ? [metric.metric,metric.unit,modelNote,options.length>1&&partner?'User-selected pair · unverified':undefined,primary?.observed?'PDB polymer sequence':undefined,metric.source,metric.conditions,'n='+metric.members.length,
          ...points.map(p=>p.id+' · '+(p.value==null?'Unavailable':String(p.value))),
          highlight ? 'Reference marker · '+highlight+' · '+(mark?.value??'Unavailable') : undefined,
          annotation,
          !us && tap ? [tap.dataset.title,tap.dataset.version].join(' · ') : undefined].filter(Boolean).join(' · ')
      : 'Reference distribution unavailable';
    const svg=plotRoot.current?.querySelector('svg');
    if(!metric||!svg)return {caption};
    return {png:await captureDistribution(svg,annotation),caption};
  });
  return <section className="pane-section reference-plots" id={embedded?undefined:'plots'}>
    <div className="pane-heading"><h1>Plots</h1>
      <div className="seg-group">{['Fv','US properties'].map((label,i)=>
        <button key={label} aria-pressed={us===!!i} onClick={()=>update({us:!!i,field:'',highlight:''})}>{label}</button>)}</div>
      <a href={(us?'?market=properties':'?tap=cohort')+(highlight?'&highlight='+encodeURIComponent(highlight):'')} target="_blank" rel="noreferrer">All ↗</a>
      <button type="button" title="Save reference PNG" disabled={!metric} onClick={()=>void exportChart('png')}>PNG</button>
      {exportError&&<small role="alert">Export unavailable</small>}
      {onToggleMaximize&&<PaneActions id="plots" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
        onExport={()=>void exportChart('svg')} exportLabel="Save reference plot SVG" disabled={!metric}/>}
    </div>
    {metric?<><div className="strip">
      <select aria-label="Reference metric" value={metric.metric} onChange={e=>update({field:e.target.value})}>
        {metrics?.map(m=><option key={m.metric}>{m.metric}</option>)}</select>
      <select aria-label="Highlight reference" value={highlight} onChange={e=>update({highlight:e.target.value})}>
        <option value="">Highlight reference…</option>
        {[...new Set(metrics?.flatMap(m=>m.members.map(v=>v.id)))].sort().map(n=><option key={n}>{n}</option>)}
      </select>
      {options.length>1&&<select aria-label="Partner chain" value={partner?.id??''} onChange={e=>update({chosen:e.target.value,owner:active.id})}>
        <option value="">Pair with…</option>{options.map(d=><option key={d.id} value={d.id}>{d.chain} · V{d.role} {distances.get(d.id)}</option>)}
      </select>}
    </div>
    {input&&<TapModel key={active.candidateId} input={input} onChange={()=>refresh(n=>n+1)}/>}
    {options.length>1&&<small>{partner?'User-selected pair · unverified':'Choose the partner chain'}</small>}
    {metrics&&<div className={us?'tap-five property-grid':'tap-five'} role="group" aria-label={us?'US properties':'TAP-2 metrics'}>
      <span>{source?.label} · {model?'TAP '+model.version:fv?modelNote:!primary?'Unavailable':!partner?'Single domain':primary.observed?'PDB sequence':'Calculated'}</span>
      {metrics.map(m=>{
        const result=shownMetrics.find(v=>v.metric===m.metric&&v.unit===m.unit&&
          (!us||('conditions' in v&&v.conditions===m.conditions&&'source' in v&&v.source===m.source)));
        const ref=m.members.find(v=>v.id===highlight)?.value;
        const short=m.metric==='Total CDR Length'?'CDR aa':m.metric.replace('CDR-vicinity ','').replace('Hydropathy (GRAVY)','GRAVY');
        return <button key={m.metric} aria-pressed={metric.metric===m.metric}
          title={m.metric+' · '+(result?result.value+' '+m.unit:!us&&m.metric!=='Total CDR Length'?reason:'Unavailable')}
          onClick={()=>update({field:m.metric})}>
          <b>{short}</b>
          <strong data-value={result?.value}>{metricText(m.metric,m.unit,result?.value,ref==null?[]:[ref])}</strong>
        </button>;
      })}
      {highlight&&<><span>Ref · {highlight}</span>{metrics.map(m=>
        <button key={m.metric} title={highlight+' · '+m.metric}
          onClick={()=>update({field:m.metric})}>{metricText(m.metric,m.unit,m.members.find(v=>v.id===highlight)?.value,shownMetrics.filter(v=>v.metric===m.metric).map(v=>v.value))}</button>)}</>}
    </div>}
    <div ref={plotRoot}>
      <div className="reference-interpretation" role="status">{annotation}

      </div>
      <MarketPlot metric={metric} marks={marks}
      onSelectMark={onPickComponent?i=>{const id=marks[i]?.componentId;if(id)onPickComponent(id)}:undefined}/></div>
    {!raw&&<details className="reference-method"><summary>Rank and interval method</summary>
      <small>Rank is the percentage of reference values at or below the target, including ties. It is rounded to the nearest integer and limited to P1–P99. The interval compares the target with the interpolated P5 and P95 cutoffs before display rounding. Ties can put a target within the interval even when its rank exceeds P95.</small>
    </details>}
    <CoordinateDetails result={fv}/>
    {model&&calc&&<small>TAP {model.version} · 2024 reference · versions may differ</small>}
    {!model&&!fv&&calc&&<small>Calculated · {us?'US reference':'TAP-2'}</small>}
    {!us&&!model&&!fv&&!structural&&(!options.length||partner)&&<small>{reason}</small>}
    {options.length>1&&<small>{registered?'Verify pair':'Verify partner in 3D'} · {primary?.chain} + {partner?.chain??'?'} {!!distances.size&&' · min Cα distance '+(distances.get(chosen)??'')} · pairing unverified</small>}
    {!registered&&observed.valid&&<details className="chain-properties" open={!calc}><summary>{source?.label} · {source?.chain} · observed chain ({active.sequence.length} aa)</summary>
      <small>{source?.sourceNote} · {primary?.observed?'Numbering from verified polymer correspondence · '+primary.seq.length+' aa':'Observed sequence only · no verified polymer projection'}</small>
      <span>{active.sequence.length} aa · whole observed chain pI {observed.theoreticalPi?.toFixed(2)??'—'} · {observed.molecularWeightDa.toFixed(0)} Da · GRAVY {observed.gravy.toFixed(2)}</span>
    </details>}
    </>:<p>{us?error||'Loading…':'TAP-2 unavailable or loading'}</p>}
  </section>
}
