import {ChartColumn, SlidersHorizontal} from 'lucide-react';
import {metricText} from '../../domain/metricDisplay';
import {sceneColors} from '../../domain/atlasScene';
import {readInspectionPlot} from '../../domain/workspaceSelection';
import { MarketReference } from '../../Market';
import type { PanelCapture } from '../../domain/observationCard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import { getCandidatePalette } from './AntibodiesPane';
import { candidateType, PaneActions, PlotHeader } from './PaneActions';
import { MeasurementSourceRows } from './MeasurementSourceRows';
import { availableAxes, axisContextKey, axisContexts, axisKey, measurementPlotTrace, type MeasurementAxis } from '../../domain/measurementPlotTrace';
import './PlotsPane.css';
import {
  classifyTapValue,
  findComparableTapDistribution,
  getMetricGlossaryEntry,
  groupMeasurementsByContext,
  isIndividualMeasurement,
  measurementContextKey,
  percentileRank,
  quantile,
  sortedDistributionValues,
  measurementSeries,
  tapBarRange,
} from '../../domain/webviewData';
import type {
  MeasureViewMode,
  ProjectDataset,
  SequenceComponent,
  TapReferencePackage,
} from '../../domain/webviewTypes';
import {PositionPlot,CodonCounts} from './PositionPlot';
import {hosts,type Host} from '../../domain/codonReadout';
import type {PlotSource,PlotPrefs} from '../../domain/workspaceSelection';
import {coordinateValues} from '../../domain/atlasValues';
import {mappedCodon} from '../../domain/sequenceTools';
import {useCoordinateTap} from '../../CoordinateTap';
import { domainsFor,ReferencePlots } from '../../ReferencePlots';

import type { PlotView } from '../../domain/workspaceSelection';
import { canUseLogScale, issueDescription, shouldSuggestLogY, valueIssue, type PlotIssue } from '../../domain/plotValueState';

interface PlotsPaneProps {
  scheme?:import('../../domain/webviewTypes').NumberingScheme;
  switchMolecule?:(kind:'DNA'|'AA')=>void;
  quickMetrics?:string[];
  dnaDetails?:React.ReactNode;
  position?:number;move?:(pos:number)=>void;other?:SequenceComponent;
  chainData?: ProjectDataset;
  summaryX?:string;onSummaryX?:(name:string)=>void;
  chainMetric?: string;
  onChainMetric?: (name:string)=>void;
  plotChains?: boolean;
  onPlotChains?: (value:boolean)=>void;
  captureRef?: React.Ref<PanelCapture>;
  atlas?: { active: SequenceComponent; visible: string[]; registered?:boolean; locked?:boolean };
  inspectionState?: InspectionPlotState;
  onInspectionChange?: (state: InspectionPlotState) => void;
  onPickComponent?: (id: string) => void;
  project: ProjectDataset;
  selectedCandidateId: string;
  selectedMetric: string;
  initialView?: PlotView;
  referenceWarning: string;
  referenceDigest?: string;
  replacement?: string;
  onReplaceReference: () => void;
  onViewChange: (view: PlotView) => void;
  theme: 'light' | 'dark';
  tapReference: TapReferencePackage | null;
  isMaximized: boolean;
  onChangeMetric: (metric: string) => void;
  onSelectCandidate: (candidateId: string) => void;
  onOpenImport?: () => void;
  onOpenRecords: () => void;
  onOpenReference: () => void;
  onToggleMaximize: () => void;
}

type InspectionPlotState = import('../../domain/workspaceSelection').InspectionPlotState;

function shortMetricLabel(metric: string): string {
  return getMetricGlossaryEntry(metric).shortLabel;
}

function compactMetricLabel(metric: string): string {
  return getMetricGlossaryEntry(metric).compactLabel;
}

type CandidateValues = ReturnType<typeof measurementSeries>;
type CandidateValue = NonNullable<CandidateValues[number]['value']>;

function valueBasis(value: CandidateValue): string {
  return value.basis === 'Individual' ? 'Single record' : `${value.basis} · n=${value.n ?? 'unknown'}`;
}

type ContextIssue = PlotIssue | 'other context';
type ValueMode = 'individual' | 'summary' | 'candidate';
type MetricAvailability = Map<string, Set<string>>;

// A candidate can have a record for the metric without having one in the
// selected context. Keep that distinction without combining contexts.
function contextIssue(candidate: CandidateValues[number] | undefined, mode: ValueMode,
  metric: string, available: MetricAvailability, candidateId = candidate?.cand.id): ContextIssue | null {
  const issue = valueIssue(candidate, mode);
  return issue === 'missing' && candidateId && available.get(metric)?.has(candidateId)
    ? 'other context' : issue;
}

function measurementCounts(
  entries: Array<{ candidate: CandidateValues[number]; metric: string }>,
  mode: 'individual' | 'summary' | 'candidate' | 'profile' | 'paired',
  available: MetricAvailability,
  xCandidates?: CandidateValues,
  xMetric = ''
) {
  let shown = 0, missing = 0, other = 0, excluded = 0, ambiguous = 0;
  entries.forEach(({candidate, metric}, idx) => {
    const issues = [
      contextIssue(candidate, mode === 'individual' || mode === 'summary' ? mode : 'candidate', metric, available),
      ...(mode === 'paired' ? [contextIssue(xCandidates?.[idx], 'candidate', xMetric, available, candidate.cand.id)] : [])
    ];
    if (issues.includes('missing')) missing++;
    else if (issues.includes('other context')) other++;
    else if (issues.includes('no individual readings') || issues.includes('no summary')) excluded++;
    else if (issues.includes('ambiguous')) ambiguous++;
    else shown += mode === 'individual' ? candidate.individuals.length : 1;
  });
  const unit = { individual: 'reading', summary: 'summary', candidate: 'candidate', profile: 'value', paired: 'pair' }[mode];
  const label = shown === 1 ? unit : mode === 'summary' ? 'summaries' : unit + 's';
  const otherLabel = mode === 'profile' ? (other === 1 ? 'value' : 'values') : (other === 1 ? 'candidate' : 'candidates');
  const caption = [`${shown} ${label}`, other && `${other} ${otherLabel} in other contexts`,
    excluded && `${excluded} ${mode === 'summary' ? 'raw only' : 'summary only'}`,
    ambiguous && `${ambiguous} ambiguous`, missing && `${missing} missing`].filter(Boolean).join(' · ');
  return { caption, shown };
}

function contextIssueDescription(issue: ContextIssue, metric: string) {
  return issue === 'other context' ? `Records exist for ${metric} in other measurement contexts` : issueDescription(issue, metric);
}



function computeHistogramBins(values: number[], numBins = 22) {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ center: min, start: min - 0.5, end: max + 0.5, count: values.length }];
  }
  const isIntegerLike = max - min < 32 && values.every(Number.isSafeInteger);
  if (isIntegerLike) {
    const bins: Array<{ center: number; start: number; end: number; count: number }> = [];
    for (let v = min; v <= max; v++) {
      bins.push({ center: v, start: v - 0.5, end: v + 0.5, count: 0 });
    }
    for (const v of values) {
      const b = bins[v - min];
      if (b) b.count++;
    }
    return bins;
  }

  const step = (max - min) / numBins;
  const bins = Array.from({ length: numBins }, (_, i) => ({
    center: min + (i + 0.5) * step,
    start: min + i * step,
    end: min + (i + 1) * step,
    count: 0,
  }));
  for (const v of values) {
    const idx = Math.min(numBins - 1, Math.max(0, Math.floor((v - min) / step)));
    bins[idx].count++;
  }
  return bins;
}

const dnaPresets={
  Overview:['Full GC','CAI','GC3','DNA length'],
  CDS:['CDS GC','GC1','GC2','GC3'],
  Bases:['A count','C count','G count','T count'],
  Physical:['DNA length','dsDNA mass','Ambiguous','Full GC']
};
const aaPresets={
  Overview:['Chain length','Chain mass','Chain pI','Chain GRAVY'],
  Charge:['Chain pI','Charge pH 7.4','Chain GRAVY','Aromatic']
};
const quickLabels:Record<string,string>={'Full GC':'GC%','DNA length':'Length','Chain length':'Length','Chain mass':'Mass','Chain pI':'pI','Chain GRAVY':'GRAVY','Charge pH 7.4':'Charge','dsDNA mass':'Mass'};

export const PlotsPane: React.FC<PlotsPaneProps> = props => {
  const [local, setLocal] = useState<InspectionPlotState>(()=>({
    mode:props.atlas&&props.project.inspection?.distribution&&!props.project.measurements.length?'reference':'measurements',
    distribution:readInspectionPlot({mode:'reference',distribution:props.project.inspection?.distribution!})?.distribution??{us:false,field:'',highlight:'',chosen:''},
  }));
  const inspection=props.inspectionState??local;
  function update(next:InspectionPlotState){
    if(!props.inspectionState)setLocal(next);
    props.onInspectionChange?.(next);
  }
  const a=props.atlas;
  const palette=getCandidatePalette(props.theme);
  const colors=[a?.active,props.other].map(c=>{
    if(!c)return '#8292a1';
    if(a&&!a.registered)return sceneColors[a.visible.indexOf(c.id)]??'#8292a1';
    return palette[props.project.candidates.findIndex(k=>k.id===c.candidateId)%palette.length];
  });
  const p=inspection.prefs??{},dna=a?.active.kind==='DNA';
  const [header,setHeader]=useState<HTMLDivElement|null>(null);
  const presets:Record<string,string[]>=dna?dnaPresets:aaPresets;
  const requested=(dna?p.dnaPreset:p.aaPreset)??'Overview';
  const preset=Object.hasOwn(presets,requested)?requested:'Overview';
  const previousKind=useRef(a?.active.kind);
  useEffect(()=>{
    const changed=previousKind.current!==a?.active.kind;
    previousKind.current=a?.active.kind;
    if(changed&&(!p.source||(p.source==='structure'&&dna)||(p.source==='tap'&&!protein)))select('sequence');
  },[a?.active.kind]);
  const species=p.species??'Human';
  const linked=(c:SequenceComponent)=>c.kind==='AA'?c:props.project.components.find(t=>t.id===c.linkedProteinComponentId&&mappedCodon(c,t,1));
  const protein=a&&linked(a.active);
  const counterpart=props.other&&linked(props.other);
  const canStructure=!!protein&&props.project.structures.some(s=>s.componentId===protein.id);
  let source:PlotSource=p.source??(props.plotChains?'sequence':inspection.mode==='reference'&&!dna?'tap':
    dna||!props.project.measurements.length?'sequence':'assay');
  if(!a)source='assay';
  if((source==='tap'&&!protein)||(source==='structure'&&(!canStructure||dna)))source='sequence';
  const reference=source==='tap';
  const sequence=source==='sequence',structure=source==='structure';
  const profile=structure||(sequence&&(dna?!p.dnaSummary:!!p.aaProfile));
  const current=reference?'reference':'measurements';
  function patch(change:PlotPrefs){
    update({...inspection,mode:current,prefs:{...p,source,...change}});
  }
  function select(next:PlotSource){
    props.onPlotChains?.(next==='sequence');
    update({mode:next==='tap'?'reference':'measurements',distribution:inspection.distribution,prefs:{...p,source:next}});
  }
  function molecule(kind:'DNA'|'AA'){
    if(dna!==(kind==='DNA'))props.switchMolecule?.(kind);
    select('sequence');
  }
  const capture=useRef<PanelCapture>(null);
  const measurementCapture=useRef<PanelCapture>(null);
  const referenceCapture=useRef<PanelCapture>(null);
  React.useImperativeHandle(props.captureRef,()=>async()=>{
    const chosen=reference?referenceCapture.current:source==='assay'?measurementCapture.current:capture.current;
    return chosen?chosen():{caption:'Plot unavailable'};
  });
  const field=structure?p.structureField??'Static SAP':dna?p.dnaField??'GC%':p.aaField??'Hydropathy';
  const widthKey=field==='%MinMax'?'codonWidth':dna?'gcWidth':'aaWidth';
  const width=p[widthKey]??(field==='%MinMax'?18:dna?25:9);
  const summary=sequence&&!profile;
  const pairInputs=useMemo(()=>{
    if(!summary||dna||!a)return [];
    const selected=new Set([a.active.id,...a.visible]);
    const seen=new Set<string>();
    return [...selected].flatMap(id=>{
      const c=props.project.components.find(t=>t.id===id);
      if(!c||seen.has(c.candidateId))return [];
      seen.add(c.candidateId);
      const {primary,partner}=coordinateValues(domainsFor(props.project,id,a.registered,true),c,
        id===a.active.id?inspection.distribution.chosen:'');
      return [{primary,partner,candidateId:c.candidateId}];
    });
  },[summary,dna,a?.active.id,a?.visible.join('|'),a?.registered,props.project,inspection.distribution.chosen]);
  const scores=useCoordinateTap(props.project,pairInputs,!pairInputs.length);
  const combined=useMemo(()=>{
    if(!props.chainData||!summary)return;
    const measurements=[...props.chainData.measurements];
    scores.forEach((entry,i)=>{
      const r=entry?.result;
      if(!r)return;
      for(const m of r.metrics){
        const candidateId=pairInputs[i].candidateId;
        measurements.push({...m,id:'coord-'+candidateId+'-'+m.metric,candidateId,kind:'CALC',
          metric:'Fv · '+m.metric,conditions:r.missing.length?'Partial Fv':'Input Fv',source:'TAP 2.0.1 · input coordinates',sample:r.source+' · '+r.pair});
      }
    });
    // Preserve assay context and replicate grouping, and keep generated rows out of saved measurements.
    const names=new Set(measurements.map(m=>m.metric));
    for(const m of props.project.measurements){
      if(m.kind==='CALC'||(dna&&/^(CDR-vicinity |Total CDR Length|SFvCSP|Chain |VH |VL )/.test(m.metric)))continue;
      measurements.push(names.has(m.metric)?{...m,metric:'Assay · '+m.metric}:m);
    }
    return {...props.chainData,measurements};
  },[props.chainData,props.project,summary,scores,pairInputs,dna]);
  const wanted=dna?p.dnaMetric:p.aaMetric;
  const y=combined?.measurements.some(m=>m.metric===wanted)?wanted!:combined?.defaultMetric??'';
  const hasDna=dna||!!a?.active.linkedCodingComponentId;
  return <PlotHeader.Provider value={header}><div className="plot-mode-container">
    <div className="plot-mode-switch">
      <div className="pane-heading plot-header"><h1 id="plotsTitle"><ChartColumn className="pane-symbol" size={15} aria-hidden="true"/>Plots</h1><div ref={setHeader}/></div>
      {a&&<div className="seg-group plot-source" role="group" aria-label="Plot source">
        <button title={hasDna?"Show DNA properties":"No linked DNA"} disabled={!hasDna} aria-pressed={sequence&&dna} onClick={()=>molecule('DNA')}>DNA</button>
        <button title={dna&&!a.active.linkedProteinComponentId?"No linked protein":"Show protein properties"} disabled={dna&&!a.active.linkedProteinComponentId} aria-pressed={sequence&&!dna} onClick={()=>molecule('AA')}>Protein</button>
        <button title="TAP-2, reference distributions and structure profiles" disabled={!protein} aria-pressed={reference||structure} onClick={()=>{if(!structure&&!reference)select('tap')}}>Structure</button>
        <button title="Plot assay measurements" disabled={a.locked} aria-pressed={source==='assay'} onClick={()=>select('assay')}>Assay</button>
      </div>}
      {a&&source!=='assay'&&<div className="plot-controls">
        <div className="seg-group" role="group" aria-label="Plot view">
          <button title={sequence?"Compare whole sequences":"Show reference distributions"} aria-pressed={summary||reference} onClick={()=>sequence?patch(dna?{dnaSummary:true}:{aaProfile:false}):select('tap')}>Summary</button>
          <button title="Plot values by sequence position" disabled={!sequence&&!canStructure} aria-pressed={profile} onClick={()=>{
            if(sequence)patch(dna?{dnaSummary:false}:{aaProfile:true});
            else {if(dna)props.switchMolecule?.('AA');select('structure')}
          }}>Profile</button>
        </div>
        {summary&&<select aria-label="Preset" title="Change the visible metric cards" value={preset} onChange={e=>{
          const v=e.target.value,metric=presets[v][0];
          patch(dna?{dnaPreset:v,dnaMetric:metric,dnaX:'candidate'}:{aaPreset:v,aaMetric:metric,aaX:'candidate'});
        }}>{Object.keys(presets).map(v=><option key={v} value={v}>{v}</option>)}</select>}
        {reference&&<select aria-label="Preset" title="Choose a reference distribution" value={inspection.distribution.us?'us':'tap'} onChange={e=>update({
          mode:'reference',prefs:{...p,source:'tap'},distribution:{...inspection.distribution,us:e.target.value==='us',field:'',highlight:''}
        })}><option value="tap">TAP-2</option><option value="us">US properties</option></select>}
        {dna&&sequence&&(summary||field==='%MinMax')&&<select aria-label="Codon reference" title="Reference species for CAI and %MinMax" value={species} onChange={e=>patch({species:e.target.value as Host})}>
          {hosts.map(h=><option key={h}>{h}</option>)}</select>}

      </div>}
    </div>
    {source==='assay'&&<div className="plot-mode-body">
      <MeasurementPlots {...props} plotChains={false} captureRef={measurementCapture}/>
    </div>}
    {profile&&a&&<div className="plot-mode-body">
      <PositionPlot scheme={props.scheme??'imgt'} colors={colors} project={props.project} active={a.active} other={props.other} structural={structure}
        metric={field} width={width} host={species} position={props.position??1} move={pos=>props.move?.(pos)}
        setMetric={v=>patch(structure?{structureField:v}:dna?{dnaField:v}:{aaField:v})}
        setWidth={v=>patch({[widthKey]:v})} captureRef={capture} maximize={props.onToggleMaximize} maximized={props.isMaximized}/>
    </div>}
    {summary&&combined&&<div className="plot-mode-body">
      <MeasurementPlots {...props} key={(dna?'dna':'aa')+preset} dnaDetails={dna&&a&&<CodonCounts key={a.active.id} component={a.active} host={species}/>} plotChains quickMetrics={presets[preset]} project={combined} selectedMetric={y}
        summaryX={dna?p.dnaX:p.aaX} onSummaryX={v=>patch(dna?{dnaX:v}:{aaX:v})}
        onChangeMetric={v=>patch(dna?{dnaMetric:v}:{aaMetric:v})} initialView={undefined} onViewChange={()=>{}} captureRef={capture}/>
    </div>}
    {reference&&a&&protein&&<div className="plot-mode-body">
      <ReferencePlots registered={a.registered} palette={getCandidatePalette(props.theme)} project={props.project} active={protein}
        visible={dna?[protein.id,...(counterpart?[counterpart.id]:[])]:a.visible}
        tap={props.tapReference} captureRef={referenceCapture} embedded={false} distribution={inspection.distribution}
        onDistribution={distribution=>update({...inspection,distribution,prefs:{...p,source:'tap'}})} onPickComponent={props.onPickComponent}
        isMaximized={props.isMaximized} onToggleMaximize={props.onToggleMaximize}/>
    </div>}
  </div></PlotHeader.Provider>;
};


const MeasurementPlots: React.FC<PlotsPaneProps> = ({
  captureRef,
  plotChains,atlas,summaryX,onSummaryX,quickMetrics,dnaDetails,
  project,
  selectedCandidateId,
  selectedMetric,
  initialView, referenceWarning, referenceDigest, replacement, onReplaceReference,
  onViewChange,
  theme,
  tapReference,
  isMaximized,
  onChangeMetric,
  onSelectCandidate,
  onOpenImport,
  onOpenRecords,
  onOpenReference,
  onToggleMaximize,
}) => {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [hoverCandidateId, setHoverCandidateId] = useState<string | null>(null);
  const [exportError, setExportError] = useState('');
  const initialX = project.measurements[initialView?.xRow ?? -1];
  const initialY = project.measurements[initialView?.yRow ?? -1];
  const [xAxisMode, setXAxisMode] = useState(summaryX??initialX?.metric??'candidate');
  const [selectedAxis, setSelectedAxis] = useState<MeasurementAxis | undefined>(initialView?.measurementAxis);
  const [traceOpen, setTraceOpen] = useState(false);
  const [xTraceOpen, setXTraceOpen] = useState(false);
  const [traceRow, setTraceRow] = useState<string>();
  const [measureMode, setMeasureMode] = useState<MeasureViewMode>(initialView?.measureMode ?? 'SD');
  const [chartControls,setChartControls]=useState(false);
  const [plotStyle, setPlotStyle] = useState<PlotView['plotStyle']>(initialView?.plotStyle ?? 'bar');
  const [profileScope, setProfileScope] = useState<'tap' | 'all'>(initialView?.profileScope ?? 'tap');
  const [logY, setLogY] = useState(initialView?.logY ?? false);
  const [logX, setLogX] = useState(initialView?.logX ?? false);
  const [showTapOverlay, setShowTapOverlay] = useState(initialView?.showTapOverlay ?? true);
  const [tempCompare, setTempCompare] = useState<{
    context: string;
    reference: NonNullable<typeof tapReference>['distributions'][number];
    package: NonNullable<typeof tapReference>;
    raw: string;
  } | null>(null);
  const [yContextKey, setYContextKey] = useState(() => initialY ?
    initialView?.measurementAxis ? axisContextKey(initialY) : measurementContextKey(initialY) : '');
  const [xContextKey, setXContextKey] = useState(() => initialX ? measurementContextKey(initialX) : '');

  useEffect(() => {
    setHoverCandidateId(null);
  }, [selectedCandidateId, selectedMetric, xAxisMode, plotStyle]);

  const availableMetrics = useMemo(() => {
    const seen = new Set<string>();
    for (const m of project.measurements) seen.add(m.metric);
    return Array.from(seen);
  }, [project.measurements]);

  const series = useMemo(() => groupMeasurementsByContext(project.measurements).map(group => {
    const metric = group.rows[0].metric;
    const candidates = measurementSeries(project.candidates, group.rows);
    const values = candidates.flatMap(c => c.value ? [c.value.mean] : []);
    const tap = findComparableTapDistribution(tapReference, metric, group.rows);
    return { ...group, metric, candidates, tap, sorted: sortedDistributionValues(tap),
      min: Math.min(...values), max: Math.max(...values) };
  }), [project.candidates, project.measurements, tapReference]);

  const availableByMetric = useMemo<MetricAvailability>(() => {
    const available = new Map<string, Set<string>>();
    for (const row of project.measurements) {
      const ids = available.get(row.metric) ?? new Set<string>();
      ids.add(row.candidateId);
      available.set(row.metric, ids);
    }
    return available;
  }, [project.measurements]);

  const profileTapSeries = useMemo(() => series.filter(group => group.tap), [series]);
  const profileTapMetrics = Array.from(new Set(profileTapSeries.map(group => group.metric)));
  const effectiveProfileAll = profileTapSeries.length === 0 || profileScope === 'all';
  const profileSeries = effectiveProfileAll ? series : profileTapSeries;
  // In narrow selectors show differing fields before shared fields.
  function contextOption(group: typeof series[number], peers: typeof series) {
    const row = group.rows[0];
    const fields = [
      ['source','Source'], ['conditions','Conditions'], ['unit','Unit'], ['kind','Type']
    ] as const;
    const options = fields.map(([key,label]) => ({
      differs: peers.some(p => (p.rows[0][key]?.trim() || '') !== (row[key]?.trim() || '')),
      text: label+': '+(row[key]?.trim() || 'unknown'),
    }));
    const sourceDiffers = peers.some(p => (p.rows[0].source?.trim() || '') !== (row.source?.trim() || ''));
    const firstCandidate = project.candidates.find(c => c.id === row.candidateId)?.label;
    const prefix = sourceDiffers ? [firstCandidate, row.source?.match(/#[^#]+$/)?.[0]].filter(Boolean).join(' · ') : '';
    return [prefix, ...options.sort((a,b) => Number(b.differs)-Number(a.differs)).map(item => item.text)].filter(Boolean).join(' · ');
  }
  const yContextGroups = series.filter(group => group.metric === selectedMetric);
  const activeYContext = yContextGroups.find(group => group.key === yContextKey) ?? yContextGroups[0];
  const axisOptions = useMemo(() => availableAxes(project.measurements.filter(r => r.metric === selectedMetric)),
    [project.measurements, selectedMetric]);
  const axisSelection = selectedAxis && axisOptions.some(a => axisKey(a) === axisKey(selectedAxis)) ? selectedAxis : undefined;
  const axisGroups = useMemo(() => axisSelection ? axisContexts(project.measurements.filter(r => r.metric === selectedMetric),axisSelection) : [],
    [project.measurements, selectedMetric, axisSelection]);
  const axisGroup = axisGroups.find(g => g.key === yContextKey) ?? axisGroups[0];
  const traceContext = axisSelection ? axisGroup?.key ?? '' : activeYContext?.key ?? '';
  const metricObs = activeYContext?.rows ?? [];
  const candidates = activeYContext?.candidates ?? [];
  const peerMeans=candidates.flatMap(c=>c.value?[c.value.mean]:[]);
  const formatPlotValue=(v:number)=>metricText(selectedMetric,metricObs[0]?.unit??'',v,peerMeans);
  const xContextGroups = series.filter(group => group.metric === xAxisMode && xAxisMode !== 'candidate');
  useEffect(()=>{
    if(xAxisMode!=='candidate'&&!availableMetrics.includes(xAxisMode))setXAxisMode('candidate');
  },[xAxisMode,availableMetrics]);
  const activeXContext = xContextGroups.find(group => group.key === xContextKey) ?? xContextGroups[0];
  const xMetricObs = activeXContext?.rows ?? [];
  const matchingTapDistY = activeYContext?.tap;
  const matchingTapDistX = activeXContext?.tap;
  const ySortedTap = activeYContext?.sorted ?? [];
  const tempCompareRaw = tempCompare && tempCompare.context === activeYContext?.key &&
    tempCompare.reference === matchingTapDistY && tempCompare.package === tapReference ? tempCompare.raw : '';

  useEffect(() => {
    setTempCompare(null);
  }, [activeYContext?.key, matchingTapDistY, tapReference]);

  const xRow = axisSelection ? -1 : project.measurements.indexOf(xMetricObs[0]);
  const yRecord = axisSelection ? axisGroup?.rows[0] : metricObs[0];
  const yRow = yRecord ? project.measurements.indexOf(yRecord) : -1;
  useEffect(() => {
    if(plotChains){
      if((summaryX??'candidate')!==xAxisMode)onSummaryX?.(xAxisMode);
      return;
    }
    onViewChange({ xRow, yRow, plotStyle, measureMode, profileScope, logX, logY, showTapOverlay,
      ...(axisSelection ? { measurementAxis: axisSelection } : {}) });
  }, [onViewChange, xRow, yRow, plotStyle, measureMode, profileScope, logX, logY, showTapOverlay, axisSelection]);

  const hasSummaries = candidates.some(c => c.summaryRows.length);
  const rawMode = plotStyle === 'box' || (plotStyle === 'bar' && (!hasSummaries || measureMode === 'individual'));
  const summaryMode = plotStyle === 'bar' && !rawMode && xAxisMode === 'candidate';
  const traceContexts = useMemo(() => !axisSelection && xAxisMode === 'candidate' && plotStyle === 'profile'
    ? profileSeries.filter(g=>g.metric===selectedMetric).map(g=>g.key) : traceContext,
    [axisSelection,xAxisMode,plotStyle,profileSeries,selectedMetric,traceContext]);
  const xPaired = useMemo(() => !axisSelection && xAxisMode !== 'candidate'
    ? new Set((activeXContext?.candidates ?? []).filter(c=>!valueIssue(c,'candidate')).map(c=>c.cand.id)) : undefined,
    [axisSelection,xAxisMode,activeXContext]);
  const yPaired = useMemo(() => new Set(candidates.filter(c=>!valueIssue(c,'candidate')).map(c=>c.cand.id)), [candidates]);
  const traceEntries = useMemo(() => measurementPlotTrace(project, selectedMetric, traceContexts,
    axisSelection ? 'axis' : rawMode && xAxisMode === 'candidate' ? 'individual' : summaryMode ? 'summary' : 'candidate', xPaired),
    [project, selectedMetric, traceContexts, axisSelection, rawMode, summaryMode, xAxisMode, xPaired]);
  const xTraceEntries = useMemo(() => !axisSelection && xAxisMode !== 'candidate' && activeXContext
    ? measurementPlotTrace(project,xAxisMode,activeXContext.key,'candidate',yPaired) : [],
    [axisSelection,xAxisMode,activeXContext,project,yPaired]);
  useEffect(() => { setTraceRow(undefined); }, [selectedMetric, traceContext]);
  useEffect(() => {
    setTraceRow(row => row && project.measurements.some(m=>m.id===row && m.candidateId===selectedCandidateId) ? row : undefined);
  }, [selectedCandidateId,project.measurements]);
  useEffect(() => {
    if (selectedAxis && !axisSelection) setSelectedAxis(undefined);
  }, [selectedAxis, axisSelection]);
  const entriesFor = (values: CandidateValues, metric: string) => values.map(candidate => ({candidate, metric}));
  const counts = xAxisMode !== 'candidate'
    ? measurementCounts(entriesFor(candidates, selectedMetric), 'paired', availableByMetric, activeXContext?.candidates, xAxisMode)
    : plotStyle === 'profile'
      ? measurementCounts(profileSeries.flatMap(group => entriesFor(group.candidates, group.metric)), 'profile', availableByMetric)
      : measurementCounts(entriesFor(candidates, selectedMetric), rawMode ? 'individual' : summaryMode ? 'summary' : 'candidate', availableByMetric);

  // These entries occupy a separate, non-quantitative area of the view.
  // A missing axis is never replaced with a numeric value.
  const plotIssues = useMemo(() => {
    const entries: Array<{ id: string; label: string; detail: string; description: string }> = [];
    const add = (candidate: CandidateValues[number], issue: ContextIssue, metric: string, axis = '', context = '') => {
      entries.push({
        id: candidate.cand.id, label: candidate.cand.label,
        detail: `${axis ? axis + ' · ' : ''}${issue === 'other context' ? 'other contexts' : issue}`,
        description: [contextIssueDescription(issue, metric), context].filter(Boolean).join(' · '),
      });
    };
    if (xAxisMode !== 'candidate') {
      candidates.forEach((candidate, idx) => {
        const xIssue = contextIssue(activeXContext?.candidates[idx], 'candidate', xAxisMode, availableByMetric, candidate.cand.id);
        const yIssue = contextIssue(candidate, 'candidate', selectedMetric, availableByMetric);
        if (xIssue) add(candidate, xIssue, xAxisMode, 'X');
        if (yIssue) add(candidate, yIssue, selectedMetric, 'Y');
      });
    } else if (plotStyle === 'profile') {
      profileSeries.forEach(group => group.candidates.forEach(candidate => {
        const issue = contextIssue(candidate, 'candidate', group.metric, availableByMetric);
        const contexts = profileSeries.filter(other => other.metric === group.metric);
        const label = shortMetricLabel(group.metric) + (contexts.length > 1 ? ` · ${contexts.indexOf(group) + 1}` : '');
        if (issue) add(candidate, issue, group.metric, label, group.label);
      }));
    } else {
      const mode = rawMode ? 'individual' : summaryMode ? 'summary' : 'candidate';
      candidates.forEach(candidate => {
        const issue = contextIssue(candidate, mode, selectedMetric, availableByMetric);
        if (issue) add(candidate, issue, selectedMetric);
      });
    }
    return entries;
  }, [xAxisMode, candidates, activeXContext, selectedMetric, plotStyle, profileSeries, rawMode, summaryMode, availableByMetric]);

  const plottedCandidateIds = useMemo(() => {
    if (xAxisMode !== 'candidate') return candidates.filter((c, i) =>
      !valueIssue(c, 'candidate') && !valueIssue(activeXContext?.candidates[i], 'candidate')).map(c => c.cand.id);
    if (plotStyle === 'profile') return project.candidates.filter((_, i) =>
      profileSeries.some(group => !valueIssue(group.candidates[i], 'candidate'))).map(c => c.id);
    const mode = rawMode ? 'individual' : summaryMode ? 'summary' : 'candidate';
    return candidates.filter(c => !valueIssue(c, mode)).map(c => c.cand.id);
  }, [xAxisMode, candidates, activeXContext, plotStyle, project.candidates, profileSeries, rawMode, summaryMode]);
  const dragId = hoverCandidateId && plottedCandidateIds.includes(hoverCandidateId) ? hoverCandidateId
    : plottedCandidateIds.includes(selectedCandidateId) ? selectedCandidateId : plottedCandidateIds[0];
  const dragCandidate = project.candidates.find(c => c.id === dragId);

  const hasAnyTapMatch = Boolean(matchingTapDistY || matchingTapDistX);

  const canLogY = useMemo(() => {
    const vals = metricObs.map((m) => m.value);
    if (showTapOverlay && matchingTapDistY) {
      vals.push(...matchingTapDistY.members.map((m) => m.value));
    }
    const lowerBounds = summaryMode ? candidates.flatMap(c => {
      const error = measureMode === 'SEM' ? c.summary?.sem : c.summary?.sd;
      return c.summary && error != null ? [c.summary.mean - error] : [];
    }) : [];
    return canUseLogScale(vals, lowerBounds);
  }, [metricObs, showTapOverlay, matchingTapDistY, summaryMode, candidates, measureMode]);

  const suggestLogY = !logY && canLogY && summaryMode &&
    shouldSuggestLogY(candidates.flatMap(c => c.summary ? [c.summary.mean] : []));

  const canLogX = useMemo(() => {
    if (xAxisMode === 'candidate') return false;
    const vals = xMetricObs.map((m) => m.value);
    if (showTapOverlay && matchingTapDistX) {
      vals.push(...matchingTapDistX.members.map((m) => m.value));
    }
    return vals.length > 0 && vals.every((v) => v > 0);
  }, [xAxisMode, xMetricObs, showTapOverlay, matchingTapDistX]);

  // Turn off impossible log axes when switching to negative/zero metrics
  useEffect(() => {
    if (!canLogY && logY) setLogY(false);
  }, [canLogY, logY]);

  useEffect(() => {
    if (!canLogX && logX) setLogX(false);
  }, [canLogX, logX]);

  const unitLabel = metricObs[0]?.unit ?? '';
  const xUnitLabel = xMetricObs[0]?.unit ?? '';

  const selectedTapVerdict = useMemo(() => {
    if (
      !showTapOverlay ||
      !matchingTapDistY ||
      xAxisMode !== 'candidate' ||
      (plotStyle === 'profile' && effectiveProfileAll)
    ) {
      return null;
    }
    const selected = candidates.find(c => c.cand.id === selectedCandidateId);
    const summary = summaryMode ? selected?.summary : selected?.value;
    if (!summary || (rawMode && selected?.individuals.length !== 1)) return null;
    const tapClass = classifyTapValue(activeYContext.sorted, summary.mean);
    if (!tapClass) return null;
    const cand = project.candidates.find((c) => c.id === selectedCandidateId);
    return {
      candidateName: cand?.label.split(' · ')[0] ?? selectedCandidateId,
      unit: unitLabel || matchingTapDistY.unit,
      tapClass,
    };
  }, [
    showTapOverlay,
    matchingTapDistY,
    activeYContext,
    xAxisMode,
    plotStyle,
    effectiveProfileAll,
    candidates,
    rawMode,
    summaryMode,
    selectedCandidateId,
    project.candidates,
    unitLabel,
  ]);

  const tapRefMetricCount = tapReference?.distributions.length ?? 5;

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;

    const isDark = theme === 'dark';
    const palette = atlas&&!atlas.registered?project.candidates.map(c=>{
      const i=atlas.visible.findIndex(id=>project.components.some(comp=>comp.id===id&&comp.candidateId===c.id));
      return sceneColors[i]??'#8292a1';
    }):getCandidatePalette(theme);
    const textColor = isDark ? '#e6edf4' : '#142230';
    const mutedColor = isDark ? '#9eb0c2' : '#5a6e82';
    const gridColor = isDark ? 'rgba(42, 55, 69, 0.7)' : 'rgba(220, 229, 238, 0.85)';
    const zeroColor = isDark ? 'rgba(62, 79, 97, 0.5)' : 'rgba(203, 214, 226, 0.6)';
    const bgColor = 'transparent';
    const tooltipBg = isDark ? '#151c24' : '#ffffff';

    if (axisSelection) {
      const points = traceEntries.filter(e => e.included).map(e => e.row);
      const esc = (s: string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const traces: Plotly.Data[] = project.candidates.flatMap((candidate,index) => {
        const rows = points.filter(r => r.candidateId === candidate.id);
        if (!rows.length) return [];
        const active = (id:string) => traceRow ? id === traceRow : candidate.id === selectedCandidateId;
        return [{type:'scatter' as const, mode:'markers' as const, name:candidate.label,
          x:rows.map(r => r.axisValue as number), y:rows.map(r => r.value), customdata:rows.map(r => r.id),
          text:rows.map(r => [candidate.label, `${axisSelection.name}: ${r.axisValue} ${axisSelection.unit}`,
            `${r.metric}: ${r.value} ${r.unit}`,r.sample,r.replicateSet && `Replicate set ${r.replicateSet}`,
            r.conditions,r.source,r.sourceRow != null && `Row ${r.sourceRow}`].filter(Boolean).map(v => esc(String(v))).join('<br>')),
          hovertemplate:'%{text}<extra></extra>', marker:{color:palette[index % palette.length],
            size:rows.map(r => active(r.id) ? 15 : 11), symbol:'circle',
            line:{color:textColor,width:rows.map(r => active(r.id) ? 2.5 : 1)}}}];
      });
      const layout: Partial<Plotly.Layout> = {autosize:true, margin:{l:64,r:18,t:18,b:58},
        paper_bgcolor:bgColor, plot_bgcolor:bgColor, font:{color:textColor,size:11},
        showlegend:true, legend:{orientation:'h'},
        xaxis:{title:{text:`${axisSelection.name} (${axisSelection.unit})`},type:'linear',gridcolor:gridColor,zerolinecolor:zeroColor},
        yaxis:{title:{text:`${selectedMetric}${axisGroup?.rows[0]?.unit ? ` (${axisGroup.rows[0].unit})` : ''}`},type:'linear',gridcolor:gridColor,zerolinecolor:zeroColor},
      };
      void Plotly.react(el, traces, layout, {responsive:true,displayModeBar:false,scrollZoom:false});
      const plotlyEl = el as unknown as {on?:(ev:string,cb:(d:{points?:Array<{customdata?:unknown}>})=>void)=>void;
        removeAllListeners?:(ev:string)=>void};
      const click = (data:{points?:Array<{customdata?:unknown}>}) => {
        const id = data.points?.[0]?.customdata;
        const row = points.find(r => r.id === id);
        if (row) { setTraceRow(row.id); setTraceOpen(true); onSelectCandidate(row.candidateId); }
      };
      plotlyEl.removeAllListeners?.('plotly_click');
      plotlyEl.on?.('plotly_click',click);
      return () => { plotlyEl.removeAllListeners?.('plotly_click'); };
    }

    // TAP-2 semantic palette: Emerald Green (Normal 5–95%), Amber (Borderline 5% tail), Rose (Outside)
    const normFill = isDark ? 'rgba(52, 211, 153, 0.11)' : 'rgba(16, 185, 129, 0.09)';
    const normBar = isDark ? 'rgba(52, 211, 153, 0.48)' : 'rgba(16, 185, 129, 0.44)';
    const normLine = isDark ? '#34d399' : '#059669';
    const tailFill = isDark ? 'rgba(251, 191, 36, 0.09)' : 'rgba(245, 158, 11, 0.08)';
    const tailBar = isDark ? 'rgba(251, 191, 36, 0.46)' : 'rgba(245, 158, 11, 0.44)';
    const tailLine = isDark ? '#fbbf24' : '#d97706';
    const tapFill = normFill;
    const tapLine = normLine;

    const traces: Plotly.Data[] = [];
    const shapes: Array<Partial<Plotly.Shape>> = [];
    const annotations: Array<Partial<Plotly.Annotations>> = [];
    const annotationCandidates = new Map<number, string>();

    const xSortedTap = activeXContext?.sorted ?? [];

    const candSummaries = candidates.flatMap(({ cand, idx, value, summary }) => {
      const point = summaryMode ? summary : value;
      if (!point) return [];
      const tapClass = showTapOverlay ? classifyTapValue(ySortedTap, point.mean) : null;
      return [{
        cand, idx, mean: point.mean, shortName: cand.label.split(' · ')[0],
        color: palette[idx % palette.length], basis: valueBasis(point),
        err: measureMode === 'SEM' ? point.sem : point.sd,
        pct: tapClass?.percentile, tapClass,
      }];
    });

    const rawCandidateGroups = candidates.flatMap(({ cand, idx, individuals }) => {
      if (!individuals.length) return [];
      const groups = new Map<string, typeof individuals>();
      for (const row of individuals) {
        const key = plotStyle === 'box' ? row.replicateSet?.trim() ?? '' : '';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      }
      return Array.from(groups, ([set, readings]) => ({
        cand, color: palette[idx % palette.length], set,
        shortName: cand.label.split(' · ')[0] + (groups.size > 1 ? ` · ${set || 'ungrouped'}` : ''),
        rows: readings,
      }));
    });

    let xTitleText = xAxisMode === 'candidate' ? '' : shortMetricLabel(xAxisMode);
    let yTitleText = unitLabel
      ? `${shortMetricLabel(selectedMetric)} (${unitLabel})`
      : shortMetricLabel(selectedMetric);
    let xaxisType: 'linear' | 'log' | 'category' | undefined =
      xAxisMode === 'candidate' && plotStyle !== 'dist' && plotStyle !== 'profile'
        ? undefined
        : canLogX && logX
        ? 'log'
        : 'linear';
    let yaxisType: 'linear' | 'log' | undefined =
      (plotStyle === 'dist' || plotStyle === 'profile') && xAxisMode === 'candidate'
        ? 'linear'
        : canLogY && logY
        ? 'log'
        : 'linear';

    let yAxisRangeOverride: [number, number] | undefined;
    let xAxisRangeOverride: [number, number] | undefined;
    const profileLabels = plotStyle !== 'profile' ? [] : profileSeries.map(group => {
      const short = compactMetricLabel(group.metric);
      const name = effectiveProfileAll && group.tap ? `${short} (P)` : short;
      const contexts = profileSeries.filter(other => other.metric === group.metric);
      return contexts.length > 1 ? `${name} · ${contexts.indexOf(group) + 1}` : name;
    });

    if (xAxisMode === 'candidate') {
      if (plotStyle === 'profile') {
        const nC = project.candidates.length;

        if (!effectiveProfileAll && profileTapMetrics.length > 0) {
          shapes.push(
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: 0,
              x1: 5,
              y0: 0,
              y1: 1,
              fillcolor: tailFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: 5,
              x1: 95,
              y0: 0,
              y1: 1,
              fillcolor: normFill,
              line: { color: normLine, width: 1, dash: 'dot' },
              layer: 'below',
            },
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: 95,
              x1: 100,
              y0: 0,
              y1: 1,
              fillcolor: tailFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: 50,
              x1: 50,
              y0: 0,
              y1: 1,
              line: { color: normLine, width: 1.2, dash: 'dash' },
              layer: 'below',
            }
          );
        }

        const laneSpan = Math.min(0.6, 0.24 * Math.max(0, nC - 1));
        project.candidates.forEach((cand, cIdx) => {
          const color = palette[cIdx % palette.length];
          const shortName = cand.label.split(' · ')[0];
          const isSel = cand.id === selectedCandidateId;
          const xs: Array<number | null> = [];
          const ys: Array<number | null> = [];
          const hovers: string[] = [];

          profileSeries.forEach((group, mIdx) => {
            const value = group.candidates[cIdx].value;
            if (!value) {
              xs.push(null);
              ys.push(null);
              hovers.push('');
              return;
            }
            const mean = value.mean;
            const tc = classifyTapValue(group.sorted, mean);
            const spread = group.max > group.min;
            const score = tc ? tc.percentile : spread ? (mean - group.min) / (group.max - group.min) * 100 : 50;
            const scoreTag = tc ? `P${score}`
              : spread ? `Project range · ${metricText('Project range','%',score)}%` : 'Project range · no spread';
            const laneOffset = nC > 1 ? ((cIdx / (nC - 1)) - 0.5) * laneSpan : 0;
            const yPos = mIdx + laneOffset;
            xs.push(score);
            ys.push(yPos);
            const rawStr = metricText(group.metric,group.rows[0].unit,mean);
            hovers.push(`${shortName} · ${shortMetricLabel(group.metric)}: ${rawStr} ${group.rows[0].unit}` +
              `<br>${valueBasis(value)} · ${scoreTag}<br>${group.label}`);

            // Keep vertex labels minimal: only label the selected candidate with its concise value
            if (isSel) {
              const placeLeft = score > 74;
              annotations.push({
                x: score,
                y: yPos,
                xref: 'x',
                yref: 'y',
                text: tc ? `${rawStr} · P${tc.percentile}` : rawStr,
                showarrow: false,
                xanchor: placeLeft ? 'right' : 'left',
                xshift: placeLeft ? -8 : 8,
                font: { size: 10, color: textColor },
                bgcolor: tooltipBg,
                borderpad: 1,
              });
            }
          });

          if (!xs.some(x => x !== null)) return;
          traces.push({
            type: 'scatter',
            mode: 'lines+markers',
            connectgaps: false,
            name: shortName,
            showlegend: nC <= 6,
            opacity: nC > 4 && !isSel ? 0.28 : 1,
            x: xs,
            y: ys,
            text: hovers,
            customdata: xs.map(() => cand.id),
            line: { color, width: isSel ? 2.6 : nC > 4 ? 1.1 : 1.5 },
            marker: {
              color,
              size: isSel ? 11 : nC > 4 ? 7 : 8,
              symbol: 'diamond',
              line: { color: textColor, width: isSel ? 1.8 : nC > 4 ? 0.5 : 1 },
            },
            hovertemplate: '%{text}<extra></extra>',
          });
        });

        xTitleText = !effectiveProfileAll ? 'TAP-2 percentile' :
          profileTapMetrics.length ? 'TAP-2 percentile (P) / Project range (%)' : 'Project range (%)';
        yTitleText = '';
      } else if (plotStyle === 'dist') {
        // 1D Distribution Histogram (TAP-2 664-Fv Normal vs Borderline zones + grouped candidate pins)
        const refVals =
          showTapOverlay && ySortedTap.length > 0
            ? ySortedTap
            : candSummaries.map(c => c.mean);
        const bins = computeHistogramBins(refVals, 22);
        const q05 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.05) : 0;
        const q50 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.5) : 0;
        const q95 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.95) : 0;
        const maxCount = Math.max(1, ...bins.map((b) => b.count));

        const allDistX = [
          ...refVals,
          ...candSummaries.map((c) => c.mean),
          ...(bins.length > 0 ? [bins[0].start, bins[bins.length - 1].end] : []),
        ];
        const minDistX = allDistX.length > 0 ? Math.min(...allDistX) : 0;
        const maxDistX = allDistX.length > 0 ? Math.max(...allDistX) : 1;
        const distSpan = Math.max(1e-6, maxDistX - minDistX);
        const tempVal = tempCompareRaw.trim() ? Number(tempCompareRaw) : NaN;
        if (!canLogY || !logY) {
          xAxisRangeOverride = [minDistX - distSpan * 0.04, maxDistX + distSpan * 0.04];
          if (showTapOverlay && ySortedTap.length > 0 && Number.isFinite(tempVal)) {
            const low = Math.min(minDistX, tempVal);
            const high = Math.max(maxDistX, tempVal);
            const padding = (high - low) * 0.04;
            if (Number.isFinite(low - padding) && Number.isFinite(high + padding)) {
              xAxisRangeOverride = [low - padding, high + padding];
            }
          }
          yAxisRangeOverride = [0, maxCount * 1.16];
        }

        if (showTapOverlay && ySortedTap.length > 0) {
          const leftBound = minDistX - distSpan * 0.04;
          const rightBound = maxDistX + distSpan * 0.04;
          shapes.push(
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: leftBound,
              x1: q05,
              y0: 0,
              y1: 1,
              fillcolor: tailFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: q05,
              x1: q95,
              y0: 0,
              y1: 1,
              fillcolor: normFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: q95,
              x1: rightBound,
              y0: 0,
              y1: 1,
              fillcolor: tailFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: q05,
              x1: q05,
              y0: 0,
              y1: 1,
              line: { color: normLine, width: 1.2, dash: 'dash' },
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: q95,
              x1: q95,
              y0: 0,
              y1: 1,
              line: { color: normLine, width: 1.2, dash: 'dash' },
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: q50,
              x1: q50,
              y0: 0,
              y1: 0.98,
              line: { color: normLine, width: 1.6, dash: 'dot' },
            }
          );

          const p5LabelFar = Math.abs(q50 - q05) / distSpan > 0.13;
          const p95LabelFar = Math.abs(q95 - q50) / distSpan > 0.13;
          if (p5LabelFar) {
            annotations.push({
              x: q05,
              y: 1.02,
              xref: 'x',
              yref: 'paper',
              text: 'P5',
              showarrow: false,
              font: { size: 9.5, color: normLine },
              yanchor: 'bottom',
            });
          }
          annotations.push({
            x: q50,
            y: 1.02,
            xref: 'x',
            yref: 'paper',
            text: `Med ${formatPlotValue(q50)}`,
            showarrow: false,
            font: { size: 10, color: normLine },
            yanchor: 'bottom',
          });
          if (p95LabelFar) {
            annotations.push({
              x: q95,
              y: 1.02,
              xref: 'x',
              yref: 'paper',
              text: 'P95',
              showarrow: false,
              font: { size: 9.5, color: normLine },
              yanchor: 'bottom',
            });
          }
        }

        if (Number.isFinite(tempVal) && showTapOverlay && ySortedTap.length > 0) {
          const tempPct = percentileRank(ySortedTap, tempVal);
          const tempColor = isDark ? '#9ca3af' : '#6b7280';
          shapes.push({
            type: 'line',
            xref: 'x',
            yref: 'paper',
            x0: tempVal,
            x1: tempVal,
            y0: 0,
            y1: 0.92,
            line: { color: tempColor, width: 1.5, dash: 'dash' },
          });
          annotations.push({
            x: tempVal,
            y: 0.94,
            xref: 'x',
            yref: 'paper',
            text: `P${tempPct}`,
            showarrow: false,
            font: { size: 10, color: tempColor },
            yanchor: 'bottom',
          });
        }

        traces.push({
          type: 'bar',
          name: showTapOverlay && ySortedTap.length ? 'Reference members' : 'Candidates',
          x: bins.map((b) => b.center),
          y: bins.map((b) => b.count),
          width: bins.map((b) => (b.end - b.start) * 0.88),
          marker: {
            color: bins.map((b) =>
              showTapOverlay && ySortedTap.length > 0
                ? b.center >= q05 && b.center <= q95
                  ? normBar
                  : tailBar
                : isDark ? 'rgba(148, 163, 184, 0.52)' : 'rgba(100, 116, 139, 0.40)'
            ),
            line: { color: bgColor, width: 0.5 },
          },
          showlegend: false,
          hovertemplate: `%{x} ${unitLabel}<br>n = %{y}<extra></extra>`,
        });

        // Cluster candidates with identical or very close values so pins and callouts never overlap
        const minRefX = minDistX;
        const spanRefX = distSpan;
        const orderedCands = [...candSummaries].sort((a, b) => a.mean - b.mean);
        const clusters: Array<typeof orderedCands> = [];
        for (const cs of orderedCands) {
          const prevCluster = clusters[clusters.length - 1];
          if (
            prevCluster &&
            Math.abs(cs.mean - prevCluster[0].mean) <= spanRefX * 0.018
          ) {
            prevCluster.push(cs);
          } else {
            clusters.push([cs]);
          }
        }

        const isCrowded = orderedCands.length > 4;
        clusters.forEach((cluster, cIdx) => {
          const hasSelected = cluster.some((c) => c.cand.id === selectedCandidateId);
          const anchorX = cluster.reduce((sum, c) => sum + c.mean, 0) / cluster.length;
          const relX = (anchorX - minRefX) / spanRefX;
          const basePinY = isCrowded ? (hasSelected ? 0.82 : 0.24 + (cIdx % 3) * 0.08) : 0.8 - (cIdx % 2) * 0.14;

          const leadCand = cluster.find((c) => c.cand.id === selectedCandidateId) ?? cluster[0];
          shapes.push({
            type: 'line',
            xref: 'x',
            yref: 'paper',
            x0: anchorX,
            x1: anchorX,
            y0: 0,
            y1: basePinY,
            line: {
              color: leadCand.color,
              width: hasSelected ? 2.6 : 1.5,
            },
          });

          cluster.forEach((cs, memberRank) => {
            const isSel = cs.cand.id === selectedCandidateId;
            const markerFracY = Math.max(0.14, basePinY - memberRank * 0.14);
            const formattedVal = formatPlotValue(cs.mean);
            const zoneSuffix = cs.tapClass ? ` · P${cs.tapClass.percentile}` : '';
            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: `${cs.shortName} (${formattedVal})`,
              showlegend: orderedCands.length <= 6,
              x: [cs.mean],
              y: [maxCount * markerFracY],
              customdata: [cs.cand.id],
              marker: {
                color: cs.color,
                size: isSel ? 13 : isCrowded ? 8 : 10,
                symbol: 'diamond',
                line: { color: textColor, width: isSel ? 2 : 1 },
              },
              hovertemplate: `${cs.cand.label}<br>${formattedVal} ${unitLabel}${zoneSuffix}<br>${cs.basis}<extra></extra>`,
            });
          });

          if (!isCrowded || hasSelected) {
            const leadVal = formatPlotValue(leadCand.mean);
            const names = cluster.map((c) => c.shortName).join(' & ');
            const calloutText = cluster.every(c => c.mean === leadCand.mean)
              ? `${names}: ${leadVal}` : `${leadCand.shortName}: ${leadVal}`;
            let ax = cIdx % 2 === 0 ? -58 : 58;
            if (relX < 0.25) ax = 58;
            if (relX > 0.72) ax = -58;
            // A single callout can sit beside the pins, clear of the cohort labels.
            if (clusters.length === 1) ax = relX < 0.5 ? 68 : -68;
            const ay = clusters.length === 1 ? 12 : cIdx % 2 === 0 ? -16 : -26;
            annotations.push({
              x: anchorX,
              y: basePinY,
              xref: 'x',
              yref: 'paper',
              ax,
              ay,
              text: calloutText,
              showarrow: true,
              arrowhead: 0,
              arrowwidth: 1.4,
              arrowcolor: leadCand.color,
              bgcolor: tooltipBg,
              bordercolor: leadCand.color,
              borderwidth: hasSelected ? 1.6 : 1,
              borderpad: 3,
              font: { size: 10.5, color: textColor },
            });
          }
        });

        xTitleText = unitLabel
          ? `${shortMetricLabel(selectedMetric)} (${unitLabel})`
          : shortMetricLabel(selectedMetric);
        yTitleText = showTapOverlay && ySortedTap.length ? 'Reference members (n)' : 'Candidates (n)';
        xaxisType = canLogY && logY ? 'log' : 'linear';
      } else if (plotStyle === 'box') {
        // Horizontal TAP-2 5th-95th clinical corridor behind everything
        if (showTapOverlay && ySortedTap.length > 0) {
          const q05 = quantile(ySortedTap, 0.05);
          const q25 = quantile(ySortedTap, 0.25);
          const q50 = quantile(ySortedTap, 0.5);
          const q75 = quantile(ySortedTap, 0.75);
          const q95 = quantile(ySortedTap, 0.95);

          const allBoxY = [q05, q95, ...rawCandidateGroups.flatMap(c => c.rows.map(r => r.value))];
          const minBoxY = Math.min(...allBoxY);
          const maxBoxY = Math.max(...allBoxY);
          const spanBoxY = Math.max(1e-6, maxBoxY - minBoxY);
          if (!canLogY || !logY) {
            yAxisRangeOverride = [minBoxY - spanBoxY * 0.12, maxBoxY + spanBoxY * 0.22];
          }

          shapes.push(
            {
              type: 'rect',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q05,
              y1: q95,
              fillcolor: normFill,
              line: { color: normLine, width: 1, dash: 'dot' },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q50,
              y1: q50,
              line: { color: normLine, width: 1.3, dash: 'dash' },
              layer: 'below',
            }
          );

          const tapLabel = `TAP-2`;
          traces.push({
            type: 'scatter',
            mode: 'lines',
            name: tapLabel,
            x: [0, 0, null, -0.22, 0.22, 0.22, -0.22, -0.22, null, -0.22, 0.22],
            y: [q05, q95, null, q25, q25, q75, q75, q25, null, q50, q50],
            fill: 'toself',
            fillcolor: isDark ? 'rgba(52, 211, 153, 0.22)' : 'rgba(16, 185, 129, 0.20)',
            line: { color: normLine, width: 1.8 },
            hovertemplate: `TAP-2 (n=${ySortedTap.length})<br>5th: ${q05.toFixed(2)} · Q1: ${q25.toFixed(2)}<br>Med: ${q50.toFixed(2)} · Q3: ${q75.toFixed(2)} · 95th: ${q95.toFixed(2)}<extra></extra>`,
          });

        }
        // Only explicitly grouped readings define a box. Multiple ungrouped
        // records remain separate points, never an inferred distribution.
        rawCandidateGroups.forEach((cs, idx) => {
          const vals = cs.rows.map(r => r.value);
          const xCenter = idx + (showTapOverlay && ySortedTap.length > 0 ? 1 : 0);
          const isSel = cs.cand.id === selectedCandidateId;
          if (cs.set && vals.length >= 2) {
            const sorted = [...vals].sort((a, b) => a - b);
            const q25 = quantile(sorted, 0.25);
            const q50 = quantile(sorted, 0.5);
            const q75 = quantile(sorted, 0.75);
            traces.push({
              type: 'scatter', mode: 'lines', fill: 'toself', name: cs.shortName,
              showlegend: false, hoverinfo: 'skip',
              x: [xCenter, xCenter, null, xCenter - 0.2, xCenter + 0.2, xCenter + 0.2, xCenter - 0.2, xCenter - 0.2, null, xCenter - 0.2, xCenter + 0.2],
              y: [sorted[0], sorted[sorted.length - 1], null, q25, q25, q75, q75, q25, null, q50, q50],
              fillcolor: cs.color + '33', line: { color: cs.color, width: 1.8 },
            });
          }
          traces.push({
            type: 'scatter',
            mode: vals.length === 1 && (isSel || rawCandidateGroups.length <= 5) ? 'text+markers' : 'markers',
            name: cs.shortName, showlegend: false,
            x: vals.map(() => xCenter), y: vals,
            text: vals.map(formatPlotValue), textposition: 'top center',
            customdata: vals.map(() => cs.cand.id),
            marker: {
              color: cs.color, size: isSel ? 12 : 9,
              line: { color: textColor, width: isSel ? 2 : 1.2 },
            },
            hovertext: cs.rows.map(row => [cs.cand.label, 'Individual', row.sample, cs.set].filter(Boolean).join(' · ')),
            hovertemplate: `%{hovertext}<br>%{y} ${unitLabel}<extra></extra>`,
          });
        });
      } else {
        // Bar mode + optional horizontal TAP-2 clinical band
        let yMaxEst = 1;
        if (showTapOverlay && ySortedTap.length > 0) {
          const q05 = quantile(ySortedTap, 0.05);
          const q50 = quantile(ySortedTap, 0.5);
          const q95 = quantile(ySortedTap, 0.95);
          const displayed = rawMode
            ? rawCandidateGroups.flatMap(g => g.rows)
            : candSummaries.map(c => ({ value: c.mean, error: c.err }));
          const range = tapBarRange(displayed, q05, q95);
          yMaxEst = range[1];
          if (!canLogY || !logY) yAxisRangeOverride = range;
          shapes.push(
            {
              type: 'rect',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q05,
              y1: q95,
              fillcolor: normFill,
              line: { color: normLine, width: 1, dash: 'dot' },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q50,
              y1: q50,
              line: { color: normLine, width: 1.4, dash: 'dash' },
              layer: 'below',
            }
          );
        }

        if (rawMode) {
          rawCandidateGroups.forEach((cs) => {
            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: cs.shortName,
              showlegend: rawCandidateGroups.length <= 6,
              x: cs.rows.map(() => cs.cand.id),
              y: cs.rows.map((r) => r.value),
              customdata: cs.rows.map(() => cs.cand.id),
              marker: {
                color: cs.color,
                size: cs.cand.id === selectedCandidateId ? 13 : 9,
                line: {
                  color: cs.cand.id === selectedCandidateId ? textColor : (isDark ? '#1b242f' : '#ffffff'),
                  width: cs.cand.id === selectedCandidateId ? 2 : 1,
                },
              },
              hovertext: cs.rows.map(row => [cs.cand.label, 'Individual', row.sample, row.replicateSet].filter(Boolean).join(' · ')),
              hovertemplate: `%{hovertext}<br>%{y} ${unitLabel}<extra></extra>`,
            });
          });
        } else {
          const xVals = candSummaries.map(c => c.cand.id);
          const yVals = candSummaries.map((c) => c.mean);
          const colors = candSummaries.map((c) => c.color);
          const candIds = candSummaries.map((c) => c.cand.id);
          const lineWidths = candSummaries.map((c) =>
            c.cand.id === selectedCandidateId ? 2.4 : 0.6
          );
          const labels = candSummaries.map((c) => {
            const valStr = formatPlotValue(c.mean);
            if (!c.tapClass || !showTapOverlay) return valStr;
            return `${valStr} · P${c.tapClass.percentile}`;
          });
          const placeLabelsInside =
            showTapOverlay &&
            ySortedTap.length > 0 &&
            candSummaries.length <= 6 &&
            candSummaries.every((c) => c.mean >= yMaxEst * 0.25);

          const common = {
            x: xVals, y: yVals, customdata: candIds,
            text: candSummaries.length <= 6 ? labels : undefined,
            name: shortMetricLabel(selectedMetric),
            marker: { color: colors, line: { color: textColor, width: lineWidths } },
            hovertext: candSummaries.map(c => `${c.cand.label}<br>${c.basis} · ${measureMode} ${c.err ?? 'unknown'}`),
            hovertemplate: `%{hovertext}<br>%{y} ${unitLabel}<extra></extra>`,
          };
          // A bar on a log axis would suggest a baseline of zero.
          traces.push(yaxisType === 'log' ? {
            ...common, type: 'scatter', mode: common.text ? 'text+markers' : 'markers',
            textposition: 'top center', marker: { ...common.marker, size: 11 }, cliponaxis: false,
          } : {
            ...common, type: 'bar',
            textposition: common.text ? (placeLabelsInside ? 'inside' : 'outside') : 'none',
            insidetextanchor: placeLabelsInside ? 'end' : undefined,
            textfont: placeLabelsInside ? { size: 11, color: isDark ? '#0b1219' : '#ffffff' } : undefined,
          });
          const errors = candSummaries.flatMap((c, i) => c.err === null ? [] : [{ x: xVals[i], y: c.mean, error: c.err }]);
          if (errors.length) traces.push({
            type: 'scatter', mode: 'none', name: measureMode, hoverinfo: 'skip', showlegend: false,
            x: errors.map(e => e.x), y: errors.map(e => e.y),
            error_y: { type: 'data', array: errors.map(e => e.error), visible: true, color: textColor },
          });
          const zeros = candSummaries.filter(c => c.mean === 0);
          if (zeros.length) traces.push({
            type: 'scatter', mode: 'markers', showlegend: false,
            x: zeros.map(c => c.cand.id), y: zeros.map(() => 0),
            customdata: zeros.map(c => c.cand.id),
            marker: { symbol: 'line-ew', size: 14, color: textColor, line: { width: 2 } },
            hovertemplate: `%{x}<br>0 ${unitLabel}<extra></extra>`,
          });
        }
      }
    } else {
      // 2D Metric × Metric Scatter (with optional 664-Fv TAP-2 2D cloud + 5–95% box)
      if (showTapOverlay) {
        if (matchingTapDistX && matchingTapDistY) {
          const xMap = new Map(matchingTapDistX.members.map((m) => [m.id, m.value]));
          const jointX: number[] = [];
          const jointY: number[] = [];
          const jointNames: string[] = [];
          for (const ym of matchingTapDistY.members) {
            const xv = xMap.get(ym.id);
            if (xv !== undefined) {
              jointX.push(xv);
              jointY.push(ym.value);
              jointNames.push(ym.id);
            }
          }
          if (jointX.length > 0) {
            const x05 = quantile(xSortedTap, 0.05);
            const x95 = quantile(xSortedTap, 0.95);
            const y05 = quantile(ySortedTap, 0.05);
            const y95 = quantile(ySortedTap, 0.95);
            shapes.push({
              type: 'rect',
              xref: 'x',
              yref: 'y',
              x0: x05,
              x1: x95,
              y0: y05,
              y1: y95,
              fillcolor: tapFill,
              line: { color: tapLine, width: 1.2, dash: 'dot' },
              layer: 'below',
            });
            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: `TAP-2 (n=${jointX.length})`,
              x: jointX,
              y: jointY,
              text: jointNames,
              marker: {
                color: tapLine,
                size: 5,
                opacity: 0.32,
              },
              hovertemplate: '%{text}<extra></extra>',
            });
          }
        } else if (matchingTapDistX && xSortedTap.length > 0) {
          shapes.push({
            type: 'rect',
            xref: 'x',
            yref: 'paper',
            x0: quantile(xSortedTap, 0.05),
            x1: quantile(xSortedTap, 0.95),
            y0: 0,
            y1: 1,
            fillcolor: tapFill,
            line: { color: tapLine, width: 1, dash: 'dot' },
            layer: 'below',
          });
        } else if (matchingTapDistY && ySortedTap.length > 0) {
          shapes.push({
            type: 'rect',
            xref: 'paper',
            yref: 'y',
            x0: 0,
            x1: 1,
            y0: quantile(ySortedTap, 0.05),
            y1: quantile(ySortedTap, 0.95),
            fillcolor: tapFill,
            line: { color: tapLine, width: 1, dash: 'dot' },
            layer: 'below',
          });
        }
      }

      interface ScatterPoint {
        x: number;
        y: number;
        label: string;
        hover: string;
        candId: string;
        color: string;
      }
      const scatterPts: ScatterPoint[] = [];

      project.candidates.forEach((cand, idx) => {
        const xSummary = activeXContext?.candidates[idx]?.value;
        const ySummary = candidates[idx]?.value;
        if (!xSummary || !ySummary) return;
        const xMean = xSummary.mean;
        const yMean = ySummary.mean;
        const px =
          showTapOverlay && xSortedTap.length > 0
            ? `P${percentileRank(xSortedTap, xMean)}`
            : '';
        const py =
          showTapOverlay && ySortedTap.length > 0
            ? `P${percentileRank(ySortedTap, yMean)}`
            : '';
        const pctTag = px || py ? ` (${[px && 'X ' + px, py && 'Y ' + py].filter(Boolean).join(', ')})` : '';
        scatterPts.push({
          x: xMean,
          y: yMean,
          label: `${cand.label.split(' · ')[0]}${pctTag}`,
          hover: [cand.label,
            `${shortMetricLabel(xAxisMode)}: ${xMean} ${xUnitLabel} · ${valueBasis(xSummary)} ${px}`,
            `${shortMetricLabel(selectedMetric)}: ${yMean} ${unitLabel} · ${valueBasis(ySummary)} ${py}`,
          ].join('<br>'),
          candId: cand.id,
          color: palette[idx % palette.length],
        });
      });

      traces.push({
        type: 'scatter',
        mode: 'markers',
        name: 'Candidates',
        x: scatterPts.map((p) => p.x),
        y: scatterPts.map((p) => p.y),
        text: scatterPts.map((p) => p.hover),
        customdata: scatterPts.map((p) => p.candId),
        marker: {
          color: scatterPts.map((p) => p.color),
          symbol: 'diamond',
          size: scatterPts.map((p) => (p.candId === selectedCandidateId ? 15 : 12)),
          line: {
            color: textColor,
            width: scatterPts.map((p) => (p.candId === selectedCandidateId ? 2.2 : 1.2)),
          },
        },
        hovertemplate: '%{text}<extra></extra>',
      });

      // Staggered callout annotations so adjacent points never overlap
      const allXBounds = [
        ...scatterPts.map((p) => p.x),
        ...(showTapOverlay ? xSortedTap : []),
      ];
      const allYBounds = [
        ...scatterPts.map((p) => p.y),
        ...(showTapOverlay ? ySortedTap : []),
      ];
      const minX2D = allXBounds.length > 0 ? Math.min(...allXBounds) : 0;
      const maxX2D = allXBounds.length > 0 ? Math.max(...allXBounds) : 1;
      const minY2D = allYBounds.length > 0 ? Math.min(...allYBounds) : 0;
      const maxY2D = allYBounds.length > 0 ? Math.max(...allYBounds) : 1;
      const spanX2D = Math.max(1e-6, maxX2D - minX2D);
      const spanY2D = Math.max(1e-6, maxY2D - minY2D);

      const orderedPts = [...scatterPts].sort((a, b) => a.x - b.x || a.y - b.y);
      const isScatterCrowded = orderedPts.length > 4;
      orderedPts.forEach((pt, rank) => {
        const isSel = pt.candId === selectedCandidateId;
        if (isScatterCrowded && !isSel) return;
        const relX = (pt.x - minX2D) / spanX2D;
        const relY = (pt.y - minY2D) / spanY2D;
        let ax = rank % 2 === 0 ? -62 : 62;
        let ay = rank % 2 === 0 ? -28 : 28;
        if (relX < 0.18) ax = 62;
        if (relX > 0.82) ax = -62;
        if (relY > 0.84) ay = 28;
        if (relY < 0.16) ay = -28;

        annotations.push({
          x: pt.x,
          y: pt.y,
          xref: 'x',
          yref: 'y',
          ax,
          ay,
          text: pt.label,
          showarrow: true,
          arrowhead: 0,
          arrowwidth: 1.4,
          arrowcolor: pt.color,
          bgcolor: tooltipBg,
          bordercolor: pt.color,
          borderwidth: isSel ? 1.6 : 1,
          borderpad: 3,
          font: { size: 10.5, color: textColor },
        });
      });

      xTitleText = xUnitLabel
        ? `${shortMetricLabel(xAxisMode)} (${xUnitLabel})`
        : shortMetricLabel(xAxisMode);
    }

    const customXAxis: Partial<Plotly.LayoutAxis> = {
      title: xTitleText ? { text: xTitleText } : undefined,
      gridcolor: gridColor,
      gridwidth: 0.5,
      zerolinecolor: zeroColor,
      automargin: true,
      zeroline: false,
      type: xaxisType,
      range: xAxisRangeOverride,
    };

    // Custom tick labels for Box with TAP-2 or Profile, and angled ticks for dense Bar/Box
    if (xAxisMode === 'candidate' && plotStyle === 'profile') {
      customXAxis.range = [-5, 105];
      if (!effectiveProfileAll) {
        customXAxis.tickvals = [5, 25, 50, 75, 95];
        customXAxis.ticktext = ['P5', 'P25', 'P50', 'P75', 'P95'];
      } else {
        customXAxis.tickvals = [0, 25, 50, 75, 100];
        customXAxis.ticktext = ['0', '25', '50', '75', '100'];
      }
    } else if (xAxisMode === 'candidate' && plotStyle === 'box') {
      const categoryGroups = rawCandidateGroups;
      if (showTapOverlay && ySortedTap.length > 0) {
        customXAxis.tickvals = [0, ...categoryGroups.map((_, i) => i + 1)];
        customXAxis.ticktext = [
          `Clinical (n=${ySortedTap.length})`,
          ...categoryGroups.map((c) => c.shortName),
        ];
      } else {
        customXAxis.tickvals = categoryGroups.map((_, i) => i);
        customXAxis.ticktext = categoryGroups.map((c) => c.shortName);
      }
      if (categoryGroups.length > 7) customXAxis.tickangle = -35;
    } else if (xAxisMode === 'candidate' && plotStyle === 'bar') {
      const groups = candidates;
      customXAxis.type = 'category';
      customXAxis.categoryorder = 'array';
      customXAxis.categoryarray = groups.map(c => c.cand.id);
      if (summaryMode && yaxisType === 'log' && groups.length) customXAxis.range = [-0.5, groups.length - 0.5];
      customXAxis.tickvals = groups.map(c => c.cand.id);
      customXAxis.ticktext = groups.map(c => groups.length > 8 ? c.cand.label.split(' · ')[0] : c.cand.label);
      if (groups.length > 7) customXAxis.tickangle = -35;
      // Hatched slots have paper-relative height. They carry no measurement.
      groups.forEach((candidate, i) => {
        const issue = contextIssue(candidate, rawMode ? 'individual' : summaryMode ? 'summary' : 'candidate', selectedMetric, availableByMetric);
        if (!issue) return;
        const left = i - 0.27, right = i + 0.27;
        shapes.push({
          type: 'rect', xref: 'x', yref: 'paper', x0: left, x1: right, y0: 0.01, y1: 0.12,
          fillcolor: 'rgba(128,128,128,0.08)', line: { color: mutedColor, width: 1, dash: 'dot' },
        });
        for (let k = 0; k < 4; k++) {
          const start = left + k * 0.11;
          shapes.push({
            type: 'line', xref: 'x', yref: 'paper',
            x0: start, x1: Math.min(right, start + 0.17), y0: 0.01, y1: 0.12,
            line: { color: mutedColor, width: 0.7 },
          });
        }
        annotationCandidates.set(annotations.length, candidate.cand.id);
        annotations.push({
          x: i, y: 0.14, xref: 'x', yref: 'paper', showarrow: false,
          text: issue === 'other context' ? '↗' : issue === 'ambiguous' ? '?' : '—',
          hovertext: contextIssueDescription(issue, selectedMetric), captureevents: true, font: { color: mutedColor, size: 12 },
        });
      });
    }

    const customYAxis: Partial<Plotly.LayoutAxis> = {
      title: yTitleText ? { text: yTitleText } : undefined,
      gridcolor: gridColor,
      gridwidth: 0.5,
      zerolinecolor: zeroColor,
      zeroline: false,
      automargin: true,
      type: yaxisType,
      ...(yaxisType === 'log' && summaryMode && shouldSuggestLogY(candSummaries.map(c => c.mean)) ? { dtick: 1 } : {}),
      range: yAxisRangeOverride,
    };
    if (xAxisMode === 'candidate' && plotStyle === 'profile' && profileLabels.length > 0) {
      customYAxis.tickvals = profileLabels.map((_, i) => i);
      customYAxis.ticktext = profileLabels;
      customYAxis.range = [profileLabels.length - 0.45, -0.55];
      customYAxis.autorange = false;
    }

    if (!counts.shown) {
      annotations.push({
        x: 0.5, y: 0.5, xref: 'paper', yref: 'paper', showarrow: false,
        text: rawMode && hasSummaries && xAxisMode === 'candidate'
          ? 'No individual readings.<br>See Bar → SD or SEM for summaries.'
          : 'No unambiguous candidate values',
        font: { color: mutedColor }, bgcolor: tooltipBg,
      });
    }

    const singleValue = candSummaries.length <= 4 && candSummaries.every(point =>
      point.mean === candSummaries[0].mean);
    const showLegend =
      (xAxisMode === 'candidate' &&
        ((plotStyle === 'bar' && rawMode && rawCandidateGroups.length <= 6) ||
          (plotStyle === 'dist' && !singleValue && candSummaries.length <= 6) ||
          (plotStyle === 'profile' && project.candidates.length <= 6))) ||
      (xAxisMode !== 'candidate' && showTapOverlay);

    const isProfile = xAxisMode === 'candidate' && plotStyle === 'profile';
    const hasTopPaperLabel =
      xAxisMode === 'candidate' && showTapOverlay && ySortedTap.length > 0 && plotStyle === 'dist';

    const topMargin = isProfile
      ? showLegend
        ? 40
        : 18
      : showLegend && hasTopPaperLabel
      ? 54
      : showLegend || hasTopPaperLabel
      ? 36
      : 20;

    const layout: Partial<Plotly.Layout> = {
      margin: { t: topMargin, r: 16, b: 42, l: 58 },
      paper_bgcolor: bgColor,
      plot_bgcolor: bgColor,
      font: {
        family: '"IBM Plex Sans", system-ui, sans-serif',
        size: 11,
        color: textColor,
      },
      showlegend: showLegend,
      hovermode: 'closest' as const,
      legend: {
        orientation: 'h',
        y: isProfile ? 1.15 : hasTopPaperLabel ? 1.24 : 1.15,
        x: 0,
        font: { size: 10.5, color: mutedColor },
      },
      hoverlabel: {
        bgcolor: tooltipBg,
        bordercolor: gridColor,
        font: { family: '"IBM Plex Sans", system-ui, sans-serif', size: 11, color: textColor },
      },
      xaxis: customXAxis,
      yaxis: customYAxis,
      shapes,
      // Plotly uses log10 coordinates only for annotations on logarithmic axes.
      annotations:annotations.flatMap(note=>{
        const n={...note};
        if(xaxisType==='log'&&n.xref!=='paper'&&typeof n.x==='number'){
          if(n.x<=0)return [];
          n.x=Math.log10(n.x);
        }
        if(yaxisType==='log'&&n.yref!=='paper'&&typeof n.y==='number'){
          if(n.y<=0)return [];
          n.y=Math.log10(n.y);
        }
        return [n];
      }),
    };

    const config: Partial<Plotly.Config> = {
      responsive: true,
      displayModeBar: false,
      scrollZoom: false,
    };

    void Plotly.react(el, traces, layout, config);

    const handleClick = (data: { points?: Array<{ customdata?: unknown }> }) => {
      const cid = data?.points?.[0]?.customdata;
      if (typeof cid === 'string' && project.candidates.some(c => c.id === cid)) {
        setHoverCandidateId(cid);
        onSelectCandidate(cid);
      }
    };
    const handleHover = (data: { points?: Array<{ customdata?: unknown }> }) => {
      const cid = data?.points?.[0]?.customdata;
      if (typeof cid === 'string' && project.candidates.some(c => c.id === cid)) setHoverCandidateId(cid);
    };
    const handleAnnotation = (data: { index?: number }) => {
      const cid = data.index === undefined ? undefined : annotationCandidates.get(data.index);
      if (cid) {
        setHoverCandidateId(cid);
        onSelectCandidate(cid);
      }
    };

    const plotlyEl = el as unknown as {
      on?: (ev: string, cb: (d: { points?: Array<{ customdata?: unknown }>; index?: number }) => void) => void;
      removeAllListeners?: (ev: string) => void;
    };
    plotlyEl.removeAllListeners?.('plotly_click');
    plotlyEl.removeAllListeners?.('plotly_hover');
    plotlyEl.removeAllListeners?.('plotly_clickannotation');
    plotlyEl.on?.('plotly_click', handleClick);
    plotlyEl.on?.('plotly_hover', handleHover);
    plotlyEl.on?.('plotly_clickannotation', handleAnnotation);

    return () => {
      plotlyEl.removeAllListeners?.('plotly_click');
      plotlyEl.removeAllListeners?.('plotly_hover');
      plotlyEl.removeAllListeners?.('plotly_clickannotation');
    };
  }, [
    project,
    selectedCandidateId,
    selectedMetric,
    theme,
    xAxisMode,
    measureMode,
    plotStyle,
    logY,
    logX,
    canLogY,
    canLogX,
    showTapOverlay,
    matchingTapDistY,
    matchingTapDistX,
    metricObs,
    xMetricObs,
    unitLabel,
    xUnitLabel,
    activeXContext,
    activeYContext,
    candidates,
    availableByMetric,
    counts.shown,
    hasSummaries,
    rawMode,
    summaryMode,
    profileTapMetrics.length,
    profileSeries,
    effectiveProfileAll,
    tapReference,
    tempCompareRaw,
    atlas?.visible,
    onSelectCandidate,
    axisSelection,
    axisGroup,
    traceEntries,
    traceRow,
  ]);

  function plotCaption(){
    if (axisSelection) return [
      `${selectedMetric} · ${axisSelection.name} (${axisSelection.unit}) · individual readings`,
      `${traceEntries.filter(e => e.included).length} included · ${traceEntries.filter(e => !e.included).length} excluded`,
      ...traceEntries.map(({row,reason}) => [row.sourceRow != null ? `Row ${row.sourceRow}` : row.id,
        project.candidates.find(c => c.id === row.candidateId)?.label,row.axisValue,row.value,row.unit,
        row.conditions,row.sample,row.replicateSet,row.source,reason].filter(v => v !== undefined && v !== '').join(' · ')),
    ].join('  /  ');
    const profile = plotStyle === 'profile' && xAxisMode === 'candidate';
    const groups = profile ? profileSeries : [activeYContext, activeXContext].filter(Boolean);
    const sources = groups.map((g,i) => {
      const axis = !profile && groups.length === 2 ? (i ? 'X · ' : 'Y · ') : '';
      const selected = g.rows.filter(row=>row.candidateId===selectedCandidateId);
      const row = selected.length === 1 ? selected[0] : null;
      const summary = row && !isIndividualMeasurement(row)
        ? ' · ' + (row.statistic || 'Summary') + (row.n == null ? '' : ' n=' + row.n) : '';
      const selectedSeries = g.candidates.find(c => c.cand.id === selectedCandidateId);
      const selectedIssue = contextIssue(selectedSeries, 'candidate', g.metric, availableByMetric, selectedCandidateId);
      const value = row ? ' · ' + row.value + ' ' + row.unit + summary :
        selected.length ? ' · '+selected.length+' records' :
        selectedIssue === 'other context' ? ' · Other measurement contexts' : ' · No record';
      const other=project.candidates.length===2?g.rows.filter(r=>r.candidateId!==selectedCandidateId):[];
      const comparison=other.length===1?' · '+project.candidates.find(c=>c.id===other[0].candidateId)?.label+' · '+other[0].value+' '+other[0].unit:'';
      return axis + g.metric + ' · ' + g.label + ' · Active '+(project.candidates.find(c=>c.id===selectedCandidateId)?.label??'') + value + comparison;
    });
    if (selectedTapVerdict && !profile && activeYContext) {
      sources.push('Active · P'+selectedTapVerdict.tapClass.percentile+' · n='+activeYContext.sorted.length);
    }
    if (referenceWarning) sources.unshift(referenceWarning);
    if (tapReference && (showTapOverlay || profile) && groups.some(g=>g.tap))
      sources.push([tapReference.dataset.title,tapReference.dataset.version,referenceDigest].filter(Boolean).join(' · '));
    if (tempCompareRaw.trim() && Number.isFinite(Number(tempCompareRaw)) && showTapOverlay &&
        ySortedTap.length && plotStyle === 'dist' && xAxisMode === 'candidate') sources.push('Temporary comparison · ' + tempCompareRaw);
    if(summaryMode)sources.push('Error bars where available · '+measureMode);
    for(const g of groups){
      for(const r of g.rows){
        if(!r.eventTime&&r.sd==null&&r.sem==null&&r.n==null)continue;
        sources.push([g.metric,project.candidates.find(c=>c.id===r.candidateId)?.label,r.source,r.eventTime,r.statistic,
          r.n!=null?'n='+r.n:'',r.sd!=null?'SD '+r.sd:'',r.sem!=null?'SEM '+r.sem:''].filter(Boolean).join(' / '));
      }
    }
    if (plotIssues.length) sources.push('Values not plotted · ' + plotIssues.map(issue =>
      [issue.label, issue.detail].join(' · ')).join('; '));
    return [counts.caption,...sources].join('  /  ');
  }
  React.useImperativeHandle(captureRef, () => async () => {
    if (!project.measurements.length) return {caption:'No measurement records'};
    const el = plotRef.current;
    if (!el) throw Error('Plot is not ready');
    const png = await Plotly.toImage(el, {format:'png', width:660, height:375});
    return {png, caption:plotCaption()};
  });

  const handleExport = async (format: 'svg' | 'png') => {
    if (!plotRef.current) return;
    setExportError('');
    try {
      const uri = await Plotly.toImage(plotRef.current, {
        format,
        width: 960,
        height: 540,
      });
      const a = document.createElement('a');
      const lines=plotCaption().match(/.{1,100}(?:\s|$)|.{1,100}/gu)??[];
      const height=552+18*lines.length;
      const paper=theme==='dark'?'#171f28':'#ffffff';
      if(format==='svg'){
        const xml=new DOMParser().parseFromString(decodeURIComponent(uri.slice(uri.indexOf(',')+1)),'image/svg+xml');
        const svg=xml.documentElement;
        if(svg.localName!=='svg')throw Error('Invalid SVG');
        svg.setAttribute('height',String(height));svg.setAttribute('viewBox','0 0 960 '+height);
        const bg=xml.createElementNS('http://www.w3.org/2000/svg','rect');
        bg.setAttribute('width','960');bg.setAttribute('height','540');bg.setAttribute('fill',paper);
        svg.prepend(bg);
        const footer=bg.cloneNode() as SVGRectElement;
        footer.setAttribute('y','540');footer.setAttribute('height',String(height-540));footer.setAttribute('fill','white');
        svg.append(footer);
        lines.forEach((line,i)=>{
          const text=xml.createElementNS('http://www.w3.org/2000/svg','text');
          text.setAttribute('x','10');text.setAttribute('y',String(555+i*18));
          text.setAttribute('font-size','13');text.setAttribute('fill','#486378');
          text.setAttribute('textLength',String(Math.min(930,line.length*7)));
          text.setAttribute('lengthAdjust','spacingAndGlyphs');
          text.textContent=line;svg.append(text);
        });
        a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
        setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      }else{
        if(height>16000)throw Error('Use SVG for long captions');
        const img=new Image();img.src=uri;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=960;canvas.height=height;
        const ctx=canvas.getContext('2d')!;
        ctx.fillStyle=paper;ctx.fillRect(0,0,960,540);ctx.drawImage(img,0,0);ctx.fillStyle='white';ctx.fillRect(0,540,960,height-540);
        ctx.font='13px sans-serif';ctx.fillStyle='#354b5e';
        lines.forEach((line,i)=>ctx.fillText(line,10,555+i*18,930));
        a.href=canvas.toDataURL();
      }
      a.download = `${selectedMetric.replace(/\W+/g, '-').toLowerCase()}.${format}`;
      a.click();
    } catch {
      setExportError(`Could not save the plot as ${format.toUpperCase()}.`);
    }
  };

  const startCandidateDrag = (event: React.DragEvent, id: string) => {
    event.dataTransfer.setData(candidateType, id);
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleSwapAxes = () => {
    if (xAxisMode === 'candidate') return;
    const prevY = selectedMetric;
    onChangeMetric(xAxisMode);
    setXAxisMode(prevY);
    setYContextKey(xContextKey);
    setXContextKey(yContextKey);
  };

  if (!project.measurements.length && onOpenImport) {
    return <section id="plots" className="pane-section" aria-labelledby="plotsTitle">
      <div className="pane-heading">
        <button type="button" className="btn-ghost" onClick={onOpenReference}>TAP-2 reference</button>
        <PaneActions id="plots" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
          disabled onExport={() => {}} exportLabel="Save plot SVG" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2">
        <span>No measurement records</span>
        <div className="flex gap-2">
          <button type="button" onClick={onOpenImport}>Import data</button>
          <button type="button" onClick={onOpenRecords} title="Measurement records and provenance">Add record</button>
        </div>
      </div>
    </section>;
  }

  return (
    <section id="plots" className="pane-section" aria-labelledby="plotsTitle">
      {!plotChains&&<div className="plot-controls">
        <div className="seg-group" role="group" aria-label="Plot view">
          <button aria-pressed={plotStyle!=='profile'} onClick={()=>setPlotStyle('bar')}>Summary</button>
          <button disabled={!!axisSelection||xAxisMode!=='candidate'} aria-pressed={plotStyle==='profile'} onClick={()=>setPlotStyle('profile')}>Profile</button>
        </div>
      </div>}
      {plotChains&&quickMetrics&&<div className="dna-quick" role="group" aria-label="Summary metric">
        {quickMetrics.map(metric=>{
          const records=project.measurements.filter(m=>m.metric===metric&&m.kind==='CALC');
          const row=records.find(m=>m.candidateId===selectedCandidateId);
          return <button key={metric} aria-pressed={selectedMetric===metric} disabled={!records.length}
            title={row?'Plot '+metric+' · '+row.conditions+' · '+row.source:'Unavailable for this sequence'} onClick={()=>{
              onChangeMetric(metric);setSelectedAxis(undefined);setYContextKey('');
              if(xAxisMode===metric)setXAxisMode('candidate');
            }}>{quickLabels[metric]??metric}<b title={row?.unit}>{row?metricText(metric,row.unit,row.value,records.map(r=>r.value))+(row.unit==='%'?'%':''):'—'}</b></button>;
        })}
      </div>}
      <div className="pane-heading plot-extras">
        <button type="button" title="Change axes and chart type" aria-expanded={chartControls} onClick={()=>setChartControls(x=>!x)}><SlidersHorizontal className="tool-symbol" aria-hidden="true"/>Chart {chartControls?'▴':'▾'}</button>{plotChains?dnaDetails:<div className="plot-record-count">{!chartControls&&<strong>{canLogX&&logX?'Log X ':''}{canLogY&&logY?'Log Y ':''}</strong>}<small title={[counts.caption, activeYContext?.label].filter(Boolean).join(' · ')}>{axisSelection
            ? `${traceEntries.filter(e=>e.included).length} readings` : counts.caption}</small>
        </div>}
        {!plotChains&&<button
          type="button"
          className="btn-ghost"
          onClick={onOpenRecords}
          title="Measurement records and provenance"
        >
          Data
        </button>}
        {!plotChains&&<button
          type="button"
          className="btn-ghost"
          onClick={onOpenReference}
          disabled={!tapReference}
          title={referenceWarning || "Browse TAP-2 clinical antibody benchmark distributions"}
        >
          {tapReference ? "TAP-2 reference" : "Ref"}
        </button>}
        <MarketReference palette={getCandidatePalette(theme)} rows={axisSelection ? axisGroup?.rows ?? [] : metricObs} project={project} selected={selectedCandidateId}/>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => void handleExport('png')}
          title="Save PNG"
        >
          PNG
        </button>
        <PaneActions id="plots" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
          onExport={() => void handleExport('svg')} exportLabel="Save plot SVG" />
      </div>

      {referenceWarning && <div role="status" className="text-[11px] px-2 py-1" id="referenceWarning">
        {referenceWarning}
        {replacement && <button type="button" className="ml-2" onClick={onReplaceReference}>
          Use installed version · {replacement}
        </button>}
      </div>}
      <div className="strip !mb-1" style={!chartControls?{display:"none"}:undefined}>
        <select
          id="metric"
          aria-label="Y-axis metric"
          value={selectedMetric}
          onChange={(e) => {
            const next = e.target.value;
            onChangeMetric(next);
            setSelectedAxis(undefined);
            setYContextKey('');
            if (xAxisMode === next) setXAxisMode('candidate');
          }}
          className="min-w-[115px] max-w-[185px]"
          title={`${selectedMetric} — ${getMetricGlossaryEntry(selectedMetric).summary}`}
        >
          {availableMetrics.map((m) => (
            <option key={m} value={m}>
              {shortMetricLabel(m)}
              {(m === selectedMetric ? matchingTapDistY : profileTapMetrics.includes(m)) ? ' ★ TAP-2' : ''}
            </option>
          ))}
        </select>

        {!axisSelection && yContextGroups.length > 1 && (plotStyle !== 'profile' || xAxisMode !== 'candidate') && (
          <select
            aria-label="Y-axis measurement context"
            value={activeYContext?.key ?? ''}
            onChange={(e) => setYContextKey(e.target.value)}
            className="max-w-[170px]"
            title={activeYContext?.label}
          >
            {yContextGroups.map((group) => (
              <option key={group.key} value={group.key} title={group.label}>{contextOption(group,yContextGroups)}</option>
            ))}
          </select>
        )}

        {axisSelection && axisGroups.length > 1 && <select aria-label="Y-axis measurement context"
          value={axisGroup?.key ?? ''} onChange={e=>setYContextKey(e.target.value)}>
          {axisGroups.map(g => <option key={g.key} value={g.key}>{[
            g.rows[0].unit || 'Unit unknown',g.rows[0].kind,g.rows[0].conditions || 'Conditions unknown',
            g.rows[0].source || 'Source unknown'].join(' · ')}</option>)}
        </select>}

        {!axisSelection && xAxisMode !== 'candidate' && (
          <button
            type="button"
            className="btn-ghost !px-1.5"
            onClick={handleSwapAxes}
            aria-label="Swap X and Y axes"
            title="Swap X and Y axes"
          >
            ⇄
          </button>
        )}

        {!axisSelection && <select
          id="xMetric"
          aria-label="X-axis dimension"
          value={xAxisMode}
          onChange={(e) => setXAxisMode(e.target.value)}
          className="max-w-[125px]"
        >
          <option value="candidate">Candidate</option>
          {availableMetrics
            .filter((m) => m !== selectedMetric)
            .map((m) => (
              <option key={m} value={m}>
                vs {shortMetricLabel(m)}
              </option>
            ))}
        </select>}

        {axisOptions.length > 0 && <select aria-label="Measurement X axis" title="Choose a supplied numeric axis"
          value={axisSelection ? axisKey(axisSelection) : ''} onChange={e=>{
            const next = axisOptions.find(a=>axisKey(a)===e.target.value);
            if (!next) {
              const row = axisGroup?.rows[0];
              setYContextKey(row ? measurementContextKey(row) : '');
              setSelectedAxis(undefined);
              return;
            }
            const current = axisGroup?.rows[0] ?? activeYContext?.rows[0];
            const groups = axisContexts(project.measurements.filter(r=>r.metric===selectedMetric),next);
            const matching = groups.find(g=>{
              const r=g.rows[0];
              return current && r.unit===current.unit && r.kind===current.kind &&
                (r.conditions??'')===(current.conditions??'') && (r.source??'')===(current.source??'');
            });
            setYContextKey((matching ?? groups[0])?.key ?? '');
            setSelectedAxis(next); setXAxisMode('candidate'); setLogX(false); setLogY(false);
          }}>
          <option value="">Measurement X axis</option>
          {axisOptions.map(a=><option key={axisKey(a)} value={axisKey(a)}>{a.name} ({a.unit})</option>)}
        </select>}

        {!axisSelection && xAxisMode !== 'candidate' && xContextGroups.length > 1 && (
          <select
            aria-label="X-axis measurement context"
            value={activeXContext?.key ?? ''}
            onChange={(e) => setXContextKey(e.target.value)}
            className="max-w-[170px]"
            title={activeXContext?.label}
          >
            {xContextGroups.map((group) => (
              <option key={group.key} value={group.key} title={group.label}>{contextOption(group,xContextGroups)}</option>
            ))}
          </select>
        )}

        {!axisSelection && xAxisMode === 'candidate' && (
          <>
            <div className="seg-group" role="group" aria-label="Plot type">
              {(['bar', 'box', 'dist', 'profile'] as PlotView['plotStyle'][]).filter(style=>plotChains||style!=='profile').map((style) => (
                <button
                  key={style}
                  type="button"
                  aria-pressed={plotStyle === style}
                  onClick={() => {
                    setPlotStyle(style);
                    if (
                      (style === 'dist' || style === 'profile') &&
                      matchingTapDistY &&
                      !showTapOverlay
                    ) {
                      setShowTapOverlay(true);
                    }
                  }}
                >
                  {style === 'bar'
                    ? 'Bar'
                    : style === 'box'
                    ? 'Box'
                    : style === 'dist'
                    ? 'Dist'
                    : plotChains?'Multi':'Profile'}
                </button>
              ))}
            </div>

            {plotStyle === 'bar' && (
              <select
                aria-label="Replicate statistic"
                value={hasSummaries ? measureMode : 'individual'}
                disabled={!hasSummaries}
                onChange={(e) => setMeasureMode(e.target.value as MeasureViewMode)}
              >
                <option value="SD">SD</option>
                <option value="SEM">SEM</option>
                <option value="individual">Pts</option>
              </select>
            )}

            {plotStyle === 'profile' &&
              profileTapMetrics.length > 0 &&
              series.length > profileTapSeries.length && (
                <div className="seg-group" role="group" aria-label="Profile metrics">
                  <button
                    type="button"
                    aria-pressed={profileScope === 'tap'}
                    onClick={() => setProfileScope('tap')}
                    title="Plot TAP-2 matched metrics on the 664 clinical-stage percentile scale"
                  >
                    TAP-2
                  </button>
                  <button
                    type="button"
                    aria-pressed={profileScope === 'all'}
                    onClick={() => setProfileScope('all')}
                    title="Show matched TAP-2 percentiles and project ranges for all other series"
                  >
                    All {series.length}
                  </button>
                </div>
              )}
          </>
        )}

        {!axisSelection && canLogY && plotStyle !== 'dist' && plotStyle !== 'profile' && (
          <button
            type="button"
            aria-pressed={logY}
            onClick={() => setLogY((p) => !p)}
            className={suggestLogY ? 'plot-log-suggest' : undefined}
            title={suggestLogY ? 'A positive bar is at most 5% of the largest. Select to use a logarithmic Y axis.' : 'Log Y scale'}
          >
            Log Y{suggestLogY && <span className="plot-log-hint">Suggested</span>}
          </button>
        )}

        {!axisSelection && xAxisMode !== 'candidate' && canLogX && (
          <button
            type="button"
            aria-pressed={logX}
            onClick={() => setLogX((p) => !p)}
            title="Log X scale"
          >
            Log X
          </button>
        )}

        {!axisSelection && !(xAxisMode === 'candidate' && plotStyle === 'profile') && (
          hasAnyTapMatch ? (
            <button
              type="button"
              id="tapOverlayBtn"
              aria-pressed={showTapOverlay}
              onClick={() => setShowTapOverlay((p) => !p)}
              title="Toggle TAP-2 clinical benchmark zone (664 clinical antibodies)"
            >
              TAP-2 (664)
            </button>
          ) : profileTapMetrics.length > 0 ? (
            <button
              type="button"
              id="tapOverlayBtn"
              onClick={() => {
                onChangeMetric(profileTapMetrics[0]);
                setYContextKey(profileTapSeries[0].key);
                setXAxisMode('candidate');
                setPlotStyle('dist');
                setShowTapOverlay(true);
              }}
              title={`Compare ${shortMetricLabel(profileTapMetrics[0])} against 664 clinical antibodies`}
            >
              TAP-2 → {compactMetricLabel(profileTapMetrics[0])}
            </button>
          ) : null
        )}

        {!axisSelection && showTapOverlay && ySortedTap.length > 0 && tapReference && matchingTapDistY && activeYContext && xAxisMode === 'candidate' && plotStyle === 'dist' && (
          <input
            type="number"
            id="tempCompareValue"
            value={tempCompareRaw}
            onChange={(e) => setTempCompare({ context: activeYContext.key, reference: matchingTapDistY, package: tapReference, raw: e.target.value })}
            aria-label="Temporary comparison value"
            placeholder="compare…"
            title="Type a value to see its percentile on the distribution (temporary — not saved)"
            style={{ width: 86, fontSize: 11, padding: '2px 5px' }}
            className="rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] placeholder-[var(--secondary)]"
          />
        )}
      </div>

      {!axisSelection && selectedTapVerdict ? (
        <div
          id="tapVerdictStrip"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-1 text-[11px]"
        >
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold ${
              selectedTapVerdict.tapClass.zone === 'normal'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                : selectedTapVerdict.tapClass.zone === 'borderline'
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
            }`}
            title="Position in the TAP-2 reference cohort for this metric only"
          >
            {selectedTapVerdict.tapClass.zone === 'normal'
              ? 'Within P5–P95'
              : selectedTapVerdict.tapClass.zone === 'borderline'
              ? 'Outer 5%'
              : 'Outside cohort range'}
          </span>
          <span className="text-[var(--ink)] font-medium">
            {selectedTapVerdict.candidateName} {formatPlotValue(selectedTapVerdict.tapClass.value)}{' '}
            {selectedTapVerdict.unit}
          </span>
          <span className="text-[var(--secondary)]">
            5–95%: {formatPlotValue(selectedTapVerdict.tapClass.q05)}–
            {formatPlotValue(selectedTapVerdict.tapClass.q95)}
          </span>
          <span className="ml-auto inline-flex items-center gap-2 text-[10.5px] text-[var(--secondary)]">
            <span className="inline-flex items-center gap-1" title="Middle 90% of 664 clinical mAbs">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
              5–95%
            </span>
            <span className="inline-flex items-center gap-1" title="Extreme 5% clinical tails">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
              5%
            </span>
            <button
              type="button"
              className="btn-ghost !px-1 !py-0 text-[10.5px]"
              onClick={onOpenReference}
              title="1 of 5 TAP-2 benchmarks computed from sequence; 4 require 3D Fv models"
            >
              {profileTapMetrics.length}/{tapRefMetricCount} ↗
            </button>
          </span>
        </div>
      ) : !axisSelection && plotStyle === 'profile' && !effectiveProfileAll && profileTapMetrics.length > 0 ? (
        <div
          id="tapVerdictStrip"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-1 text-[11px]"
        >
          <span className="font-semibold text-[var(--ink)]">TAP-2 (664)</span>
          <span className="inline-flex items-center gap-1 text-[var(--secondary)]">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            5–95%
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--secondary)]">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
            5%
          </span>
          <button
            type="button"
            className="btn-ghost ml-auto !px-1 !py-0 text-[10.5px]"
            onClick={onOpenReference}
            title="1 of 5 TAP-2 benchmarks computed from sequence; 4 require 3D Fv models"
          >
            {profileTapMetrics.length}/{tapRefMetricCount} matched ↗
          </button>
        </div>
      ) : null}

      {exportError && <div role="alert" className="plot-export-error">{exportError}</div>}
      {dragCandidate && chartControls && <div className="plot-drag-row">
        <button type="button" draggable
          onDragStart={event => startCandidateDrag(event, dragCandidate.id)}
          onClick={() => onSelectCandidate(dragCandidate.id)}
          title="Drag to Sequences or Structures, or click to select"
          aria-label={`Select or drag ${dragCandidate.label} to Sequences or Structures`}>
          <span aria-hidden="true">⠿</span> {dragCandidate.label}
        </button>
      </div>}
      <div className="plot-mobile-axis">
        {axisSelection ? `${selectedMetric} (${axisGroup?.rows[0]?.unit ?? ''}) / ${axisSelection.name} (${axisSelection.unit})` :
          xAxisMode === 'candidate' && plotStyle === 'profile'
          ? `Profile · ${effectiveProfileAll ? (profileTapMetrics.length ? 'TAP-2 percentile / ' : '') + 'Project range (%)' : 'TAP-2 percentile'}` :
          xAxisMode === 'candidate' && plotStyle === 'dist'
            ? `${selectedMetric}${unitLabel ? ` (${unitLabel})` : ''} · Count`
            : `Y · ${selectedMetric}${unitLabel ? ` (${unitLabel})` : ''}`}
        {xAxisMode !== 'candidate' && `  /  X · ${xAxisMode}${xUnitLabel ? ` (${xUnitLabel})` : ''}`}
      </div>
      <div id="plotContainer" ref={plotRef} role="img" aria-label="Measurement chart" />
      {!axisSelection && plotIssues.length > 0 && <div className="plot-issues" aria-label="Values not plotted">
        {plotIssues.map(issue => <button type="button" key={`${issue.id}:${issue.detail}`}
          className="plot-issue" draggable
          onDragStart={event => startCandidateDrag(event, issue.id)}
          onClick={() => onSelectCandidate(issue.id)}
          aria-pressed={issue.id === selectedCandidateId}
          title={issue.description}>
          <span aria-hidden="true">{issue.detail.endsWith('ambiguous') ? '?' : '—'}</span>
          <span>{issue.label}</span><small>{issue.detail}</small>
        </button>)}
      </div>}
      <MeasurementSourceRows label={selectedMetric} entries={traceEntries} candidates={project.candidates}
        selectedCandidateId={selectedCandidateId} selectedRowId={traceRow} open={traceOpen} onOpen={setTraceOpen}
        onSelect={(candidate,row)=>{setTraceRow(row);onSelectCandidate(candidate);}} />
      <MeasurementSourceRows label={xAxisMode} entries={xTraceEntries} candidates={project.candidates}
        selectedCandidateId={selectedCandidateId} selectedRowId={traceRow} open={xTraceOpen} onOpen={setXTraceOpen}
        onSelect={(candidate,row)=>{setTraceRow(row);onSelectCandidate(candidate);}} />
    </section>
  );
};
