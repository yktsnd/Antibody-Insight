import React, { useMemo, useState } from 'react';
import {
  applyNamedVariants,
  backTranslateToDna,
  calculateHumanCai,
  calculateProteinProperties,
  computeDiffPositions,
  detectSequenceLiabilities,
  numberAntibodySequence,
  translateDna,
} from '../../domain/sequenceTools';
import type {
  DesignLedgerEntry,
  LibraryPart,
  NumberingScheme,
  ProjectDataset,
  TapReferencePackage,
} from '../../domain/webviewTypes';

interface DesignWorkspaceProps {
  project: ProjectDataset;
  parts: LibraryPart[];
  tapReference: TapReferencePackage | null;
  initialBaseComponentId: string;
  onAddComponentToProject: (
    candidateId: string,
    label: string,
    kind: 'AA' | 'DNA',
    sequence: string,
    note?: string,
    baseComponentId?: string
  ) => void;
  onOpenInSequences: (compId: string) => void;
  onViewBaseStructure: (compId: string) => void;
}

export const DesignWorkspace: React.FC<DesignWorkspaceProps> = ({
  project,
  parts,
  tapReference,
  initialBaseComponentId,
  onAddComponentToProject,
  onOpenInSequences,
  onViewBaseStructure,
}) => {
  const [baseCompId, setBaseCompId] = useState(
    initialBaseComponentId || project.defaultComponentId
  );
  const baseComp = useMemo(
    () =>
      project.components.find((c) => c.id === baseCompId) ??
      project.components[0],
    [project.components, baseCompId]
  );

  const [history, setHistory] = useState<string[]>([baseComp.sequence]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [ledger, setLedger] = useState<DesignLedgerEntry[]>([]);

  const currentSeq = history[historyIndex] ?? baseComp.sequence;
  const baseCandShort =
    project.candidates.find((c) => c.id === baseComp.candidateId)?.label.split(' · ')[0] ??
    baseComp.label;
  const [targetCandidateId, setTargetCandidateId] = useState<string>(
    baseComp.kind === 'AA' ? '__new__' : (baseComp.candidateId || project.candidates[0]?.id || '')
  );
  const [designName, setDesignName] = useState(`${baseCandShort} · var`);
  const [designIntent, setDesignIntent] = useState('');

  // Reset history when base component changes
  React.useEffect(() => {
    const short =
      project.candidates.find((c) => c.id === baseComp.candidateId)?.label.split(' · ')[0] ??
      baseComp.label;
    setHistory([baseComp.sequence]);
    setHistoryIndex(0);
    setLedger([]);
    setPreviewVariants([]);
    setEditValue(baseComp.kind === 'DNA' ? 'TTT' : 'F');
    setTargetCandidateId(baseComp.kind === 'AA' ? '__new__' : baseComp.candidateId);
    setDesignName(`${short} · var`);
  }, [baseComp.id, baseComp.kind, baseComp.candidateId, baseComp.label, baseComp.sequence, project.candidates]);

  // Edit controls
  const [opType, setOpType] = useState<'replace' | 'insert' | 'delete'>('replace');
  const [editStart, setEditStart] = useState(27);
  const [editEnd, setEditEnd] = useState(27);
  const [editValue, setEditValue] = useState('F');
  const [editReason, setEditReason] = useState('');

  // Synonymous codon tools
  const [codonHost, setCodonHost] = useState<'human' | 'mouse'>('human');

  // CDR graft tools
  const [cdrDonorId, setCdrDonorId] = useState(
    project.components.find((c) => c.id !== baseComp.id && c.kind === 'AA')?.id ?? ''
  );
  const [cdrScheme, setCdrScheme] = useState<NumberingScheme>('imgt');
  const [cdrRegion, setCdrRegion] = useState<'CDR1' | 'CDR2' | 'CDR3'>('CDR1');

  // Library part insertion
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partPos, setPartPos] = useState(1);

  // Named variants
  const [variantText, setVariantText] = useState('C099 reversion | I27F\nDouble scan | I27F, M52I');
  const [previewVariants, setPreviewVariants] = useState<ReturnType<typeof applyNamedVariants>>([]);

  const baseCandidate = project.candidates.find((c) => c.id === baseComp.candidateId);
  const baseStructure = project.structures.find((s) => s.componentId === baseComp.id);

  const pushEdit = (
    nextSeq: string,
    operation: string,
    summary: string,
    reason: string
  ) => {
    const truncated = history.slice(0, historyIndex + 1);
    const updated = [...truncated, nextSeq];
    setHistory(updated);
    setHistoryIndex(updated.length - 1);
    setLedger((prev) => [
      {
        id: `led-${Date.now()}-${prev.length}`,
        timestamp: new Date().toLocaleTimeString(),
        operation,
        summary,
        reason: reason || 'Manual edit',
        beforePreview: currentSeq.slice(0, 24),
        afterPreview: nextSeq.slice(0, 24),
      },
      ...prev,
    ]);
  };

  const handleApplyEdit = () => {
    const cleanVal = editValue.replace(/\s+/g, '').toUpperCase();
    const s = Math.max(1, Math.min(currentSeq.length + 1, editStart));
    const e = Math.max(s, Math.min(currentSeq.length, editEnd));
    let next = currentSeq;
    let summary = '';

    if (opType === 'replace') {
      next = currentSeq.slice(0, s - 1) + cleanVal + currentSeq.slice(e);
      summary = `Replaced ${s}..${e} (${currentSeq.slice(s - 1, e)}) -> ${cleanVal}`;
    } else if (opType === 'insert') {
      next = currentSeq.slice(0, s - 1) + cleanVal + currentSeq.slice(s - 1);
      summary = `Inserted ${cleanVal} before pos ${s}`;
    } else {
      next = currentSeq.slice(0, s - 1) + currentSeq.slice(e);
      summary = `Deleted ${s}..${e} (${currentSeq.slice(s - 1, e)})`;
    }

    pushEdit(next, opType, summary, editReason);
  };

  const handleCodonOptimize = () => {
    if (baseComp.kind !== 'DNA') return;
    const cds = baseComp.features?.find((f) => f.type === 'CDS');
    const s = cds ? cds.start - 1 : 0;
    const e = cds ? cds.end : currentSeq.length;
    const aa = translateDna(currentSeq.slice(s, e));
    const optDna = backTranslateToDna(aa, codonHost);
    const next = currentSeq.slice(0, s) + optDna + currentSeq.slice(e);
    pushEdit(
      next,
      'Codon opt',
      `CAI-guided synonymous codons (${codonHost}) over ${s + 1}..${e}`,
      `Host preference: ${codonHost}`
    );
  };

  const handleCdrGraft = () => {
    if (baseComp.kind !== 'AA') return;
    const donor = project.components.find((c) => c.id === cdrDonorId);
    if (!donor || donor.kind !== 'AA') return;
    const targetNums = numberAntibodySequence(currentSeq, baseComp.chainRole, cdrScheme);
    const donorNums = numberAntibodySequence(donor.sequence, donor.chainRole, cdrScheme);
    const targetSlice = targetNums.filter((r) => r.region === cdrRegion);
    const donorSlice = donorNums.filter((r) => r.region === cdrRegion);
    if (targetSlice.length === 0 || donorSlice.length === 0) return;

    const tStart = targetSlice[0].seqPos;
    const tEnd = targetSlice[targetSlice.length - 1].seqPos;
    const donorSeq = donorSlice.map((r) => r.aa).join('');
    const next = currentSeq.slice(0, tStart - 1) + donorSeq + currentSeq.slice(tEnd);
    pushEdit(
      next,
      `Graft ${cdrRegion}`,
      `Grafted ${cdrScheme.toUpperCase()} ${cdrRegion} (${donorSeq}) from ${donor.label} over ${tStart}..${tEnd}`,
      `Donor ${donor.id}`
    );
  };

  const handleInsertPart = () => {
    const part = parts.find((p) => p.id === selectedPartId);
    if (!part || part.kind !== baseComp.kind) return;
    const pos = Math.max(1, Math.min(currentSeq.length + 1, partPos));
    const next = currentSeq.slice(0, pos - 1) + part.sequence + currentSeq.slice(pos - 1);
    pushEdit(
      next,
      'Library insert',
      `Inserted ${part.name} (SHA ${part.sha256Short}) before pos ${pos}`,
      part.notes
    );
  };

  const handleSaveDesignToProject = () => {
    onAddComponentToProject(
      targetCandidateId,
      designName.trim() || `${baseComp.label} · var`,
      baseComp.kind,
      currentSeq,
      designIntent,
      baseComp.id
    );
  };

  const diffPositions = useMemo(
    () => computeDiffPositions(currentSeq, baseComp.sequence),
    [currentSeq, baseComp.sequence]
  );

  const designEval = useMemo(() => {
    if (baseComp.kind === 'AA') {
      const baseProps = calculateProteinProperties(baseComp.sequence.slice(0, 118), 7.4);
      const curProps = calculateProteinProperties(currentSeq.slice(0, 118), 7.4);
      const baseRisks = detectSequenceLiabilities(baseComp.sequence, baseComp.chainRole, 'imgt').length;
      const curRisks = detectSequenceLiabilities(currentSeq, baseComp.chainRole, 'imgt').length;
      const partnerRole = baseComp.chainRole === 'H' ? 'L' : baseComp.chainRole === 'L' ? 'H' : undefined;
      const partner = partnerRole
        ? project.components.find(
            (c) => c.candidateId === baseComp.candidateId && c.kind === 'AA' && c.chainRole === partnerRole
          )
        : undefined;
      let sfvcsp: { val: number; pct: number | null } | null = null;
      if (partner) {
        const partnerCharge = calculateProteinProperties(partner.sequence.slice(0, 107), 7.4).netCharge;
        const val = Math.round(curProps.netCharge * partnerCharge * 100) / 100;
        const dist = tapReference?.distributions.find((d) => d.metric === 'SFvCSP');
        let pct: number | null = null;
        if (dist && dist.members.length > 0) {
          const le = dist.members.filter((m) => m.value <= val).length;
          pct = Math.max(1, Math.min(99, Math.round((le / dist.members.length) * 100)));
        }
        sfvcsp = { val, pct };
      }
      return { kind: 'AA' as const, baseProps, curProps, baseRisks, curRisks, sfvcsp };
    }
    const gcCount = (currentSeq.toUpperCase().match(/[GC]/g) ?? []).length;
    const gcPct = currentSeq.length > 0 ? Math.round((gcCount / currentSeq.length) * 1000) / 10 : 0;
    const cds = baseComp.features?.find((f) => f.type === 'CDS');
    const codingSlice = cds ? currentSeq.slice(cds.start - 1, cds.end) : currentSeq;
    const cai = calculateHumanCai(codingSlice);
    const trans = translateDna(codingSlice);
    const internalStop = trans.slice(0, -1).includes('*');
    return { kind: 'DNA' as const, gcPct, cai, internalStop };
  }, [baseComp, currentSeq, project.components, tapReference]);

  const [diffChunk, setDiffChunk] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 640 ? 20 : 30
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 640px)');
    const sync = () => setDiffChunk(mq.matches ? 20 : 30);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const diffRows = useMemo(() => {
    const seq = currentSeq.toUpperCase();
    const out: Array<{ startPos: number; chars: string[] }> = [];
    for (let i = 0; i < seq.length; i += diffChunk) {
      out.push({ startPos: i + 1, chars: seq.slice(i, i + diffChunk).split('') });
    }
    return out;
  }, [currentSeq, diffChunk]);

  const sameTypeParts = parts.filter((p) => p.kind === baseComp.kind);

  return (
    <main id="designWorkspace">
      {/* Left Editor Controls */}
      <section className="pane-section">
        <div className="pane-heading">
          <h1>Design</h1>
          <button
            type="button"
            className="btn-primary"
            disabled={currentSeq === baseComp.sequence && ledger.length === 0}
            onClick={handleSaveDesignToProject}
          >
            Save
          </button>
        </div>

        <div className="space-y-2 overflow-auto flex-1 pr-1">
          <div className="design-source">
            <select
              aria-label="Base component"
              value={baseComp.id}
              onChange={(e) => setBaseCompId(e.target.value)}
              className="w-full"
            >
              {project.components.map((c) => {
                const cand = project.candidates.find((x) => x.id === c.candidateId);
                return (
                  <option key={c.id} value={c.id}>
                    {cand?.label} · {c.label} ({c.kind})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="design-base-summary">
            <div className="min-w-0">
              <strong className="block text-[12px] truncate">
                {baseCandidate?.label} · {baseComp.label}
              </strong>
              <small className="text-[var(--secondary)]">
                {baseComp.kind} · {baseComp.sequence.length}{' '}
                {baseComp.kind === 'AA' ? 'aa' : 'nt'}
              </small>
            </div>
            {baseStructure && (
              <button
                type="button"
                onClick={() => onViewBaseStructure(baseComp.id)}
              >
                Structure ↗
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[var(--secondary)]">
            <label className="grid gap-1 min-w-0">
              <span>Candidate</span>
              <select
                className="w-full min-w-0"
                value={targetCandidateId}
                onChange={(e) => setTargetCandidateId(e.target.value)}
              >
                <option value="__new__">+ New candidate</option>
                {project.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 min-w-0">
              <span>Name</span>
              <input
                className="w-full min-w-0"
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
              />
            </label>
          </div>

          <input
            aria-label="Design note"
            className="w-full text-[11px]"
            value={designIntent}
            onChange={(e) => setDesignIntent(e.target.value)}
            placeholder="Note (optional)"
          />

          {/* Sequence Edit */}
          <fieldset className="design-operation">
            <legend>Edit</legend>
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <label className="grid gap-1 min-w-0">
                <span>Op</span>
                <select
                  className="w-full min-w-0"
                  value={opType}
                  onChange={(e) =>
                    setOpType(e.target.value as 'replace' | 'insert' | 'delete')
                  }
                >
                  <option value="replace">Replace</option>
                  <option value="insert">Insert</option>
                  <option value="delete">Delete</option>
                </select>
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Start</span>
                <input
                  type="number"
                  className="w-full min-w-0 tabular-nums"
                  min={1}
                  max={currentSeq.length + 1}
                  value={editStart}
                  onChange={(e) => setEditStart(Number(e.target.value) || 1)}
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>End</span>
                <input
                  type="number"
                  className="w-full min-w-0 tabular-nums"
                  min={1}
                  max={currentSeq.length}
                  value={editEnd}
                  onChange={(e) => setEditEnd(Number(e.target.value) || 1)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 text-[11px]">
              {opType !== 'delete' && (
                <label className="grid gap-1 min-w-0">
                  <span className="text-[var(--secondary)]">Sequence</span>
                  <input
                    aria-label="Sequence value"
                    className="w-full min-w-0 font-mono text-[11px]"
                    placeholder="Residues or bases"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                  />
                </label>
              )}
              <label className={`grid gap-1 min-w-0 ${opType === 'delete' ? 'sm:col-span-2' : ''}`}>
                <span className="text-[var(--secondary)]">Reason</span>
                <input
                  aria-label="Edit note"
                  className="w-full min-w-0 text-[11px]"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Optional"
                />
              </label>
            </div>

            <div className="strip mt-2 !mb-0">
              <button type="button" onClick={handleApplyEdit}>
                Apply
              </button>
              <button
                type="button"
                disabled={historyIndex <= 0}
                onClick={() => setHistoryIndex((i) => Math.max(0, i - 1))}
              >
                Undo
              </button>
              <button
                type="button"
                disabled={historyIndex >= history.length - 1}
                onClick={() =>
                  setHistoryIndex((i) => Math.min(history.length - 1, i + 1))
                }
              >
                Redo
              </button>
              <button
                type="button"
                disabled={history.length <= 1}
                onClick={() => {
                  setHistory([baseComp.sequence]);
                  setHistoryIndex(0);
                  setLedger([]);
                }}
              >
                Reset
              </button>
            </div>
          </fieldset>

          {/* Codon Optimization for DNA */}
          {baseComp.kind === 'DNA' && (
            <fieldset className="design-operation">
              <legend>Codon optimize</legend>
              <div className="strip !mb-1">
                <select
                  value={codonHost}
                  onChange={(e) => setCodonHost(e.target.value as 'human' | 'mouse')}
                >
                  <option value="human">Human</option>
                  <option value="mouse">Mouse</option>
                </select>
                <button type="button" onClick={handleCodonOptimize}>
                  Optimize codons
                </button>
              </div>
            </fieldset>
          )}

          {/* Numbered CDR Graft for AA */}
          {baseComp.kind === 'AA' && baseComp.sequence.length >= 70 && (
            <fieldset className="design-operation">
              <legend>Numbered CDR graft</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <label className="grid gap-1 min-w-0">
                  <span>Donor</span>
                  <select
                    className="w-full min-w-0"
                    value={cdrDonorId}
                    onChange={(e) => setCdrDonorId(e.target.value)}
                  >
                    {project.components
                      .filter((c) => c.kind === 'AA' && c.id !== baseComp.id)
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
                  <span>Scheme</span>
                  <select
                    className="w-full min-w-0"
                    value={cdrScheme}
                    onChange={(e) => setCdrScheme(e.target.value as NumberingScheme)}
                  >
                    <option value="imgt">IMGT</option>
                    <option value="kabat">Kabat</option>
                  </select>
                </label>
                <label className="grid gap-1 min-w-0">
                  <span>Region</span>
                  <select
                    className="w-full min-w-0"
                    value={cdrRegion}
                    onChange={(e) =>
                      setCdrRegion(e.target.value as 'CDR1' | 'CDR2' | 'CDR3')
                    }
                  >
                    <option value="CDR1">CDR1</option>
                    <option value="CDR2">CDR2</option>
                    <option value="CDR3">CDR3</option>
                  </select>
                </label>
              </div>
              <div className="mt-2">
                <button type="button" onClick={handleCdrGraft}>
                  Apply CDR graft
                </button>
              </div>
            </fieldset>
          )}

          {/* Use Library Part */}
          <fieldset className="design-operation">
            <legend>Insert part</legend>
            <div className="strip !mb-0">
              <select
                value={selectedPartId}
                onChange={(e) => setSelectedPartId(e.target.value)}
                className="flex-1 min-w-0"
              >
                <option value="">Library part…</option>
                {sameTypeParts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sequence.length})
                  </option>
                ))}
              </select>
              <input
                type="number"
                className="w-16"
                min={1}
                max={currentSeq.length + 1}
                value={partPos}
                onChange={(e) => setPartPos(Number(e.target.value) || 1)}
              />
              <button
                type="button"
                disabled={!selectedPartId}
                onClick={handleInsertPart}
              >
                Insert
              </button>
            </div>
          </fieldset>

          {/* Named Variants (AA only) */}
          {baseComp.kind === 'AA' && (
            <fieldset className="design-operation">
              <legend>Variants</legend>
              <textarea
                rows={3}
                className="w-full font-mono text-[11px]"
                value={variantText}
                onChange={(e) => setVariantText(e.target.value)}
              />
              <div className="strip mt-2 !mb-0">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewVariants(applyNamedVariants(currentSeq, variantText))
                  }
                >
                  Preview
                </button>
                <button
                  type="button"
                  disabled={previewVariants.length === 0}
                  onClick={() => {
                    for (const v of previewVariants) {
                      onAddComponentToProject(
                        targetCandidateId,
                        v.name,
                        baseComp.kind,
                        v.sequence,
                        v.mutations.join(', '),
                        baseComp.id
                      );
                    }
                  }}
                >
                  Add to project
                </button>
              </div>
            </fieldset>
          )}

          {/* History */}
          {ledger.length > 0 && (
            <div>
              <h2 className="text-[12px] font-semibold mb-1">
                History ({ledger.length})
              </h2>
              <div className="space-y-1 text-[11px]">
                {ledger.map((l) => (
                  <div
                    key={l.id}
                    className="p-1.5 border border-[var(--line)] rounded bg-[var(--subtle)]"
                  >
                    <strong>{l.operation}</strong> · {l.summary}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right Before / After Review */}
      <section className="pane-section">
        <div className="pane-heading">
          <h1>
            Diff <small>{diffPositions.size} Δ</small>
          </h1>
          <button type="button" onClick={() => onOpenInSequences(baseComp.id)}>
            Sequences ↗
          </button>
        </div>

        {/* Live Delta Telemetry Strip */}
        <div className="strip border-b border-[var(--line)] pb-1.5 text-[11px] tabular-nums">
          {designEval.kind === 'AA' ? (
            <>
              <span
                className={
                  designEval.curRisks < designEval.baseRisks
                    ? 'font-semibold text-[var(--accent)]'
                    : designEval.curRisks > designEval.baseRisks
                    ? 'font-semibold text-[var(--danger)]'
                    : 'text-[var(--secondary)]'
                }
              >
                Risk {designEval.baseRisks}→{designEval.curRisks}
              </span>
              <span className="text-[var(--secondary)]">
                Charge {designEval.baseProps.netCharge}→<strong>{designEval.curProps.netCharge}</strong>
              </span>
              <span className="text-[var(--secondary)]">
                GRAVY {designEval.baseProps.gravy}→<strong>{designEval.curProps.gravy}</strong>
              </span>
              <span className="text-[var(--secondary)]">
                pI {designEval.baseProps.theoreticalPi}→<strong>{designEval.curProps.theoreticalPi}</strong>
              </span>
              {designEval.sfvcsp && (
                <span className="text-[var(--accent)] font-semibold ml-auto">
                  SFvCSP {designEval.sfvcsp.val}
                  {designEval.sfvcsp.pct ? ` (P${designEval.sfvcsp.pct})` : ''}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-[var(--secondary)]">
                GC <strong>{designEval.gcPct}%</strong>
              </span>
              <span className="text-[var(--secondary)]">
                CAI <strong>{designEval.cai}</strong>
              </span>
              <span
                className={
                  designEval.internalStop
                    ? 'font-semibold text-[var(--danger)]'
                    : 'font-semibold text-[var(--accent)]'
                }
              >
                {designEval.internalStop ? '! Stop' : 'ORF OK'}
              </span>
            </>
          )}
        </div>

        <div className="space-y-3 overflow-auto flex-1 pr-1">
          <div className="aln-grid">
            {diffRows.map((row) => {
              const blocks: Array<{ offset: number; chars: string[] }> = [];
              for (let b = 0; b < row.chars.length; b += 10) {
                blocks.push({ offset: b, chars: row.chars.slice(b, b + 10) });
              }
              return (
                <div key={row.startPos} className="aln-row">
                  <div className="aln-gutter">
                    <div className="aln-gutter-ruler">{row.startPos}</div>
                    <div className="aln-track-label">
                      <span className="swatch" style={{ background: 'var(--accent)' }} />
                      <span>Design</span>
                    </div>
                    <div className="aln-track-label is-ref">
                      <span className="swatch" style={{ background: 'var(--strong-line)' }} />
                      <span>Base</span>
                    </div>
                  </div>
                  <div className="aln-blocks">
                    {blocks.map((block) => (
                      <div key={block.offset} className="aln-block">
                        {block.chars.map((ch, idx) => {
                          const pos = row.startPos + block.offset + idx;
                          const baseCh = baseComp.sequence[pos - 1] ?? '-';
                          const isDiff = diffPositions.has(pos);
                          const isSelectedRange = pos >= editStart && pos <= editEnd;
                          const showTick = pos % 10 === 0;
                          return (
                            <div
                              key={pos}
                              className={`aln-col ${isSelectedRange ? 'is-selected' : ''} ${
                                isDiff ? 'is-diff-col' : ''
                              }`}
                            >
                              <div className="aln-ruler-cell">
                                {showTick && <span className="aln-tick-num">{pos}</span>}
                              </div>
                              <button
                                type="button"
                                className={`aln-res ${isDiff ? 'is-diff' : ''}`}
                                aria-pressed={isSelectedRange ? 'true' : undefined}
                                title={isDiff ? `${baseCh}${pos}→${ch}` : `${ch}${pos}`}
                                onClick={() => {
                                  setEditStart(pos);
                                  setEditEnd(pos);
                                }}
                              >
                                {ch}
                              </button>
                              <button
                                type="button"
                                className={`aln-ref ${isDiff ? 'is-diff' : ''}`}
                                onClick={() => {
                                  setEditStart(pos);
                                  setEditEnd(pos);
                                }}
                              >
                                {isDiff ? baseCh : '·'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {previewVariants.length > 0 && (
            <div className="border-t border-[var(--line)] pt-2">
              <h2 className="text-[12px] font-semibold mb-1">
                Variants ({previewVariants.length})
              </h2>
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--secondary)]">
                    <th className="py-1 px-2 text-left">Name</th>
                    <th className="py-1 px-2 text-left">Mutations</th>
                    <th className="py-1 px-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewVariants.map((v, i) => (
                    <tr key={i} className="border-b border-[var(--line)]">
                      <td className="py-1 px-2 font-semibold">{v.name}</td>
                      <td className="py-1 px-2 font-mono">{v.mutations.join(', ')}</td>
                      <td className="py-1 px-2 text-[var(--diff-mark)]">
                        {v.warnings.join('; ') || 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
};
