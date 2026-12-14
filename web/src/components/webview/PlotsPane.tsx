import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import { getCandidatePalette } from './AntibodiesPane';
import {
  findComparableTapDistribution,
  groupMeasurementsByContext,
  summarizeMeasurementRows,
} from '../../domain/webviewData';
import type {
  MeasureViewMode,
  ProjectDataset,
  TapDistributionItem,
  TapReferencePackage,
} from '../../domain/webviewTypes';

type PlotStyle = 'bar' | 'dot' | 'box' | 'violin' | 'dist' | 'profile';

interface PlotsPaneProps {
  project: ProjectDataset;
  selectedCandidateId: string;
  selectedMetric: string;
  theme: 'light' | 'dark';
  tapReference: TapReferencePackage | null;
  isMaximized: boolean;
  onChangeMetric: (metric: string) => void;
  onSelectCandidate: (candidateId: string) => void;
  onOpenRecords: () => void;
  onOpenReference: () => void;
  onToggleMaximize: () => void;
}

function shortMetricLabel(metric: string): string {
  const map: Record<string, string> = {
    'SARS-CoV-2 pseudovirus neutralization IC50': 'IC50 · WT(B)',
    'VH Hydropathy (GRAVY)': 'VH GRAVY',
    'VH Net charge (pH 7.4)': 'VH Charge',
    'VL Net charge (pH 7.4)': 'VL Charge',
    'Total CDR Length': 'CDR Length',
    'SFvCSP': 'SFvCSP',
    'VH pI': 'VH pI',
  };
  return map[metric] ?? metric;
}

function matchingTapForMetric(
  project: ProjectDataset,
  tapReference: TapReferencePackage | null,
  metric: string
) {
  const contexts = groupMeasurementsByContext(
    project.measurements.filter((row) => row.metric === metric)
  );
  if (contexts.length !== 1) return undefined;
  return findComparableTapDistribution(tapReference, metric, contexts[0].rows);
}

function singleContextRows(project: ProjectDataset, metric: string) {
  const contexts = groupMeasurementsByContext(
    project.measurements.filter((row) => row.metric === metric)
  );
  return contexts.length === 1 ? contexts[0].rows : [];
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function percentileRank(sorted: number[], val: number): number {
  if (sorted.length === 0) return 50;
  let le = 0;
  for (const v of sorted) {
    if (v <= val) le++;
  }
  return Math.max(1, Math.min(99, Math.round((le / sorted.length) * 100)));
}

function computeKde(values: number[], steps = 64): Array<{ v: number; d: number }> {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mean = values.reduce((s, x) => s + x, 0) / values.length;
  const sd = Math.sqrt(
    values.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, values.length - 1)
  );
  const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
  const spread = Math.min(sd || 1, iqr > 0 ? iqr / 1.34 : sd || 1);
  const bw = Math.max((max - min) / 30 || 0.2, 0.9 * spread * Math.pow(values.length, -0.2));
  const lo = min - bw * 1.4;
  const hi = max + bw * 1.4;
  const pts: Array<{ v: number; d: number }> = [];
  const invNorm = 1 / (values.length * bw * Math.sqrt(2 * Math.PI));

  for (let i = 0; i <= steps; i++) {
    const v = lo + ((hi - lo) * i) / steps;
    let sum = 0;
    for (let j = 0; j < values.length; j++) {
      const z = (v - values[j]) / bw;
      sum += Math.exp(-0.5 * z * z);
    }
    pts.push({ v, d: sum * invNorm });
  }
  return pts;
}

function computeHistogramBins(values: number[], numBins = 22) {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ center: min, start: min - 0.5, end: max + 0.5, count: values.length }];
  }
  const uniqueInts = new Set(values).size;
  const isIntegerLike = values.every((v) => Number.isInteger(v)) && uniqueInts <= 32;
  if (isIntegerLike) {
    const bins: Array<{ center: number; start: number; end: number; count: number }> = [];
    for (let v = min; v <= max; v++) {
      bins.push({ center: v, start: v - 0.5, end: v + 0.5, count: 0 });
    }
    for (const v of values) {
      const b = bins[v - min];
      if (b) b.count++;
    }
    return bins;
  }

  const step = (max - min) / numBins;
  const bins = Array.from({ length: numBins }, (_, i) => ({
    center: min + (i + 0.5) * step,
    start: min + i * step,
    end: min + (i + 1) * step,
    count: 0,
  }));
  for (const v of values) {
    const idx = Math.min(numBins - 1, Math.max(0, Math.floor((v - min) / step)));
    bins[idx].count++;
  }
  return bins;
}

export const PlotsPane: React.FC<PlotsPaneProps> = ({
  project,
  selectedCandidateId,
  selectedMetric,
  theme,
  tapReference,
  isMaximized,
  onChangeMetric,
  onSelectCandidate,
  onOpenRecords,
  onOpenReference,
  onToggleMaximize,
}) => {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [xAxisMode, setXAxisMode] = useState<'candidate' | string>('candidate');
  const [measureMode, setMeasureMode] = useState<MeasureViewMode>('SD');
  const [plotStyle, setPlotStyle] = useState<PlotStyle>('bar');
  const [logY, setLogY] = useState(false);
  const [logX, setLogX] = useState(false);
  const [showTapOverlay, setShowTapOverlay] = useState(false);
  const [yContextKey, setYContextKey] = useState('');
  const [xContextKey, setXContextKey] = useState('');

  const availableMetrics = useMemo(() => {
    const seen = new Set<string>();
    for (const m of project.measurements) seen.add(m.metric);
    return Array.from(seen);
  }, [project.measurements]);

  const yContextGroups = useMemo(
    () => groupMeasurementsByContext(project.measurements.filter((row) => row.metric === selectedMetric)),
    [project.measurements, selectedMetric]
  );
  const activeYContext = yContextGroups.find((group) => group.key === yContextKey) ?? yContextGroups[0];
  const metricObs = activeYContext?.rows ?? [];

  const xContextGroups = useMemo(
    () => xAxisMode === 'candidate'
      ? []
      : groupMeasurementsByContext(project.measurements.filter((row) => row.metric === xAxisMode)),
    [project.measurements, xAxisMode]
  );
  const activeXContext = xContextGroups.find((group) => group.key === xContextKey) ?? xContextGroups[0];
  const xMetricObs = activeXContext?.rows ?? [];

  const matchingTapDistY = useMemo(
    () => findComparableTapDistribution(tapReference, selectedMetric, metricObs),
    [tapReference, selectedMetric, metricObs]
  );

  const matchingTapDistX = useMemo(
    () => xAxisMode !== 'candidate'
      ? findComparableTapDistribution(tapReference, xAxisMode, xMetricObs)
      : undefined,
    [tapReference, xAxisMode, xMetricObs]
  );

  const hasAnyTapMatch = Boolean(matchingTapDistY || matchingTapDistX);

  const canLogY = useMemo(() => {
    const vals = metricObs.map((m) => m.value);
    if (showTapOverlay && matchingTapDistY) {
      vals.push(...matchingTapDistY.members.map((m) => m.value));
    }
    return vals.length > 0 && vals.every((v) => v > 0);
  }, [metricObs, showTapOverlay, matchingTapDistY]);

  const canLogX = useMemo(() => {
    if (xAxisMode === 'candidate') return false;
    const vals = xMetricObs.map((m) => m.value);
    if (showTapOverlay && matchingTapDistX) {
      vals.push(...matchingTapDistX.members.map((m) => m.value));
    }
    return vals.length > 0 && vals.every((v) => v > 0);
  }, [xAxisMode, xMetricObs, showTapOverlay, matchingTapDistX]);

  // Turn off impossible log axes when switching to negative/zero metrics
  useEffect(() => {
    if (!canLogY && logY) setLogY(false);
  }, [canLogY, logY]);

  useEffect(() => {
    if (!canLogX && logX) setLogX(false);
  }, [canLogX, logX]);

  const unitLabel = metricObs[0]?.unit ?? '';
  const xUnitLabel = xMetricObs[0]?.unit ?? '';

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;

    const isDark = theme === 'dark';
    const palette = getCandidatePalette(theme);
    const textColor = isDark ? '#e6edf4' : '#142230';
    const mutedColor = isDark ? '#9eb0c2' : '#5a6e82';
    const gridColor = isDark ? 'rgba(42, 55, 69, 0.7)' : 'rgba(220, 229, 238, 0.85)';
    const bgColor = isDark ? '#151c24' : '#ffffff';
    const tapFill = isDark ? 'rgba(108, 212, 197, 0.12)' : 'rgba(15, 118, 110, 0.09)';
    const tapLine = isDark ? '#6cd4c5' : '#0f766e';

    const traces: Plotly.Data[] = [];
    const shapes: Array<Partial<Plotly.Shape>> = [];
    const annotations: Array<Partial<Plotly.Annotations>> = [];

    const ySortedTap = getSortedTapValues(matchingTapDistY);
    const xSortedTap = getSortedTapValues(matchingTapDistX);

    // Precompute candidate summary stats for Y metric
    const candSummaries = project.candidates
      .map((cand, idx) => {
        const rows = metricObs.filter((m) => m.candidateId === cand.id);
        if (rows.length === 0) return null;
        const summary = summarizeMeasurementRows(rows);
        if (!summary) return null;
        const mean = summary.mean;
        const sd = summary.sd;
        const sem = summary.sem;
        const shortName = cand.label.split(' · ')[0];
        const pct = ySortedTap.length > 0 ? percentileRank(ySortedTap, mean) : null;
        return {
          cand,
          shortName,
          idx,
          color: palette[idx % palette.length],
          rows,
          mean,
          err: measureMode === 'SEM' ? sem : sd,
          pct,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const rawCandidateGroups = project.candidates
      .map((cand, idx) => ({
        cand,
        shortName: cand.label.split(' · ')[0],
        idx,
        color: palette[idx % palette.length],
        rows: metricObs.filter((row) => row.candidateId === cand.id),
      }))
      .filter((group) => group.rows.length > 0);

    let xTitleText = xAxisMode === 'candidate' ? '' : shortMetricLabel(xAxisMode);
    let yTitleText = unitLabel
      ? `${shortMetricLabel(selectedMetric)} (${unitLabel})`
      : shortMetricLabel(selectedMetric);
    let xaxisType: 'linear' | 'log' | 'category' | undefined =
      xAxisMode === 'candidate' && plotStyle !== 'dist' && plotStyle !== 'profile'
        ? undefined
        : canLogX && logX
        ? 'log'
        : 'linear';
    let yaxisType: 'linear' | 'log' | undefined =
      (plotStyle === 'dist' || plotStyle === 'profile') && xAxisMode === 'candidate'
        ? 'linear'
        : canLogY && logY
        ? 'log'
        : 'linear';

    let profileMetrics: string[] = [];

    if (xAxisMode === 'candidate') {
      if (plotStyle === 'profile') {
        const tapMatched = availableMetrics.filter((m) => Boolean(matchingTapForMetric(project, tapReference, m)));
        const consistentMetrics = availableMetrics.filter((m) => singleContextRows(project, m).length > 0);
        profileMetrics = tapMatched.length > 0 ? tapMatched : consistentMetrics;
        const nM = profileMetrics.length;
        const nC = project.candidates.length;

        if (tapMatched.length > 0) {
          shapes.push(
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: 5,
              x1: 95,
              y0: 0,
              y1: 1,
              fillcolor: tapFill,
              line: { color: tapLine, width: 1, dash: 'dot' },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: 50,
              x1: 50,
              y0: 0,
              y1: 1,
              line: { color: tapLine, width: 1.3, dash: 'dash' },
              layer: 'below',
            }
          );
          annotations.push({
            x: 50,
            y: 1.01,
            xref: 'x',
            yref: 'paper',
            text: 'TAP-2 5–95%',
            showarrow: false,
            font: { size: 10, color: tapLine },
            yanchor: 'bottom',
          });
        }

        project.candidates.forEach((cand, cIdx) => {
          const color = palette[cIdx % palette.length];
          const shortName = cand.label.split(' · ')[0];
          const isSel = cand.id === selectedCandidateId;
          const xs: number[] = [];
          const ys: number[] = [];
          const hovers: string[] = [];

          profileMetrics.forEach((m, mIdx) => {
            const rows = singleContextRows(project, m).filter((obs) => obs.candidateId === cand.id);
            if (rows.length === 0) return;
            const summary = summarizeMeasurementRows(rows);
            if (!summary) return;
            const mean = summary.mean;
            const dist = matchingTapForMetric(project, tapReference, m);
            let score = 50;
            if (dist && dist.members.length > 0) {
              const sorted = getSortedTapValues(dist);
              score = percentileRank(sorted, mean);
            } else {
              const allVals = singleContextRows(project, m)
                .map((obs) => obs.value);
              const lo = Math.min(...allVals);
              const hi = Math.max(...allVals);
              score = hi > lo ? Math.round(((mean - lo) / (hi - lo)) * 90 + 5) : 50;
            }
            const laneOffset = nC > 1 ? (cIdx - (nC - 1) / 2) * 0.22 : 0;
            const yPos = mIdx + laneOffset;
            xs.push(score);
            ys.push(yPos);
            const rawStr = Number.isInteger(mean) ? String(mean) : mean.toFixed(2);
            hovers.push(`${shortName} · ${shortMetricLabel(m)}: ${rawStr} (P${score})`);

            annotations.push({
              x: score,
              y: yPos,
              xref: 'x',
              yref: 'y',
              text: `${rawStr} (P${score})`,
              showarrow: false,
              xanchor: score > 78 ? 'right' : 'left',
              xshift: score > 78 ? -8 : 8,
              font: { size: 10, color: textColor },
              bgcolor: bgColor,
              borderpad: 1,
            });
          });

          traces.push({
            type: 'scatter',
            mode: 'lines+markers',
            name: shortName,
            x: xs,
            y: ys,
            text: hovers,
            customdata: xs.map(() => cand.id),
            line: { color, width: isSel ? 2.4 : 1.5 },
            marker: {
              color,
              size: isSel ? 11 : 8,
              symbol: 'diamond',
              line: { color: textColor, width: isSel ? 1.8 : 1 },
            },
            hovertemplate: '%{text}<extra></extra>',
          });
        });

        xTitleText = tapMatched.length > 0 ? 'TAP-2 Percentile (n=664)' : 'Normalized (%)';
        yTitleText = '';
        if (nM === 0) profileMetrics = [];
      } else if (plotStyle === 'dist') {
        // 1D Distribution Histogram (TAP-2 664-Fv + candidate vertical pins)
        const refVals =
          showTapOverlay && ySortedTap.length > 0
            ? ySortedTap
            : metricObs.map((m) => m.value);
        const bins = computeHistogramBins(refVals, 22);
        const q05 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.05) : 0;
        const q50 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.5) : 0;
        const q95 = ySortedTap.length > 0 ? quantile(ySortedTap, 0.95) : 0;
        const maxCount = Math.max(1, ...bins.map((b) => b.count));

        if (showTapOverlay && ySortedTap.length > 0) {
          shapes.push(
            {
              type: 'rect',
              xref: 'x',
              yref: 'paper',
              x0: q05,
              x1: q95,
              y0: 0,
              y1: 1,
              fillcolor: tapFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'x',
              yref: 'paper',
              x0: q50,
              x1: q50,
              y0: 0,
              y1: 0.96,
              line: { color: tapLine, width: 1.5, dash: 'dot' },
            }
          );
          annotations.push({
            x: 0.99,
            y: 0.99,
            xref: 'paper',
            yref: 'paper',
            text: `TAP-2 Med ${q50.toFixed(1)} · 5–95% (${q05.toFixed(1)}..${q95.toFixed(1)})`,
            showarrow: false,
            bgcolor: bgColor,
            bordercolor: tapLine,
            borderwidth: 1,
            borderpad: 3,
            font: { size: 10, color: tapLine },
            xanchor: 'right',
            yanchor: 'top',
          });
        }

        traces.push({
          type: 'bar',
          name: showTapOverlay && ySortedTap.length > 0 ? `TAP-2 (n=${ySortedTap.length})` : 'Count',
          x: bins.map((b) => b.center),
          y: bins.map((b) => b.count),
          width: bins.map((b) => (b.end - b.start) * 0.88),
          marker: {
            color: bins.map((b) =>
              showTapOverlay && ySortedTap.length > 0
                ? b.center >= q05 && b.center <= q95
                  ? isDark
                    ? 'rgba(108, 212, 197, 0.48)'
                    : 'rgba(15, 118, 110, 0.42)'
                  : isDark
                  ? 'rgba(148, 163, 184, 0.30)'
                  : 'rgba(148, 163, 184, 0.42)'
                : isDark
                ? 'rgba(45, 212, 191, 0.45)'
                : 'rgba(15, 118, 110, 0.45)'
            ),
            line: { color: bgColor, width: 0.5 },
          },
          showlegend: showTapOverlay && ySortedTap.length > 0,
          hovertemplate: `Range %{x:.2f}<br>n = %{y}<extra></extra>`,
        });

        // Sort candidates by value so adjacent pins fan outward cleanly left vs right
        const minRefX = refVals.length > 0 ? Math.min(...refVals) : 0;
        const maxRefX = refVals.length > 0 ? Math.max(...refVals) : 1;
        const spanRefX = Math.max(1e-6, maxRefX - minRefX);
        const orderedCands = [...candSummaries].sort((a, b) => a.mean - b.mean);

        orderedCands.forEach((cs, rank) => {
          const isSel = cs.cand.id === selectedCandidateId;
          const pinPaperY = 0.78 - (rank % 3) * 0.14;
          const relX = (cs.mean - minRefX) / spanRefX;
          let ax = rank % 2 === 0 ? -56 : 56;
          if (relX < 0.18) ax = 56;
          if (relX > 0.82) ax = -56;
          const ay = rank % 2 === 0 ? -18 : -28;

          shapes.push({
            type: 'line',
            xref: 'x',
            yref: 'paper',
            x0: cs.mean,
            x1: cs.mean,
            y0: 0,
            y1: pinPaperY,
            line: {
              color: cs.color,
              width: isSel ? 3 : 2,
            },
          });
          traces.push({
            type: 'scatter',
            mode: 'markers',
            name: `${cs.shortName} (${cs.mean}${cs.pct ? ` · P${cs.pct}` : ''})`,
            x: [cs.mean],
            y: [maxCount * pinPaperY],
            customdata: [cs.cand.id],
            marker: {
              color: cs.color,
              size: isSel ? 12 : 9,
              symbol: 'diamond',
              line: { color: textColor, width: isSel ? 2 : 1 },
            },
            hovertemplate: `${cs.cand.label}<br>${cs.mean} ${unitLabel}${
              cs.pct ? ` · P${cs.pct}` : ''
            }<extra></extra>`,
          });
          annotations.push({
            x: cs.mean,
            y: pinPaperY,
            xref: 'x',
            yref: 'paper',
            ax,
            ay,
            text: `${cs.shortName}: ${cs.mean}${cs.pct ? ` (P${cs.pct})` : ''}`,
            showarrow: true,
            arrowhead: 0,
            arrowwidth: 1.3,
            arrowcolor: cs.color,
            bgcolor: bgColor,
            bordercolor: cs.color,
            borderwidth: isSel ? 1.5 : 1,
            borderpad: 3,
            font: { size: 10.5, color: textColor },
          });
        });

        xTitleText = unitLabel
          ? `${shortMetricLabel(selectedMetric)} (${unitLabel})`
          : shortMetricLabel(selectedMetric);
        yTitleText = 'mAbs';
        xaxisType = canLogY && logY ? 'log' : 'linear';
      } else if (plotStyle === 'box' || plotStyle === 'violin') {
        // Horizontal TAP-2 5th-95th clinical corridor behind everything
        if (showTapOverlay && ySortedTap.length > 0) {
          const q05 = quantile(ySortedTap, 0.05);
          const q25 = quantile(ySortedTap, 0.25);
          const q50 = quantile(ySortedTap, 0.5);
          const q75 = quantile(ySortedTap, 0.75);
          const q95 = quantile(ySortedTap, 0.95);

          shapes.push(
            {
              type: 'rect',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q05,
              y1: q95,
              fillcolor: tapFill,
              line: { width: 0 },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q50,
              y1: q50,
              line: { color: tapLine, width: 1.2, dash: 'dot' },
              layer: 'below',
            }
          );

          const tapLabel = `TAP-2 (n=${ySortedTap.length})`;
          if (plotStyle === 'violin') {
            const kde = computeKde(ySortedTap, 56);
            const maxD = Math.max(1e-6, ...kde.map((p) => p.d));
            const halfW = 0.34;
            const polyY = [
              ...kde.map((p) => p.v),
              ...[...kde].reverse().map((p) => p.v),
            ];
            const polyX = [
              ...kde.map((p) => 0 - (p.d / maxD) * halfW),
              ...[...kde].reverse().map((p) => 0 + (p.d / maxD) * halfW),
            ];
            traces.push({
              type: 'scatter',
              mode: 'lines',
              fill: 'toself',
              name: tapLabel,
              x: polyX,
              y: polyY,
              fillcolor: isDark ? 'rgba(108, 212, 197, 0.25)' : 'rgba(15, 118, 110, 0.22)',
              line: { color: tapLine, width: 1.5 },
              hovertemplate: `TAP-2 (n=${ySortedTap.length})<br>5–95%: ${q05.toFixed(2)}..${q95.toFixed(2)}<br>Median: ${q50.toFixed(2)}<extra></extra>`,
            });
            // IQR thick vertical bar + median tick
            traces.push({
              type: 'scatter',
              mode: 'lines+markers',
              showlegend: false,
              x: [0, 0, null, -0.14, 0.14],
              y: [q25, q75, null, q50, q50],
              line: { color: textColor, width: 3 },
              marker: { size: 0.1, color: textColor },
              hoverinfo: 'skip',
            });
          } else {
            // Custom crisp boxplot from scatter traces
            traces.push({
              type: 'scatter',
              mode: 'lines',
              name: tapLabel,
              x: [0, 0, null, -0.22, 0.22, 0.22, -0.22, -0.22, null, -0.22, 0.22],
              y: [q05, q95, null, q25, q25, q75, q75, q25, null, q50, q50],
              fill: 'toself',
              fillcolor: isDark ? 'rgba(108, 212, 197, 0.24)' : 'rgba(15, 118, 110, 0.2)',
              line: { color: tapLine, width: 1.8 },
              hovertemplate: `TAP-2 (n=${ySortedTap.length})<br>5th: ${q05.toFixed(2)} · Q1: ${q25.toFixed(2)}<br>Med: ${q50.toFixed(2)} · Q3: ${q75.toFixed(2)} · 95th: ${q95.toFixed(2)}<extra></extra>`,
            });
          }

          // Plot candidate markers cleanly at x = 1, 2... + dashed projection to x = 0
          candSummaries.forEach((cs, idx) => {
            const groupIndex = rawCandidateGroups.findIndex((group) => group.cand.id === cs.cand.id);
            if (groupIndex < 0) return;
            const xPos = groupIndex + 1;
            const isSel = cs.cand.id === selectedCandidateId;
            shapes.push({
              type: 'line',
              xref: 'x',
              yref: 'y',
              x0: 0,
              x1: xPos,
              y0: cs.mean,
              y1: cs.mean,
              line: { color: cs.color, width: 1.2, dash: 'dash' },
            });
            traces.push({
              type: 'scatter',
              mode: 'text+markers',
              name: `${cs.shortName}${cs.pct ? ` · P${cs.pct}` : ''}`,
              x: [xPos],
              y: [cs.mean],
              text: [`${cs.mean}${cs.pct ? ` (P${cs.pct})` : ''}`],
              textposition: 'top center',
              customdata: [cs.cand.id],
              marker: {
                color: cs.color,
                size: isSel ? 14 : 11,
                symbol: 'diamond',
                line: { color: textColor, width: isSel ? 2 : 1 },
              },
              hovertemplate: `${cs.cand.label}<br>%{y} ${unitLabel}${
                cs.pct ? ` · P${cs.pct}` : ''
              }<extra></extra>`,
            });
          });
        } else {
          // Box / Violin of each candidate's measurements
          rawCandidateGroups.forEach((cs, idx) => {
            const vals = cs.rows.map((r) => r.value).sort((a, b) => a - b);
            const xCenter = idx;
            if (vals.length >= 2 && plotStyle === 'violin') {
              const kde = computeKde(vals, 36);
              const maxD = Math.max(1e-6, ...kde.map((p) => p.d));
              const halfW = 0.32;
              traces.push({
                type: 'scatter',
                mode: 'lines',
                fill: 'toself',
                name: cs.shortName,
                x: [
                  ...kde.map((p) => xCenter - (p.d / maxD) * halfW),
                  ...[...kde].reverse().map((p) => xCenter + (p.d / maxD) * halfW),
                ],
                y: [...kde.map((p) => p.v), ...[...kde].reverse().map((p) => p.v)],
                fillcolor: cs.color + '44',
                line: { color: cs.color, width: 1.5 },
              });
            } else if (vals.length >= 2) {
              const q25 = quantile(vals, 0.25);
              const q50 = quantile(vals, 0.5);
              const q75 = quantile(vals, 0.75);
              traces.push({
                type: 'scatter',
                mode: 'lines',
                fill: 'toself',
                name: cs.shortName,
                x: [xCenter, xCenter, null, xCenter - 0.2, xCenter + 0.2, xCenter + 0.2, xCenter - 0.2, xCenter - 0.2, null, xCenter - 0.2, xCenter + 0.2],
                y: [vals[0], vals[vals.length - 1], null, q25, q25, q75, q75, q25, null, q50, q50],
                fillcolor: cs.color + '33',
                line: { color: cs.color, width: 1.8 },
              });
            }
            traces.push({
              type: 'scatter',
              mode: 'text+markers',
              name: cs.shortName,
              x: vals.map(() => xCenter),
              y: vals,
              text: vals.map((v, i) => (i === 0 ? `${v}` : '')),
              textposition: 'top center',
              customdata: vals.map(() => cs.cand.id),
              marker: {
                color: cs.color,
                size: cs.cand.id === selectedCandidateId ? 12 : 9,
                line: { color: textColor, width: 1.5 },
              },
            });
          });
        }
      } else {
        // Bar or Dot mode + optional horizontal TAP-2 clinical band
        if (showTapOverlay && ySortedTap.length > 0) {
          const q05 = quantile(ySortedTap, 0.05);
          const q50 = quantile(ySortedTap, 0.5);
          const q95 = quantile(ySortedTap, 0.95);
          shapes.push(
            {
              type: 'rect',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q05,
              y1: q95,
              fillcolor: tapFill,
              line: { color: tapLine, width: 1, dash: 'dot' },
              layer: 'below',
            },
            {
              type: 'line',
              xref: 'paper',
              yref: 'y',
              x0: 0,
              x1: 1,
              y0: q50,
              y1: q50,
              line: { color: tapLine, width: 1.4, dash: 'dash' },
              layer: 'below',
            }
          );
          annotations.push({
            x: 0.99,
            y: q95,
            xref: 'paper',
            yref: 'y',
            text: `TAP-2 5–95% (${q05.toFixed(1)}..${q95.toFixed(1)}) · Med ${q50.toFixed(1)}`,
            showarrow: false,
            xanchor: 'right',
            yanchor: 'bottom',
            bgcolor: bgColor,
            borderpad: 2,
            font: { size: 10, color: tapLine },
          });
        }

        if (measureMode === 'individual') {
          rawCandidateGroups.forEach((cs) => {
            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: cs.shortName,
              x: cs.rows.map(() => cs.cand.label),
              y: cs.rows.map((r) => r.value),
              customdata: cs.rows.map(() => cs.cand.id),
              marker: {
                color: cs.color,
                size: cs.cand.id === selectedCandidateId ? 13 : 9,
                line: {
                  color: cs.cand.id === selectedCandidateId ? textColor : '#ffffff',
                  width: cs.cand.id === selectedCandidateId ? 2 : 1,
                },
              },
              hovertemplate: `${cs.cand.label}<br>%{y} ${unitLabel}<extra></extra>`,
            });
          });
        } else {
          const xVals = candSummaries.map((c) => c.cand.label);
          const yVals = candSummaries.map((c) => c.mean);
          const errArray = candSummaries.map((c) => c.err ?? 0);
          const hasReportedError = candSummaries.some((c) => c.err !== null && c.err > 0);
          const colors = candSummaries.map((c) => c.color);
          const candIds = candSummaries.map((c) => c.cand.id);
          const lineWidths = candSummaries.map((c) =>
            c.cand.id === selectedCandidateId ? 1.5 : 0.6
          );
          const labels = candSummaries.map((c) =>
            c.pct && showTapOverlay ? `${c.mean} (P${c.pct})` : `${c.mean}`
          );

          traces.push(
            plotStyle === 'bar'
              ? {
                  type: 'bar',
                  x: xVals,
                  y: yVals,
                  text: labels,
                  textposition: 'outside',
                  customdata: candIds,
                  name: shortMetricLabel(selectedMetric),
                  error_y: {
                    type: 'data',
                    array: errArray,
                    visible: hasReportedError,
                    color: textColor,
                  },
                  marker: {
                    color: colors,
                    line: { color: textColor, width: lineWidths },
                  },
                  hovertemplate: `%{x}<br>%{y:,.2f} ${unitLabel}<extra></extra>`,
                }
              : {
                  type: 'scatter',
                  mode: 'text+markers',
                  x: xVals,
                  y: yVals,
                  text: labels,
                  textposition: 'top center',
                  customdata: candIds,
                  name: shortMetricLabel(selectedMetric),
                  error_y: {
                    type: 'data',
                    array: errArray,
                    visible: hasReportedError,
                    color: textColor,
                  },
                  marker: {
                    color: colors,
                    size: candSummaries.map((c) =>
                      c.cand.id === selectedCandidateId ? 14 : 10
                    ),
                    line: { color: textColor, width: lineWidths },
                  },
                  hovertemplate: `%{x}<br>%{y:,.2f} ${unitLabel}<extra></extra>`,
                }
          );
        }
      }
    } else {
      // 2D Metric × Metric Scatter (with optional 664-Fv TAP-2 2D cloud + 5–95% box)
      if (showTapOverlay) {
        if (matchingTapDistX && matchingTapDistY) {
          const xMap = new Map(matchingTapDistX.members.map((m) => [m.id, m.value]));
          const jointX: number[] = [];
          const jointY: number[] = [];
          const jointNames: string[] = [];
          for (const ym of matchingTapDistY.members) {
            const xv = xMap.get(ym.id);
            if (xv !== undefined) {
              jointX.push(xv);
              jointY.push(ym.value);
              jointNames.push(ym.id);
            }
          }
          if (jointX.length > 0) {
            const x05 = quantile(xSortedTap, 0.05);
            const x95 = quantile(xSortedTap, 0.95);
            const y05 = quantile(ySortedTap, 0.05);
            const y95 = quantile(ySortedTap, 0.95);
            shapes.push({
              type: 'rect',
              xref: 'x',
              yref: 'y',
              x0: x05,
              x1: x95,
              y0: y05,
              y1: y95,
              fillcolor: tapFill,
              line: { color: tapLine, width: 1.2, dash: 'dot' },
              layer: 'below',
            });
            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: `TAP-2 (n=${jointX.length})`,
              x: jointX,
              y: jointY,
              text: jointNames,
              marker: {
                color: tapLine,
                size: 5,
                opacity: 0.32,
              },
              hovertemplate: `%{text}<br>${shortMetricLabel(xAxisMode)}: %{x:.2f}<br>${shortMetricLabel(selectedMetric)}: %{y:.2f}<extra></extra>`,
            });
          }
        } else if (matchingTapDistX && xSortedTap.length > 0) {
          shapes.push({
            type: 'rect',
            xref: 'x',
            yref: 'paper',
            x0: quantile(xSortedTap, 0.05),
            x1: quantile(xSortedTap, 0.95),
            y0: 0,
            y1: 1,
            fillcolor: tapFill,
            line: { color: tapLine, width: 1, dash: 'dot' },
            layer: 'below',
          });
        } else if (matchingTapDistY && ySortedTap.length > 0) {
          shapes.push({
            type: 'rect',
            xref: 'paper',
            yref: 'y',
            x0: 0,
            x1: 1,
            y0: quantile(ySortedTap, 0.05),
            y1: quantile(ySortedTap, 0.95),
            fillcolor: tapFill,
            line: { color: tapLine, width: 1, dash: 'dot' },
            layer: 'below',
          });
        }
      }

      interface ScatterPoint {
        x: number;
        y: number;
        label: string;
        candId: string;
        color: string;
      }
      const scatterPts: ScatterPoint[] = [];

      project.candidates.forEach((cand, idx) => {
        const xr = xMetricObs.filter((m) => m.candidateId === cand.id);
        const yr = metricObs.filter((m) => m.candidateId === cand.id);
        if (xr.length === 0 || yr.length === 0) return;
        const xSummary = summarizeMeasurementRows(xr);
        const ySummary = summarizeMeasurementRows(yr);
        if (!xSummary || !ySummary) return;
        const xMean = xSummary.mean;
        const yMean = ySummary.mean;
        const px =
          showTapOverlay && xSortedTap.length > 0
            ? `P${percentileRank(xSortedTap, xMean)}`
            : '';
        const py =
          showTapOverlay && ySortedTap.length > 0
            ? `P${percentileRank(ySortedTap, yMean)}`
            : '';
        const pctTag = px || py ? ` (${[px, py].filter(Boolean).join(', ')})` : '';
        scatterPts.push({
          x: xMean,
          y: yMean,
          label: `${cand.label.split(' · ')[0]}${pctTag}`,
          candId: cand.id,
          color: palette[idx % palette.length],
        });
      });

      traces.push({
        type: 'scatter',
        mode: 'markers',
        name: 'Candidates',
        x: scatterPts.map((p) => p.x),
        y: scatterPts.map((p) => p.y),
        text: scatterPts.map((p) => p.label),
        customdata: scatterPts.map((p) => p.candId),
        marker: {
          color: scatterPts.map((p) => p.color),
          symbol: 'diamond',
          size: scatterPts.map((p) => (p.candId === selectedCandidateId ? 15 : 12)),
          line: {
            color: textColor,
            width: scatterPts.map((p) => (p.candId === selectedCandidateId ? 2.2 : 1.2)),
          },
        },
        hovertemplate: `%{text}<br>${shortMetricLabel(xAxisMode)}: %{x:.2f}<br>${shortMetricLabel(selectedMetric)}: %{y:.2f}<extra></extra>`,
      });

      // Staggered callout annotations so adjacent points never overlap
      const allXBounds = [
        ...scatterPts.map((p) => p.x),
        ...(showTapOverlay ? xSortedTap : []),
      ];
      const allYBounds = [
        ...scatterPts.map((p) => p.y),
        ...(showTapOverlay ? ySortedTap : []),
      ];
      const minX2D = allXBounds.length > 0 ? Math.min(...allXBounds) : 0;
      const maxX2D = allXBounds.length > 0 ? Math.max(...allXBounds) : 1;
      const minY2D = allYBounds.length > 0 ? Math.min(...allYBounds) : 0;
      const maxY2D = allYBounds.length > 0 ? Math.max(...allYBounds) : 1;
      const spanX2D = Math.max(1e-6, maxX2D - minX2D);
      const spanY2D = Math.max(1e-6, maxY2D - minY2D);

      const orderedPts = [...scatterPts].sort((a, b) => a.x - b.x || a.y - b.y);
      orderedPts.forEach((pt, rank) => {
        const isSel = pt.candId === selectedCandidateId;
        const relX = (pt.x - minX2D) / spanX2D;
        const relY = (pt.y - minY2D) / spanY2D;
        let ax = rank % 2 === 0 ? -62 : 62;
        let ay = rank % 2 === 0 ? -28 : 28;
        if (relX < 0.18) ax = 62;
        if (relX > 0.82) ax = -62;
        if (relY > 0.84) ay = 28;
        if (relY < 0.16) ay = -28;

        annotations.push({
          x: pt.x,
          y: pt.y,
          xref: 'x',
          yref: 'y',
          ax,
          ay,
          text: pt.label,
          showarrow: true,
          arrowhead: 0,
          arrowwidth: 1.4,
          arrowcolor: pt.color,
          bgcolor: bgColor,
          bordercolor: pt.color,
          borderwidth: isSel ? 1.6 : 1,
          borderpad: 3,
          font: { size: 10.5, color: textColor },
        });
      });

      xTitleText = xUnitLabel
        ? `${shortMetricLabel(xAxisMode)} (${xUnitLabel})`
        : shortMetricLabel(xAxisMode);
    }

    const customXAxis: Partial<Plotly.LayoutAxis> = {
      title: xTitleText ? { text: xTitleText } : undefined,
      gridcolor: gridColor,
      automargin: true,
      zeroline: false,
      type: xaxisType,
    };

    // Custom tick labels for Box/Violin with TAP-2 or Profile
    if (xAxisMode === 'candidate' && plotStyle === 'profile') {
      customXAxis.range = [0, 100];
      customXAxis.tickvals = [5, 25, 50, 75, 95];
      customXAxis.ticktext = ['P5', 'P25', 'P50', 'P75', 'P95'];
    } else if (
      xAxisMode === 'candidate' &&
      (plotStyle === 'box' || plotStyle === 'violin')
    ) {
      const categoryGroups = rawCandidateGroups;
      if (showTapOverlay && ySortedTap.length > 0) {
        customXAxis.tickvals = [0, ...categoryGroups.map((_, i) => i + 1)];
        customXAxis.ticktext = [
          `TAP-2 (n=${ySortedTap.length})`,
          ...categoryGroups.map((c) => c.shortName),
        ];
      } else {
        customXAxis.tickvals = categoryGroups.map((_, i) => i);
        customXAxis.ticktext = categoryGroups.map((c) => c.shortName);
      }
    }

    const customYAxis: Partial<Plotly.LayoutAxis> = {
      title: yTitleText ? { text: yTitleText } : undefined,
      gridcolor: gridColor,
      zeroline: false,
      automargin: true,
      type: yaxisType,
    };
    if (xAxisMode === 'candidate' && plotStyle === 'profile' && profileMetrics.length > 0) {
      customYAxis.tickvals = profileMetrics.map((_, i) => i);
      customYAxis.ticktext = profileMetrics.map(shortMetricLabel);
      customYAxis.autorange = 'reversed';
    }

    const showLegend =
      (xAxisMode === 'candidate' &&
        (measureMode === 'individual' || plotStyle === 'dist' || plotStyle === 'profile')) ||
      (xAxisMode !== 'candidate' && showTapOverlay);

    const isProfile = xAxisMode === 'candidate' && plotStyle === 'profile';

    const layout: Partial<Plotly.Layout> = {
      margin: { t: isProfile ? 52 : showLegend ? 36 : 22, r: 16, b: 42, l: 58 },
      paper_bgcolor: bgColor,
      plot_bgcolor: bgColor,
      font: {
        family: '"IBM Plex Sans", system-ui, sans-serif',
        size: 11,
        color: textColor,
      },
      showlegend: showLegend,
      legend: {
        orientation: 'h',
        y: isProfile ? 1.22 : 1.15,
        x: 0,
        font: { size: 10.5, color: mutedColor },
      },
      xaxis: customXAxis,
      yaxis: customYAxis,
      shapes,
      annotations,
    };

    const config: Partial<Plotly.Config> = {
      responsive: true,
      displayModeBar: false,
    };

    void Plotly.react(el, traces, layout, config);

    const handleClick = (data: { points?: Array<{ customdata?: unknown }> }) => {
      const cid = data?.points?.[0]?.customdata;
      if (typeof cid === 'string') onSelectCandidate(cid);
    };

    const plotlyEl = el as unknown as {
      on?: (ev: string, cb: (d: { points?: Array<{ customdata?: unknown }> }) => void) => void;
      removeAllListeners?: (ev: string) => void;
    };
    plotlyEl.removeAllListeners?.('plotly_click');
    plotlyEl.on?.('plotly_click', handleClick);

    return () => {
      plotlyEl.removeAllListeners?.('plotly_click');
    };
  }, [
    project,
    selectedCandidateId,
    selectedMetric,
    theme,
    xAxisMode,
    measureMode,
    plotStyle,
    logY,
    logX,
    canLogY,
    canLogX,
    showTapOverlay,
    matchingTapDistY,
    matchingTapDistX,
    metricObs,
    xMetricObs,
    unitLabel,
    xUnitLabel,
    availableMetrics,
    tapReference,
    onSelectCandidate,
  ]);

  const handleSavePng = async () => {
    if (!plotRef.current) return;
    try {
      const uri = await Plotly.toImage(plotRef.current, {
        format: 'png',
        width: 960,
        height: 540,
      });
      const a = document.createElement('a');
      a.href = uri;
      a.download = `${selectedMetric.replace(/\W+/g, '-').toLowerCase()}.png`;
      a.click();
    } catch {
      // Ignore export error
    }
  };

  const handleSwapAxes = () => {
    if (xAxisMode === 'candidate') return;
    const prevY = selectedMetric;
    onChangeMetric(xAxisMode);
    setXAxisMode(prevY);
    setYContextKey(xContextKey);
    setXContextKey(yContextKey);
  };

  return (
    <section id="plots" className="pane-section" aria-labelledby="plotsTitle">
      <div className="pane-heading">
        <h1 id="plotsTitle">
          Plots <small title={activeYContext?.label}>{metricObs.length} pts</small>
        </h1>
        <button
          type="button"
          className="btn-ghost"
          onClick={onOpenRecords}
          title="Records"
        >
          Records
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={onOpenReference}
          title="TAP-2"
        >
          TAP-2
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={handleSavePng}
          title="Save PNG"
        >
          PNG
        </button>
        <button
          type="button"
          className="pane-focus btn-ghost"
          aria-pressed={isMaximized}
          title={isMaximized ? 'Restore' : 'Maximize'}
          onClick={onToggleMaximize}
        >
          {isMaximized ? '↙' : '⛶'}
        </button>
      </div>

      <div className="strip !mb-1">
        <select
          id="metric"
          aria-label="Y-axis metric"
          value={selectedMetric}
          onChange={(e) => {
            const next = e.target.value;
            onChangeMetric(next);
            if (xAxisMode === next) setXAxisMode('candidate');
          }}
          className="min-w-[105px] max-w-[155px]"
          title={selectedMetric}
        >
          {availableMetrics.map((m) => (
            <option key={m} value={m}>
              {shortMetricLabel(m)}
            </option>
          ))}
        </select>

        {yContextGroups.length > 1 && (
          <select
            aria-label="Y-axis measurement context"
            value={activeYContext?.key ?? ''}
            onChange={(e) => setYContextKey(e.target.value)}
            className="max-w-[170px]"
            title={activeYContext?.label}
          >
            {yContextGroups.map((group) => (
              <option key={group.key} value={group.key}>{group.label}</option>
            ))}
          </select>
        )}

        {xAxisMode !== 'candidate' && (
          <button
            type="button"
            className="btn-ghost !px-1.5"
            onClick={handleSwapAxes}
            aria-label="Swap X and Y axes"
            title="Swap X and Y axes"
          >
            ⇄
          </button>
        )}

        <select
          id="xMetric"
          aria-label="X-axis dimension"
          value={xAxisMode}
          onChange={(e) => setXAxisMode(e.target.value)}
          className="max-w-[125px]"
        >
          <option value="candidate">by Candidate</option>
          {availableMetrics
            .filter((m) => m !== selectedMetric)
            .map((m) => (
              <option key={m} value={m}>
                vs {shortMetricLabel(m)}
              </option>
            ))}
        </select>

        {xAxisMode !== 'candidate' && xContextGroups.length > 1 && (
          <select
            aria-label="X-axis measurement context"
            value={activeXContext?.key ?? ''}
            onChange={(e) => setXContextKey(e.target.value)}
            className="max-w-[170px]"
            title={activeXContext?.label}
          >
            {xContextGroups.map((group) => (
              <option key={group.key} value={group.key}>{group.label}</option>
            ))}
          </select>
        )}

        {xAxisMode === 'candidate' && (
          <>
            <div className="seg-group" role="group" aria-label="Plot type">
              {(['bar', 'dot', 'box', 'violin', 'dist', 'profile'] as PlotStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  aria-pressed={plotStyle === style}
                  onClick={() => {
                    setPlotStyle(style);
                    if (
                      (style === 'dist' || style === 'profile') &&
                      matchingTapDistY &&
                      !showTapOverlay
                    ) {
                      setShowTapOverlay(true);
                    }
                  }}
                >
                  {style === 'bar'
                    ? 'Bar'
                    : style === 'dot'
                    ? 'Dot'
                    : style === 'box'
                    ? 'Box'
                    : style === 'violin'
                    ? 'Violin'
                    : style === 'dist'
                    ? 'Dist'
                    : 'Profile'}
                </button>
              ))}
            </div>

            {(plotStyle === 'bar' || plotStyle === 'dot') && (
              <select
                aria-label="Replicate statistic"
                value={measureMode}
                onChange={(e) => setMeasureMode(e.target.value as MeasureViewMode)}
              >
                <option value="SD">SD</option>
                <option value="SEM">SEM</option>
                <option value="individual">Pts</option>
              </select>
            )}
          </>
        )}

        {canLogY && plotStyle !== 'dist' && plotStyle !== 'profile' && (
          <button
            type="button"
            aria-pressed={logY}
            onClick={() => setLogY((p) => !p)}
            title="Log Y scale"
          >
            Log Y
          </button>
        )}

        {xAxisMode !== 'candidate' && canLogX && (
          <button
            type="button"
            aria-pressed={logX}
            onClick={() => setLogX((p) => !p)}
            title="Log X scale"
          >
            Log X
          </button>
        )}

        {hasAnyTapMatch && (
          <button
            type="button"
            aria-pressed={showTapOverlay}
            onClick={() => setShowTapOverlay((p) => !p)}
            title="Overlay TAP-2 664 clinical-stage Fv reference"
          >
            TAP-2
          </button>
        )}
      </div>

      <div id="plotContainer" ref={plotRef} />
    </section>
  );
};

function getSortedTapValues(dist?: TapDistributionItem): number[] {
  if (!dist) return [];
  return dist.members.map((m) => m.value).sort((a, b) => a - b);
}
