import React from 'react';
import {measurementSourceCsv,sourceTable} from '../../domain/measurementSourceCsv';
import {saveLocalText} from '../../DecisionPanel';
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
  const table = React.useMemo(() => sourceTable(entries,candidates), [entries,candidates]);
  function identity(id: string) {
    const name = table.labels.get(id);
    return <>{name || id}{name && table.duplicates.has(name) && <small>{id}</small>}</>;
  }
  const included = entries.filter(e => e.included).length;
  if (!entries.length) return null;
  return <details className="measurement-source-rows" open={open} onToggle={e => onOpen(e.currentTarget.open)}>
    <summary>{label} source rows · {included} included · {entries.length - included} excluded{table.missing.length > 0 && <> · {table.missing.length} missing</>}</summary>
    <button type="button" aria-label={`Export ${label} source rows as CSV`}
      onClick={() => saveLocalText(label+'-source-rows.csv',measurementSourceCsv(label,entries,table),'text/csv')}>CSV</button>
    <div className="measurement-source-scroll">
      <table>
        <thead><tr><th>Record</th><th>Candidate</th><th>Value</th><th>Basis</th><th>Context and source</th></tr></thead>
        <tbody>{entries.map(({row,included,reason}) => {

          return <tr key={row.id} data-active={selectedRowId ? selectedRowId === row.id : selectedCandidateId === row.candidateId}>
            <td><button type="button" onClick={() => onSelect(row.candidateId,row.id)}
              aria-pressed={selectedRowId === row.id} title={row.id}>
              {row.sourceRow == null ? row.id : `Row ${row.sourceRow}`}
            </button></td>
            <td>{identity(row.candidateId)}</td>
            <td>{String(row.value)} {row.unit}{row.axisName && <small>{row.axisName} · {row.axisValue == null ? 'unknown' : String(row.axisValue)} {row.axisUnit}</small>}</td>
            <td>{included ? 'Included' : 'Excluded'}<small>{reason}</small><small>{row.statistic || 'Individual'}</small></td>
            <td>{[row.kind,row.conditions,row.sample,row.replicateSet && `Replicate set ${row.replicateSet}`,
              row.eventTime,row.source,row.n != null && `n=${row.n}`,row.sd != null && `SD ${row.sd}`,
              row.sem != null && `SEM ${row.sem}`].filter(Boolean).join(' · ') || 'Unknown'}</td>
          </tr>;
        })}
        {table.missing.map(c => <tr key={'missing:'+c.id} data-active={selectedCandidateId === c.id}>
          <td>—</td><td>{identity(c.id)}</td><td>—</td><td colSpan={2}>No record</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}
