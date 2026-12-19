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
  project: ProjectDataset;
  selectedComponentId: string;
  selectedCandidateId: string;
  compareCandidateId?: string;
  visibleMetrics: string[];
  theme?: 'light' | 'dark';
  tapReference?: TapReferencePackage | null;
  isMaximized: boolean;
  onSelectComponent: (compId: string) => void;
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
  compareCandidateId,
  visibleMetrics,
  theme = 'light',
  tapReference,
  isMaximized,
  onSelectComponent,
  onSelectCandidate,
  onOpenColumns,
  onOpenRecords,
  onOpenCandidateDetails,
  onToggleMaximize,
}) => {
  const [filterText, setFilterText] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    const expandAll = project.candidates.length <= 3;
    for (const c of project.candidates) {
      init[c.id] = expandAll || c.id === selectedCandidateId;
    }
    return init;
  });
  const [requestedSortCol, setSortCol] = useState('candidate');
  const sortBlocks = useMemo(() => measurementSortBlocks(project.measurements), [project.measurements]);
  const sortCol = sortBlocks.has(requestedSortCol) ? 'candidate' : requestedSortCol;
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    setExpandedIds((prev) =>
      prev[selectedCandidateId] ? prev : { ...prev, [selectedCandidateId]: true }
    );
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

  const tapValues = useMemo(() => new Map(tapReference?.distributions.map(d =>
    [d, sortedDistributionValues(d)] as const)), [tapReference]);

  const palette = useMemo(() => getCandidatePalette(theme), [theme]);

  const colorIndexById = useMemo(() => {
    const map = new Map<string, string>();
    project.candidates.forEach((c, idx) => {
      map.set(c.id, palette[idx % palette.length]);
    });
    return map;
  }, [project.candidates, palette]);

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
      return sortAsc ? ma - mb : mb - ma;
    });

    return list;
  }, [project.candidates, filterText, componentsByCandidate, sortCol, sortAsc, summaryByCandidateMetric]);

  const handleSort = (col: string) => {
    if (sortCol === col) setSortAsc((p) => !p);
    else {
      setSortCol(col);
      setSortAsc(true);
    }
  };

  return (
    <section id="antibodies" className="pane-section" aria-labelledby="antibodiesTitle">
      <div className="pane-heading">
        <h1 id="antibodiesTitle">
          Antibodies <small>{project.candidates.length}</small>
        </h1>
        <button
          type="button"
          className="btn-ghost"
          onClick={onOpenColumns}
          title="Choose visible table columns"
        >
          Columns
        </button>
        <button
          type="button"
          className="btn-ghost pane-focus"
          aria-pressed={isMaximized}
          title={isMaximized ? 'Restore layout' : 'Maximize Antibodies pane'}
          onClick={onToggleMaximize}
        >
          {isMaximized ? '↙' : '⛶'}
        </button>
      </div>

      <div className="candidate-filter-row">
        <input
          id="candidateFilter"
          type="search"
          placeholder="Filter…"
          aria-label="Filter candidates"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        {project.candidates.length > 1 && (
          <button
            type="button"
            className="btn-ghost text-[11px] !px-1.5"
            title={
              filteredCandidates.every(
                (c) => expandedIds[c.id] ?? (project.candidates.length <= 3 || c.id === selectedCandidateId)
              )
                ? 'Collapse to active candidate'
                : 'Expand all candidates'
            }
            onClick={() => {
              const allExpanded = filteredCandidates.every(
                (c) => expandedIds[c.id] ?? (project.candidates.length <= 3 || c.id === selectedCandidateId)
              );
              const next: Record<string, boolean> = {};
              for (const c of project.candidates) {
                next[c.id] = allExpanded ? c.id === selectedCandidateId : true;
              }
              setExpandedIds(next);
            }}
          >
            {filteredCandidates.every(
              (c) => expandedIds[c.id] ?? (project.candidates.length <= 3 || c.id === selectedCandidateId)
            )
              ? 'Collapse'
              : 'Expand'}
          </button>
        )}
      </div>

      <div id="candidates">
        <table className="candidate-table" aria-label="Antibody candidates">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className="candidate-summary-btn"
                  onClick={() => handleSort('candidate')}
                >
                  Candidate {sortCol === 'candidate' ? (sortAsc ? '↑' : '↓') : ''}
                </button>
              </th>
              {visibleMetrics.map((metric) => {
                const glossary = getMetricGlossaryEntry(metric);
                const reason = sortBlocks.get(metric);
                return (
                  <th key={metric} title={reason ? `${metric}: ${reason}. Numeric sorting disabled.` : `${metric} — ${glossary.summary}`}>
                    <button
                      type="button"
                      className="candidate-summary-btn"
                      disabled={Boolean(reason)}
                      onClick={() => handleSort(metric)}
                    >
                      {shortMetricHeader(metric)} {sortCol === metric ? (sortAsc ? '↑' : '↓') : ''}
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
                (project.candidates.length <= 3 || isCandSelected);
              const comps = componentsByCandidate.get(cand.id) ?? [];
              const swatch = colorIndexById.get(cand.id) ?? CANDIDATE_PALETTE[0];

              return (
                <tr
                  key={cand.id}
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
                              [cand.id]: !(prev[cand.id] ?? (project.candidates.length <= 3 || isCandSelected)),
                            }))
                          }
                        >
                          {expanded ? '▾' : '▸'}
                        </button>
                        <button
                          type="button"
                          className="candidate-summary-btn min-w-0"
                          title={cand.label}
                          onClick={() => {
                            setExpandedIds((prev) => ({ ...prev, [cand.id]: true }));
                            onSelectCandidate(cand.id);
                          }}
                        >
                          <span className="swatch" style={{ background: swatch }} />
                          <span className="truncate">{cand.label}</span>
                          {compareCandidateId === cand.id && !isCandSelected && (
                            <span
                              className="text-[9.5px] font-semibold px-1 rounded border border-[var(--strong-line)] text-[var(--secondary)] flex-shrink-0"
                              title="Aligned reference in Sequences"
                            >
                              vs
                            </span>
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost text-[12px] !px-1 !py-0"
                        aria-label={`Details for ${cand.label}`}
                        title="Candidate molecular details"
                        onClick={() => onOpenCandidateDetails(cand)}
                      >
                        ···
                      </button>
                    </div>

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
                                {shortComponentLabel(comp.label)}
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

                  {visibleMetrics.map((metric) => {
                    const key = JSON.stringify([cand.id, metric]);
                    const summary = summaryByCandidateMetric.get(key);
                    if (summary === undefined) {
                      return (
                        <td key={metric} className="text-[var(--secondary)]">
                          —
                        </td>
                      );
                    }
                    const rows = measurementGroups.get(key)!;
                    if (summary === null) {
                      const details = rows.map((row) => `${row.value} ${row.unit}; ${row.conditions ?? 'conditions unknown'}; ${row.source ?? 'source unknown'}`).join('\n');
                      return (
                        <td key={metric}>
                          <button type="button" className="text-[11px] text-[var(--secondary)]" title={details} onClick={onOpenRecords}>
                            {rows.length} records
                          </button>
                        </td>
                      );
                    }
                    const obs = rows[0];
                    const tap = findComparableTapDistribution(tapReference ?? null, metric, rows);
                    const verdict = tap && classifyTapValue(tapValues.get(tap) ?? [], summary.mean);
                    const isOutlier = verdict && verdict.zone !== 'normal';
                    const details = [`${summary.mean} ${obs.unit}`, summary.basis, summary.basis !== 'Individual' && `n=${summary.n ?? 'unknown'}`,
                      summary.sd !== null && `SD ${summary.sd}`, summary.sem !== null && `SEM ${summary.sem}`,
                      obs.conditions, obs.source].filter(Boolean).join(' · ');
                    return (
                      <td key={metric} className="tabular-nums whitespace-nowrap" title={details}>
                        <span className="font-semibold">
                          {summary.mean.toLocaleString(undefined, { maximumSignificantDigits: 5 })}
                        </span>{' '}
                        {obs.unit && (
                          <span className="text-[11px] text-[var(--secondary)]">{obs.unit}</span>
                        )}
                        {verdict ? (
                          <span
                            className={`ml-1 text-[10.5px] font-semibold ${
                              isOutlier ? 'text-[var(--diff-mark)]' : 'text-[var(--accent)]'
                            }`}
                            title={`TAP-2 n=${verdict.n}: P${verdict.percentile} (5–95%: ${verdict.q05.toFixed(1)}..${verdict.q95.toFixed(1)})`}
                          >
                            {isOutlier ? '!' : ''}P{verdict.percentile}
                          </span>
                        ) : (
                          <span className={`provenance ${obs.kind}`}>{obs.kind}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
