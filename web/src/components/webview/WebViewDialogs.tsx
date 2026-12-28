import {readImportFile} from '../../domain/importFile';
import React, { useMemo, useState } from 'react';
import { ReceiptReview } from './ReceiptReview';
import type { ReviewedBatch } from '../../domain/receiptReview';
import { invalidFastaRecords, parseFastaText } from '../../domain/sequenceTools';
import { parsePdbText } from '../../domain/structuralAlignment';
import { getMetricGlossaryEntry, isIndividualMeasurement } from '../../domain/webviewData';
import type {
  BookmarkItem,
  CandidateRecord,
  MeasurementObservation,
  PaneId,
  PdbImportOrigin,
  ProjectDataset,
  SequenceComponent,
  SequenceKind,
  StructureBinding,
  TapReferencePackage,
} from '../../domain/webviewTypes';

export type ActiveDialog =
  | { type: 'example' }
  | { type: 'import'; receipt?:{kind:'csv'|'fasta';name:string;text:string;label:string}; pdbComponentId?: string; pdbText?: string; pdbLabel?: string; pdbChain?: string }
  | { type: 'columns' }
  | { type: 'view' }
  | { type: 'records' }
  | { type: 'reference' }
  | { type: 'structureValues'; binding: StructureBinding; sapTotal?: number }
  | { type: 'bookmarks' }
  | { type: 'note' }
  | { type: 'candidateDetails'; candidate: CandidateRecord }
  | { type: 'chooseComponent'; candidate: CandidateRecord; references?: SequenceComponent[] }
  | null;

interface WebViewDialogsProps {
  onReceipt?: (receipt: string) => void;
  onReviewedImport?: (batch: ReviewedBatch) => void;
  dialog: ActiveDialog;
  activeCandidateId: string;
  project: ProjectDataset;
  allMetrics: string[];
  visibleMetrics: string[];
  hiddenPanes: PaneId[];
  tapReference: TapReferencePackage | null;
  bookmarks: BookmarkItem[];
  onClose: () => void;
  onChooseComponent: (component: SequenceComponent) => void;
  onSwitchProject: (id: 'public-maturation-pair' | 'synthetic-example') => void;
  onToggleMetricColumn: (metric: string) => void;
  onTogglePaneVisibility: (pane: PaneId) => void;
  onResetLayout: () => void;
  onSaveProjectNote: (note: string) => void;
  onSaveCandidateDetails: (id: string, patch: Partial<CandidateRecord>) => void;
  onAddMeasurement: (obs: Omit<MeasurementObservation, 'id'>) => void;
  onDeleteMeasurement: (id: string) => void;
  onTransferView?: (file?: File) => void;
  onAddBookmark: (name: string) => void;
  onRestoreBookmark: (bm: BookmarkItem) => void;
  onDeleteBookmark: (id: string) => void;
  onImportGenBank: (candidateId: string, text: string) => boolean;
  onImportPdb: (componentId: string, label: string, chain: string, pdbText: string, origin: PdbImportOrigin) => void;
}

export const WebViewDialogs: React.FC<WebViewDialogsProps> = ({
  onReceipt,
  onReviewedImport,
  dialog,
  activeCandidateId,
  project,
  allMetrics,
  visibleMetrics,
  hiddenPanes,
  tapReference,
  bookmarks,
  onClose,
  onChooseComponent,
  onSwitchProject,
  onToggleMetricColumn,
  onTogglePaneVisibility,
  onResetLayout,
  onSaveProjectNote,
  onSaveCandidateDetails,
  onAddMeasurement,
  onDeleteMeasurement,
  onTransferView,
  onAddBookmark,
  onRestoreBookmark,
  onDeleteBookmark,
  onImportGenBank,
  onImportPdb,
}) => {
  const [noteDraft, setNoteDraft] = useState(project.note);
  const viewInput = React.useRef<HTMLInputElement>(null);
  const [bmName, setBmName] = useState('');
  const [refSearch, setRefSearch] = useState('');
  const [recordsSearch, setRecordsSearch] = useState('');
  const [selectedDistIdx, setSelectedDistIdx] = useState(0);

  // Start each entry session on the candidate currently under inspection.
  React.useEffect(() => {
    if (dialog?.type === 'records') {
      setObsCandId(activeCandidateId);
      setObsKind('');
      setObsUnit('');
      setObsVal('');
      setObsSource('');
      setObsCond('');
    }
  }, [dialog,activeCandidateId]);

  // Manual observation entry state
  const [obsCandId, setObsCandId] = useState(project.candidates[0]?.id ?? '');
  const [obsMetric, setObsMetric] = useState(project.defaultMetric);
  const [obsVal, setObsVal] = useState('');
  const [obsUnit, setObsUnit] = useState('');
  const [obsKind, setObsKind] = useState<'' | 'EXP' | 'REF' | 'CALC' | 'EXT'>('');
  const [obsSource, setObsSource] = useState('');
  const [obsCond, setObsCond] = useState('');

  // Import state
  const [importKind, setImportKind] = useState<'fasta' | 'gb' | 'pdb' | 'csv'>('fasta');
  const [importCandId, setImportCandId] = useState('__auto__');
  const [candManuallyPicked, setCandManuallyPicked] = useState(false);
  const [importCompId, setImportCompId] = useState(project.defaultComponentId);
  const [importLabel, setImportLabel] = useState('Imported chain');
  const [importMolKind, setImportMolKind] = useState<'auto' | SequenceKind>('auto');
  const [importChain, setImportChain] = useState('H');
  const [importOrigin, setImportOrigin] = useState<PdbImportOrigin>('Unknown');
  const [importError,setImportError]=useState('');
  const [importFileName, setImportFileName] = useState('');
  const reading=React.useRef(0);
  React.useEffect(()=>{setImportError('');return ()=>{reading.current++}},[dialog]);
  const [importText, setImportText] = useState('');

  // Candidate details state
  const [candDraft, setCandDraft] = useState<Partial<CandidateRecord>>({});

  React.useEffect(() => {
    if (dialog?.type === 'note') setNoteDraft(project.note);
    if (dialog?.type === 'candidateDetails') setCandDraft(dialog.candidate);
    if (dialog?.type === 'bookmarks') setBmName('');
    if (dialog?.type === 'records') {
      setRecordsSearch('');
      setObsCandId((prev) =>
        project.candidates.some((c) => c.id === prev) ? prev : (project.candidates[0]?.id ?? '')
      );
      setObsMetric((prev) =>
        prev || project.defaultMetric || allMetrics[0] || ''
      );
    }
    if (dialog?.type === 'import') {
      setImportOrigin('Unknown');
      setImportFileName('');
      setCandManuallyPicked(false);
      setImportCandId((prev) =>
        prev === '__auto__' || project.candidates.some((c) => c.id === prev)
          ? prev
          : (project.candidates[0]?.id ?? '__auto__')
      );
      if(dialog.receipt){
        setImportKind(dialog.receipt.kind);setImportText(dialog.receipt.text);
        setImportLabel(dialog.receipt.label);setImportFileName(dialog.receipt.name);
        setImportMolKind('auto');setImportCandId('__auto__');return;
      }
      const aaComps = project.components.filter((c) => c.kind === 'AA');
      if (dialog.pdbText !== undefined || (dialog.pdbComponentId && aaComps.some(c => c.id === dialog.pdbComponentId))) {
        setImportKind('pdb');
        setImportCompId(aaComps.some(c => c.id === dialog.pdbComponentId) ? dialog.pdbComponentId! : '');
        setImportText(dialog.pdbText ?? '');
        if (dialog.pdbLabel !== undefined) setImportLabel(dialog.pdbLabel);
        if (dialog.pdbChain !== undefined) setImportChain(dialog.pdbChain);
        return;
      }
      setImportCompId((prev) =>
        aaComps.some((c) => c.id === prev)
          ? prev
          : (aaComps[0]?.id ?? project.defaultComponentId ?? '')
      );
    }
  }, [dialog, project.note, project.candidates, project.components, project.defaultMetric, project.defaultComponentId, allMetrics]);

  const pdbChains = useMemo(() =>
    dialog?.type === 'import' && importKind === 'pdb' && importText.trim()
      ? parsePdbText(importText).chains : [],
  [dialog, importKind, importText]);

  React.useEffect(() => {
    if (importKind !== 'pdb') return;
    setImportChain(current => pdbChains.includes(current) ? current : pdbChains.length === 1 ? pdbChains[0] : '');
  }, [importKind, pdbChains]);

  const parsedFastaPreview = useMemo(() => {
    if (dialog?.type !== 'import' || importKind !== 'fasta') return [];
    const trimmed = importText.trim();
    if (!trimmed) return [];
    const normalized = trimmed.includes('>')
      ? trimmed
      : `>${importLabel.trim() || 'Imported'}\n${trimmed}`;
    return parseFastaText(normalized);
  }, [dialog, importKind, importText, importLabel]);
  const invalid = importKind==='fasta'?invalidFastaRecords(importText):[];
  const needsFastaType = importMolKind === 'auto' && parsedFastaPreview.some((entry) => entry.kind === 'ambiguous');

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
      <div className="wv-modal" role="dialog" aria-modal="true" aria-labelledby="wv-dialog-title">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 mb-3">
          <h2 id="wv-dialog-title" className="!m-0">
            {dialog.type === 'example' && 'Datasets'}
            {dialog.type === 'import' && 'Import'}
            {dialog.type === 'columns' && 'Columns'}
            {dialog.type === 'view' && 'Layout'}
            {dialog.type === 'records' && 'Records'}
            {dialog.type === 'reference' && 'Clinical Benchmark · TAP-2 (n=664)'}
            {dialog.type === 'structureValues' && 'Structure Info'}
            {dialog.type === 'bookmarks' && (onTransferView ? 'Bookmarks & sharing' : 'Bookmarks')}
            {dialog.type === 'note' && 'Note'}
            {dialog.type === 'candidateDetails' && dialog.candidate.label}
            {dialog.type === 'chooseComponent' && `${dialog.references ? "Compare with" : "Choose a sequence"} · ${dialog.candidate.label}`}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" autoFocus={dialog.type === 'chooseComponent'}>
            ×
          </button>
        </div>

        {dialog.type === 'chooseComponent' && (
          <div className="grid gap-2">
            {(dialog.references ?? project.components.filter(c => c.candidateId === dialog.candidate.id)).map(c => (
              <button key={c.id} type="button" className="flex items-center gap-2 text-left"
                onClick={() => { onChooseComponent(c); onClose(); }}>
                <span className="kind-tag">{c.kind}</span>
                <span className="flex-1">{c.label} · {c.sequence.length} {c.kind === 'AA' ? 'aa' : 'nt'}</span>
                <span className="text-[var(--secondary)]">{c.id}</span>
              </button>
            ))}
          </div>
        )}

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
            <p>Append to <strong>{project.title}</strong> · For a separate dataset use Menu → New project.</p>
            <div className="strip" role="group" aria-label="Import format"
                onClickCapture={e=>{if((e.target as HTMLElement).closest('button')){reading.current++;setImportError('')}}}>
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
                  GenBank / .dna
                </button>
                <button
                  type="button"
                  aria-pressed={importKind === 'pdb'}
                  onClick={() => { setImportKind('pdb'); setImportOrigin('Unknown'); }}
                >
                  PDB
                </button>
                <button
                  type="button"
                  aria-pressed={importKind === 'csv'}
                  onClick={() => setImportKind('csv')}
                >
                  CSV / XLSX
                </button>
                <label className="ml-auto cursor-pointer">
                  <input
                    type="file"
                    accept=".fasta,.fa,.txt,.gb,.gbk,.genbank,.pdb,.ent,.cif,.mmcif,.csv,.tsv,.xlsx,.dna"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setImportFileName(f.name);
                      e.target.value='';
                      const request=++reading.current;
                      setImportError('');
                      setImportText('');
                      const lower = f.name.toLowerCase();
                      setImportOrigin('Unknown');
                      setImportLabel(f.name.replace(/\.[^.]+$/, ''));
                      if (/\.(pdb|ent|cif|mmcif)$/.test(lower)) setImportKind('pdb');
                      else if (lower.endsWith('.gb') || lower.endsWith('.gbk') || lower.endsWith('.genbank') || lower.endsWith('.dna')) setImportKind('gb');
                      else if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.xlsx')) setImportKind('csv');
                      else setImportKind('fasta');
                      void readImportFile(f).then((t) => {
                        if(request!==reading.current)return;
                        setImportText(t);
                        if (!candManuallyPicked && (t.match(/^>/gm)?.length ?? 0) >= 2) {
                          setImportCandId('__auto__');
                        }
                      }).catch(error=>{
                        if(request===reading.current)setImportError(error instanceof Error?error.message:'Could not read file.');
                      });
                    }}
                  />
                  <span className="inline-block px-2 py-1 border border-[var(--line)] bg-[var(--subtle)] hover:bg-[var(--hover)] rounded text-[12px]">
                    File…
                  </span>
                </label>
              </div>

              {importError&&<p role="alert">{importError}</p>}
              {importKind === 'fasta' && importText.trim() && !!invalid.length && <p role="alert">{invalid.join('; ')}</p>}
              {importKind === 'fasta' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="grid gap-1 min-w-0">
                    <span>Candidate</span>
                    <select
                      className="w-full min-w-0"
                      value={importCandId}
                      onChange={(e) => {
                        setCandManuallyPicked(true);
                        setImportCandId(e.target.value);
                      }}
                    >
                      <option value="__auto__">+ New candidate(s) from FASTA</option>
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
                      disabled={parsedFastaPreview.length > 1}
                      placeholder={parsedFastaPreview.length > 1 ? 'From FASTA headers' : 'Chain label'}
                      onChange={(e) => setImportLabel(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Type</span>
                    <select
                      className="w-full min-w-0"
                      value={importMolKind}
                      onChange={(e) => setImportMolKind(e.target.value as 'auto' | SequenceKind)}
                    >
                      <option value="auto">Auto</option>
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
                      value={importCandId === '__auto__' ? (project.candidates[0]?.id ?? '') : importCandId}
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
                      <option value="">Choose component…</option>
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
                    <select
                      className="w-full min-w-0"
                      value={importChain}
                      onChange={(e) => setImportChain(e.target.value)}
                    >
                      <option value="">Choose chain…</option>
                      {pdbChains.map(chain => <option key={chain} value={chain}>{chain}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 min-w-0">
                    <span>Structure origin</span>
                    <select value={importOrigin} onChange={e => setImportOrigin(e.target.value as PdbImportOrigin)}>
                      <option value="Unknown">Unknown</option>
                      <option value="Experimental">Experimental</option>
                      <option value="Predicted">Predicted</option>
                    </select>
                    <small>Choose only if you know the origin.</small>
                  </label>
                </div>
              )}

              <textarea
                rows={6}
                className="w-full font-mono text-[11px]"
                aria-label="Paste data to import"
                placeholder={
                  importKind === 'fasta'
                    ? '>mAb1_HC\nEVQLV...\n>mAb1_LC\nEIVLT...'
                    : importKind === 'gb'
                      ? 'LOCUS       construct ...\nFEATURES ...\nORIGIN\n  1 atggactgg...'
                      : importKind === 'csv'
                        ? 'candidate,metric,value,unit,kind\nC099,IC50,4.2,ng/mL,EXP'
                        : 'ATOM ...'
                }
                value={importText}
                onChange={(e) => {
                  const val = e.target.value;
                  setImportFileName('');
                  reading.current++;setImportError('');setImportText(val);
                  if (
                    importKind === 'fasta' &&
                    !candManuallyPicked &&
                    (val.match(/^>/gm)?.length ?? 0) >= 2
                  ) {
                    setImportCandId('__auto__');
                  }
                }}
              />
              {importKind === 'csv' && <p className="text-[var(--secondary)]">
                Measurements · candidate, metric, value. Sequences · candidate, component, kind, sequence.
                {' '}Optional numeric axis · axis_name, axis_value, axis_unit.
                Use one worksheet. Record lot in sample and document version in source.
              </p>}

              {(importKind === 'fasta' || importKind === 'csv') && !importError &&
                (importKind !== 'fasta' || (!invalid.length && parsedFastaPreview.length > 0)) &&
                <ReceiptReview
                  key={JSON.stringify([importKind, importText, importLabel, importMolKind, candManuallyPicked, importCandId, importFileName])}
                  text={importText} format={importKind} fallback={importLabel} fastaKind={importMolKind}
                  target={importKind === 'fasta' && candManuallyPicked ? importCandId : undefined}
                  fileName={importFileName} project={project} onReviewedImport={onReviewedImport} onReceipt={onReceipt}
                  onDone={() => { setImportText(''); onClose(); }}
                />}

              {(importKind === 'gb' || importKind === 'pdb') && <div className="strip justify-between items-center">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    !importText.trim() ||
                    (importKind === 'pdb' && (!importCompId || !pdbChains.includes(importChain)))
                  }
                  onClick={() => {
                    if (importKind === 'gb') {
                      const candTarget =
                        importCandId === '__auto__'
                          ? (project.candidates[0]?.id ?? '')
                          : importCandId;
                      if(!onImportGenBank(candTarget, importText)){
                        setImportError('Could not read the GenBank record. Check LOCUS and ORIGIN.');
                        return;
                      }
                      setImportText('');
                      onClose();
                    } else {
                      onImportPdb(importCompId, importLabel, importChain, importText, importOrigin);
                      setImportText('');
                      onClose();
                    }
                  }}
                >
                  Import
                </button>
              </div>}
            </div>
          )}

        {/* COLUMNS */}
        {dialog.type === 'columns' && (
          <div className="space-y-1.5 text-[12px]">
            {allMetrics.map((m) => {
              const glossary = getMetricGlossaryEntry(m);
              return (
                <label key={m} className="flex items-start gap-2 py-0.5" title={glossary.summary}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={visibleMetrics.includes(m)}
                    onChange={() => onToggleMetricColumn(m)}
                  />
                  <span className="grid">
                    <span className="font-medium">{glossary.shortLabel}</span>
                    <span className="text-[11px] text-[var(--secondary)]">{glossary.summary}</span>
                  </span>
                </label>
              );
            })}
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
            {project.measurements.length > 1 && (
              <div className="strip !mb-1">
                <input
                  type="search"
                  value={recordsSearch}
                  onChange={(e) => setRecordsSearch(e.target.value)}
                  placeholder="Filter by candidate, metric, sample, conditions or source…"
                  aria-label="Filter measurement records"
                  className="w-full"
                />
              </div>
            )}
            <div className="max-h-60 overflow-auto border border-[var(--line)] rounded">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 z-[1]">
                  <tr className="bg-[var(--subtle)] border-b border-[var(--line)]">
                    <th className="p-1.5 text-left">Candidate</th>
                    <th className="p-1.5 text-left">Metric</th>
                    <th className="p-1.5 text-right">Value</th>
                    <th className="p-1.5 text-left">Record</th>
                    <th className="p-1.5 text-left">Sample / lot</th>
                    <th className="p-1.5 text-left">Kind</th>
                    <th className="p-1.5 text-left">Conditions</th>
                    <th className="p-1.5 text-left">Source</th>
                    <th className="p-1.5 text-right" aria-label="Delete" />
                  </tr>
                </thead>
                <tbody>
                  {project.measurements
                    .filter((m) => {
                      const q = recordsSearch.trim().toLowerCase();
                      if (!q) return true;
                      const candLabel =
                        project.candidates.find((c) => c.id === m.candidateId)?.label ?? '';
                      return (
                        candLabel.toLowerCase().includes(q) ||
                        m.metric.toLowerCase().includes(q) ||
                        (m.sample ?? '').toLowerCase().includes(q) ||
                        (m.replicateSet ?? '').toLowerCase().includes(q) ||
                        (m.conditions ?? '').toLowerCase().includes(q) ||
                        (m.source ?? '').toLowerCase().includes(q)
                      );
                    })
                    .map((m) => {
                      const cand = project.candidates.find((c) => c.id === m.candidateId);
                      return (
                        <tr key={m.id} className="border-b border-[var(--line)]">
                          <td className="p-1.5 font-semibold">{cand?.label}</td>
                          <td className="p-1.5">{m.metric}</td>
                          <td className="p-1.5 text-right tabular-nums">
                            {m.value} {m.unit}
                          </td>
                          <td className="p-1.5">
                            {isIndividualMeasurement(m) ? 'Individual' : [
                              m.statistic || 'Reported', `n=${m.n ?? 'unknown'}`,
                              m.sd !== undefined && `SD ${m.sd}`, m.sem !== undefined && `SEM ${m.sem}`,
                            ].filter(Boolean).join(' · ')}
                            <div className="text-[var(--secondary)]">{[m.eventTime, m.replicateSet].filter(Boolean).join(' · ')}</div>
                          </td>
                          <td className="p-1.5 [overflow-wrap:anywhere]">{m.sample?.trim() || '—'}</td>
                          <td className="p-1.5">
                            <span className={`provenance ${m.kind}`}>{m.kind}</span>
                          </td>
                          <td className="p-1.5 text-[var(--secondary)]">
                            {m.conditions?.trim() || '—'}
                          </td>
                          <td className="p-1.5 text-[var(--secondary)] [overflow-wrap:anywhere]">
                            {m.source?.trim() || '—'}
                          </td>
                          <td className="p-1 text-right">
                            <button
                              type="button"
                              className="btn-ghost !px-1.5 !py-0 text-[11px]"
                              aria-label={`Delete ${cand?.label ?? ''} ${m.metric}`}
                              title="Remove record"
                              onClick={() => onDeleteMeasurement(m.id)}
                            >
                              ×
                            </button>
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
                  aria-label="Measurement candidate"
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
                  aria-label="Metric name"
                />
                <div className="flex gap-1 min-w-0">
                  <input
                    type="number"
                    step="any"
                    value={obsVal}
                    onChange={(e) => setObsVal(e.target.value)}
                    className="flex-1 min-w-0 sm:w-20"
                    aria-label="Value"
                  />
                  <input
                    value={obsUnit}
                    onChange={(e) => setObsUnit(e.target.value)}
                    placeholder="Unit"
                    aria-label="Unit"
                    className="w-20 sm:w-16"
                  />
                </div>
                <select
                  className="w-full min-w-0"
                  aria-label="Measurement type"
                  value={obsKind}
                  onChange={(e) =>
                    setObsKind(e.target.value as 'EXP' | 'REF' | 'CALC' | 'EXT')
                  }
                >
                  <option value="" disabled>Choose type…</option>
                  <option value="EXP">EXP (Experimental)</option>
                  <option value="REF">REF (Published)</option>
                  <option value="CALC">CALC (Calculated)</option>
                </select>
                <input
                  value={obsCond}
                  onChange={(e) => setObsCond(e.target.value)}
                  placeholder="Conditions / assay note"
                  aria-label="Conditions"
                  className="w-full min-w-0 sm:col-span-2"
                />
                <input
                  value={obsSource}
                  onChange={e => setObsSource(e.target.value)}
                  placeholder="Source (optional)"
                  aria-label="Measurement source"
                  className="w-full min-w-0 sm:col-span-2"
                />
              </div>
              <button
                type="button"
                className="btn-primary mt-2"
                disabled={!obsKind || !obsCandId || !obsMetric.trim() || !obsVal.trim() || !Number.isFinite(Number(obsVal))}
                onClick={() => {
                  const val = Number(obsVal);
                  if (!obsKind || !obsCandId || !obsMetric.trim() || !obsVal.trim() || !Number.isFinite(val)) return;
                  onAddMeasurement({
                    candidateId: obsCandId,
                    metric: obsMetric.trim(),
                    value: val,
                    unit: obsUnit.trim(),
                    kind: obsKind,
                    conditions: obsCond.trim() || undefined,
                    source: obsSource.trim() || undefined,
                  });
                  setObsSource('');
                  setObsCond('');
                  setObsVal('');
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
                  const glossary = getMetricGlossaryEntry(dist.metric);
                  const isSeqReady = dist.kind.trim().toLowerCase() === 'computed';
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
                      <div className="p-2 rounded border border-[var(--line)] bg-[var(--subtle)] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">{glossary.shortLabel}</span>
                          <span
                            className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded border ${
                              isSeqReady
                                ? 'border-[var(--accent)] text-[var(--accent)]'
                                : 'border-[var(--strong-line)] text-[var(--secondary)]'
                            }`}
                          >
                            {isSeqReady
                              ? 'Auto-computed from sequence'
                              : 'Requires 3D Fv model (ABodyBuilder2 / CSV)'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--secondary)]">
                          {glossary.summary}
                        </div>
                      </div>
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
                aria-label="Bookmark name"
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
            {onTransferView && (
              <section className="border-y border-[var(--line)] py-2 space-y-1.5">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn" onClick={() => onTransferView()}>Save Web view</button>
                  <button type="button" className="btn" onClick={() => viewInput.current?.click()}>Open Web view…</button>
                  <input ref={viewInput} hidden type="file" accept=".aiview" aria-label="Web view file"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onTransferView(file);
                    }}/>
                </div>
                <p className="text-[var(--secondary)]">.aiview saves the selection only. With the same reference, open it alongside the project JSON on the home screen.</p>
              </section>
            )}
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
                        pos {b.position}{b.rangeAnchor ? ' · Range '+Math.min(b.rangeAnchor,b.position)+'–'+Math.max(b.rangeAnchor,b.position) : ''} · {b.metric} · {b.createdAt}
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
              aria-label="Project note"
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
                  placeholder="e.g. BsAb + ADC"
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
            <details>
              <summary>Conjugation &amp; DAR</summary>
              <label className="grid gap-1">Conjugation sites
                <input value={candDraft.conjugationSites??''} onChange={e=>setCandDraft(p=>({...p,conjugationSites:e.target.value}))}/>
              </label>
              <label className="grid gap-1">DAR distribution
                <input value={candDraft.darDistribution??''} onChange={e=>setCandDraft(p=>({...p,darDistribution:e.target.value}))}/>
              </label>
            </details>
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
