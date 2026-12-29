import './CandidateList.css';
import {BookOpen, Calculator, FlaskConical, FileInput} from 'lucide-react';
import {ListTree, Columns3} from 'lucide-react';
import {metricText} from '../../domain/metricDisplay';
import {visibleCandidateCsv} from '../../domain/visibleCandidateCsv';
import {sourceNames} from '../../domain/comparisonRows';
import {areComponentsComparable} from '../../domain/sequenceTools';
import {compatibleChain,sceneColors} from '../../domain/atlasScene';
import {Eye,EyeOff} from 'lucide-react';
import {FormatFilter} from '../../FormatFilter';
import {formatTags,matchesFormats} from '../../domain/formats';
import { ComparisonTable } from './ComparisonTable';
import { comparisonRows, comparisonTsv } from '../../domain/comparisonRows';
import { ChevronDown, ChevronRight, ArrowUp, ArrowDown, Ellipsis } from 'lucide-react';
import { PaneActions, candidateType } from './PaneActions';
import { t } from '../../workspaceText';
import React, { useEffect, useMemo, useState } from 'react';
import {
  classifyTapValue,
  findComparableTapDistribution,
  sortedDistributionValues,
  getMetricGlossaryEntry,
  displayedMeasurement,
  measurementSortBlocks,
} from '../../domain/webviewData';
import type {
  CandidateRecord,
  MeasurementObservation,
  ProjectDataset,
  SequenceComponent,
  TapReferencePackage,
} from '../../domain/webviewTypes';

export const CANDIDATE_PALETTE = [
  '#0f766e',
  '#c2620a',
  '#2f66d0',
  '#be4855',
  '#8656bc',
  '#326b98',
  '#72713b',
  '#b65284',
];

export const CANDIDATE_PALETTE_DARK = [
  '#2dd4bf',
  '#fb923c',
  '#60a5fa',
  '#fb7185',
  '#a78bfa',
  '#38bdf8',
  '#a3e635',
  '#f472b6',
];

export function getCandidatePalette(theme: 'light' | 'dark' = 'light'): string[] {
  return theme === 'dark' ? CANDIDATE_PALETTE_DARK : CANDIDATE_PALETTE;
}

function shortMetricHeader(metric: string): string {
  return getMetricGlossaryEntry(metric).compactLabel;
}

function shortComponentLabel(label: string): string {
  if (label === 'Heavy chain expression construct (pTT5)') return 'pTT5 HC construct';
  return label;
}

interface AntibodiesPaneProps {
  scene?: {observed:boolean;active:SequenceComponent;visible:string[];selected:Map<string,string>;error:string;
    change:(id:string)=>void;toggle:(id:string)=>void;solo:(id:string)=>void};
  showValues: boolean;
  setShowValues: (visible:boolean) => void;
  referenceDigest?: string;
  referenceWarning?: string;
  plotIndex?: number;
  onPlotRow: (index:number, reference:boolean) => void;
  project: ProjectDataset;
  selectedComponentId: string;
  selectedCandidateId: string;
  compareCandidateId?: string;
  visibleMetrics: string[];
  onPreset: (metrics: string[]) => void;
  theme?: 'light' | 'dark';
  tapReference?: TapReferencePackage | null;
  isMaximized: boolean;
  onSelectComponent: (compId: string) => void;
  onCompareCandidate: (candidateId: string) => void;
  onSelectCandidate: (candidateId: string) => void;
  onOpenColumns: () => void;
  onOpenRecords: () => void;
  onOpenCandidateDetails: (candidate: CandidateRecord) => void;
  onToggleMaximize: () => void;
}

export const AntibodiesPane: React.FC<AntibodiesPaneProps> = ({
  project,
  selectedComponentId,
  selectedCandidateId,
  scene,compareCandidateId, showValues, setShowValues, referenceDigest, referenceWarning, plotIndex, onPlotRow,
  visibleMetrics,
  onPreset,
  theme = 'light',
  tapReference,
  isMaximized,
  onSelectComponent,
  onSelectCandidate, onCompareCandidate,
  onOpenColumns,
  onOpenRecords,
  onOpenCandidateDetails,
  onToggleMaximize,
}) => {
  const listRef=React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(()=>{
    const list=listRef.current;
    if(!list)return;
    // Scroll only the table, leaving the other panes and the user's sort unchanged.
    const reveal=()=>{
      const current=list.querySelector('.candidate-summary-btn[aria-current="true"]');
      if(!current||!list.clientHeight)return;
      const bounds=list.getBoundingClientRect(),row=current.getBoundingClientRect();
      const top=bounds.top+(list.querySelector('thead')?.getBoundingClientRect().height??0);
      if(row.top<top||row.bottom>bounds.bottom)
        list.scrollTop+=row.top-top-4;
    };
    const resize=new ResizeObserver(reveal);
    resize.observe(list);
    reveal();
    return ()=>resize.disconnect();
  },[selectedCandidateId,showValues,project.candidates]);
  const [expandedValue, setExpandedValue] = useState('');
  const [formats,setFormats]=useState<string[]>([]);
  const [filterText, setFilterText] = useState('');
  // Manual disclosure is independent of the active candidate.
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [allMetrics,setAllMetrics] = useState(false);
  const [requestedSortCol, setSortCol] = useState('candidate');
  const sortBlocks = useMemo(() => measurementSortBlocks(project.measurements), [project.measurements]);
  const sortCol = sortBlocks.has(requestedSortCol) ? 'candidate' : requestedSortCol;
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    setExpandedIds(prev => {
      if (!(selectedCandidateId in prev)) return prev;
      const next = { ...prev };
      delete next[selectedCandidateId];
      return next;
    });
  }, [selectedCandidateId]);

  const measurementGroups = useMemo(() => {
    const grouped = new Map<string, MeasurementObservation[]>();
    for (const m of project.measurements) {
      const key = JSON.stringify([m.candidateId, m.metric]);
      const list = grouped.get(key) ?? [];
      list.push(m);
      grouped.set(key, list);
    }
    return grouped;
  }, [project.measurements]);

  const summaryByCandidateMetric = useMemo(() => {
    return new Map(Array.from(measurementGroups, ([key, rows]) =>
      [key, displayedMeasurement(rows)] as const));
  }, [measurementGroups]);

  const peerValues = useMemo(()=>{
    const values=new Map<string,number[]>();
    for(const [key,rows] of measurementGroups){
      const summary=summaryByCandidateMetric.get(key);
      if(!summary)continue;
      const context=JSON.stringify([rows[0].metric,rows[0].unit]);
      if(!values.has(context))values.set(context,[]);
      values.get(context)!.push(summary.mean);
    }
    return values;
  },[measurementGroups,summaryByCandidateMetric]);

  const tapValues = useMemo(() => new Map(tapReference?.distributions.map(d =>
    [d, sortedDistributionValues(d)] as const)), [tapReference]);

  const palette = useMemo(() => getCandidatePalette(theme), [theme]);

  const colorIndexById = useMemo(() => {
    const map = new Map<string, string>();
    project.candidates.forEach((c, idx) => {
      const layer=scene?.observed?scene.visible.findIndex(id=>project.components.some(x=>x.candidateId===c.id&&x.id===id)):-1;
      map.set(c.id, layer>=0?sceneColors[layer]:scene?.observed?'#8292a1':palette[idx % palette.length]);
    });
    return map;
  }, [project.candidates,project.components, palette,scene]);

  const componentsByCandidate = useMemo(() => {
    const map = new Map<string, SequenceComponent[]>();
    for (const comp of project.components) {
      const list = map.get(comp.candidateId) ?? [];
      list.push(comp);
      map.set(comp.candidateId, list);
    }
    return map;
  }, [project.components]);

  const filteredCandidates = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = project.candidates.filter((c) => {
      if (!matchesFormats(formatTags(c.format),formats)) return false;
      if (!q) return true;
      const comps = componentsByCandidate.get(c.id) ?? [];
      return (
        c.label.toLowerCase().includes(q) ||
        (c.format ?? '').toLowerCase().includes(q) ||
        comps.some((comp) => comp.label.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      if (sortCol === 'candidate') {
        return sortAsc
          ? a.label.localeCompare(b.label)
          : b.label.localeCompare(a.label);
      }
      const ma = summaryByCandidateMetric.get(JSON.stringify([a.id, sortCol]))?.mean ?? Number.POSITIVE_INFINITY;
      const mb = summaryByCandidateMetric.get(JSON.stringify([b.id, sortCol]))?.mean ?? Number.POSITIVE_INFINITY;
      if(!Number.isFinite(ma)||!Number.isFinite(mb))return Number.isFinite(ma)?-1:Number.isFinite(mb)?1:0;
      return sortAsc ? ma - mb : mb - ma;
    });

    return list;
  }, [project.candidates, formats, filterText, componentsByCandidate, sortCol, sortAsc, summaryByCandidateMetric]);

  const handleSort = (col: string) => {
    if (sortCol === col) setSortAsc((p) => !p);
    else {
      setSortCol(col);
      setSortAsc(true);
    }
  };

  const metrics = useMemo(() => [...new Set(project.measurements.map(row => row.metric))], [project.measurements]);
  const comparison = useMemo(() => showValues ? comparisonRows(project, selectedCandidateId, compareCandidateId, tapReference, referenceDigest, referenceWarning) : null,
    [showValues, project, selectedCandidateId, compareCandidateId, tapReference, referenceDigest, referenceWarning]);
  const presets = {
    developability: metrics.filter(name => /total cdr length|viscosity|thermal stability|sasa|aggrega|\bagg\b|\bKD\b|affinity|IC50|EC50|SAP\b|TAP\b|hydropathy|charge|solubility|\bpI\b/i.test(name)),
    expression: metrics.filter(name => /yield|titer|titre|purity|monomer|endotoxin|expression|recovery/i.test(name)),
    quality: metrics.filter(name => /\bCAI\b|\bGC\b|restriction|identity|length|codon|sequence|mismatch/i.test(name)),
    all: metrics,
  };
  type Preset = keyof typeof presets;
  const options = Object.keys(presets) as Preset[];
  const current = options.find(key => presets[key].length && presets[key].length === visibleMetrics.length &&
    presets[key].every((metric, index) => visibleMetrics[index] === metric));

  const allExpanded = filteredCandidates.every(c => expandedIds[c.id] ?? (c.id === selectedCandidateId));
  const tableMetrics = allMetrics || visibleMetrics.length <= 1 ? visibleMetrics :
    [visibleMetrics.includes(sortCol) ? sortCol : visibleMetrics[0]];

  // Compact display does not change the configured export columns.
  function exportTable() {
    const provenance = (id:string,metric:string)=>{
      const rows=measurementGroups.get(JSON.stringify([id,metric]))??[];
      return [Array.from(new Set(rows.map(r=>r.source).filter(Boolean))).join(' | '),
        rows.flatMap(r=>r.sourceRow?[r.sourceRow]:[]).join(' | '),
        rows.flatMap(r=>r.axisName?[r.axisName+' '+r.axisValue+' '+r.axisUnit]:[]).join(' | ')];
    };
    const lines = [['Candidate', ...visibleMetrics,...visibleMetrics.flatMap(m=>[m+' · Source',m+' · Source rows',m+' · Axis'])]];
    for (const candidate of filteredCandidates) {
      lines.push([candidate.label, ...visibleMetrics.map(metric => {
        const key = JSON.stringify([candidate.id, metric]);
        const summary = summaryByCandidateMetric.get(key);
        const rows = measurementGroups.get(key) ?? [];
        if (!summary) return rows.length ? rows.length + ' records' : '—';
        return [summary.mean, rows[0]?.unit, summary.basis, rows[0]?.conditions].filter(v => v || v === 0).join(' ');
      }),...visibleMetrics.flatMap(m=>provenance(candidate.id,m))]);
    }
    const safeCell = (cell: string) => cell.replace(/[\t\r\n]+/g, ' ').replace(/^(\s*[=+@-])/, "'$1");
    const content = comparison ? comparisonTsv(comparison) : lines.map(row => row.map(safeCell).join('\t')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type: 'text/tab-separated-values;charset=utf-8' }));
    link.download = project.id + (comparison ? '-comparison.tsv' : '-candidates.tsv');
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportVisibleCsv() {
    const content = visibleCandidateCsv(filteredCandidates, visibleMetrics, project.measurements);
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], {type: 'text/csv;charset=utf-8'}));
    link.href = url;
    link.download = project.id + '-visible-candidates.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section id="antibodies" className="pane-section" aria-labelledby="antibodiesTitle">
      <div className="pane-heading">
        <h1 id="antibodiesTitle"><ListTree className="pane-symbol" size={15} aria-hidden="true"/>
          Antibodies <small>{!comparison&&filteredCandidates.length!==project.candidates.length
            ? filteredCandidates.length+'/'+project.candidates.length : project.candidates.length}</small>
        </h1>
        <div className="seg-group candidate-mode" role="group" aria-label="Antibody view">
          <button type="button" aria-pressed={!showValues} title="Show candidates and their chains" onClick={()=>setShowValues(false)}>Candidates</button>
          <button type="button" aria-pressed={showValues} title="Compare candidate values and sources" onClick={()=>setShowValues(true)}>Values</button>
        </div>
        {!showValues && <button
          type="button"
          className="btn-ghost"
          onClick={()=>{setAllMetrics(true);onOpenColumns()}}
          title="Choose visible table columns"
        >
          <Columns3 aria-hidden="true" className="tool-symbol"/>{t('columns')}
        </button>}
        {!showValues && <button type="button" className="btn-ghost" onClick={exportVisibleCsv}
          title="Export filtered candidates and all configured columns as CSV" aria-label="Export visible candidates as CSV">
          CSV
        </button>}
        <PaneActions id="antibodies" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
          onExport={exportTable} exportLabel={t('exportTable')} />
      </div>

      {scene?.error&&<small role="status">{scene.error}</small>}
      {comparison ? <ComparisonTable data={comparison} color={id=>colorIndexById.get(id) ?? palette[0]}
        plotIndex={plotIndex} onPlot={onPlotRow} onRecords={onOpenRecords} /> : <>
      <div className="candidate-filter-row">
        <select aria-label={t('preset')} title={t('preset')} value={current ?? ''}
          onChange={event => {
            const columns = presets[event.target.value as Preset];
            if (!columns?.length) return;
            if (!columns.includes(sortCol)) {
              setSortCol('candidate');
              setSortAsc(true);
            }
            setAllMetrics(true);
            onPreset(columns);
          }}>
          <option value="" disabled>{t('custom')}</option>
          {options.map(key => <option key={key} value={key} disabled={!presets[key].length}
            title={presets[key].join(', ') || t('noMetrics')}>{t(key)}</option>)}
        </select>
        <input
          id="candidateFilter"
          type="search"
          placeholder="Filter…"
          aria-label="Filter candidates"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        {(formats.length>0||project.candidates.some(c=>c.format?.trim())) &&
          <FormatFilter rows={project.candidates.map(c=>formatTags(c.format))} value={formats} onChange={setFormats}/>}
        {!filteredCandidates.some(c=>c.id===selectedCandidateId)&&(formats.length>0||filterText.trim())&&
          <button type="button" className="btn-ghost" title="Active candidate hidden by filters. Show all candidates."
            onClick={()=>{setFormats([]);setFilterText('')}}>Show all</button>}
        {project.candidates.length > 1 && filteredCandidates.length>1 && (
          <button
            type="button"
            className="btn-ghost text-[11px] !px-1.5"
            title={allExpanded ? 'Collapse to active candidate' : 'Expand all candidates'}
            onClick={() => setExpandedIds(allExpanded ? {} :
              Object.fromEntries(filteredCandidates.map(c=>[c.id,true])))}
          >
            {allExpanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      </div>

      <div id="candidates" ref={listRef}>
        <table className="candidate-table candidate-list" data-primary={tableMetrics.length===1} aria-label="Antibody candidates">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className="candidate-summary-btn"
                  onClick={() => handleSort('candidate')}
                >
                  Candidate {sortCol === 'candidate' ? (sortAsc ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : ''}
                </button>
                {!!visibleMetrics.length&&<select className="compact-sort" aria-label="Sort candidates by" value={sortCol}
                  onChange={e=>handleSort(e.target.value)}>
                  <option value="candidate">Name</option>
                  {visibleMetrics.map(m=><option key={m} value={m} disabled={sortBlocks.has(m)}>{shortMetricHeader(m)}</option>)}
                </select>}
                {visibleMetrics.length>1 && <button type="button" className="btn-ghost metric-toggle"
                  aria-pressed={allMetrics} title={allMetrics ? 'Show primary metric' : 'Show all chosen columns'}
                  onClick={()=>setAllMetrics(!allMetrics)}>
                  {allMetrics ? 'Primary only' : 'All metrics ('+visibleMetrics.length+')'}
                </button>}
              </th>
              {tableMetrics.map((metric) => {
                const glossary = getMetricGlossaryEntry(metric);
                const reason = sortBlocks.get(metric);
                return (
                  <th data-metric={shortMetricHeader(metric)} key={metric} title={reason ? `${metric}: ${reason}. Numeric sorting disabled.` : `${metric} — ${glossary.summary}`}>
                    <button
                      type="button"
                      className="candidate-summary-btn"
                      disabled={Boolean(reason)}
                      onClick={() => handleSort(metric)}
                    >
                      {shortMetricHeader(metric)} {sortCol === metric ? (sortAsc ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : ''}
                    </button>
                    {reason && <div className="text-[10px] font-normal">{reason}</div>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filteredCandidates.map((cand) => {
              const isCandSelected = cand.id === selectedCandidateId;
              const expanded =
                expandedIds[cand.id] ??
                isCandSelected;
              const comps = componentsByCandidate.get(cand.id) ?? [];
              const current=comps.find(c=>c.id===scene?.selected.get(cand.id));
              const compatible=(c:SequenceComponent)=>scene?.observed?compatibleChain(scene.active,c):!!scene&&areComponentsComparable(scene.active,c);
              const shown=current&&scene?.visible.includes(current.id);
              const swatch = colorIndexById.get(cand.id) ?? CANDIDATE_PALETTE[0];

              return (
                <tr
                  key={cand.id}
                  style={{ '--candidate-ink': swatch } as React.CSSProperties}
                  className={`candidate-row ${isCandSelected ? 'is-active' : ''} ${compareCandidateId === cand.id && !isCandSelected ? 'is-compare' : ''}`}
                >
                  <td>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          className="btn-ghost text-[10px] opacity-65 !px-0.5 !py-0"
                          aria-expanded={expanded}
                          aria-label={`Toggle chains for ${cand.label}`}
                          onClick={() =>
                            setExpandedIds((prev) => ({
                              ...prev,
                              [cand.id]: !(prev[cand.id] ?? isCandSelected),
                            }))
                          }
                        >
                          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                        <button
                          type="button"
                          className="candidate-summary-btn min-w-0"
                          aria-current={isCandSelected ? 'true' : undefined}
                          title={isCandSelected ? cand.label : cand.label + " · Shift+click to compare"}
                          draggable
                          onDragStart={event => {
                            event.dataTransfer.effectAllowed = 'copy';
                            event.dataTransfer.setData(candidateType, cand.id);
                          }}
                          onClick={event => {
                            if (event.shiftKey) return onCompareCandidate(cand.id);
                            if (isCandSelected && !expanded) setExpandedIds(prev=>({...prev,[cand.id]:true}));
                            onSelectCandidate(cand.id);
                          }}
                        >
                          <span className="swatch" style={{ background: swatch }} />
                          <span className="candidate-identity">
                            <span className="truncate">{cand.label}</span>
                            <small className="truncate" title={cand.format}>
                              {[...(cand.format ? formatTags(cand.format) : []), comps.length + (comps.length===1?' sequence':' sequences')].join(' · ')}
                            </small>
                          </span>
                        </button>
                        {!isCandSelected && <button type="button" className="compare-trigger"
                          aria-label={compareCandidateId===cand.id?'Stop comparing '+cand.label:'Compare with '+cand.label} aria-pressed={compareCandidateId === cand.id}
                          title={compareCandidateId===cand.id?'Stop comparing':'Compare with active chain'}
                          onClick={() => onCompareCandidate(cand.id)}>{compareCandidateId===cand.id?'Unpair':'Compare'}</button>}
                      </div>
                      <button
                        type="button"
                        className="btn-ghost text-[12px] !px-1 !py-0"
                        aria-label={`Details for ${cand.label}`}
                        title="Candidate molecular details"
                        onClick={() => onOpenCandidateDetails(cand)}
                      >
                        <Ellipsis size={14} />
                      </button>
                    </div>

                    {scene&&current&&project.candidates.length>1&&<div className="chain-actions">
                      <button type="button" disabled={isCandSelected||!compatible(current)}
                        aria-pressed={!!shown} aria-label={(shown?'Hide ':'Show ')+cand.label}
                        onClick={()=>scene.toggle(current.id)}>{shown?<Eye size={14}/>:<EyeOff size={14}/>}{!isCandSelected&&(shown?'Hide':'Show')}</button>
                      {expanded&&<>
                      <select aria-label={'Chain for '+cand.label} value={current.id} onChange={e=>scene.change(e.target.value)}>
                        {comps.filter(c=>c.kind==='AA'&&project.structures.some(b=>b.componentId===c.id)).map(c=><option key={c.id} value={c.id} disabled={!!shown&&!isCandSelected&&!compatible(c)}>
                          {scene.observed?project.structures.find(b=>b.componentId===c.id)?.chain+' · '+c.label.replace(/ · .$/,''):shortComponentLabel(c.label)}</option>)}
                      </select>
                      <button type="button" aria-label={'Solo '+cand.label} onClick={()=>scene.solo(current.id)}>Solo</button>
                      </>}
                    </div>}
                    {expanded && (
                      <div className="component-list">
                        {comps.map((comp) => {
                          const isCurrent = comp.id === selectedComponentId;
                          return (
                            <button
                              key={comp.id}
                              type="button"
                              className="component-btn"
                              title={`${comp.label} (${comp.sequence.length} ${comp.kind === 'AA' ? 'aa' : 'nt'})`}
                              aria-current={isCurrent ? 'true' : undefined}
                              onClick={() => onSelectComponent(comp.id)}
                            >
                              <span className="kind-tag">{comp.kind}</span>
                              <span className="flex-1 min-w-0 truncate">
                                {scene?.observed?project.structures.find(s=>s.componentId===comp.id)?.chain+' · '+comp.label.replace(/ · .$/,''):shortComponentLabel(comp.label)}
                              </span>
                              <span className="text-[11px] text-[var(--secondary)] tabular-nums">
                                {comp.sequence.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>

                  {tableMetrics.map((metric) => {
                    const key = JSON.stringify([cand.id, metric]);
                    const summary = summaryByCandidateMetric.get(key);
                    if (summary === undefined) {
                      return (
                        <td data-metric={shortMetricHeader(metric)} key={metric} className="text-[var(--secondary)]">
                          —
                        </td>
                      );
                    }
                    const rows = measurementGroups.get(key)!;
                    if (summary === null) {
                      const details = rows.map((row) => `${row.value} ${row.unit}; ${row.conditions ?? 'conditions unknown'}; ${row.source ?? 'source unknown'}`).join('\n');
                      return (
                        <td data-metric={shortMetricHeader(metric)} key={metric}>
                          <button type="button" className="text-[11px] text-[var(--secondary)]" title={details} onClick={onOpenRecords}>
                            {rows.length} records
                          </button>
                        </td>
                      );
                    }
                    const obs = rows[0];
                    const SourceIcon = {REF:BookOpen,CALC:Calculator,EXP:FlaskConical,EXT:FileInput}[obs.kind];
                    const tap = findComparableTapDistribution(tapReference ?? null, metric, rows);
                    const verdict = tap && classifyTapValue(tapValues.get(tap) ?? [], summary.mean);
                    const isOutlier = verdict && verdict.zone !== 'normal';
                    const details = [`${summary.mean} ${obs.unit}`, summary.basis, summary.basis !== 'Individual' && `n=${summary.n ?? 'unknown'}`,
                      summary.sd !== null && `SD ${summary.sd}`, summary.sem !== null && `SEM ${summary.sem}`,
                      obs.conditions, obs.source,obs.axisName && [obs.axisName,obs.axisValue,obs.axisUnit].join(' ')].filter(Boolean).join(' · ');
                    return (
                      <td data-metric={shortMetricHeader(metric)} key={metric} className="tabular-nums whitespace-nowrap" title={details}>
                        <button type="button" className="metric-number" aria-expanded={expandedValue===key}
                          aria-label={metric+' · '+details}
                          onClick={()=>setExpandedValue(expandedValue===key?'':key)}>
                          {metricText(metric,obs.unit,summary.mean,peerValues.get(JSON.stringify([metric,obs.unit])))}
                        </button>{' '}
                        {obs.unit && (
                          <span className="text-[11px] text-[var(--secondary)]">{obs.unit}</span>
                        )}
                        {verdict && (
                          <span
                            className={`ml-1 text-[10.5px] font-semibold ${
                              isOutlier ? 'text-[var(--diff-mark)]' : 'text-[var(--accent)]'
                            }`}
                            title={`TAP-2 n=${verdict.n}: P${verdict.percentile} (5–95%: ${verdict.q05.toFixed(1)}..${verdict.q95.toFixed(1)})`}
                          >
                            {isOutlier ? '!' : ''}P{verdict.percentile}
                          </span>
                        )}
                        <button type="button" className={`provenance ${obs.kind}`} title={sourceNames[obs.kind]} aria-label={sourceNames[obs.kind]}
                          aria-expanded={expandedValue===key} onClick={()=>setExpandedValue(expandedValue===key?'':key)}><SourceIcon size={13} aria-hidden="true"/></button>
                        {expandedValue===key&&<small className="metric-context">{sourceNames[obs.kind]} · {details}</small>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>}
    </section>
  );
};
