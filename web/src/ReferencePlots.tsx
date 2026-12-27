import {sceneColors} from './domain/atlasScene';
import {percentileRank} from './domain/webviewData';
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
function domainsFor(project:ProjectDataset,componentId:string){
  const source=project.structures.find(s=>s.componentId===componentId);
  if(!source?.embeddedPdb)return [];
  const chains=parsePdbText(source.embeddedPdb).residuesByChain;
  const structures=project.structures.filter(s=>s.candidateId===source.candidateId &&
    s.embeddedPdb===source.embeddedPdb && chains[s.chain]?.map(r=>r.aa1).join('')===
      project.components.find(c=>c.id===s.componentId)?.sequence);
  return coordinateDomains({...project,structures},source.candidateId);
}

// Capture the distribution actually displayed, including its current marker in the caption.
async function captureDistribution(svg:SVGSVGElement):Promise<string>{
  const clone=svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
  clone.setAttribute('color','#354b5e');
  clone.setAttribute('width','920');
  clone.setAttribute('height','200');
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml'}));
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=920;canvas.height=200;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Canvas unavailable');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,920,200);
    ctx.drawImage(image,0,0,920,200);
    return canvas.toDataURL('image/png');
  }finally{URL.revokeObjectURL(url);}
}

export function ReferencePlots({tap,project,active,visible,captureRef,embedded=false,onDistribution,distribution,onPickComponent,isMaximized=false,onToggleMaximize}:{onDistribution?:(state:ReferenceDistributionState)=>void;distribution?:ReferenceDistributionState;onPickComponent?:(id:string)=>void;isMaximized?:boolean;onToggleMaximize?:()=>void;visible:string[];tap:TapReferencePackage|null;project:ProjectDataset;active:SequenceComponent;captureRef?:Ref<PanelCapture>;embedded?:boolean}){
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
  const domains=useMemo(()=>domainsFor(project,active.id),[project,active.id]);
  const {primary,partner,options,metrics:own,observed}=useMemo(()=>coordinateValues(domains,active,chosen),[domains,active,chosen]);
  const source=project.structures.find(s=>s.componentId===active.id);
  const fallback=us?(primary?.role==='L'?'VL pI':'VH pI'):'Total CDR Length';
  const metrics=us?data?.metrics:tap?.distributions.map(m=>({...m,source:'Raybould et al. · TAP-2'}));
  const metric=metrics?.find(m=>m.metric===field)??metrics?.find(m=>m.metric===fallback)??metrics?.[0];
  const models=useMemo(()=>[...new Set([active.id,...visible])].flatMap((id,i)=>{
    const c=project.components.find(comp=>comp.id===id);
    const s=project.structures.find(binding=>binding.componentId===id);
    if(!c||!s)return [];
    const result=i===0?{primary,partner,metrics:own}:coordinateValues(domainsFor(project,c.id),c,'');
    return [{...result,source:s,color:sceneColors[i%sceneColors.length]}];
  }),[visible,project,active.id,primary,partner,own]);
  const points=models.map(({primary,partner,metrics,source,color})=>{
    const calc=metrics.find(m=>m.metric===metric?.metric&&m.unit===metric.unit&&
      (!us||(metric.conditions===m.conditions&&'source' in metric&&metric.source===m.source)));
    const chain=metric?.metric==='Total CDR Length'?source.chain+(partner?'+'+partner.chain:''):
      metric?.metric.startsWith('V'+primary?.role+' ')?source.chain:partner?.chain??source.chain;
    return {id:source.label+' · '+chain,value:calc?.value,color};
  });
  const value=points[0]?.value,calc=value!=null;
  const marks:Array<{id:string;value?:number;color:string;selectable?:boolean;selected?:boolean}>=
    points.map((p,i)=>({...p,selectable:!!onPickComponent,selected:i===0}));
  const mark=metric?.members.find(m=>m.id===highlight);
  if(highlight)marks.push({id:highlight,value:mark?.value,color:'#768496'});
  const point=value;
  const rank=metric?.members.length&&point!=null&&Number.isFinite(point)?percentileRank(metric.members.map(m=>m.value).sort((a,b)=>a-b),point):undefined;
  function exportSvg(){
    const svg=plotRoot.current?.querySelector('svg');
    if(!svg||!metric)return;
    const ns='http://www.w3.org/2000/svg';
    const out=document.createElementNS(ns,'svg');
    const provenance=[primary?.observed?'Sequence values from deposited PDB polymer':undefined,metric.source,metric.conditions,!us?tap?.dataset.version:undefined].filter(Boolean).join(' · ');
    const lines=provenance.match(/.{1,70}(?:\s|$)|.{1,70}/g)??[];
    const height=140+(marks.length+lines.length)*16;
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
    chart.setAttribute('height','100');chart.setAttribute('color','#354b5e');out.appendChild(chart);
    marks.forEach((m,i)=>addText(m.id+' · '+(m.value??'Unavailable'),136+i*16));
    lines.forEach((line,i)=>addText(line.trim(),136+(marks.length+i)*16));
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)],{type:'image/svg+xml'}));
    const link=document.createElement('a');link.href=url;link.download='Reference plot.svg';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  useImperativeHandle(captureRef,()=>async()=>{
    const caption=metric
      ? [metric.metric,metric.unit,primary?.observed?'PDB polymer sequence':undefined,metric.source,metric.conditions,'n='+metric.members.length,
          ...points.map(p=>p.id+' · '+(p.value==null?'Unavailable':String(p.value))),
          highlight ? 'Reference marker · '+highlight+' · '+(mark?.value??'Unavailable') : undefined,
          rank===undefined?undefined:'P'+rank,
          !us && tap ? [tap.dataset.title,tap.dataset.version].join(' · ') : undefined].filter(Boolean).join(' · ')
      : 'Reference distribution unavailable';
    const svg=plotRoot.current?.querySelector('svg');
    if(!metric||!svg)return {caption};
    return {png:await captureDistribution(svg),caption};
  });
  return <section className="pane-section reference-plots" id={embedded?undefined:'plots'}>
    <div className="pane-heading"><h1>Plots</h1>
      <div className="seg-group">{['TAP-2','US properties'].map((label,i)=>
        <button key={label} aria-pressed={us===!!i} onClick={()=>update({us:!!i,field:'',highlight:''})}>{label}</button>)}</div>
      <a href={(us?'?market=properties':'?tap=cohort')+(highlight?'&highlight='+encodeURIComponent(highlight):'')} target="_blank" rel="noreferrer">All ↗</a>
      {onToggleMaximize&&<PaneActions id="plots" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
        onExport={exportSvg} exportLabel="Save reference plot SVG" disabled={!metric}/>}
    </div>
    {metric?<><div className="strip">
      <select aria-label="Reference metric" value={metric.metric} onChange={e=>update({field:e.target.value})}>
        {metrics?.map(m=><option key={m.metric}>{m.metric}</option>)}</select>
      <select aria-label="Highlight reference" value={highlight} onChange={e=>update({highlight:e.target.value})}>
        <option value="">Antibody…</option>
        {[...new Set(metrics?.flatMap(m=>m.members.map(v=>v.id)))].sort().map(n=><option key={n}>{n}</option>)}
      </select>
      {options.length>1&&<select aria-label="Partner chain" value={partner?.id??''} onChange={e=>update({chosen:e.target.value})}>
        <option value="">Pair with…</option>{options.map(d=><option key={d.id} value={d.id}>{d.chain} · V{d.role}</option>)}
      </select>}
    </div>
    {!us&&metrics&&<div className="tap-five" role="group" aria-label="TAP-2 metrics">
      <span>{source?.label} · {primary?.observed?'PDB sequence':'Calculated'}</span>
      {metrics.map(m=><button key={m.metric} aria-pressed={metric.metric===m.metric} title={m.metric+(m.metric==='Total CDR Length'?' · calculated for complete VH + VL':' · published references only')}
        onClick={()=>update({field:m.metric})}>
        <b>{m.metric==='Total CDR Length'?'CDR aa':m.metric.replace('CDR-vicinity ','')}</b>
        <strong>{own.find(v=>v.metric===m.metric&&v.unit===m.unit)?.value??'—'}</strong>
      </button>)}
      {highlight&&<><span>Ref · {highlight}</span>{metrics.map(m=>
        <button key={m.metric} title={'TAP-2 reference · '+highlight+' · '+m.metric}
          onClick={()=>update({field:m.metric})}>{m.members.find(v=>v.id===highlight)?.value??'—'}</button>)}</>}
    </div>}
    <div ref={plotRoot}><MarketPlot metric={metric} marks={marks}
      onSelectMark={onPickComponent?i=>{if(models[i])onPickComponent(models[i].source.componentId)}:undefined}/></div>
    {rank!==undefined&&<small title="Fraction at or below this value, rounded and limited to P1–P99">{source?.label} · P{rank}</small>}
    <small>{calc?'Calculated · '+(us?'US reference':'TAP-2') :!us&&metric.metric!=='Total CDR Length'?'Reference only · requires TAP structural model':!primary?'No complete variable domain':!partner?'Choose the partner chain from this complex':'Unavailable'}</small>
    {!us&&<small>CDR length · VH + VL · Other four metrics · published reference only</small>}
    {options.length>1&&<small>Verify partner in 3D · {primary?.chain} + {partner?.chain??'?'}</small>}
    {observed.valid&&<details className="chain-properties" open={!calc}><summary>{source?.label} · {source?.chain} · observed chain ({active.sequence.length} aa)</summary>
      <small>{source?.sourceNote} · {primary?.observed?'Numbering from verified polymer correspondence · '+primary.seq.length+' aa':'Observed sequence only · no verified polymer projection'}</small>
      <span>{active.sequence.length} aa · whole observed chain pI {observed.theoreticalPi?.toFixed(2)??'—'} · {observed.molecularWeightDa.toFixed(0)} Da · GRAVY {observed.gravy.toFixed(2)}</span>
    </details>}
    </>:<p>{us?error||'Loading…':'TAP-2 unavailable or loading'}</p>}
  </section>
}
