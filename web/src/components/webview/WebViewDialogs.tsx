import React, { useState } from 'react';
import type {
  BookmarkItem,
  CandidateRecord,
  MeasurementObservation,
  PaneId,
  ProjectDataset,
  SequenceKind,
  StructureBinding,
  TapReferencePackage,
} from '../../domain/webviewTypes';

export type ActiveDialog =
  | { type: 'example' }
  | { type: 'import' }
  | { type: 'columns' }
  | { type: 'view' }
  | { type: 'records' }
  | { type: 'reference' }
  | { type: 'structureValues'; binding: StructureBinding; sapTotal?: number }
  | { type: 'bookmarks' }
  | { type: 'note' }
  | { type: 'candidateDetails'; candidate: CandidateRecord }
  | null;

interface WebViewDialogsProps {
  dialog: ActiveDialog;
  project: ProjectDataset;
  allMetrics: string[];
  visibleMetrics: string[];
  hiddenPanes: PaneId[];
  tapReference: TapReferencePackage | null;
  bookmarks: BookmarkItem[];
  onClose: () => void;
  onSwitchProject: (id: 'public-maturation-pair' | 'synthetic-example') => void;
  onToggleMetricColumn: (metric: string) => void;
  onTogglePaneVisibility: (pane: PaneId) => void;
  onResetLayout: () => void;
  onSaveProjectNote: (note: string) => void;
  onSaveCandidateDetails: (id: string, patch: Partial<CandidateRecord>) => void;
  onAddMeasurement: (obs: Omit<MeasurementObservation, 'id'>) => void;
  onAddBookmark: (name: string) => void;
  onRestoreBookmark: (bm: BookmarkItem) => void;
  onDeleteBookmark: (id: string) => void;
  onImportFasta: (candidateId: string, label: string, kind: SequenceKind, seq: string) => void;
  onImportGenBank: (candidateId: string, text: string) => void;
  onImportPdb: (componentId: string, label: string, chain: string, pdbText: string) => void;
  onImportMeasurements: (text: string) => void;
}

export const WebViewDialogs: React.FC<WebViewDialogsProps> = ({
  dialog,
  project,
  allMetrics,
  visibleMetrics,
  hiddenPanes,
  tapReference,
  bookmarks,
  onClose,
  onSwitchProject,
  onToggleMetricColumn,
  onTogglePaneVisibility,
  onResetLayout,
  onSaveProjectNote,
  onSaveCandidateDetails,
  onAddMeasurement,
  onAddBookmark,
  onRestoreBookmark,
  onDeleteBookmark,
  onImportFasta,
  onImportGenBank,
  onImportPdb,
  onImportMeasurements,
}) => {
  const [noteDraft, setNoteDraft] = useState(project.note);
  const [bmName, setBmName] = useState('');
  const [refSearch, setRefSearch] = useState('');
  const [selectedDistIdx, setSelectedDistIdx] = useState(0);

  // Manual observation entry state
  const [obsCandId, setObsCandId] = useState(project.candidates[0]?.id ?? '');
  const [obsMetric, setObsMetric] = useState(project.defaultMetric);
  const [obsVal, setObsVal] = useState('10');
  const [obsUnit, setObsUnit] = useState('ng/mL');
  const [obsKind, setObsKind] = useState<'EXP' | 'REF' | 'CALC' | 'EXT'>('EXP');
  const [obsCond, setObsCond] = useState('');

  // Import state
  const [importKind, setImportKind] = useState<'fasta' | 'gb' | 'pdb' | 'csv'>('fasta');
  const [importCandId, setImportCandId] = useState(project.candidates[0]?.id ?? '');
  const [importCompId, setImportCompId] = useState(project.defaultComponentId);
  const [importLabel, setImportLabel] = useState('Imported chain');
  const [importMolKind, setImportMolKind] = useState<SequenceKind>('AA');
  const [importChain, setImportChain] = useState('H');
  const [importText, setImportText] = useState('');

  // Candidate details state
  const [candDraft, setCandDraft] = useState<Partial<CandidateRecord>>({});

  React.useEffect(() => {
    if (dialog?.type === 'note') setNoteDraft(project.note);
    if (dialog?.type === 'candidateDetails') setCandDraft(dialog.candidate);
    if (dialog?.type === 'bookmarks') setBmName('');
  }, [dialog, project.note]);

  React.useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, onClose]);

  if (!dialog) return null;

  return (
    <div
      className="wv-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wv-modal" role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 mb-3">
          <h2 className="!m-0">
            {dialog.type === 'example' && 'Datasets'}
            {dialog.type === 'import' && 'Import'}
            {dialog.type === 'columns' && 'Columns'}
            {dialog.type === 'view' && 'Layout'}
            {dialog.type === 'records' && 'Records'}
            {dialog.type === 'reference' && 'TAP-2 Reference (n=664)'}
            {dialog.type === 'structureValues' && 'Structure Info'}
            {dialog.type === 'bookmarks' && 'Bookmarks'}
            {dialog.type === 'note' && 'Note'}
            {dialog.type === 'candidateDetails' && dialog.candidate.label}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {/* OPEN EXAMPLE */}
        {dialog.type === 'example' && (
          <div className="grid gap-2 text-[12px]">
            <button
              type="button"
              className="text-left p-3 border border-[var(--strong-line)] rounded hover:border-[var(--accent)]"
              onClick={() => {
                onSwitchProject('public-maturation-pair');
                onClose();
              }}
            >
              <div className="font-semibold text-[13px]">C098 / C099 · SARS-CoV-2 Fab</div>
              <div className="text-[var(--secondary)] mt-0.5 text-[11px]">
                7N3G (1.42 Å) · 7N3H (1.26 Å) · WT(B) IC50
              </div>
            </button>

            <button
              type="button"
              className="text-left p-3 border border-[var(--strong-line)] rounded hover:border-[var(--accent)]"
              onClick={() => {
                onSwitchProject('synthetic-example');
                onClose();
              }}
            >
              <div className="font-semibold text-[13px]">Example A / B · Plasmid</div>
              <div className="text-[var(--secondary)] mt-0.5 text-[11px]">
                Circular plasmid · Replicates · synthetic-peptide.pdb
              </div>
            </button>
          </div>
        )}

        {/* IMPORT */}
        {dialog.type === 'import' && (
          <div className="space-y-3 text-[12px]">
            <div className="strip">
                <button
                  type="button"
                  aria-pressed={importKind === 'fasta'}
                  onClick={() => setImportKind('fasta')}
                >
                  FASTA
                </button>
                <button
                  type="button"
                  aria-pressed={importKind === 'gb'}
                  onClick={() => setImportKind('gb')}
                >
                  GenBank
                </button>
                <button
                  type="button"
                  aria-pressed={importKind === 'pdb'}
                  onClick={() => setImportKind('pdb')}
                >
                  PDB
                </button>
                <button
                  type="button"
                  aria-pressed={importKind === 'csv'}
                  onClick={() => setImportKind('csv')}
                >
                  CSV
                </button>
                <label className="ml-auto cursor-pointer">
                  <input
                    type="file"
                    accept=".fasta,.fa,.txt,.gb,.gbk,.genbank,.pdb,.ent,.csv,.tsv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const lower = f.name.toLowerCase();
                      setImportLabel(f.name.replace(/\.[^.]+$/, ''));
                      if (lower.endsWith('.pdb') || lower.endsWith('.ent')) setImportKind('pdb');
                      else if (lower.endsWith('.gb') || lower.endsWith('.gbk') || lower.endsWith('.genbank')) setImportKind('gb');
                      else if (lower.endsWith('.csv') || lower.endsWith('.tsv')) setImportKind('csv');
                      else setImportKind('fasta');
                      void f.text().then((t) => setImportText(t));
                    }}
                  />
                  <span className="inline-block px-2 py-1 border border-[var(--line)] bg-[var(--subtle)] hover:bg-[var(--hover)] rounded text-[12px]">
                    File…
                  </span>
                </label>
              </div>

              {importKind === 'fasta' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="grid gap-1 min-w-0">
                    <span>Candidate</span>
                    <select
                      className="w-full min-w-0"
                      value={importCandId}
                      onChange={(e) => setImportCandId(e.target.value)}
                    >
                      {project.candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Label</span>
                    <input
                      className="w-full min-w-0"
                      value={importLabel}
                      onChange={(e) => setImportLabel(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Type</span>
                    <select
                      className="w-full min-w-0"
                      value={importMolKind}
                      onChange={(e) => setImportMolKind(e.target.value as SequenceKind)}
                    >
                      <option value="AA">AA</option>
                      <option value="DNA">DNA</option>
                    </select>
                  </label>
                </div>
              )}

              {importKind === 'gb' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="grid gap-1 min-w-0">
                    <span>Candidate</span>
                    <select
                      className="w-full min-w-0"
                      value={importCandId}
                      onChange={(e) => setImportCandId(e.target.value)}
                    >
                      {project.candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {importKind === 'pdb' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="grid gap-1 min-w-0">
                    <span>Component</span>
                    <select
                      className="w-full min-w-0"
                      value={importCompId}
                      onChange={(e) => setImportCompId(e.target.value)}
                    >
                      {project.components
                        .filter((c) => c.kind === 'AA')
                        .map((c) => {
                          const cand = project.candidates.find((x) => x.id === c.candidateId);
                          return (
                            <option key={c.id} value={c.id}>
                              {cand?.label} · {c.label}
                            </option>
                          );
                        })}
                    </select>
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Label</span>
                    <input
                      className="w-full min-w-0"
                      value={importLabel}
                      onChange={(e) => setImportLabel(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Chain</span>
                    <input
                      className="w-full min-w-0"
                      value={importChain}
                      maxLength={2}
                      onChange={(e) => setImportChain(e.target.value.toUpperCase() || 'A')}
                    />
                  </label>
                </div>
              )}

              <textarea
                rows={6}
                className="w-full font-mono text-[11px]"
                placeholder={
                  importKind === 'fasta'
                    ? '>Seq\nEVQLV...'
                    : importKind === 'gb'
                      ? 'LOCUS       construct ...\nFEATURES ...\nORIGIN\n  1 atggactgg...'
                      : importKind === 'csv'
                        ? 'candidate,metric,value,unit,kind\nC099,IC50,4.2,ng/mL,EXP'
                        : 'ATOM ...'
                }
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />

              <div className="strip justify-end">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!importText.trim()}
                  onClick={() => {
                    if (importKind === 'fasta') {
                      const cleaned = importText
                        .split(/\r?\n/)
                        .filter((l) => !l.startsWith('>'))
                        .join('')
                        .replace(/\s+/g, '')
                        .toUpperCase();
                      if (cleaned) {
                        onImportFasta(importCandId, importLabel, importMolKind, cleaned);
                        onClose();
                      }
                    } else if (importKind === 'gb') {
                      onImportGenBank(importCandId, importText);
                      onClose();
                    } else if (importKind === 'csv') {
                      onImportMeasurements(importText);
                      onClose();
                    } else {
                      onImportPdb(importCompId, importLabel, importChain, importText);
                      onClose();
                    }
                  }}
                >
                  Import
                </button>
              </div>
            </div>
          )}

        {/* COLUMNS */}
        {dialog.type === 'columns' && (
          <div className="space-y-1.5 text-[12px]">
            {allMetrics.map((m) => (
              <label key={m} className="flex items-center gap-2 py-0.5">
                <input
                  type="checkbox"
                  checked={visibleMetrics.includes(m)}
                  onChange={() => onToggleMetricColumn(m)}
                />
                <span>{m}</span>
              </label>
            ))}
          </div>
        )}

        {/* VIEW */}
        {dialog.type === 'view' && (
          <div className="space-y-2.5 text-[12px]">
            {(['antibodies', 'sequences', 'plots', 'structures'] as PaneId[]).map((p) => (
              <label key={p} className="flex items-center gap-2 py-0.5 capitalize">
                <input
                  type="checkbox"
                  checked={!hiddenPanes.includes(p)}
                  onChange={() => onTogglePaneVisibility(p)}
                />
                <span>{p}</span>
              </label>
            ))}
            <div className="pt-2 border-t border-[var(--line)]">
              <button type="button" onClick={onResetLayout}>
                Reset layout
              </button>
            </div>
          </div>
        )}

        {/* RECORDS */}
        {dialog.type === 'records' && (
          <div className="space-y-3 text-[12px]">
            <div className="max-h-60 overflow-auto border border-[var(--line)] rounded">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 z-[1]">
                  <tr className="bg-[var(--subtle)] border-b border-[var(--line)]">
                    <th className="p-1.5 text-left">Candidate</th>
                    <th className="p-1.5 text-left">Metric</th>
                    <th className="p-1.5 text-right">Value</th>
                    <th className="p-1.5 text-left">Kind</th>
                    <th className="p-1.5 text-left">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {project.measurements.map((m) => {
                    const cand = project.candidates.find((c) => c.id === m.candidateId);
                    return (
                      <tr key={m.id} className="border-b border-[var(--line)]">
                        <td className="p-1.5 font-semibold">{cand?.label}</td>
                        <td className="p-1.5">{m.metric}</td>
                        <td className="p-1.5 text-right tabular-nums">
                          {m.value.toLocaleString()} {m.unit}
                        </td>
                        <td className="p-1.5">
                          <span className={`provenance ${m.kind}`}>{m.kind}</span>
                        </td>
                        <td className="p-1.5 text-[var(--secondary)]">
                          {m.conditions || m.source || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[var(--line)] pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  className="w-full min-w-0"
                  value={obsCandId}
                  onChange={(e) => setObsCandId(e.target.value)}
                >
                  {project.candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  className="w-full min-w-0"
                  value={obsMetric}
                  onChange={(e) => setObsMetric(e.target.value)}
                  placeholder="Metric name"
                />
                <div className="flex gap-1 min-w-0">
                  <input
                    type="number"
                    step="any"
                    value={obsVal}
                    onChange={(e) => setObsVal(e.target.value)}
                    className="flex-1 min-w-0 sm:w-20"
                  />
                  <input
                    value={obsUnit}
                    onChange={(e) => setObsUnit(e.target.value)}
                    placeholder="Unit"
                    className="w-20 sm:w-16"
                  />
                </div>
                <select
                  className="w-full min-w-0"
                  value={obsKind}
                  onChange={(e) =>
                    setObsKind(e.target.value as 'EXP' | 'REF' | 'CALC' | 'EXT')
                  }
                >
                  <option value="EXP">EXP (Experimental)</option>
                  <option value="REF">REF (Published)</option>
                  <option value="CALC">CALC (Calculated)</option>
                </select>
                <input
                  value={obsCond}
                  onChange={(e) => setObsCond(e.target.value)}
                  placeholder="Conditions / assay note"
                  className="w-full min-w-0 sm:col-span-2"
                />
              </div>
              <button
                type="button"
                className="btn-primary mt-2"
                onClick={() => {
                  const val = Number(obsVal);
                  if (!obsMetric.trim() || !Number.isFinite(val)) return;
                  onAddMeasurement({
                    candidateId: obsCandId,
                    metric: obsMetric.trim(),
                    value: val,
                    unit: obsUnit.trim(),
                    kind: obsKind,
                    conditions: obsCond.trim() || undefined,
                  });
                }}
              >
                Add
              </button>
            </div>
          </div>
        )}

        {/* REFERENCE TAP-2 */}
        {dialog.type === 'reference' && (
          <div className="space-y-2.5 text-[12px]">
            {tapReference ? (
              <>
                <div className="strip">
                  <select
                    aria-label="Distribution"
                    value={selectedDistIdx}
                    onChange={(e) => setSelectedDistIdx(Number(e.target.value))}
                  >
                    {tapReference.distributions.map((d, i) => (
                      <option key={d.id} value={i}>
                        {d.metric} ({d.members.length})
                      </option>
                    ))}
                  </select>
                  <input
                    type="search"
                    placeholder="Filter mAb…"
                    value={refSearch}
                    onChange={(e) => setRefSearch(e.target.value)}
                    className="flex-1 min-w-[140px] sm:flex-none sm:ml-auto sm:w-44"
                  />
                </div>

                {(() => {
                  const dist = tapReference.distributions[selectedDistIdx];
                  if (!dist) return null;
                  const sorted = [...dist.members].sort((a, b) => a.value - b.value);
                  const min = sorted[0]?.value;
                  const p05 = sorted[Math.floor(sorted.length * 0.05)]?.value;
                  const med = sorted[Math.floor(sorted.length * 0.5)]?.value;
                  const p95 = sorted[Math.floor(sorted.length * 0.95)]?.value;
                  const max = sorted[sorted.length - 1]?.value;
                  const filtered = dist.members.filter((m) =>
                    m.id.toLowerCase().includes(refSearch.trim().toLowerCase())
                  );
                  return (
                    <>
                      <div className="text-[11px] text-[var(--secondary)] tabular-nums">
                        min {min} · P5 {p05} · med {med} · P95 {p95} · max {max} {dist.unit}
                      </div>
                      <div className="max-h-60 overflow-auto border border-[var(--line)] rounded">
                        <table className="w-full text-[11px] border-collapse">
                          <thead className="sticky top-0 z-[1]">
                            <tr className="bg-[var(--subtle)] border-b border-[var(--line)]">
                              <th className="p-1.5 text-left">mAb</th>
                              <th className="p-1.5 text-right">
                                {dist.metric} ({dist.unit})
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {filtered.slice(0, 120).map((m) => (
                              <tr key={m.id} className="border-b border-[var(--line)]">
                                <td className="p-1.5 font-medium">{m.id}</td>
                                <td className="p-1.5 text-right tabular-nums">{m.value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  );
                })()}
              </>
            ) : (
              <div className="text-[var(--secondary)]">—</div>
            )}
          </div>
        )}

        {/* STRUCTURE VALUES */}
        {dialog.type === 'structureValues' && (
          <div className="space-y-2 text-[12px]">
            <dl className="library-facts">
              <div>
                <dt>Structure</dt>
                <dd>{dialog.binding.label}</dd>
              </div>
              <div>
                <dt>Chain</dt>
                <dd>
                  {dialog.binding.chain}
                  {dialog.binding.partnerChain ? ` / ${dialog.binding.partnerChain}` : ''}
                </dd>
              </div>
              <div>
                <dt>Resolution</dt>
                <dd>{dialog.binding.resolution || '—'}</dd>
              </div>
              <div>
                <dt>ΣSAP+</dt>
                <dd>{dialog.sapTotal ?? '—'}</dd>
              </div>
            </dl>
          </div>
        )}

        {/* BOOKMARKS */}
        {dialog.type === 'bookmarks' && (
          <div className="space-y-2.5 text-[12px]">
            <div className="strip">
              <input
                value={bmName}
                onChange={(e) => setBmName(e.target.value)}
                placeholder="Label…"
                className="flex-1"
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onAddBookmark(bmName.trim() || `#${bookmarks.length + 1}`);
                  setBmName('');
                }}
              >
                Save
              </button>
            </div>
            {bookmarks.length > 0 && (
              <div className="space-y-1">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 p-2 border border-[var(--line)] rounded"
                  >
                    <div>
                      <div className="font-semibold">{b.name}</div>
                      <div className="text-[11px] text-[var(--secondary)]">
                        pos {b.position} · {b.metric} · {b.createdAt}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreBookmark(b);
                          onClose();
                        }}
                      >
                        Open
                      </button>
                      <button type="button" onClick={() => onDeleteBookmark(b.id)}>
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PROJECT NOTE */}
        {dialog.type === 'note' && (
          <div className="space-y-3 text-[12px]">
            <textarea
              rows={9}
              className="w-full"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
            />
            <div className="strip justify-end">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onSaveProjectNote(noteDraft);
                  onClose();
                }}
              >
                Save note
              </button>
            </div>
          </div>
        )}

        {/* CANDIDATE DETAILS */}
        {dialog.type === 'candidateDetails' && (
          <div className="space-y-2 text-[12px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="grid gap-1 min-w-0">
                <span>Format</span>
                <input
                  className="w-full min-w-0"
                  value={candDraft.format ?? ''}
                  onChange={(e) => setCandDraft((p) => ({ ...p, format: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Source</span>
                <input
                  className="w-full min-w-0"
                  value={candDraft.source ?? ''}
                  onChange={(e) => setCandDraft((p) => ({ ...p, source: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Payload</span>
                <input
                  className="w-full min-w-0"
                  value={candDraft.payload ?? ''}
                  onChange={(e) => setCandDraft((p) => ({ ...p, payload: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Linker</span>
                <input
                  className="w-full min-w-0"
                  value={candDraft.linker ?? ''}
                  onChange={(e) => setCandDraft((p) => ({ ...p, linker: e.target.value }))}
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span>Conditions</span>
              <input
                value={candDraft.conditions ?? ''}
                onChange={(e) => setCandDraft((p) => ({ ...p, conditions: e.target.value }))}
              />
            </label>
            <label className="grid gap-1">
              <span>Notes</span>
              <textarea
                rows={2}
                value={candDraft.notes ?? ''}
                onChange={(e) => setCandDraft((p) => ({ ...p, notes: e.target.value }))}
              />
            </label>
            <div className="strip justify-end pt-1">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onSaveCandidateDetails(dialog.candidate.id, candDraft);
                  onClose();
                }}
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
