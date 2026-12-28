import React, { useMemo, useState } from 'react';
import { contactEvidence, fitRowKey, residueEvidence, wholeSequenceEvidence } from '../../domain/comparisonEvidence';
import type { FitCorrespondence, InterfaceContact, SuperpositionResult } from '../../domain/structuralAlignment';
import type { SequenceAlignment } from '../../domain/alignment';
import type { NumberedResidue } from '../../domain/sequenceTools';
import type { NumberingScheme } from '../../domain/webviewTypes';

export function SequenceComparisonEvidence({ alignment, position, gapColumn, leftNumbering, rightNumbering, scheme, regionalAvailable, observed }: {
  alignment: SequenceAlignment; position: number; gapColumn: number | null;
  leftNumbering: NumberedResidue[]; rightNumbering: NumberedResidue[]; scheme: NumberingScheme;
  regionalAvailable: boolean; observed: boolean;
}) {
  const [left, right] = alignment.tracks;
  if (!right) return null;
  const whole = wholeSequenceEvidence(left.component.sequence, right.component.sequence);
  const column = gapColumn ?? left.positions.indexOf(position);
  const a = left.positions[column], b = right.positions[column];
  const label = (track: typeof left, pos: number | null | undefined, numbering: NumberedResidue[]) => {
    if (pos == null) return 'Alignment gap';
    const n = numbering.find(r => r.seqPos === pos);
    return `Seq ${track.component.sequence[pos - 1]?.toUpperCase() ?? '?'}${pos}` +
      (n?.schemePos ? ` · ${scheme.toUpperCase()} ${n.schemePos} (${n.region})` : ' · Unnumbered');
  };
  return <div className="panel-box" aria-label="Sequence comparison evidence"
    style={{maxHeight:'min(130px, 24vh)', overflowY:'auto', flexShrink:0, fontSize:11.5}}>
      <strong>Supplied sequences</strong> · {whole.leftLength} / {whole.rightLength} {left.component.kind === 'AA' ? 'aa' : 'nt'}
      {whole.firstDifference !== null && <> · first character difference at {whole.firstDifference}</>}
      {whole.ambiguousCharacters && <p>Equality includes ambiguous characters.</p>}
      <p>Alignment column {column >= 0 ? column + 1 : 'unavailable'} · {left.component.label} {label(left, a, leftNumbering)} · {right.component.label} {label(right, b, rightNumbering)}</p>
      {!right.unique && <p>One of multiple optimal alignments is shown. Correspondence is ambiguous.</p>}
      <p>Regional identity · {regionalAvailable
        ? observed ? 'Shared numbered positions only. Unpaired positions are excluded from % ID.'
          : 'Numbered positions in either sequence. Unpaired positions are included in the denominator.'
        : 'Unavailable without a shared numbered domain.'}</p>
      {observed && <p>Coordinate records describe observed residues. The full polymer may differ.</p>}
      <p>Equal sequence characters do not establish sample or structure identity.</p>
  </div>;
}

export function FitComparisonEvidence({ fit, fixedLabel, movingLabel, fixedSource, movingSource, method,
  selectedKey, onSelect, onSetBound, onClearRange, missingFixed, missingMoving, evidenceRef }: {
  evidenceRef: React.Ref<HTMLDetailsElement>;
  fit: SuperpositionResult; fixedLabel: string; movingLabel: string; fixedSource: string; movingSource: string;
  method: string; selectedKey?: string; onSelect: (row: FitCorrespondence) => void;
  onSetBound: (bound: 'first' | 'last', authorNumber: number) => void; onClearRange: () => void;
  missingFixed?: number[]; missingMoving?: number[];
}) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const rows = useMemo(() => fit.correspondence.filter(row => {
    if (filter === 'included' && row.status !== 'included') return false;
    if (filter === 'excluded' && row.status === 'included') return false;
    const text = [residueEvidence(row.fixed), residueEvidence(row.moving), row.status].join(' ').toLowerCase();
    return text.includes(query.trim().toLowerCase());
  }), [fit, filter, query]);
  const pageSize = 40;
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const included = fit.correspondence.filter(r => r.status === 'included').length;
  const selected = selectedKey ? fit.correspondence.find(r => fitRowKey(r) === selectedKey) : undefined;
  return <details ref={evidenceRef} className="panel-box" aria-label="Fit correspondence"
    style={{maxHeight:'min(190px, 30vh)', overflowY:'auto', flexShrink:0, fontSize:11.5}}>
    <summary className="cursor-pointer font-semibold">Fit evidence · {included} included / {fit.correspondence.length} rows</summary>
    <p>Fixed · {fixedLabel} ↔ Moving · {movingLabel}</p>
    <div className="flex flex-wrap items-center gap-2">
      {selected?.fixed && <>
        <span>Selected · {residueEvidence(selected.fixed)}</span>
        <button onClick={() => onSetBound('first', selected.fixed!.resi)}>Set first</button>
        <button onClick={() => onSetBound('last', selected.fixed!.resi)}>Set last</button>
      </>}
      <button onClick={onClearRange}>Clear range</button>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Filter fit rows" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        <option value="all">All rows</option><option value="included">Included</option><option value="excluded">Excluded</option>
      </select>
      <input aria-label="Find fit residue" placeholder="Find residue" value={query}
        onChange={e => { setQuery(e.target.value); setPage(0); }} />
      <button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
      <span>{rows.length ? current * pageSize + 1 : 0}–{Math.min((current + 1) * pageSize, rows.length)} / {rows.length}</span>
      <button disabled={(current + 1) * pageSize >= rows.length} onClick={() => setPage(current + 1)}>Next</button>
    </div>
    <div>
      <table className="w-full text-left text-[11.5px]">
        <thead><tr><th>Fixed author ID</th><th>Moving author ID</th><th>Use</th></tr></thead>
        <tbody>{rows.slice(current * pageSize, (current + 1) * pageSize).map(row => {
          const key = fitRowKey(row);
          return <tr key={key}>
            <td>{row.fixed ? <button aria-pressed={key === selectedKey} onClick={() => onSelect(row)}>{residueEvidence(row.fixed)}</button> : '—'}</td>
            <td>{row.moving ? <button aria-pressed={key === selectedKey} onClick={() => onSelect(row)}>{residueEvidence(row.moving)}</button> : '—'}</td><td>{row.status}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <details>
      <summary>Method and sources</summary>
      <p>Fixed · {fixedLabel} · {fixedSource}</p>
      <p>Moving · {movingLabel} · {movingSource}</p>
      <p>{method} · Cα pairs; author range applies to the fixed chain. Select a row to highlight its coordinates.</p>
      <p>Range bounds use integer author numbers and include all insertion codes at those numbers.</p>
      <p>Unpaired rows have no partner in the shown alignment. The cause of an absent coordinate is unknown.</p>
    </details>
    <details>
      <summary>Sequence positions without mapped Cα</summary>
      <p>Fixed · {missingFixed ? (missingFixed.length ? missingFixed.join(', ') : 'None') : 'Mapping unavailable'}</p>
      <p>Moving · {missingMoving ? (missingMoving.length ? missingMoving.join(', ') : 'None') : 'Mapping unavailable'}</p>
      <p>Missing coordinates and an alignment gap have different meanings. The reason for an absent coordinate is unknown.</p>
    </details>
  </details>;
}

export function ContactComparisonEvidence({ contact, source, partnerSelected, onSelectPartner }: {
  contact: InterfaceContact; source: string; partnerSelected: boolean; onSelectPartner: () => void;
}) {
  return <details className="panel-box" style={{maxHeight:'min(145px, 25vh)', overflowY:'auto', flexShrink:0, fontSize:11.5}}>
    <summary className="cursor-pointer font-semibold">Contact · {contact.minDistanceA.toFixed(2)} Å</summary>
    <p>{contactEvidence(contact)}</p>
    <p>Shortest Euclidean distance between observed heavy atoms of this residue and the selected partner chain, within 4.5 Å. Hydrogen and deuterium are excluded.</p>
    <p>Source · {source}</p>
    <button aria-pressed={partnerSelected} onClick={onSelectPartner}>Select partner {contact.partnerChain}:{contact.partnerResiKey}</button>
  </details>;
}
