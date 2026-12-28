import React from 'react';
import type { TraceEntry } from '../../domain/measurementPlotTrace';
import type { CandidateRecord } from '../../domain/webviewTypes';
import './MeasurementSourceRows.css';

interface Props {
  label: string;
  entries: TraceEntry[];
  candidates: CandidateRecord[];
  selectedCandidateId: string;
  selectedRowId?: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  onSelect: (candidate: string, row: string) => void;
}

export function MeasurementSourceRows({label,entries,candidates,selectedCandidateId,selectedRowId,open,onOpen,onSelect}: Props) {
  const included = entries.filter(e => e.included).length;
  if (!entries.length) return null;
  return <details className="measurement-source-rows" open={open} onToggle={e => onOpen(e.currentTarget.open)}>
    <summary>{label} source rows · {included} included · {entries.length - included} excluded</summary>
    <div className="measurement-source-scroll">
      <table>
        <thead><tr><th>Record</th><th>Candidate</th><th>Value</th><th>Basis</th><th>Context and source</th></tr></thead>
        <tbody>{entries.map(({row,included,reason}) => {
          const candidate = candidates.find(c => c.id === row.candidateId);
          return <tr key={row.id} data-active={selectedRowId ? selectedRowId === row.id : selectedCandidateId === row.candidateId}>
            <td><button type="button" onClick={() => onSelect(row.candidateId,row.id)}
              aria-pressed={selectedRowId === row.id} title={row.id}>
              {row.sourceRow == null ? row.id : `Row ${row.sourceRow}`}
            </button></td>
            <td>{candidate?.label ?? row.candidateId}</td>
            <td>{String(row.value)} {row.unit}{row.axisName && <small>{row.axisName} · {row.axisValue == null ? 'unknown' : String(row.axisValue)} {row.axisUnit}</small>}</td>
            <td>{included ? 'Included' : 'Excluded'}<small>{reason}</small><small>{row.statistic || 'Individual'}</small></td>
            <td>{[row.kind,row.conditions,row.sample,row.replicateSet && `Replicate set ${row.replicateSet}`,
              row.eventTime,row.source,row.n != null && `n=${row.n}`,row.sd != null && `SD ${row.sd}`,
              row.sem != null && `SEM ${row.sem}`].filter(Boolean).join(' · ') || 'Unknown'}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </details>;
}
