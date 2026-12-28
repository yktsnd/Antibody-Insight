import React, { useMemo, useState } from 'react';
import { buildReviewedBatch, initialChoice, receiptCsv, receiptInput, reviewReceipt, sequenceDifference } from '../../domain/receiptReview';
import type { ReceiptChoice, ReviewedBatch } from '../../domain/receiptReview';
import type { ProjectDataset, SequenceKind } from '../../domain/webviewTypes';

export function ReceiptReview({ text, format, fallback, fastaKind, target, fileName, project, onReviewedImport, onReceipt, onDone }:
  { text: string; format: 'fasta' | 'csv'; fallback: string; fastaKind: 'auto' | SequenceKind; target?: string;
    fileName: string; project: ProjectDataset; onReviewedImport?: (batch: ReviewedBatch) => void;
    onReceipt?: (receipt: string) => void; onDone: () => void }) {
  const input = useMemo(() => receiptInput(text, format, fallback), [text, format, fallback]);
  const [choices, setChoices] = useState<Record<number, ReceiptChoice>>({});
  const [newNames, setNewNames] = useState<Record<number, string>>({});
  const [meta, setMeta] = useState({ file: fileName, version: '', source: '', received: '' });
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const defaults = (row: typeof input.rows[number]): ReceiptChoice => target && target !== '__auto__'
    ? { target, reason: 'Candidate selected for all records' } : initialChoice(row, project);
  const resolved = Object.fromEntries(input.rows.map(row => [row.sourceRow, choices[row.sourceRow] ?? defaults(row)]));
  const decisions = reviewReceipt(input, resolved, project, newNames, fastaKind);
  const accepted = decisions.filter(d => d.status === 'Accepted').length;
  const held = decisions.length - accepted;
  const pageSize = 12;
  const [heldOnly,filterHeld]=useState(false);
  const displayed = heldOnly ? decisions.filter(d=>d.status==='Held') : decisions;
  const pages = Math.max(1, Math.ceil(displayed.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const update = (n: number, patch: Partial<ReceiptChoice>) => {
    setChoices(old => ({ ...old, [n]: { ...resolved[n], ...patch } }));
    setConfirmed(false);
  };
  const csv = () => receiptCsv(input, decisions, meta, project, newNames);
  const saveCsv = () => {
    const result = csv();
    const url = URL.createObjectURL(new Blob(['\uFEFF', result], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'receipt-review.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const saveReceipt = () => {
    if (!confirmed) return;
    onReceipt?.(csv());
    onDone();
  };
  const ledgerOnly = input.rows.every(row => row.type === 'ledger');
  const commit = () => {
    if ((!confirmed && !fastImport) || (!accepted && !ledgerOnly)) return;
    let batch: ReviewedBatch | undefined;
    if (!ledgerOnly) {
      if (!onReviewedImport) return;
      batch = buildReviewedBatch(decisions, newNames, project, fastaKind);
      onReviewedImport(batch);
    }
    onReceipt?.(receiptCsv(input, decisions, meta, project, newNames, batch));
    onDone();
  };
  const fastImport = !input.error && !!decisions.length && !held && !decisions.some(d => d.warning) && !ledgerOnly;
  if (!text.trim()) return null;
  return <section className="space-y-2 border border-[var(--line)] rounded p-2" aria-label="Receipt review">
    <div className="flex items-center justify-between">
      <strong>Receipt review</strong>
      <span>{accepted} accepted · {held} held · {decisions.length} records</span>
    </div>
    {input.error && <p role="alert">{input.error}</p>}
    {!expanded && <div className="flex gap-2">
      <button type="button" onClick={() => setExpanded(true)}>Review rows</button>
      {fastImport && <button type="button" className="btn-primary" disabled={!onReviewedImport} onClick={commit}>Import</button>}
    </div>}
    {expanded && <>
    <div className="grid grid-cols-2 gap-2">
      {(['file', 'version', 'source', 'received'] as const).map(key => <label key={key} className="grid gap-1">
        <span>{({ file: 'Source file', version: 'Version', source: 'Source / attribution', received: 'Received date' })[key]}</span>
        <input value={meta[key]} onChange={e => setMeta(old => ({ ...old, [key]: e.target.value }))} />
      </label>)}
    </div>
    {(!!held || heldOnly) && <label className="flex gap-2"><input type="checkbox" checked={heldOnly}
      onChange={e=>{filterHeld(e.target.checked);setPage(0)}}/>Show held rows only</label>}
    {displayed.slice(safePage * pageSize, (safePage + 1) * pageSize).map(d => {
      const n = d.row.sourceRow, choice = resolved[n], row = d.row;
      const kind = d.choice.kind ?? row.kind;
      const reference = project.components.find(c => c.id === choice.referenceId && c.kind === kind);
      const related = project.components.filter(c => c.candidateId === d.candidate?.id && kind === c.kind);
      return <div key={n} className="grid gap-1 border-t border-[var(--line)] pt-2">
        <div className="flex justify-between gap-2"><strong>Row {n} · {row.name || '(empty name)'}</strong><span>{d.status}</span></div>
        {row.sequence ? <details>
          <summary className="break-all font-mono">{row.sequence.slice(0,16)}{row.sequence.length>16?'…':''} · {row.sequence.length} {kind==='AA'?'aa':kind==='DNA'?'nt':'positions'}</summary>
          <small className="break-all font-mono">{row.type==='fasta'?row.sequence:input.headers.map((h,i)=>h+': '+(row.cells[i]||'—')).join(' · ')}</small>
        </details> : <small className="break-all">{input.headers.map((h,i)=>h+': '+(row.cells[i]||'—')).join(' · ')}</small>}
        <label className="grid gap-1"><span>Candidate or alias match</span>
          <select value={choice.target} onChange={e => update(n, { target: e.target.value, reason:
            e.target.value === '__hold__' ? 'Held for review' : e.target.value === '__new__' ? 'New candidate selected' : 'Candidate explicitly selected',
            allowDuplicate: false, referenceId: '' })}>
            <option value="__hold__">Hold / unresolved</option>
            {row.type !== 'measurement' && <option value="__new__">New candidate</option>}
            {project.candidates.map(c => <option key={c.id} value={c.id}>{c.label} · {c.id}</option>)}
          </select>
        </label>
        {choice.target === '__new__' && <label className="grid gap-1"><span>New candidate name</span>
          <input value={newNames[n] ?? row.inferredName ?? row.name} onChange={e => {
            setNewNames(old => ({ ...old, [n]: e.target.value })); setConfirmed(false);
          }} /></label>}
        {(row.type === 'fasta' || row.type === 'sequence') && <>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1"><span>Component</span><input value={choice.component ?? row.component ?? ''}
              onChange={e => update(n, { component: e.target.value })} /></label>
            <label className="grid gap-1"><span>Type</span><select value={choice.kind ?? (row.type === 'fasta' && fastaKind !== 'auto' ? fastaKind : row.kind ?? '')}
              onChange={e => update(n, { kind: e.target.value as SequenceKind, referenceId: undefined, allowDuplicate: false })}>
              <option value="" disabled>Choose type</option><option value="ambiguous" disabled>Ambiguous</option>
              <option value="AA">AA</option><option value="DNA">DNA</option>
            </select></label>
          </div>
          <label className="grid gap-1"><span>Reference</span>
            <select value={choice.referenceId ?? ''} onChange={e => update(n, { referenceId: e.target.value })}>
              <option value="">—</option>
              {[...related, ...project.components.filter(c => !related.some(r => r.id === c.id) && c.kind === kind)]
                .map(c => <option key={c.id} value={c.id}>{project.candidates.find(p => p.id === c.candidateId)?.label} · {c.label} · {c.id}</option>)}
            </select>
          </label>
          {reference && row.sequence && <small>{sequenceDifference(row.sequence, reference.sequence)}</small>}
        </>}
        {d.evidence?.map(item => <small className="break-all" key={item}>{item}</small>)}
        <label className="grid gap-1"><span>Review reason</span><input value={choice.reason} onChange={e => update(n, { reason: e.target.value })} /></label>
        {d.status === 'Held' && !d.warning && <small role="status">{d.reason}</small>}
        {d.warning && <label className="flex gap-2 items-start"><input type="checkbox"
          checked={!!(d.warning.startsWith('SD and SEM') ? choice.allowUncertainty : choice.allowDuplicate)}
          onChange={e => update(n, d.warning?.startsWith('SD and SEM') ? { allowUncertainty: e.target.checked } : { allowDuplicate: e.target.checked })} />
          <span>{d.warning.startsWith('SD and SEM') ? d.warning+' · Confirm' : row.sequence ? 'Confirm independent record' : 'Possible duplicate · Confirm independent reading'}</span></label>}
        {row.type === 'measurement' && !input.headers.some(h => ['kind', 'type'].includes(h.trim().toLowerCase())) &&
          <label className="flex gap-2 items-start"><input type="checkbox" checked={!!choice.allowDefaultKind}
            onChange={e => update(n, { allowDefaultKind: e.target.checked })} /><span>Confirm this is an experimental reading (EXP)</span></label>}
      </div>;
    })}
    {pages > 1 && <div className="flex items-center gap-2"><button type="button" disabled={!safePage} onClick={() => setPage(safePage - 1)}>Previous</button>
      <span>{safePage + 1} / {pages}</span><button type="button" disabled={safePage + 1 >= pages} onClick={() => setPage(safePage + 1)}>Next</button></div>}
    {!!decisions.length && <>
      <label className="flex gap-2 items-center"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        <span>Confirm accepted links and held records</span></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={saveCsv}>Download review CSV</button>
        <button type="button" disabled={!confirmed || !onReceipt} onClick={saveReceipt}>Save receipt</button>
        {!ledgerOnly && <button type="button" className="btn-primary" disabled={!confirmed || !accepted || !onReviewedImport}
          onClick={commit}>Import accepted records</button>}
      </div>
    </>}
    </>}
  </section>;
}
