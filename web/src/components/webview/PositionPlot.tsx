import {profileRegions} from '../../domain/translationTrack';
import './PositionPlot.css';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import {dnaMass} from '../../domain/chainTable';
import {series,structureSeries,type Series} from '../../domain/positionSeries';
import {boundStructure} from '../../domain/candidateSelection';
import {coordinateSource} from '../../domain/coordinateSource';
import {getCodingSequence,translateDna} from '../../domain/sequenceTools';
import {codingTriplets,type Host} from '../../domain/codonReadout';
import type {ProjectDataset,SequenceComponent} from '../../domain/webviewTypes';
import type {PanelCapture} from '../../domain/observationCard';
import {saveLocalText} from '../../DecisionPanel';
import {PaneActions} from './PaneActions';
import {csvCell} from '../../domain/receiptReview';

const graphMargin={l:46,r:12,b:43,t:10};

function CdsTrack({component,range,position}:{component:SequenceComponent;range:[number,number];position:number}){
  // Use annotation coordinates, not concatenated CDS indices: preserve gaps and origin crossings.
  const segments=(component.features??[]).filter(f=>f.type==='CDS').flatMap(f=>{
    const spans=f.intervals??[[f.start,f.end]];
    return spans.filter(([a,b])=>Number.isInteger(a)&&Number.isInteger(b)&&a>=1&&b>=a&&b<=component.sequence.length)
      .map(([start,end])=>({start,end,strand:f.strand,verified:f.translationVerified}));
  });
  if(!segments.length)return null;
  const percent=(x:number)=>100*(x-range[0])/(range[1]-range[0]);
  const marker=percent(position);
  return <div className="cds-track" aria-label={component.label+' · CDS'} role="group"
    style={{marginLeft:graphMargin.l,marginRight:graphMargin.r}}>
    {segments.map(({start,end,strand,verified},i)=>{
      const from=Math.max(0,percent(start-.5)),to=Math.min(100,percent(end+.5));
      if(to<=from)return null;
      const label='CDS '+start+'–'+end+' nt'+(strand===-1?' · reverse':strand===1?' · forward':'')+(verified?'':' · translation unverified');
      return <span className="cds-segment" key={i} role="img" aria-label={label} title={label}
        style={{left:from+'%',width:(to-from)+'%',borderStyle:verified?'solid':'dashed'}}>
        {strand===-1?'← ':''}CDS{strand===1?' →':''}
      </span>;
    })}
    {marker>=0&&marker<=100&&<i style={{left:marker+'%'}}/>}
  </div>;
}

type Trace={id:string;name:string;values:Series;error?:string};
type Props={scheme:import('../../domain/webviewTypes').NumberingScheme;colors:string[];project:ProjectDataset;active:SequenceComponent;other?:SequenceComponent;structural:boolean;
  metric:string;width:number;host:Host;setMetric:(s:string)=>void;setWidth:(n:number)=>void;
  position:number;move:(pos:number)=>void;captureRef:React.Ref<PanelCapture>;maximize:()=>void;maximized:boolean};
export function PositionPlot({scheme,colors,project,active,other,structural,metric,width,host,setMetric,setWidth,position,move,captureRef,maximize,maximized}:Props){
  const dna=active.kind==='DNA';
  const types=structural?['Static SAP','SASA','B-factor']:dna?['GC%','%MinMax','Ambiguity','Run length']:['Hydropathy','Charge'];
  const field=types.includes(metric)?metric:types[0];
  const windowed=['GC%','%MinMax','Hydropathy','Charge'].includes(field);
  const unit=field==='%MinMax'?'codons':dna?'nt':'aa';
  const size=windowed?width:1;
  const inputs=useMemo(()=>({project,active,other,structural,field,size,host}),[project,active,other,structural,field,size,host]);
  const regions=useMemo(()=>[active,...(other&&other.id!==active.id&&other.kind===active.kind?[other]:[])]
    .map(c=>profileRegions(project,c,scheme)),[active,other,project,scheme]);
  const bands=regions[0].spans;
  const [out,show]=useState<{inputs:typeof inputs;rows:Trace[]}>();
  const rows=out?.inputs===inputs?out.rows:undefined;
  const [range,setRange]=useState<[number,number]>([.5,active.sequence.length+.5]);
  const chart=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let live=true;
    async function trace(c:SequenceComponent):Promise<Trace>{
      const b=boundStructure(project.structures,c);
      const name=(project.candidates.find(k=>k.id===c.candidateId)?.label??c.candidateId)+' · '+(structural?b?.chain??c.label:c.label);
      try{
        if(structural&&!b)throw Error('No coordinates');
        const values=structural?structureSeries((await coordinateSource(b!)).text,c,b!.chain,field):series(c,field,size,host);
        if(!values.some(v=>v!=null))throw Error(field==='%MinMax'?'Check verified CDS and window':'No mapped values');
        return {id:c.id,name,values};
      }catch(e){return {id:c.id,name,values:[],error:e instanceof Error?e.message:'Unavailable'}}
    }
    void Promise.all([active,...(other&&other.id!==active.id&&other.kind===active.kind?[other]:[])].map(trace))
      .then(rows=>{if(live)show({inputs,rows})});
    return ()=>{live=false};
  },[inputs]);
  const caption=[field,windowed?size+' '+unit:'',field==='%MinMax'?host+' · Kazusa':'',...(rows??[]).map(r=>r.name)].filter(Boolean).join(' · ');
  const plotted=rows?.some(r=>r.values.length);
  const click=useRef(move);click.current=move;
  useEffect(()=>{
    const el=chart.current;
    if(!el||!rows||!plotted)return;

    const data:Plotly.Data[]=rows.map((r,i)=>({
      type:'scatter',mode:'lines',name:r.name,y:r.values as number[],x0:1,dx:1,connectgaps:false,
      line:{color:colors[i],width:1.8,dash:i===0?'solid':'dash'},text:regions[i].labels,hovertemplate:'%{x} %{text} · %{y:.4g}<extra></extra>'}));
    const color=getComputedStyle(el).color;
    const layout:Partial<Plotly.Layout>={margin:graphMargin,paper_bgcolor:'transparent',plot_bgcolor:'transparent',
      showlegend:false,font:{color,size:11},hovermode:'x',dragmode:'zoom',
      xaxis:{title:{text:(dna?'nt':'aa')+(rows.length>1?' · unaligned':'')},gridcolor:'#8299aa33',range:[.5,active.sequence.length+.5]},
      yaxis:{gridcolor:'#8299aa33',zerolinecolor:'#8899aa',autorange:true},
      uirevision:active.id+field};
    let live=true;
    void Plotly.react(el,data,layout,{displayModeBar:false,responsive:true,doubleClick:'reset'}).then(g=>{
      if(!live)return;
      const syncRange=()=>{
        if(!live)return;
        const bounds=g.layout.xaxis?.range;
        const left=Number(bounds?.[0]),right=Number(bounds?.[1]);
        if(Number.isFinite(left)&&Number.isFinite(right)&&right>left)
          setRange(old=>old[0]===left&&old[1]===right?old:[left,right]);
      };
      syncRange();
      g.on('plotly_relayout',syncRange);
      g.on('plotly_click',e=>{
        const x=Math.round(Number(e.points[0]?.x));
        if(x>=1&&x<=active.sequence.length)click.current(x);
      });
    });
    const resize=new ResizeObserver(()=>{if(el.clientWidth&&el.clientHeight)void Plotly.Plots.resize(el)});
    resize.observe(el);
    return ()=>{live=false;resize.disconnect();Plotly.purge(el)};
  },[regions,rows,plotted,active,field,dna,colors[0],colors[1]]);
  useEffect(()=>{
    if(chart.current&&plotted)void Plotly.relayout(chart.current,{shapes:[...bands.map((b):Partial<Plotly.Shape>=>({
      type:'rect',xref:'x',yref:'paper',x0:b.start-.5,x1:b.end+.5,y0:0,y1:1,
      fillcolor:b.name.startsWith('CDR')?'rgba(223,87,148,.20)':'rgba(110,148,194,.09)',layer:'below',line:{width:0}
    })),{type:'line',xref:'x',yref:'paper',x0:position,x1:position,y0:0,y1:1,line:{color:'#b783ed',dash:'dot',width:2}}]});
  },[regions,rows,position,plotted,colors[0],colors[1]]);
  React.useImperativeHandle(captureRef,()=>async()=>({caption,png:plotted&&chart.current?await Plotly.toImage(chart.current,{format:'png',width:900,height:450}):undefined}));
  function download(){
    const lines=[['component','label','position','axis','metric','window','window_unit','reference','value','scheme','region']];
    for(const [t,r] of (rows??[]).entries())r.values.forEach((v,i)=>lines.push([r.id,r.name,String(i+1),dna?'nt':'aa',field,windowed?String(size):'',windowed?unit:'',field==='%MinMax'?'Kazusa · '+host:'',v==null?'':String(v),scheme.toUpperCase(),regions[t].labels[i]??'']));
    saveLocalText('profile.csv','\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv');
  }
  const marker=(position-range[0])/(range[1]-range[0]);
  return <section className="pane-section pos-profile" id="plots">
    <div className="profile-toolbar">
      <div className="seg-group profile-metrics" role="group" aria-label="Profile metric">
        {(dna?types.slice(0,2):types).map(t=><button type="button" key={t} title={'Plot '+t+' by position'} aria-pressed={t===field} onClick={()=>setMetric(t)}>{t}</button>)}
        {dna&&<select aria-label="More DNA metrics" value={types.indexOf(field)>1?field:''} onChange={e=>setMetric(e.target.value)}>
          <option value="" disabled>More</option>
          {types.slice(2).map(t=><option key={t}>{t}</option>)}
        </select>}
      </div>
      {windowed&&<select aria-label="Window" title={"Sliding window in "+unit} value={size} onChange={e=>setWidth(+e.target.value)}>
        {[1,3,5,9,11,15,17,18,21,25,31,51,101].filter(w=>w!==18||field==='%MinMax').map(w=><option key={w} value={w}>{w} {unit}</option>)}</select>}
      <PaneActions id="plots" isMaximized={maximized} onToggleMaximize={maximize} onExport={download} exportLabel="Download profile CSV" disabled={!plotted}/>
    </div>
    <div className="profile-key">{rows?.map((r,i)=><span key={r.id} title={r.id}><b style={{color:colors[i]}}>{i===0?'━':'╍'}</b> {r.name} {regions[i].labels[position-1]} · {r.error??(r.values[position-1]==null?'—':Number(r.values[position-1]!.toFixed(3)))}</span>)??'Loading…'}</div>
    {plotted&&bands.length>0&&<div className="profile-regions" role="group" aria-label="Active sequence regions">
      <small>{scheme.toUpperCase()}</small>
      {bands.map(b=><button type="button" key={b.start} data-cdr={b.name.startsWith('CDR')}
        aria-pressed={position>=b.start&&position<=b.end}
        title={active.label+' · '+b.name+' · '+b.start+'–'+b.end+(dna?' nt':' aa')}
        onClick={()=>move(Math.floor((b.start+b.end)/2))}>{b.name}</button>)}
    </div>}
    <div ref={chart} className="profile-graph"/>
    <div className="profile-key profile-cursor" style={{marginLeft:graphMargin.l,marginRight:graphMargin.r,justifyContent:marker>.5?'start':'end'}}>
      <span style={{left:`clamp(30px, ${marker*100}%, 100% - 30px)`}}>{marker<0?'← ':''}{position} {dna?'nt':'aa'}{marker>1?' →':''}</span>
      <details><summary>Method</summary><small>{bands.length>0&&"Shading follows the active sequence. Region at the center position, windows may cross boundaries. " }{{'GC%':'IUPAC fractional GC · ends clipped or wrapped for circular DNA','%MinMax':'Kazusa · complete CDS windows · stop excluded · even windows use the right center (10 of 18)',Hydropathy:'Mean Kyte–Doolittle',Charge:'Mean charge at pH 7.4 (e)','Static SAP':'Static SAP · selected chain only',SASA:'Solvent-accessible area (Å²) · first model · 1.4 Å probe','B-factor':'Deposited Cα B column · meaning depends on source',Ambiguity:'1 = non-ACGT', 'Run length':'Identical consecutive bases (nt)'}[field]}</small></details>
    </div>
    {dna&&plotted&&<CdsTrack component={active} range={range} position={position}/>}
  </section>
}

export function CodonCounts({component,host}:{component:SequenceComponent;host:Host}){
  const triplets=codingTriplets(getCodingSequence(component));
  const counts=new Map<string,number>();
  for(const t of triplets)counts.set(t,(counts.get(t)??0)+1);
  const mass=dnaMass(component.sequence,!!component.circular);
  const [ng,input]=useState(''),[volume,setVolume]=useState('');
  const mol=mass&&Number(ng)>0&&Number.isFinite(Number(ng))?Number(ng)*1e-9/mass:null;
  return <details className="codon-counts"><summary>DNA details</summary>
    <small>Kazusa · {host} · {host==='Human'?'93,487':host==='Mouse'?'53,036':'331'} CDS · species reference</small>
    <div>dsDNA · {mass?Math.round(mass).toLocaleString('en-US')+' Da':'—'} · {component.circular?'closed':'5′ phosphate'}</div>
    {mass!=null&&<div>
      <input type="number" min="0" placeholder="ng" aria-label="DNA mass in ng" value={ng} onChange={e=>input(e.target.value)}/> ng
      <input type="number" min="0" placeholder="µL" aria-label="Volume in µL" value={volume} onChange={e=>setVolume(e.target.value)}/> µL
      {mol!=null&&<span> · {(mol*6.02214076e23).toPrecision(4)} copies
        {Number(volume)>0?' · '+(mol*1e15/Number(volume)).toPrecision(4)+' nM':''}</span>}
    </div>}
    {triplets.length?<table><thead><tr><th>AA</th><th>Codon</th><th>n</th><th>/1,000</th></tr></thead>
      <tbody>{[...counts].sort().map(([t,n])=><tr key={t}><td>{translateDna(t)}</td><td>{t}</td><td>{n}</td><td>{(n*1000/triplets.length).toFixed(1)}</td></tr>)}</tbody></table>:<small>Verified CDS required</small>}
  </details>;
}
