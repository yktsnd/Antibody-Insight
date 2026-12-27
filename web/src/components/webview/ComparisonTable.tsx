import {metricText} from '../../domain/metricDisplay';
import { useState } from 'react';
import { ChevronDown, ChevronRight, ChartColumn } from 'lucide-react';
import { comparisonRows, sourceNames } from '../../domain/comparisonRows';
import { getMetricGlossaryEntry } from '../../domain/webviewData';
import './ComparisonTable.css';

interface Props {
  data: ReturnType<typeof comparisonRows>;
  color: (id: string) => string;
  plotIndex?: number;
  onPlot: (index: number, reference: boolean) => void;
  onRecords: () => void;
}

export function ComparisonTable({data, color, plotIndex, onPlot, onRecords}: Props) {
  const [details,setDetails] = useState<string>();
  if (!data.rows.length) return <p role="status">No measurements for this selection.</p>;
  return <div className="comparison-scroll">
    {data.warning && <small>{data.warning}</small>}
    <table className="comparison-values" aria-label="Values by candidate and measurement context">
      <thead><tr>
        <th scope="col">Metric</th>
        {data.columns.map((c,i) => <th scope="col" key={c.id}>
          <small>{i ? 'Compared' : 'Selected'}</small>
          <i style={{background:color(c.id)}} />{c.label}
        </th>)}
        <th scope="col" aria-label="Plot"/>
      </tr></thead>
      {data.rows.map(({key,obs,cells,index,reference,repeated}) => {
        const peers = cells.flatMap(c=>c.value?[c.value.mean]:[]);
        const expanded = details === key;
        const Arrow = expanded ? ChevronDown : ChevronRight;
        const gravy = obs.metric === 'VH Hydropathy (GRAVY)' && obs.unit === 'KD';
        const label = obs.metric === 'Total CDR Length' ? 'Total CDR length' :
          gravy ? 'VH GRAVY' : obs.metric === 'SARS-CoV-2 pseudovirus neutralization IC50' ?
          'IC50' : getMetricGlossaryEntry(obs.metric).compactLabel || obs.metric;
        return <tbody key={key} className={index===plotIndex?'current-metric':''}>
          <tr>
            <th scope="row">
              <button type="button" className="btn-ghost metric-source" aria-expanded={expanded}
                title={obs.metric + ' · Conditions and source'} onClick={()=>setDetails(expanded?undefined:key)}>
                <Arrow size={12}/><span>{label}</span>
              </button>
              <small>{sourceNames[obs.kind]}{reference && ' · TAP-2'}</small>
              {repeated && <small>{[obs.conditions,obs.source].filter(Boolean).join(' · ') || 'No context recorded'}</small>}
            </th>
            {cells.map(({candidate,count,value,rank,samples})=><td key={candidate.id}>
              {value ? <><button type="button" className="metric-number" title={String(value.mean)} aria-expanded={expanded}
                  onClick={()=>setDetails(expanded?undefined:key)}>{metricText(obs.metric,obs.unit,value.mean,peers)}</button> <span>{gravy ? '' : obs.unit}</span>
                {samples && <small>{samples}</small>}
                {value.basis !== 'Individual' && <small>{value.basis}{value.n != null && ' · n='+value.n}</small>}
                {rank && <small>P{rank.percentile}</small>}</> :
                count ? <button type="button" onClick={onRecords}>{count} record{count===1?'':'s'}</button> : <span aria-label="Missing">—</span>}
            </td>)}
            <td><button type="button" className="btn-ghost" title={'Plot '+obs.metric} aria-label={'Plot '+obs.metric}
              onClick={()=>onPlot(index,!!reference)}><ChartColumn size={15}/></button></td>
          </tr>
          {reference && <tr><td className="comparison-ref" colSpan={cells.length+2}>
            TAP-2 · {reference.n} Fvs · Median {reference.median} {obs.unit}
          </td></tr>}
          {expanded && <tr><td className="comparison-detail" colSpan={cells.length+2}>
            <b>{obs.metric}</b>
            <div>Conditions · {obs.conditions || 'Not recorded'}</div>
            <div>Source · {obs.source || 'Not recorded'}</div>
            {cells.map(({candidate,value})=>value && <div key={candidate.id}>
              {candidate.label} · {value.mean} {gravy ? '(Kyte–Doolittle)' : obs.unit} · {value.basis}
              {value.n != null && ' · n='+value.n}{value.sd != null && ' · SD '+value.sd}{value.sem != null && ' · SEM '+value.sem}
            </div>)}
            {reference && <div>P = percentile in the reference cohort. {data.cohort?.version}
              {data.cohort?.digest && <span title={data.cohort.digest}> · {data.cohort.digest.slice(0,12)}</span>}
              {data.cohort?.doi && <div>DOI · {data.cohort.doi}</div>}
            </div>}
          </td></tr>}
        </tbody>;
      })}
    </table>
    <small>{data.rows.some(r=>r.cells.some(c=>!c.count)) && '— Missing · '}Select a metric for conditions and source.</small>
  </div>;
}
