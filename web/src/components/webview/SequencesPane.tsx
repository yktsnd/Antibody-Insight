import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCandidatePalette } from './AntibodiesPane';
import {
  aaPosToDnaPos,
  buildDomainBands,
  buildSequenceSvg,
  calculateHumanCai,
  calculatePrimerTm,
  calculateProteinProperties,
  computeDiffPositions,
  computeNumberedDiffPositions,
  computeRegionIdentities,
  describeMutationDelta,
  detectSequenceLiabilities,
  dnaPosToAaPos,
  getCodingSequence,
  findMotifMatches,
  findRestrictionSites,
  KD_HYDROPATHY,
  numberAntibodySequence,
  type SequenceLiabilityHit,
  translateDna,
} from '../../domain/sequenceTools';
import type {
  NumberingScheme,
  ProjectDataset,
  SequenceComponent,
} from '../../domain/webviewTypes';

type AaColorMode = 'cdrs' | 'chemistry' | 'hydropathy' | 'charge';

function getAaColorClass(aa: string, mode: AaColorMode, isCdr: boolean): string {
  if (mode === 'cdrs') {
    return isCdr ? 'is-cdr' : '';
  }
  if (mode === 'chemistry') {
    if ('AVILM'.includes(aa)) return 'aa-hydrophobic';
    if ('FWY'.includes(aa)) return 'aa-aromatic';
    if ('KRH'.includes(aa)) return 'aa-positive';
    if ('DE'.includes(aa)) return 'aa-negative';
    if ('STNQ'.includes(aa)) return 'aa-polar';
    if ('CGP'.includes(aa)) return 'aa-special';
    return 'aa-neutral';
  }
  if (mode === 'hydropathy') {
    const kd = KD_HYDROPATHY[aa] ?? 0;
    if (kd >= 1.8) return 'aa-hydrophobic';
    if (kd <= -2.5) return 'aa-positive';
    return 'aa-neutral';
  }
  if ('KR'.includes(aa)) return 'aa-positive';
  if (aa === 'H') return 'aa-aromatic';
  if ('DE'.includes(aa)) return 'aa-negative';
  return 'aa-neutral';
}

interface SequencesPaneProps {
  project: ProjectDataset;
  component: SequenceComponent;
  compareComponent?: SequenceComponent;
  position: number;
  scheme: NumberingScheme;
  theme?: 'light' | 'dark';
  showDomains: boolean;
  inspectedReferenceActive: boolean;
  isMaximized: boolean;
  interfaceSeqPositions?: number[];
  onChangePosition: (pos: number) => void;
  onChangeCompare: (compId: string) => void;
  onChangeScheme: (scheme: NumberingScheme) => void;
  onToggleDomains: () => void;
  onInspectAlignedReference: () => void;
  onOpenInDesign: (compId: string) => void;
  onJumpToLinkedDna?: (aaPos: number) => void;
  onJumpToLinkedProtein?: (dnaPos: number) => void;
  onToggleMaximize: () => void;
}

export const SequencesPane: React.FC<SequencesPaneProps> = ({
  project,
  component,
  compareComponent,
  position,
  scheme,
  theme = 'light',
  showDomains,
  inspectedReferenceActive,
  isMaximized,
  interfaceSeqPositions,
  onChangePosition,
  onChangeCompare,
  onChangeScheme,
  onToggleDomains,
  onInspectAlignedReference,
  onOpenInDesign,
  onJumpToLinkedDna,
  onJumpToLinkedProtein,
  onToggleMaximize,
}) => {
  const seqBodyRef = useRef<HTMLDivElement | null>(null);
  const [searchText, setSearchText] = useState('');
  const [showIdentityTable, setShowIdentityTable] = useState(false);
  const [showProperties, setShowProperties] = useState(false);
  const [showRisks, setShowRisks] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [propPh, setPropPh] = useState(7.4);
  const [primerSeq, setPrimerSeq] = useState('GAATTCGCCACCATGGACTGG');
  const [zoomChunk, setZoomChunk] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 640 ? 20 : 30
  );
  const [userSetZoom, setUserSetZoom] = useState(false);
  const [aaColorMode, setAaColorMode] = useState<AaColorMode>('cdrs');

  useEffect(() => {
    if (typeof window === 'undefined' || userSetZoom) return;
    const mq = window.matchMedia('(max-width: 640px)');
    const sync = () => setZoomChunk(mq.matches ? 20 : 30);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [userSetZoom]);

  const palette = useMemo(() => getCandidatePalette(theme), [theme]);

  const candidateIndex = useMemo(
    () => project.candidates.findIndex((c) => c.id === component.candidateId),
    [project.candidates, component.candidateId]
  );
  const candidate = candidateIndex >= 0 ? project.candidates[candidateIndex] : undefined;
  const candidateColor =
    palette[(candidateIndex >= 0 ? candidateIndex : 0) % palette.length];

  const compareIndex = useMemo(
    () =>
      compareComponent
        ? project.candidates.findIndex((c) => c.id === compareComponent.candidateId)
        : -1,
    [project.candidates, compareComponent]
  );
  const compareCandidate = compareIndex >= 0 ? project.candidates[compareIndex] : undefined;
  const compareColor =
    palette[(compareIndex >= 0 ? compareIndex : 0) % palette.length];

  const compareChoices = useMemo(
    () =>
      project.components.filter(
        (c) => c.id !== component.id && c.kind === component.kind
      ),
    [project.components, component.id, component.kind]
  );

  const numbered = useMemo(
    () =>
      component.kind === 'AA'
        ? numberAntibodySequence(component.sequence, component.chainRole, scheme)
        : [],
    [component, scheme]
  );

  const diffPositions = useMemo(
    () => component.kind === 'AA'
      ? computeNumberedDiffPositions(component, compareComponent, scheme)
      : computeDiffPositions(component.sequence, compareComponent?.sequence),
    [component, compareComponent, scheme]
  );

  const sortedDiffs = useMemo(
    () => Array.from(diffPositions).sort((a, b) => a - b),
    [diffPositions]
  );

  const domainBands = useMemo(
    () => (component.kind === 'AA' ? buildDomainBands(numbered, diffPositions) : []),
    [component.kind, numbered, diffPositions]
  );

  const liabilityHits = useMemo(
    () =>
      component.kind === 'AA'
        ? detectSequenceLiabilities(component.sequence, component.chainRole, scheme)
        : [],
    [component.kind, component.sequence, component.chainRole, scheme]
  );

  const liabilityByPos = useMemo(() => {
    const map = new Map<number, SequenceLiabilityHit[]>();
    for (const hit of liabilityHits) {
      for (let p = hit.startPos; p <= hit.endPos; p++) {
        const list = map.get(p) ?? [];
        list.push(hit);
        map.set(p, list);
      }
    }
    return map;
  }, [liabilityHits]);

  const regionRows = useMemo(
    () =>
      compareComponent && component.kind === 'AA'
        ? computeRegionIdentities(component, compareComponent, scheme)
        : [],
    [component, compareComponent, scheme]
  );

  // Unified search: numeric position jump (#27, 27, I27) vs sequence motif
  const trimmedSearch = searchText.trim();
  const numericJumpMatch = /^#?[A-Za-z]?(\d+)$/.exec(trimmedSearch);
  const isPositionQuery = Boolean(numericJumpMatch);
  const motifQuery = isPositionQuery ? '' : trimmedSearch;

  const motifHits = useMemo(() => {
    if (!motifQuery) return [];
    return findMotifMatches(component.sequence, motifQuery, 1, component.sequence.length);
  }, [component.sequence, motifQuery]);

  const motifHitPositions = useMemo(() => {
    const set = new Set<number>();
    if (!motifQuery) return set;
    for (const start of motifHits) {
      for (let i = 0; i < motifQuery.length; i++) set.add(start + i);
    }
    return set;
  }, [motifHits, motifQuery]);

  const proteinProps = useMemo(
    () =>
      component.kind === 'AA'
        ? calculateProteinProperties(component.sequence, propPh)
        : null,
    [component, propPh]
  );

  const primerMetrics = useMemo(() => calculatePrimerTm(primerSeq), [primerSeq]);

  const restrictionHits = useMemo(
    () => (component.kind === 'DNA' ? findRestrictionSites(component.sequence, component.circular) : []),
    [component]
  );

  const codingComp = useMemo(() => {
    if (!component.linkedCodingComponentId) return undefined;
    return project.components.find((c) => c.id === component.linkedCodingComponentId);
  }, [project.components, component.linkedCodingComponentId]);

  const linkedProtComp = useMemo(() => {
    if (!component.linkedProteinComponentId) return undefined;
    return project.components.find((c) => c.id === component.linkedProteinComponentId);
  }, [project.components, component.linkedProteinComponentId]);

  const interfaceSet = useMemo(
    () => new Set(interfaceSeqPositions ?? []),
    [interfaceSeqPositions]
  );

  const dnaStats = useMemo(() => {
    if (component.kind !== 'DNA') return null;
    const sequence = component.sequence.toUpperCase();
    const valid = /^[ACGT]+$/.test(sequence);
    const clean = valid ? sequence : '';
    const gcCount = clean.replace(/[^GC]/g, '').length;
    const gcPct = valid && clean.length > 0 ? Math.round((gcCount / clean.length) * 1000) / 10 : null;
    const codingSequence = getCodingSequence(component);
    return { gcPct, cai: codingSequence ? calculateHumanCai(codingSequence) : null };
  }, [component]);

  const dnaCursorMap = useMemo(() => {
    if (component.kind !== 'DNA') return null;
    return dnaPosToAaPos(component, position, linkedProtComp?.sequence);
  }, [component, position, linkedProtComp?.sequence]);

  const activeAaCodon = useMemo(() => {
    if (component.kind !== 'AA' || !codingComp) return undefined;
    const dnaPos = aaPosToDnaPos(codingComp, position, component.sequence);
    if (!dnaPos) return undefined;
    return dnaPosToAaPos(codingComp, dnaPos, component.sequence)?.codon;
  }, [component.kind, component.sequence, codingComp, position]);

  const activeCdsCodons = useMemo(() => {
    if (!codingComp) return [];
    const slice = getCodingSequence(codingComp);
    const out: Array<{ aaPos: number; codon: string; aa: string }> = [];
    for (let i = 0; i + 2 < slice.length; i += 3) {
      const codon = slice.slice(i, i + 3);
      out.push({
        aaPos: out.length + 1,
        codon,
        aa: translateDna(codon),
      });
    }
    return out;
  }, [codingComp]);

  const activeNumbered = numbered.find((r) => r.seqPos === position);
  const activeResidue = component.sequence[position - 1] ?? '';

  // Keep selected position visible inside sequenceBody (both axes) without scrolling outer page
  useEffect(() => {
    const container = seqBodyRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-pos="${position}"]`);
    if (!target) return;
    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    if (tRect.top < cRect.top + 28) {
      container.scrollTop -= cRect.top + 36 - tRect.top;
    } else if (tRect.bottom > cRect.bottom - 12) {
      container.scrollTop += tRect.bottom - (cRect.bottom - 16);
    }
    const rowBlocks = target.closest<HTMLElement>('.aln-blocks');
    if (rowBlocks) {
      const bRect = rowBlocks.getBoundingClientRect();
      if (tRect.left < bRect.left + 8) {
        rowBlocks.scrollLeft -= bRect.left + 16 - tRect.left;
      } else if (tRect.right > bRect.right - 8) {
        rowBlocks.scrollLeft += tRect.right - (bRect.right - 16);
      }
    }
  }, [position, component.id]);

  const stepDiff = (dir: -1 | 1) => {
    if (sortedDiffs.length === 0) return;
    if (dir === 1) {
      const next = sortedDiffs.find((p) => p > position) ?? sortedDiffs[0];
      onChangePosition(next);
    } else {
      const prev =
        [...sortedDiffs].reverse().find((p) => p < position) ??
        sortedDiffs[sortedDiffs.length - 1];
      onChangePosition(prev);
    }
  };

  const stepMotif = (dir: -1 | 1) => {
    if (motifHits.length === 0) return;
    if (dir === 1) {
      const next = motifHits.find((p) => p > position) ?? motifHits[0];
      onChangePosition(next);
    } else {
      const prev =
        [...motifHits].reverse().find((p) => p < position) ??
        motifHits[motifHits.length - 1];
      onChangePosition(prev);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchText(val);
    const match = /^#?[A-Za-z]?(\d+)$/.exec(val.trim());
    if (match) {
      const n = Math.max(1, Math.min(component.sequence.length, Number(match[1]) || 1));
      onChangePosition(n);
    }
  };

  const handleSaveSvg = () => {
    const title = `${candidate?.label ?? ''} · ${component.label}`;
    const svg = buildSequenceSvg(title, component.sequence, position, diffPositions);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${component.id}-sequence.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sequenceRows = useMemo(() => {
    const seq = component.sequence.toUpperCase();
    const rows: Array<{ startPos: number; chars: string[] }> = [];
    for (let i = 0; i < seq.length; i += zoomChunk) {
      rows.push({
        startPos: i + 1,
        chars: seq.slice(i, i + zoomChunk).split(''),
      });
    }
    return rows;
  }, [component.sequence, zoomChunk]);

  const queryTrackName = candidate?.label.split(' · ')[0] ?? 'Query';
  const compareTrackName = compareCandidate?.label.split(' · ')[0] ?? 'Ref';

  const handleSectionKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChangePosition(Math.max(1, position - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChangePosition(Math.min(component.sequence.length, position + 1));
    } else if (e.key === '[') {
      e.preventDefault();
      stepDiff(-1);
    } else if (e.key === ']') {
      e.preventDefault();
      stepDiff(1);
    }
  };

  return (
    <section
      id="sequences"
      className="pane-section"
      aria-labelledby="sequencesTitle"
      tabIndex={-1}
      onKeyDown={handleSectionKeyDown}
    >
      <div className="pane-heading">
        <h1 id="sequencesTitle">
          Sequences{' '}
          <small>
            {queryTrackName} · {component.label} ({component.sequence.length})
          </small>
        </h1>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => onOpenInDesign(component.id)}
        >
          Design ↗
        </button>
        <button type="button" className="btn-ghost" onClick={handleSaveSvg}>
          SVG
        </button>
        <button
          type="button"
          className="btn-ghost pane-focus"
          aria-pressed={isMaximized}
          title={isMaximized ? 'Restore layout' : 'Maximize Sequences pane'}
          onClick={onToggleMaximize}
        >
          {isMaximized ? '↙' : '⛶'}
        </button>
      </div>

      {/* Primary Alignment Control Bar */}
      <div className="strip">
        <select
          id="compareSelect"
          aria-label="Compare sequence"
          value={compareComponent?.id ?? ''}
          onChange={(e) => onChangeCompare(e.target.value)}
          className="max-w-[175px]"
        >
          <option value="">No compare</option>
          {compareChoices.map((c) => {
            const candLabel =
              project.candidates.find((cand) => cand.id === c.candidateId)?.label.split(' · ')[0] ?? '';
            return (
              <option key={c.id} value={c.id}>
                vs {candLabel} · {c.label}
              </option>
            );
          })}
        </select>

        {sortedDiffs.length > 0 && (
          <div className="seg-group" title="Step differences">
            <button
              type="button"
              aria-label="Previous difference"
              onClick={() => stepDiff(-1)}
            >
              ◀
            </button>
            <span className="px-1.5 text-[11px] font-semibold text-[var(--diff-mark)] tabular-nums">
              {sortedDiffs.length} Δ
            </span>
            <button
              type="button"
              aria-label="Next difference"
              onClick={() => stepDiff(1)}
            >
              ▶
            </button>
          </div>
        )}

        {component.kind === 'AA' && (
          <select
            aria-label="Color scheme"
            value={aaColorMode}
            onChange={(e) => setAaColorMode(e.target.value as AaColorMode)}
            title="Residue color scheme"
          >
            <option value="cdrs">Color: CDRs</option>
            <option value="chemistry">Color: Chemistry</option>
            <option value="hydropathy">Color: Hydropathy</option>
            <option value="charge">Color: Charge</option>
          </select>
        )}

        <input
          id="pos"
          type="search"
          placeholder="Find / #pos…"
          aria-label="Find motif or position"
          className="w-28"
          value={searchText}
          onChange={(e) => handleSearchChange(e.target.value)}
        />

        {motifQuery && (
          <div className="seg-group" title="Step motif hits">
            <button
              type="button"
              disabled={motifHits.length === 0}
              aria-label="Previous motif match"
              onClick={() => stepMotif(-1)}
            >
              ◀
            </button>
            <span className="px-1.5 text-[11px] tabular-nums text-[var(--secondary)]">
              {motifHits.length}
            </span>
            <button
              type="button"
              disabled={motifHits.length === 0}
              aria-label="Next motif match"
              onClick={() => stepMotif(1)}
            >
              ▶
            </button>
          </div>
        )}

        <div className="seg-group ml-auto">
          {component.kind === 'AA' && component.sequence.length >= 70 && (
            <button
              type="button"
              id="toggleDomainsBtn"
              aria-pressed={showDomains}
              onClick={onToggleDomains}
            >
              Regions
            </button>
          )}
          {component.kind === 'AA' && component.sequence.length >= 70 && (
            <button
              type="button"
              aria-pressed={showRisks}
              onClick={() => setShowRisks((p) => !p)}
              title="Highlight variable-domain sequence liability motifs"
            >
              Risk{liabilityHits.length > 0 ? ` ${liabilityHits.length}` : ''}
            </button>
          )}
          {compareComponent && component.kind === 'AA' && (
            <button
              type="button"
              aria-pressed={showIdentityTable}
              onClick={() => setShowIdentityTable((p) => !p)}
            >
              % ID
            </button>
          )}
          <button
            type="button"
            aria-pressed={showProperties}
            onClick={() => setShowProperties((p) => !p)}
          >
            Props
          </button>
          {component.kind === 'DNA' && (
            <button
              type="button"
              aria-pressed={showMap}
              onClick={() => setShowMap((p) => !p)}
            >
              Map
            </button>
          )}
        </div>
      </div>

      {/* Slim Region Strip + Selected Cursor Telemetry (keeps AA telemetry & DNA/3D jump links reachable when Regions is toggled off) */}
      {component.kind === 'AA' &&
        ((showDomains && domainBands.length > 0) ||
          (codingComp && onJumpToLinkedDna) ||
          compareComponent ||
          activeAaCodon ||
          activeNumbered) && (
          <div id="numberingPanel" className="domain-strip">
            {showDomains && domainBands.length > 0 && (
              <>
                <select
                  aria-label="Numbering scheme"
                  value={scheme}
                  onChange={(e) => onChangeScheme(e.target.value as NumberingScheme)}
                  className="!py-0.5 !px-1.5 text-[11px] font-semibold"
                >
                  <option value="imgt">IMGT</option>
                  <option value="kabat">Kabat</option>
                </select>

                <div className="seg-group" role="group" aria-label="Antibody regions">
                  {domainBands.map((band) => {
                    const isActive =
                      position >= band.startSeqPos && position <= band.endSeqPos;
                    return (
                      <button
                        key={band.region}
                        type="button"
                        aria-pressed={isActive}
                        className={`region-tab ${band.isCdr ? 'is-cdr' : ''}`}
                        title={`${band.region}: ${band.startSeqPos}..${band.endSeqPos}`}
                        onClick={() => onChangePosition(band.startSeqPos)}
                      >
                        <span>{band.region}</span>
                        {band.diffCount > 0 && (
                          <span className="ml-1 text-[10px] font-bold text-[var(--diff-mark)] tabular-nums">
                            {band.diffCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <span className="text-[11px] font-mono font-semibold text-[var(--secondary)] tabular-nums ml-1">
              {activeResidue}
              {position}
              {activeAaCodon ? ` · ${activeAaCodon}` : ''}
              {activeNumbered ? ` · ${scheme.toUpperCase()} ${activeNumbered.schemePos}` : ''}
            </span>

            <div className="ml-auto flex items-center gap-1">
              {codingComp && onJumpToLinkedDna && (
                <button
                  type="button"
                  id="jumpToDnaBtn"
                  className="text-[11px]"
                  onClick={() => onJumpToLinkedDna(position)}
                  title={`Jump to codon in ${codingComp.label}`}
                >
                  DNA ↗
                </button>
              )}
              {compareComponent && (
                <button
                  type="button"
                  id="inspectReferenceBtn"
                  className="text-[11px]"
                  aria-pressed={inspectedReferenceActive}
                  onClick={onInspectAlignedReference}
                  title={
                    inspectedReferenceActive
                      ? 'Return to active candidate in 3D'
                      : 'Inspect compared reference structure'
                  }
                >
                  {inspectedReferenceActive ? '← Active' : '3D: Ref ⇄'}
                </button>
              )}
            </div>
          </div>
        )}

      {/* Slim DNA Telemetry + Reverse Codon→AA Jump Strip */}
      {component.kind === 'DNA' && (
        <div className="domain-strip text-[11px] font-mono tabular-nums text-[var(--secondary)]">
          <span className="font-semibold text-[var(--ink)]">
            {activeResidue}
            {position}
          </span>
          {dnaCursorMap && (
            <span>
              · {dnaCursorMap.codon}→{dnaCursorMap.aa}
              {dnaCursorMap.aaPos}
            </span>
          )}
          {dnaStats && (
            <span>
              · GC {dnaStats.gcPct === null ? '—' : `${dnaStats.gcPct}%`} ·{' '}
              <span title="CAI is calculated in Python with the local, checksummed reference; this browser build does not bundle that dataset.">
                CAI {dnaStats.cai ?? '—'}
              </span>
            </span>
          )}
          {dnaCursorMap && linkedProtComp && onJumpToLinkedProtein && (
            <button
              type="button"
              id="jumpToProteinBtn"
              className="ml-auto text-[11px] font-sans"
              onClick={() => onJumpToLinkedProtein(position)}
              title={`Jump to ${linkedProtComp.label} ${dnaCursorMap.aa}${dnaCursorMap.aaPos}`}
            >
              AA ↗
            </button>
          )}
        </div>
      )}

      <div id="sequenceBody" ref={seqBodyRef}>
        {/* Identity Breakdown Table */}
        {showIdentityTable && regionRows.length > 0 && (
          <div className="panel-box overflow-auto">
            <table className="w-full text-[11.5px] border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--secondary)]">
                  <th className="py-1 px-2 text-left">Region</th>
                  <th className="py-1 px-2 text-right">Len</th>
                  <th className="py-1 px-2 text-right">Match</th>
                  <th className="py-1 px-2 text-right">Diff</th>
                  <th className="py-1 px-2 text-right">% ID</th>
                </tr>
              </thead>
              <tbody>
                {regionRows.map((r) => (
                  <tr key={r.region} className="border-b border-[var(--line)]">
                    <td className="py-1 px-2 font-semibold">{r.region}</td>
                    <td className="py-1 px-2 text-right">{r.length}</td>
                    <td className="py-1 px-2 text-right">{r.matches}</td>
                    <td className="py-1 px-2 text-right text-[var(--diff-mark)] font-semibold">
                      {r.mismatches}
                    </td>
                    <td className="py-1 px-2 text-right font-semibold">{r.identityPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Properties Panel */}
        {showProperties && (
          <div id="propertiesPanel" className="panel-box">
            {proteinProps?.valid ? (
              <>
                <div className="strip !mb-1">
                  <label className="flex items-center gap-1 text-[11.5px]">
                    <span>pH</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={14}
                      value={propPh}
                      onChange={(e) => setPropPh(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                      className="w-14 tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-[var(--secondary)] ml-auto">
                    <span>Row {zoomChunk}</span>
                    <input
                      type="range"
                      min={20}
                      max={50}
                      step={10}
                      value={zoomChunk}
                      onChange={(e) => {
                        setUserSetZoom(true);
                        setZoomChunk(Number(e.target.value));
                      }}
                      className="w-20 !p-0"
                    />
                  </label>
                </div>
                <dl className="property-values">
                  <div>
                    <dt>MW</dt>
                    <dd>{proteinProps.molecularWeightDa.toLocaleString()} Da</dd>
                  </div>
                  <div>
                    <dt>pI</dt>
                    <dd>{proteinProps.theoreticalPi === null ? '—' : proteinProps.theoreticalPi.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>Charge</dt>
                    <dd>
                      {proteinProps.netCharge > 0 ? '+' : ''}{proteinProps.netCharge.toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt>GRAVY</dt>
                    <dd>{proteinProps.gravy.toFixed(3)}</dd>
                  </div>
                  <div>
                    <dt>ε280</dt>
                    <dd>{proteinProps.extinctionCystine.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>Pos {position} KD</dt>
                    <dd>{proteinProps.perResidueHydropathy[position - 1] ?? 0}</dd>
                  </div>
                </dl>
              </>
            ) : component.kind === 'AA' ? (
              <div className="text-[11.5px] text-[var(--secondary)]">
                Properties require standard amino-acid residues and a valid pH.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="font-semibold">Primer Tm</span>
                <input
                  type="text"
                  value={primerSeq}
                  onChange={(e) => setPrimerSeq(e.target.value)}
                  className="w-full sm:w-52 min-w-0 font-mono text-[11.5px]"
                />
                <span className="tabular-nums font-semibold" title="DNA_NN4 · SantaLucia & Hicks (2004) · 50 mM Na+ · 250 nM primer · salt correction 5">
                  {primerMetrics.tmC === null
                    ? 'Use 2–200 A, C, G, T'
                    : `${primerMetrics.length} nt · ${primerMetrics.gcPct?.toFixed(1)}% GC · ${primerMetrics.tmC.toFixed(1)} °C`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Circular / Linear DNA Map */}
        {showMap && component.kind === 'DNA' && (
          <div className="panel-box">
            <div className="plasmid-wrap">
              <svg
                id="plasmidCircle"
                viewBox="0 0 220 220"
                aria-label="Circular construct map"
              >
                <circle
                  cx="110"
                  cy="110"
                  r="82"
                  fill="none"
                  stroke="var(--strong-line)"
                  strokeWidth="8"
                />
                {(component.features ?? []).map((f, idx) => {
                  const total = Math.max(1, component.sequence.length);
                  const intervals = f.intervals ?? [[f.start, f.end]];
                  const col = palette[idx % palette.length];
                  return intervals.map(([s, e], subIdx) => {
                    const a1 = ((s - 1) / total) * 2 * Math.PI - Math.PI / 2;
                    const a2 = (e / total) * 2 * Math.PI - Math.PI / 2;
                    const r = 82;
                    const x1 = 110 + r * Math.cos(a1);
                    const y1 = 110 + r * Math.sin(a1);
                    const x2 = 110 + r * Math.cos(a2);
                    const y2 = 110 + r * Math.sin(a2);
                    const largeArc = a2 - a1 > Math.PI ? 1 : 0;
                    return (
                      <path
                        key={`${f.id}-${subIdx}`}
                        d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                        fill="none"
                        stroke={col}
                        strokeWidth="12"
                        className="cursor-pointer"
                        onClick={() => onChangePosition(s)}
                      />
                    );
                  });
                })}
                {(() => {
                  const angle =
                    ((position - 1) / Math.max(1, component.sequence.length)) *
                      2 *
                      Math.PI -
                    Math.PI / 2;
                  const x = 110 + 94 * Math.cos(angle);
                  const y = 110 + 94 * Math.sin(angle);
                  return (
                    <circle cx={x} cy={y} r="4.5" fill="#d77217" stroke="#fff" strokeWidth="1.2" />
                  );
                })()}
                <text
                  x="110"
                  y="106"
                  textAnchor="middle"
                  fill="var(--ink)"
                  fontSize="12"
                  fontWeight="700"
                >
                  {component.circular ? 'Circular' : 'Linear'}
                </text>
                <text
                  x="110"
                  y="124"
                  textAnchor="middle"
                  fill="var(--secondary)"
                  fontSize="11"
                >
                  {component.sequence.length} bp
                </text>
              </svg>

              <div className="space-y-1.5 text-[11.5px]">
                {(component.features ?? []).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className="w-full text-left flex items-center justify-between gap-2 !py-1"
                    onClick={() => onChangePosition(f.start)}
                  >
                    <span className="font-semibold">
                      {f.label}{' '}
                      <span className="text-[10.5px] font-normal text-[var(--secondary)]">
                        ({f.strand === -1 ? '−' : '+'})
                      </span>
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums">
                      {f.intervals
                        ? f.intervals.map(([s, e]) => `${s}..${e}`).join(', ')
                        : `${f.start}..${f.end}`}
                    </span>
                  </button>
                ))}
                {restrictionHits.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {restrictionHits.map((hit) => (
                      <button
                        key={`${hit.enzyme}-${hit.position}`}
                        type="button"
                        className="text-[10.5px] !py-0.5 !px-1.5"
                        onClick={() => onChangePosition(hit.position)}
                      >
                        {hit.enzyme} {hit.position}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Standard Bioinformatics Stacked Alignment Tracks (10-residue blocks + Ruler + Track Gutter) */}
        <div className="aln-grid">
          {sequenceRows.map((row) => {
            const blocks: Array<{ offset: number; chars: string[] }> = [];
            for (let b = 0; b < row.chars.length; b += 10) {
              blocks.push({ offset: b, chars: row.chars.slice(b, b + 10) });
            }
            return (
              <div key={row.startPos} className="aln-row">
                {/* Left Track Label Gutter */}
                <div className="aln-gutter">
                  <div className="aln-gutter-ruler">{row.startPos}</div>
                  <div className="aln-track-label" title={`${queryTrackName} · ${component.label}`}>
                    <span className="swatch" style={{ background: candidateColor }} />
                    <span>{queryTrackName}</span>
                  </div>
                  {compareComponent && (
                    <button
                      type="button"
                      className="aln-track-label is-ref is-clickable"
                      onClick={onInspectAlignedReference}
                      title={`Switch tracks (${compareTrackName})`}
                    >
                      <span className="swatch" style={{ background: compareColor }} />
                      <span>{compareTrackName}</span>
                    </button>
                  )}
                </div>

                {/* Aligned 10-residue blocks */}
                <div className="aln-blocks">
                  {blocks.map((block) => (
                    <div key={block.offset} className="aln-block">
                      {block.chars.map((ch, bIdx) => {
                        const pos = row.startPos + block.offset + bIdx;
                        const numInfo = numbered[pos - 1];
                        const prevNumInfo = pos > 1 ? numbered[pos - 2] : undefined;
                        const isRowStart = block.offset === 0 && bIdx === 0;
                        const isRegionStart =
                          showDomains &&
                          Boolean(numInfo?.isCdr) &&
                          (isRowStart || !prevNumInfo || prevNumInfo.region !== numInfo.region);
                        const isSelected = pos === position;
                        const isDiff = diffPositions.has(pos);
                        const isMotif = motifHitPositions.has(pos);
                        const compareCh = compareComponent?.sequence[pos - 1];
                        const isSameAsCompare = compareCh !== undefined && compareCh === ch;
                        const aaCls =
                          component.kind === 'AA'
                            ? getAaColorClass(ch, aaColorMode, Boolean(numInfo?.isCdr))
                            : '';
                        const riskHits = showRisks ? liabilityByPos.get(pos) : undefined;
                        const isRisk = Boolean(riskHits && riskHits.length > 0);
                        const isIface = component.kind === 'AA' && interfaceSet.has(pos);
                        const deltaTag =
                          isDiff && compareCh && compareCh !== '-'
                            ? ` · Δ ${compareCh}→${ch} (${describeMutationDelta(compareCh, ch)})`
                            : '';
                        const riskTag =
                          riskHits && riskHits.length > 0
                            ? ` · ${riskHits.map((h) => `${h.label} (${h.motif})`).join(', ')}`
                            : '';
                        const ifaceTag = isIface ? ' · H↔L' : '';
                        const showTick = pos % 10 === 0;
                        const showCdrBar = showDomains && Boolean(numInfo?.isCdr);

                        return (
                          <div
                            key={pos}
                            data-pos={pos}
                            className={`aln-col ${isSelected ? 'is-selected' : ''} ${
                              isDiff ? 'is-diff-col' : ''
                            }`}
                          >
                            {/* Clean 10-residue Ruler + continuous CDR bar */}
                            <div className="aln-ruler-cell">
                              {showCdrBar && (
                                <span className="aln-cdr-bar">
                                  {isRegionStart && (
                                    <span className="aln-cdr-tag">{numInfo.region}</span>
                                  )}
                                </span>
                              )}
                              {showTick && <span className="aln-tick-num">{pos}</span>}
                            </div>

                            {/* Primary Sequence Cell */}
                            <button
                              type="button"
                              className={`aln-res ${aaCls} ${isDiff ? 'is-diff' : ''} ${
                                isMotif ? 'is-motif' : ''
                              } ${isRisk ? 'is-risk' : ''} ${isIface ? 'is-iface' : ''}`}
                              aria-pressed={isSelected ? 'true' : undefined}
                              title={
                                numInfo
                                  ? `${queryTrackName} ${ch}${pos} · ${scheme.toUpperCase()} ${numInfo.schemePos} (${numInfo.region})${ifaceTag}${deltaTag}${riskTag}`
                                  : `${queryTrackName} ${ch}${pos}${ifaceTag}${deltaTag}${riskTag}`
                              }
                              onClick={() => onChangePosition(pos)}
                            >
                              {ch}
                            </button>

                            {/* Compared Reference Track */}
                            {compareComponent && (
                              <button
                                type="button"
                                className={`aln-ref ${isDiff ? 'is-diff' : ''}`}
                                title={
                                  compareCh
                                    ? `${compareTrackName} ${compareCh}${pos}${deltaTag}`
                                    : `${compareTrackName} gap`
                                }
                                onClick={() => onChangePosition(pos)}
                              >
                                {isSameAsCompare ? '·' : (compareCh ?? '-')}
                              </button>
                            )}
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

        {/* Linked Coding Codon Track */}
        {activeCdsCodons.length > 0 && (
          <details className="mt-2.5 border-t border-[var(--line)] pt-2">
            <summary className="cursor-pointer font-semibold text-[11.5px] text-[var(--secondary)]">
              Codons · {codingComp?.label}
            </summary>
            <div className="codons">
              {activeCdsCodons.map((c) => (
                <button
                  key={c.aaPos}
                  type="button"
                  className="codon-btn"
                  aria-pressed={c.aaPos === position ? 'true' : undefined}
                  onClick={() => onChangePosition(c.aaPos)}
                >
                  <code>{c.codon}</code>
                  <small>
                    {c.aa}
                    {c.aaPos}
                  </small>
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
};
