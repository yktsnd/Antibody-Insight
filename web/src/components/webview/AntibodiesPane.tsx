import React, { useEffect, useMemo, useState } from 'react';
import {
  findComparableTapDistribution,
  getMetricGlossaryEntry,
  summarizeMeasurementRows,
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
  const [sortCol, setSortCol] = useState<'candidate' | string>('candidate');
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    setExpandedIds((prev) =>
      prev[selectedCandidateId] ? prev : { ...prev, [selectedCandidateId]: true }
    );
  }, [selectedCandidateId]);

  const measurementGroups = useMemo(() => {
    const grouped = new Map<string, MeasurementObservation[]>();
    for (const m of project.measurements) {
      const key = `${m.candidateId}::${m.metric}`;
      const list = grouped.get(key) ?? [];
      list.push(m);
      grouped.set(key, list);
    }
    return grouped;
  }, [project.measurements]);

  const summaryByCandidateMetric = useMemo(() => {
    const map = new Map<string, MeasurementObservation | null>();
    for (const [key, list] of measurementGroups.entries()) {
      const summary = summarizeMeasurementRows(list);
      if (summary && list.length === 1) {
        map.set(key, list[0]);
      } else if (summary && summary.sd !== null && summary.sem !== null) {
        map.set(key, {
          ...list[0],
          value: Math.round(summary.mean * 100) / 100,
          statistic: `Mean (n=${summary.n})`,
          n: summary.n,
          sd: summary.sd,
          sem: summary.sem,
        });
      } else {
        map.set(key, null);
      }
    }
    return map;
  }, [measurementGroups]);

  const tapStatsByMetric = useMemo(() => {
    const map = new Map<string, { sorted: number[]; q05: number; q95: number; unit: string; kind: string; conditions: string }>();
    if (!tapReference) return map;
    for (const d of tapReference.distributions) {
      const sorted = d.members.map((m) => m.value).sort((a, b) => a - b);
      if (sorted.length === 0) continue;
      const q05 = sorted[Math.floor((sorted.length - 1) * 0.05)];
      const q95 = sorted[Math.ceil((sorted.length - 1) * 0.95)];
      map.set(d.metric.toLowerCase(), { sorted, q05, q95, unit: d.unit, kind: d.kind, conditions: d.conditions });
    }
    return map;
  }, [tapReference]);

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
      const ma = summaryByCandidateMetric.get(`${a.id}::${sortCol}`)?.value ?? Number.POSITIVE_INFINITY;
      const mb = summaryByCandidateMetric.get(`${b.id}::${sortCol}`)?.value ?? Number.POSITIVE_INFINITY;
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
        <table className="candidate-table">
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
                return (
                  <th key={metric} title={`${metric} — ${glossary.summary}`}>
                    <button
                      type="button"
                      className="candidate-summary-btn"
                      onClick={() => handleSort(metric)}
                    >
                      {shortMetricHeader(metric)} {sortCol === metric ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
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
              const primaryComp = comps.find((c) => c.kind === 'AA') ?? comps[0];

              return (
                <tr
                  key={cand.id}
                  className={`candidate-row ${isCandSelected ? 'is-active' : ''}`}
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
                            if (primaryComp) onSelectComponent(primaryComp.id);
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
                    const obs = summaryByCandidateMetric.get(`${cand.id}::${metric}`);
                    if (obs === undefined) {
                      return (
                        <td key={metric} className="text-[var(--secondary)]">
                          —
                        </td>
                      );
                    }
                    if (obs === null) {
                      const rows = measurementGroups.get(`${cand.id}::${metric}`) ?? [];
                      const details = rows.map((row) => `${row.value} ${row.unit}; ${row.conditions ?? 'conditions unknown'}; ${row.source ?? 'source unknown'}`).join('\n');
                      return (
                        <td key={metric}>
                          <button type="button" className="text-[11px] text-[var(--secondary)]" title={details} onClick={onOpenRecords}>
                            {rows.length} pts
                          </button>
                        </td>
                      );
                    }
                    const tapRows = measurementGroups.get(`${cand.id}::${metric}`) ?? [];
                    const tap = findComparableTapDistribution(tapReference ?? null, metric, tapRows);
                    const tapStats = tapStatsByMetric.get(metric.toLowerCase());
                    let tapPct: number | null = null;
                    let isOutlier = false;
                    if (tap && tapStats && obs.kind === 'CALC' &&
                      obs.unit.trim().toLowerCase() === tap.unit.trim().toLowerCase() &&
                      obs.conditions?.trim() === tap.conditions.trim()) {
                      let le = 0;
                      for (const v of tapStats.sorted) {
                        if (v <= obs.value) le++;
                      }
                      tapPct = Math.max(1, Math.min(99, Math.round((le / tapStats.sorted.length) * 100)));
                      isOutlier = obs.value < tapStats.q05 || obs.value > tapStats.q95;
                    }
                    return (
                      <td key={metric} className="tabular-nums whitespace-nowrap">
                        <span className="font-semibold">
                          {obs.value.toLocaleString()}
                        </span>{' '}
                        {obs.unit && (
                          <span className="text-[11px] text-[var(--secondary)]">{obs.unit}</span>
                        )}
                        {tapPct !== null ? (
                          <span
                            className={`ml-1 text-[10.5px] font-semibold ${
                              isOutlier ? 'text-[var(--diff-mark)]' : 'text-[var(--accent)]'
                            }`}
                            title={`TAP-2 n=${tapStats?.sorted.length}: P${tapPct} (5–95%: ${tapStats?.q05.toFixed(1)}..${tapStats?.q95.toFixed(1)})`}
                          >
                            {isOutlier ? `!P${tapPct}` : `P${tapPct}`}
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
