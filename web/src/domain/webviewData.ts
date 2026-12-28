import {
  backTranslateToDna,
  calculateProteinProperties,
  type FastaParsedEntry,
  getCompleteVariableDomainSequence,
  numberAntibodySequence,
} from './sequenceTools';
import type {
  CandidateRecord,
  LibraryPart,
  MeasurementObservation,
  ProjectDataset,
  SequenceComponent,
  SequenceKind,
  StructureBinding,
  TapDistributionItem,
  TapReferencePackage,
} from './webviewTypes';

/** Older local imports were automatically marked experimental without a declaration. */
export function populatedProject(p:ProjectDataset):ProjectDataset{
  const blank=p.components.find(c=>c.id==='cand-1-sequence'&&c.candidateId==='cand-1'&&c.label==='Sequence'&&!c.sequence);
  const first=p.components.find(c=>c.sequence);
  if(!blank||!first||p.structures.some(s=>s.componentId===blank.id)||
    p.components.some(c=>c.linkedCodingComponentId===blank.id||c.linkedProteinComponentId===blank.id))return p;
  const components=p.components.filter(c=>c!==blank);
  const reset=p.defaultComponentId===blank.id;
  return {...p,components,candidates:p.candidates.filter(c=>c.id!==blank.candidateId||c.label!=='Candidate 1'||
    Object.keys(c).some(k=>!['id','label'].includes(k))||components.some(v=>v.candidateId===c.id)||p.measurements.some(m=>m.candidateId===c.id)),
    defaultComponentId:reset?first.id:p.defaultComponentId,defaultPosition:reset?1:p.defaultPosition,
    defaultCompareComponentId:reset||p.defaultCompareComponentId===blank.id?undefined:p.defaultCompareComponentId};
}

export function normalizeStructureOrigins(project: ProjectDataset): ProjectDataset {
  let changed = false;
  const structures = project.structures.map((binding) => {
    const legacyImport = /^str-(?:imp|drop)-/.test(binding.id) ||
      /^mem:\/\/(?:imported|drop)-/.test(binding.pdbUrl);
    if (legacyImport && binding.origin === 'Experimental' && !binding.originDeclared) {
      changed = true;
      return { ...binding, origin: 'Unknown' as const };
    }
    return binding;
  });
  return changed ? { ...project, structures } : project;
}

export function structureOriginLabel(binding: Pick<StructureBinding, 'origin' | 'originDeclared'>): string {
  return binding.originDeclared && binding.origin !== 'Unknown'
    ? `${binding.origin} (user reported)` : binding.origin;
}

export function measurementContextKey(observation: MeasurementObservation): string {
  return JSON.stringify([
    observation.metric,
    observation.unit.trim(),
    observation.kind,
    observation.conditions?.trim() ?? '',
    observation.source?.trim() ?? '',
    ...(observation.axisName ? [observation.axisName,observation.axisUnit,observation.axisValue] : []),
  ]);
}

// A single numeric sort across a metric is only meaningful within one context.
export function measurementSortBlocks(rows: MeasurementObservation[]) {
  const first = new Map<string, MeasurementObservation>();
  const reasons = new Map<string, 'Mixed units' | 'Mixed contexts'>();
  for (const row of rows) {
    const other = first.get(row.metric);
    if (!other) first.set(row.metric, row);
    else if (row.unit.trim() !== other.unit.trim()) reasons.set(row.metric, 'Mixed units');
    else if (!reasons.has(row.metric) && measurementContextKey(row) !== measurementContextKey(other)) {
      reasons.set(row.metric, 'Mixed contexts');
    }
  }
  return reasons;
}

export function groupMeasurementsByContext(
  rows: MeasurementObservation[]
): Array<{ key: string; label: string; rows: MeasurementObservation[] }> {
  const groups = new Map<string, MeasurementObservation[]>();
  for (const row of rows) {
    const key = measurementContextKey(row);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, contextRows]) => {
    const first = contextRows[0];
    const label = [
      first.unit || 'unit unknown',
      first.kind,
      first.conditions?.trim() && 'Conditions: ' + first.conditions.trim(),
      first.source?.trim() && 'Source: ' + first.source.trim(),
    ].filter(Boolean).join(' · ');
    return { key, label, rows: contextRows };
  });
}

export interface MeasurementSummary {
  mean: number;
  sd: number | null;
  sem: number | null;
  n: number | null;
  basis: 'Individual' | 'Calculated mean' | 'Reported mean' | 'Reported value';
}

// Older projects omit "Individual". An error or count is summary metadata,
// never evidence that the reported value is itself an individual reading.
export function isIndividualMeasurement(row: MeasurementObservation): boolean {
  const statistic = row.statistic?.trim().toLowerCase();
  return (!statistic || statistic === 'individual') &&
    row.n === undefined && row.sd === undefined && row.sem === undefined;
}

export function summarizeMeasurementRows(rows: MeasurementObservation[]): MeasurementSummary | null {
  const first = rows[0];
  if (!first || rows.some((row) => !Number.isFinite(row.value))) return null;
  if (rows.length === 1) {
    const individual = isIndividualMeasurement(first);
    const statistic = first.statistic?.trim().toLowerCase();
    if (!individual && statistic && statistic !== 'mean' && statistic !== 'reported') return null;
    const grouped = individual && Boolean(first.replicateSet?.trim());
    const n = grouped ? 1 : first.n ?? null;
    const sd = first.sd ?? (first.sem !== undefined && n !== null
      ? first.sem * Math.sqrt(n)
      : null);
    const sem = first.sem ?? (first.sd !== undefined && n !== null
      ? first.sd / Math.sqrt(n)
      : null);
    const basis = individual ? (grouped ? 'Calculated mean' : 'Individual')
      : statistic === 'mean' ? 'Reported mean' : 'Reported value';
    return { mean: first.value, sd, sem, n, basis };
  }
  const replicateSet = first.replicateSet?.trim();
  if (
    !replicateSet ||
    new Set(rows.map(measurementContextKey)).size !== 1 ||
    !rows.every((row) => row.candidateId === first.candidateId &&
      row.replicateSet?.trim() === replicateSet && isIndividualMeasurement(row))
  ) return null;
  const mean = rows.reduce((sum, row) => sum + row.value, 0) / rows.length;
  const sd = Math.sqrt(rows.reduce((sum, row) => sum + (row.value - mean) ** 2, 0) / (rows.length - 1));
  return { mean, sd, sem: sd / Math.sqrt(rows.length), n: rows.length, basis: 'Calculated mean' };
}

// The low-level summary helper can convert errors for a simple sample mean.
// A published result need not use that estimator: display supplied errors only.
export function displayedMeasurement(rows: MeasurementObservation[]): MeasurementSummary | null {
  const value = summarizeMeasurementRows(rows);
  if (!value || rows.length !== 1) return value;
  return { ...value, sd: rows[0].sd ?? null, sem: rows[0].sem ?? null };
}

// Within a single series, keep raw rows and submitted/calculated summaries
// separate. Candidate-level plots require exactly one unambiguous value.
export function measurementSeries(candidates: ProjectDataset['candidates'], rows: MeasurementObservation[]) {
  const byCandidate = new Map<string, MeasurementObservation[]>();
  for (const row of rows) {
    const readings = byCandidate.get(row.candidateId) ?? [];
    readings.push(row);
    byCandidate.set(row.candidateId, readings);
  }
  return candidates.map((cand, idx) => {
    const records = byCandidate.get(cand.id) ?? [];
    const individuals = records.filter(isIndividualMeasurement);
    const summaryRows = records.filter(row => !isIndividualMeasurement(row) || row.replicateSet?.trim());
    const summary = displayedMeasurement(summaryRows);
    const value = summaryRows.length === records.length ? summary : displayedMeasurement(records);
    return { cand, idx, records, individuals, summaryRows, summary, value };
  });
}

export function measurementCsv(project: ProjectDataset): string {
  const axes=project.measurements.some(m=>m.axisName);
  const numbered=project.measurements.some(m=>m.sourceRow);
  const timed=project.measurements.some(m=>m.eventTime);
  const header = 'candidate,metric,value,unit,kind,sample,conditions,source,replicate_set,statistic,n,sd,sem'+(timed?',event_time':'')+(axes?',axis_name,axis_value,axis_unit':'')+(numbered?',source_row':'');
  // CSV import matches IDs before labels, including shortened labels. Keep
  // readable names only when they round-trip to the same unique candidate.
  const owners = new Map<string, string | null>();
  for (const { id, label } of project.candidates) {
    for (const alias of [id, label, label.split(' · ')[0]]) {
      const key = alias.toLowerCase();
      owners.set(key, !owners.has(key) || owners.get(key) === id ? id : null);
    }
  }
  const labels = new Map(project.candidates.map(({ id, label }) =>
    [id, owners.get(label.trim().toLowerCase()) === id ? label : id]));
  const esc = (s?: string) => `"${(s ?? '').replace(/"/g, '""')}"`;
  const rows = project.measurements.map((m) => [
    esc(labels.get(m.candidateId) ?? m.candidateId), esc(m.metric), m.value, esc(m.unit),
    esc(m.kind), esc(m.sample), esc(m.conditions), esc(m.source), esc(m.replicateSet),
    esc(m.statistic), m.n, m.sd, m.sem,...(timed?[esc(m.eventTime)]:[]),
    ...(axes?[esc(m.axisName),m.axisValue,esc(m.axisUnit)]:[]),...(numbered?[m.sourceRow]:[]),
  ].join(','));
  return [header, ...rows].join('\n');
}

export function findComparableTapDistribution(
  reference: TapReferencePackage | null,
  metric: string,
  observations: MeasurementObservation[]
): TapDistributionItem | undefined {
  const rows = observations.filter((row) => row.metric === metric);
  if (rows.length === 0 || rows.some((row) => row.kind !== 'CALC' || !row.unit.trim() || !row.conditions?.trim())) {
    return undefined;
  }
  if (new Set(rows.map(measurementContextKey)).size !== 1) return undefined;
  const first = rows[0];
  return reference?.distributions.find((distribution) =>
    distribution.metric.trim().toLowerCase() === metric.trim().toLowerCase() &&
    distribution.unit.trim() === first.unit.trim() &&
    distribution.conditions.trim() === first.conditions?.trim() &&
    distribution.kind.trim().toLowerCase() === 'computed'
  );
}

export function sortedDistributionValues(distribution?: TapDistributionItem): number[] {
  if (!distribution || distribution.members.length === 0) return [];
  return distribution.members
    .map((member) => member.value)
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
}

export function tapBarRange(
  points: Array<{ value: number; error?: number | null }>, q05: number, q95: number
): [number, number] {
  let low = Math.min(0, q05);
  let high = Math.max(0, q95);
  for (const { value, error } of points) {
    low = Math.min(low, value - (error ?? 0));
    high = Math.max(high, value + (error ?? 0));
  }
  return low === high ? [-1, 1] : [low * 1.18, high * 1.18];
}

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function percentileRank(sorted: number[], value: number): number {
  if (sorted.length === 0) return 50;
  let le = 0;
  for (const v of sorted) {
    if (v <= value) le++;
  }
  return Math.max(1, Math.min(99, Math.round((le / sorted.length) * 100)));
}

export type TapZone = 'normal' | 'borderline' | 'flag';

export interface TapClassification {
  value: number;
  n: number;
  min: number;
  q05: number;
  q25: number;
  q50: number;
  q75: number;
  q95: number;
  max: number;
  percentile: number;
  zone: TapZone;
  zoneLabel: 'Normal' | 'Borderline' | 'Flag';
  detailLabel: string;
}

export function classifyTapValue(
  sortedRef: number[],
  value: number
): TapClassification | null {
  if (sortedRef.length === 0 || !Number.isFinite(value)) return null;
  const min = sortedRef[0];
  const max = sortedRef[sortedRef.length - 1];
  const q05 = quantile(sortedRef, 0.05);
  const q25 = quantile(sortedRef, 0.25);
  const q50 = quantile(sortedRef, 0.5);
  const q75 = quantile(sortedRef, 0.75);
  const q95 = quantile(sortedRef, 0.95);
  const percentile = percentileRank(sortedRef, value);

  let zone: TapZone = 'normal';
  let zoneLabel: TapClassification['zoneLabel'] = 'Normal';
  let detailLabel = 'Normal (5–95%)';

  if (value < min || value > max) {
    zone = 'flag';
    zoneLabel = 'Flag';
    detailLabel = 'Outside clinical range';
  } else if (value < q05) {
    zone = 'borderline';
    zoneLabel = 'Borderline';
    detailLabel = 'Borderline (low 5% tail)';
  } else if (value > q95) {
    zone = 'borderline';
    zoneLabel = 'Borderline';
    detailLabel = 'Borderline (high 5% tail)';
  }

  return {
    value,
    n: sortedRef.length,
    min,
    q05,
    q25,
    q50,
    q75,
    q95,
    max,
    percentile,
    zone,
    zoneLabel,
    detailLabel,
  };
}

import {validHistory} from './decisions';
export function isProjectDataset(value: unknown): value is ProjectDataset {
  if (!value || typeof value !== 'object') return false;
  const project = value as Partial<ProjectDataset>;
  if (
    !validHistory(project) ||
    typeof project.id !== 'string' || !project.id ||
    typeof project.title !== 'string' ||
    typeof project.subtitle !== 'string' ||
    typeof project.note !== 'string' ||
    !Array.isArray(project.candidates) ||
    project.candidates.length === 0 ||
    !Array.isArray(project.components) ||
    project.components.length === 0 ||
    !Array.isArray(project.measurements) ||
    !Array.isArray(project.structures) ||
    !Number.isInteger(project.defaultPosition) || (project.defaultPosition ?? 0) < 1 ||
    typeof project.defaultMetric !== 'string'
  ) return false;

  const candidateIds = new Set<string>();
  const candidateOptionalStrings: Array<keyof CandidateRecord> = [
    'format', 'payload', 'linker', 'conjugationSites', 'darDistribution', 'source', 'conditions', 'notes',
  ];
  for (const candidate of project.candidates) {
    if (!candidate || typeof candidate.id !== 'string' || !candidate.id ||
      typeof candidate.label !== 'string' || !candidate.label || candidateIds.has(candidate.id) ||
      candidateOptionalStrings.some((key) => candidate[key] !== undefined && typeof candidate[key] !== 'string')) return false;
    candidateIds.add(candidate.id);
  }
  const componentIds = new Set<string>();
  const componentsById = new Map<string, SequenceComponent>();
  const allowedRoles = new Set(['H', 'L', 'Peptide', 'Plasmid']);
  for (const component of project.components) {
    if (!component || typeof component.id !== 'string' || !component.id ||
      componentIds.has(component.id) || !candidateIds.has(component.candidateId) ||
      typeof component.label !== 'string' || typeof component.sequence !== 'string' ||
      (component.kind !== 'AA' && component.kind !== 'DNA') ||
      (component.chainRole !== undefined && !allowedRoles.has(component.chainRole)) ||
      (component.circular !== undefined && typeof component.circular !== 'boolean') ||
      (component.kind === 'DNA' && !/^[ACGTUNRYWSKMBDHVX]*$/i.test(component.sequence)) ||
      (component.kind === 'AA' && !/^[A-Z*]*$/i.test(component.sequence)) ||
      (component.features !== undefined && !Array.isArray(component.features)) ||
      (component.linkedCodingComponentId !== undefined && typeof component.linkedCodingComponentId !== 'string') ||
      (component.linkedProteinComponentId !== undefined && typeof component.linkedProteinComponentId !== 'string') ||
      (component.positionMetrics !== undefined && (!component.positionMetrics || typeof component.positionMetrics !== 'object' ||
        Array.isArray(component.positionMetrics)))) return false;
    componentIds.add(component.id);
    componentsById.set(component.id, component);
    const featureIds = new Set<string>();
    for (const feature of component.features ?? []) {
      if (!feature || typeof feature.id !== 'string' || !feature.id || featureIds.has(feature.id) ||
        typeof feature.label !== 'string' ||
        !['CDS', 'CDR', 'FR', 'Signal peptide', 'Tag', 'Promoter', 'Feature'].includes(feature.type) ||
        !Number.isInteger(feature.start) || !Number.isInteger(feature.end) ||
        feature.start < 1 || feature.end < feature.start || feature.end > component.sequence.length ||
        (feature.strand !== undefined && feature.strand !== 1 && feature.strand !== -1) ||
        (feature.evidence !== undefined && !['experimental', 'inferred', 'mixed', 'unknown'].includes(feature.evidence)) ||
        (feature.translation !== undefined && typeof feature.translation !== 'string') ||
        (feature.verifiedTranslation !== undefined && typeof feature.verifiedTranslation !== 'string') ||
        (feature.translationVerified !== undefined && typeof feature.translationVerified !== 'boolean') ||
        (feature.codonStart !== undefined && ![1, 2, 3].includes(feature.codonStart)) ||
        (feature.translationTable !== undefined && (!Number.isInteger(feature.translationTable) || feature.translationTable < 1)) ||
        (feature.qualifierNote !== undefined && typeof feature.qualifierNote !== 'string') ||
        (feature.intervals !== undefined && (!Array.isArray(feature.intervals) || feature.intervals.length === 0 ||
          feature.intervals.some((interval) => !Array.isArray(interval) || interval.length !== 2 ||
            !Number.isInteger(interval[0]) || !Number.isInteger(interval[1]) ||
            interval[0] < 1 || interval[1] < interval[0] || interval[1] > component.sequence.length)))) return false;
      if (feature.translationVerified === true &&
        (typeof feature.translation !== 'string' || typeof feature.verifiedTranslation !== 'string')) return false;
      featureIds.add(feature.id);
    }
    for (const [metric, values] of Object.entries(component.positionMetrics ?? {})) {
      if (!metric || !values || typeof values !== 'object' || Array.isArray(values) ||
        Object.entries(values).some(([position, score]) => !/^\d+$/.test(position) ||
          Number(position) < 1 || Number(position) > component.sequence.length || !Number.isFinite(score))) return false;
    }
  }
  const defaultComponent = componentsById.get(project.defaultComponentId ?? '');
  if (!defaultComponent || defaultComponent.sequence.length > 0 && project.defaultPosition! > defaultComponent.sequence.length) return false;
  if (project.defaultCompareComponentId !== undefined) {
    const comparison = componentsById.get(project.defaultCompareComponentId);
    if (!comparison || comparison.id === defaultComponent.id || comparison.kind !== defaultComponent.kind) return false;
  }
  for (const component of project.components) {
    if (component.linkedCodingComponentId !== undefined) {
      const coding = componentsById.get(component.linkedCodingComponentId);
      if (component.kind !== 'AA' || !coding || coding.kind !== 'DNA' || coding.candidateId !== component.candidateId) return false;
    }
    if (component.linkedProteinComponentId !== undefined) {
      const protein = componentsById.get(component.linkedProteinComponentId);
      if (component.kind !== 'DNA' || !protein || protein.kind !== 'AA' || protein.candidateId !== component.candidateId) return false;
    }
  }
  const measurementIds = new Set<string>();
  for (const measurement of project.measurements) {
    if (!measurement || !candidateIds.has(measurement.candidateId) ||
      typeof measurement.id !== 'string' || !measurement.id || measurementIds.has(measurement.id) ||
      (measurement.sourceRow !== undefined && (!Number.isSafeInteger(measurement.sourceRow) || measurement.sourceRow<1)) ||
      ([measurement.axisName,measurement.axisUnit,measurement.axisValue].some(v=>v!==undefined) &&
        !(typeof measurement.axisName==='string' && measurement.axisName.trim() &&
          typeof measurement.axisUnit==='string' && measurement.axisUnit.trim() && Number.isFinite(measurement.axisValue))) ||
      typeof measurement.metric !== 'string' || !measurement.metric ||
      typeof measurement.unit !== 'string' || !Number.isFinite(measurement.value) ||
      !['EXP', 'REF', 'CALC', 'EXT'].includes(measurement.kind) ||
      (['sample', 'conditions', 'source', 'replicateSet', 'statistic','eventTime'] as const)
        .some((key) => measurement[key] !== undefined && typeof measurement[key] !== 'string') ||
      (measurement.n !== undefined && (!Number.isFinite(measurement.n) || measurement.n <= 0)) ||
      (measurement.sd !== undefined && (!Number.isFinite(measurement.sd) || measurement.sd < 0)) ||
      (measurement.sem !== undefined && (!Number.isFinite(measurement.sem) || measurement.sem < 0))) return false;
    measurementIds.add(measurement.id);
  }
  const structureIds = new Set<string>();
  for (const structure of project.structures) {
    if (!structure || !candidateIds.has(structure.candidateId) ||
      !componentIds.has(structure.componentId) || typeof structure.id !== 'string' || !structure.id ||
      structureIds.has(structure.id) || typeof structure.label !== 'string' ||
      typeof structure.pdbUrl !== 'string' || typeof structure.chain !== 'string' || !structure.chain ||
      !['Experimental', 'Predicted', 'Example', 'Unknown'].includes(structure.origin) ||
      (structure.originDeclared !== undefined && typeof structure.originDeclared !== 'boolean') ||
      !['Cartoon', 'Stick', 'Sphere', 'Surface'].includes(structure.defaultStyle) ||
      componentsById.get(structure.componentId)?.candidateId !== structure.candidateId ||
      (structure.embeddedPdb !== undefined && typeof structure.embeddedPdb !== 'string')) return false;
    if ((structure.partnerChain !== undefined && typeof structure.partnerChain !== 'string') ||
      (structure.resolution !== undefined && typeof structure.resolution !== 'string') ||
      (structure.sourceNote !== undefined && typeof structure.sourceNote !== 'string') ||
      componentsById.get(structure.componentId)?.kind !== 'AA') return false;
    structureIds.add(structure.id);
  }
  return true;
}

const C098_HEAVY =
  'EVQLVESGGGLIQPGGSLRLSCAASGFTVSSNYMSWVRQAPGKGLEWVSVIYSGGSTYYADSVKGRFTISRDNSKNTLYLQMNSLRAEDTAVYYCARDLYSSGGTDIWGQGTMVTVSSASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKRVEPKSCDKTHHHHHH';
const C098_LIGHT =
  'EIVLTQSPGTLSLSPGERATLSCRASQSVSSSYLAWYQQKPGQAPRLLIYGASSRATGIPDRFSGSGSGTDFTLTISRLEPEDFAVYYCQQYGSSPGTFGQGTKVEIKRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC';
const C099_HEAVY =
  'EVQLVESGGGLIQPGGSLRLSCAASGITVSSNYMSWVRQAPGKGLEWVSVMYAGGSTFYADSVKGRFTISRDDSKNTLFLQMNSLRAEDTAIYYCARDLYSSGGTDIWGQGTMVTVSSASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKRVEPKSCDKTHHHHHH';
const C099_LIGHT =
  'EIVLTQSPGTLSLSPGERATLSCRASQSIGSSYLAWYQQKPGLAPRLLIYGASRRATGIPDKFSGSGSGADFTLTISRLEPEDFAVYYCQQYGSSPGTFGQGTKVEIKRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC';

function buildCodingPlasmidForAa(
  aaSeq: string,
  cdsLabel: string,
  leaderFlank = 'GAATTCGCCACCATGGACTGGACCTGGATCCTGTTCCTGGTGGCCGCCGCCACCAGGGTGCACAGC',
  trailerFlank = 'TGATGAGGATCCGAGCTCAAGCTTGCGGCCGC'
): { sequence: string; cdsStart: number; cdsEnd: number; label: string } {
  const cdsDna = backTranslateToDna(aaSeq, 'human');
  const full = leaderFlank + cdsDna + trailerFlank;
  const cdsStart = leaderFlank.length + 1;
  const cdsEnd = leaderFlank.length + cdsDna.length;
  return {
    sequence: full,
    cdsStart,
    cdsEnd,
    label: cdsLabel,
  };
}

export function makeAntibodyDerivedMetrics(
  candidateId: string,
  heavy: string,
  light: string,
  extended = false
) {
  const numberedH = numberAntibodySequence(heavy, 'H', 'imgt');
  const numberedL = numberAntibodySequence(light, 'L', 'imgt');
  const vhSequence = getCompleteVariableDomainSequence(heavy, 'H');
  const vlSequence = getCompleteVariableDomainSequence(light, 'L');
  const metrics: Array<{
    id: string; candidateId: string; metric: string; value: number; unit: string;
    kind: 'CALC'; conditions: string; source: string;
  }> = [];

  if (vhSequence) {
    const vhProps = calculateProteinProperties(vhSequence, 7.4);
    metrics.push(
      { id: `${candidateId}-gravy`, candidateId, metric: 'VH Hydropathy (GRAVY)', value: vhProps.gravy, unit: 'KD', kind: 'CALC', conditions: 'Biopython Kyte-Doolittle; Immunum-numbered H variable domain', source: 'Biopython ProtParam; Immunum 2.1.0; sequence' },
      { id: `${candidateId}-charge`, candidateId, metric: 'VH Net charge (pH 7.4)', value: vhProps.netCharge, unit: 'e', kind: 'CALC', conditions: 'Biopython Bjellqvist pKa; pH 7.4; Immunum-numbered H variable domain', source: 'Biopython IsoelectricPoint; Immunum 2.1.0; sequence' },
    );
    if (vhProps.theoreticalPi !== null) {
      metrics.push({ id: `${candidateId}-vhpi`, candidateId, metric: 'VH pI', value: vhProps.theoreticalPi, unit: 'pI', kind: 'CALC', conditions: 'Biopython Bjellqvist pI; Immunum-numbered H variable domain', source: 'Biopython ProtParam; Immunum 2.1.0; sequence' });
    }
  }
  if (vlSequence) {
    const vlProps = calculateProteinProperties(vlSequence, 7.4);
    metrics.push({ id: `${candidateId}-vlcharge`, candidateId, metric: 'VL Net charge (pH 7.4)', value: vlProps.netCharge, unit: 'e', kind: 'CALC', conditions: 'Biopython Bjellqvist pKa; pH 7.4; Immunum-numbered K/L variable domain', source: 'Biopython IsoelectricPoint; Immunum 2.1.0; sequence' });
  }
  // Keep existing project fingerprints stable. Extra descriptors are opt-in.
  if (extended) for (const [domain,seq] of [['VH',vhSequence],['VL',vlSequence]] as const){
    if(!seq)continue;
    const props=calculateProteinProperties(seq);
    const extra:[string,string,number|null,string][]=[
      ['Mass','Da',props.molecularWeightDa,'Average amino acid masses'],
      ['Aromatic residues','%',props.aromaticPct,'F, W and Y content'],
      ['Extinction (reduced)','M⁻¹ cm⁻¹',props.extinctionReduced,'Reduced cysteines'],
      ['Extinction (cystine)','M⁻¹ cm⁻¹',props.extinctionCystine,'Paired cysteines'],
    ];
    if(domain==='VL') extra.push(['pI','pI',props.theoreticalPi,'Bjellqvist pI'],['Hydropathy (GRAVY)','KD',props.gravy,'Kyte-Doolittle']);
    for(const [label,unit,value,method] of extra){
      if(value!==null && Number.isFinite(value)) metrics.push({id:candidateId+'-'+domain+'-'+label,candidateId,
        metric:domain+' '+label,unit,value,kind:'CALC',conditions:method+'; Immunum-numbered '+domain+' variable domain',
        source:'Antibody Insight; Immunum 2.1.0; sequence'});
    }
  }
  if (vhSequence && vlSequence) {
    metrics.push({
      id: `${candidateId}-cdrlen`,
      candidateId,
      metric: 'Total CDR Length',
      value: numberedH.filter((r) => r.chain === 'H' && r.domainIndex === 0 && r.isCdr).length +
        numberedL.filter((r) => (r.chain === 'K' || r.chain === 'L') && r.domainIndex === 0 && r.isCdr).length,
      unit: 'aa',
      kind: 'CALC',
      conditions: 'TAP 2; IMGT-defined CDRs; complete Fv sequence',
      source: 'Immunum 2.1.0; complete H+K/L variable domains',
    });
  }
  return metrics;
}

export function createPublicMaturationProject(): ProjectDataset {
  const c098HPlasmid = buildCodingPlasmidForAa(
    C098_HEAVY,
    'C098 Heavy Fab CDS'
  );
  const c099HPlasmid = buildCodingPlasmidForAa(
    C099_HEAVY,
    'C099 Heavy Fab CDS'
  );

  const c098H: SequenceComponent = {
    id: 'c098-h',
    candidateId: 'c098',
    label: 'Heavy chain',
    kind: 'AA',
    chainRole: 'H',
    sequence: C098_HEAVY,
    linkedCodingComponentId: 'c098-h-dna',
    features: [
      { id: 'c098-vh', label: 'VH', type: 'FR', start: 1, end: 118, evidence: 'experimental' },
      { id: 'c098-ch1', label: 'CH1 Fab', type: 'Feature', start: 119, end: 223, evidence: 'experimental' },
      { id: 'c098-his', label: 'His6', type: 'Tag', start: 224, end: 229, evidence: 'experimental' },
    ],
  };

  const c098L: SequenceComponent = {
    id: 'c098-l',
    candidateId: 'c098',
    label: 'Light chain',
    kind: 'AA',
    chainRole: 'L',
    sequence: C098_LIGHT,
    features: [
      { id: 'c098-vl', label: 'VL κ', type: 'FR', start: 1, end: 107, evidence: 'experimental' },
      { id: 'c098-cl', label: 'CL κ', type: 'Feature', start: 108, end: 214, evidence: 'experimental' },
    ],
  };

  const c098HDna: SequenceComponent = {
    id: 'c098-h-dna',
    candidateId: 'c098',
    label: 'pTT5 HC construct',
    kind: 'DNA',
    chainRole: 'Plasmid',
    sequence: c098HPlasmid.sequence,
    circular: true,
    linkedProteinComponentId: 'c098-h',
    features: [
      { id: 'c098-sp-dna', label: 'IgE SP', type: 'Signal peptide', start: 13, end: 69, strand: 1, evidence: 'inferred' },
      { id: 'c098-cds-dna', label: c098HPlasmid.label, type: 'CDS', start: c098HPlasmid.cdsStart, end: c098HPlasmid.cdsEnd, strand: 1, evidence: 'inferred', translation: C098_HEAVY, verifiedTranslation: C098_HEAVY, translationVerified: true, codonStart: 1, translationTable: 1 },
    ],
  };

  const c099H: SequenceComponent = {
    id: 'c099-h',
    candidateId: 'c099',
    label: 'Heavy chain',
    kind: 'AA',
    chainRole: 'H',
    sequence: C099_HEAVY,
    linkedCodingComponentId: 'c099-h-dna',
    features: [
      { id: 'c099-vh', label: 'VH (SHM)', type: 'FR', start: 1, end: 118, evidence: 'experimental' },
      { id: 'c099-ch1', label: 'CH1 Fab', type: 'Feature', start: 119, end: 223, evidence: 'experimental' },
      { id: 'c099-his', label: 'His6', type: 'Tag', start: 224, end: 229, evidence: 'experimental' },
    ],
  };

  const c099L: SequenceComponent = {
    id: 'c099-l',
    candidateId: 'c099',
    label: 'Light chain',
    kind: 'AA',
    chainRole: 'L',
    sequence: C099_LIGHT,
    features: [
      { id: 'c099-vl', label: 'VL κ (SHM)', type: 'FR', start: 1, end: 107, evidence: 'experimental' },
      { id: 'c099-cl', label: 'CL κ', type: 'Feature', start: 108, end: 214, evidence: 'experimental' },
    ],
  };

  const c099HDna: SequenceComponent = {
    id: 'c099-h-dna',
    candidateId: 'c099',
    label: 'pTT5 HC construct',
    kind: 'DNA',
    chainRole: 'Plasmid',
    sequence: c099HPlasmid.sequence,
    circular: true,
    linkedProteinComponentId: 'c099-h',
    features: [
      { id: 'c099-sp-dna', label: 'IgE SP', type: 'Signal peptide', start: 13, end: 69, strand: 1, evidence: 'inferred' },
      { id: 'c099-cds-dna', label: c099HPlasmid.label, type: 'CDS', start: c099HPlasmid.cdsStart, end: c099HPlasmid.cdsEnd, strand: 1, evidence: 'inferred', translation: C099_HEAVY, verifiedTranslation: C099_HEAVY, translationVerified: true, codonStart: 1, translationTable: 1 },
    ],
  };

  return {
    id: 'public-maturation-pair',
    title: 'C098 / C099 · SARS-CoV-2 Fab',
    subtitle: 'Immunity 54 (2021) · 7N3G / 7N3H',
    note: 'C098 (1.3 mo, 7N3G 1.42 Å) → C099 (6.2 mo, 7N3H 1.26 Å). F27I_HC in CDRH1 (pos 27 / IMGT 28). WT(B) IC50: 1551 → 27 ng/mL (n=2).',
    candidates: [
      {
        id: 'c098',
        label: 'C098 · 1.3 mo',
        format: 'Fab (HC-His6 / LC κ)',
        source: '7N3G · Immunity 54 (2021)',
        conditions: 'WT (B) pseudovirus',
        notes: 'Early ancestor · IC50 1,551 ng/mL',
      },
      {
        id: 'c099',
        label: 'C099 · 6.2 mo',
        format: 'Fab (HC-His6 / LC κ)',
        source: '7N3H · Immunity 54 (2021)',
        conditions: 'WT (B) pseudovirus',
        notes: 'Matured · F27I_HC · IC50 27 ng/mL',
      },
    ],
    components: [c098H, c098L, c098HDna, c099H, c099L, c099HDna],
    measurements: [
      {
        id: 'obs-c098-ic50',
        candidateId: 'c098',
        metric: 'SARS-CoV-2 pseudovirus neutralization IC50',
        value: 1551,
        unit: 'ng/mL',
        kind: 'REF',
        sample: 'WT (B)',
        conditions: 'HT1080/ACE2cl.14',
        source: 'Immunity 54 (2021) Fig. 2A',
        statistic: 'Mean',
        n: 2,
      },
      {
        id: 'obs-c099-ic50',
        candidateId: 'c099',
        metric: 'SARS-CoV-2 pseudovirus neutralization IC50',
        value: 27,
        unit: 'ng/mL',
        kind: 'REF',
        sample: 'WT (B)',
        conditions: 'HT1080/ACE2cl.14',
        source: 'Immunity 54 (2021) Fig. 2A',
        statistic: 'Mean',
        n: 2,
      },
      ...makeAntibodyDerivedMetrics('c098', C098_HEAVY, C098_LIGHT),
      ...makeAntibodyDerivedMetrics('c099', C099_HEAVY, C099_LIGHT),
    ],
    structures: [
      {
        id: 'str-c098-h',
        candidateId: 'c098',
        componentId: 'c098-h',
        label: '7N3G',
        pdbUrl: '/structures/7N3G.pdb',
        origin: 'Experimental',
        chain: 'H',
        partnerChain: 'L',
        defaultStyle: 'Cartoon',
        resolution: '1.42 Å',
        sourceNote: 'RCSB 7N3G',
      },
      {
        id: 'str-c098-l',
        candidateId: 'c098',
        componentId: 'c098-l',
        label: '7N3G',
        pdbUrl: '/structures/7N3G.pdb',
        origin: 'Experimental',
        chain: 'L',
        partnerChain: 'H',
        defaultStyle: 'Cartoon',
        resolution: '1.42 Å',
        sourceNote: 'RCSB 7N3G',
      },
      {
        id: 'str-c099-h',
        candidateId: 'c099',
        componentId: 'c099-h',
        label: '7N3H',
        pdbUrl: '/structures/7N3H.pdb',
        origin: 'Experimental',
        chain: 'H',
        partnerChain: 'L',
        defaultStyle: 'Cartoon',
        resolution: '1.26 Å',
        sourceNote: 'RCSB 7N3H',
      },
      {
        id: 'str-c099-l',
        candidateId: 'c099',
        componentId: 'c099-l',
        label: '7N3H',
        pdbUrl: '/structures/7N3H.pdb',
        origin: 'Experimental',
        chain: 'L',
        partnerChain: 'H',
        defaultStyle: 'Cartoon',
        resolution: '1.26 Å',
        sourceNote: 'RCSB 7N3H',
      },
    ],
    defaultComponentId: 'c099-h',
    defaultCompareComponentId: 'c098-h',
    defaultPosition: 27,
    defaultMetric: 'SARS-CoV-2 pseudovirus neutralization IC50',
  };
}

export function createSyntheticExampleProject(): ProjectDataset {
  return {
    id: 'synthetic-example',
    title: 'Example A / B · Plasmid',
    subtitle: 'Circular plasmid & peptide fixture',
    note: 'Example A / B, spliced reverse-complement circular plasmid, replicate Demo signal, synthetic-peptide.pdb.',
    candidates: [
      {
        id: 'ex-a',
        label: 'Example A',
        format: 'Synthetic peptide / reporter construct',
        source: 'Synthetic demonstration',
        conditions: 'synthetic condition',
      },
      {
        id: 'ex-b',
        label: 'Example B',
        format: 'Synthetic variant',
        source: 'Synthetic demonstration',
        conditions: 'synthetic condition',
      },
    ],
    components: [
      {
        id: 'ex-a-pep',
        candidateId: 'ex-a',
        label: 'Peptide',
        kind: 'AA',
        chainRole: 'Peptide',
        sequence: 'MA',
        linkedCodingComponentId: 'ex-a-rep',
      },
      {
        id: 'ex-a-rep',
        candidateId: 'ex-a',
        label: 'Reporter',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGGCTTAA',
        linkedProteinComponentId: 'ex-a-pep',
        features: [
          { id: 'ex-a-cds', label: 'Reporter CDS', type: 'CDS', start: 1, end: 9, strand: 1, evidence: 'experimental', translation: 'MA', verifiedTranslation: 'MA', translationVerified: true, codonStart: 1, translationTable: 1 },
        ],
      },
      {
        id: 'ex-a-plasmid',
        candidateId: 'ex-a',
        label: 'Example plasmid',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'TTAACCCGCCAT',
        circular: true,
        linkedProteinComponentId: 'ex-a-pep',
        features: [
          {
            id: 'ex-a-spliced',
            label: 'Example CDS',
            type: 'CDS',
            start: 1,
            end: 12,
            strand: -1,
            intervals: [[1, 4], [8, 12]],
            evidence: 'inferred',
            translation: 'MA',
            verifiedTranslation: 'MA',
            translationVerified: true,
            codonStart: 1,
            translationTable: 1,
          },
        ],
      },
      {
        id: 'ex-a-precursor',
        candidateId: 'ex-a',
        label: 'Annotated precursor',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGCCTATGGCTTAA',
        features: [
          { id: 'ex-a-pre', label: 'Example precursor', type: 'CDS', start: 1, end: 15, strand: 1, evidence: 'experimental', translation: 'MPMA', verifiedTranslation: 'MPMA', translationVerified: true, codonStart: 1, translationTable: 1 },
          { id: 'ex-a-mat', label: 'Example mature peptide', type: 'Feature', start: 7, end: 12, strand: 1, evidence: 'experimental' },
        ],
      },
      {
        id: 'ex-b-pep',
        candidateId: 'ex-b',
        label: 'Peptide',
        kind: 'AA',
        chainRole: 'Peptide',
        sequence: 'MK',
        linkedCodingComponentId: 'ex-b-rep',
      },
      {
        id: 'ex-b-rep',
        candidateId: 'ex-b',
        label: 'Reporter',
        kind: 'DNA',
        chainRole: 'Plasmid',
        sequence: 'ATGAAATAA',
        linkedProteinComponentId: 'ex-b-pep',
        features: [
          { id: 'ex-b-cds', label: 'Reporter CDS', type: 'CDS', start: 1, end: 9, strand: 1, evidence: 'experimental', translation: 'MK', verifiedTranslation: 'MK', translationVerified: true, codonStart: 1, translationTable: 1 },
        ],
      },
    ],
    measurements: [
      {
        id: 'ex-a-rec',
        candidateId: 'ex-a',
        metric: 'Example recovery',
        value: 0,
        unit: '%',
        kind: 'EXP',
        sample: 'Demo sample A',
        conditions: 'synthetic condition',
        source: 'Synthetic demonstration',
      },
      {
        id: 'ex-b-rec',
        candidateId: 'ex-b',
        metric: 'Example recovery',
        value: 12.5,
        unit: '%',
        kind: 'EXP',
        sample: 'Demo sample B',
        conditions: 'synthetic condition',
        source: 'Synthetic demonstration',
      },
      {
        id: 'ex-a-sig-1',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 0,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A1',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-a-sig-2',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 2,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A2',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-a-sig-3',
        candidateId: 'ex-a',
        metric: 'Demo signal',
        value: 4,
        unit: 'AU',
        kind: 'EXP',
        sample: 'Demo aliquot A3',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Run 1',
        statistic: 'Individual',
      },
      {
        id: 'ex-b-sig',
        candidateId: 'ex-b',
        metric: 'Demo signal',
        value: 5,
        unit: 'AU',
        kind: 'EXP',
        conditions: 'Demo buffer',
        source: 'Synthetic worksheet',
        replicateSet: 'Submitted result',
        statistic: 'Mean',
        sem: 0.5,
      },
    ],
    structures: [
      {
        id: 'ex-a-str',
        candidateId: 'ex-a',
        componentId: 'ex-a-pep',
        label: 'Synthetic peptide (Chain A)',
        pdbUrl: '/structures/synthetic-peptide.pdb',
        origin: 'Example',
        chain: 'A',
        defaultStyle: 'Stick',
        sourceNote: 'examples/synthetic-peptide.pdb',
      },
      {
        id: 'ex-b-str',
        candidateId: 'ex-b',
        componentId: 'ex-b-pep',
        label: 'Synthetic peptide (Chain A)',
        pdbUrl: '/structures/synthetic-peptide.pdb',
        origin: 'Example',
        chain: 'A',
        defaultStyle: 'Stick',
        sourceNote: 'examples/synthetic-peptide.pdb',
      },
    ],
    defaultComponentId: 'ex-a-pep',
    defaultCompareComponentId: 'ex-b-pep',
    defaultPosition: 1,
    defaultMetric: 'Example recovery',
  };
}

export function createInitialLibraryParts(): LibraryPart[] {
  return [
    {
      id: 'lib-sp-ige',
      name: 'IgE Signal Peptide (J00227)',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens · IMGT',
      sequence: 'MDWTWILFLVAAATRVHS',
      notes: 'Secretory leader',
      sha256Short: '8b2e4c19a7f3',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1',
      name: 'Vκ1 Signal Peptide',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens · IMGT',
      sequence: 'MDMRVPAQLLGLLLLWLPGARC',
      notes: 'WT Vκ1 leader',
      sha256Short: '4c10f82d9e04',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1-p18r',
      name: 'Vκ1 P18R Variant',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens',
      sequence: 'MDMRVPAQLLGLLLLWLRGARC',
      notes: 'Pro18Arg variant',
      sha256Short: 'd7a491c308b2',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-sp-vk1-p18s',
      name: 'Vκ1 P18S Variant',
      category: 'Signal peptide',
      kind: 'AA',
      origin: 'Homo sapiens',
      sequence: 'MDMRVPAQLLGLLLLWLSGARC',
      notes: 'Pro18Ser variant',
      sha256Short: '91ef3b7c54d1',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-c099-vh',
      name: 'C099 VH (F27I_HC)',
      category: 'Variable heavy (VH)',
      kind: 'AA',
      origin: '7N3H · Homo sapiens',
      sequence: C099_HEAVY.slice(0, 118),
      notes: 'F27I_HC · CDR2 SHM',
      sha256Short: 'e32b19a8f0c7',
      createdAt: '2026-11-26',
    },
    {
      id: 'lib-his6',
      name: 'C-terminal His6 Tag',
      category: 'Purification tag',
      kind: 'AA',
      origin: 'Synthetic tag',
      sequence: 'CDKTHHHHHH',
      notes: '7N3G/7N3H Fab C-term tag',
      sha256Short: 'a17f5e842c90',
      createdAt: '2026-11-26',
    },
  ];
}

export type { FastaParsedEntry } from './sequenceTools';

export function inferFastaChainMetadata(
  header: string,
  sequence: string,
  kind: SequenceKind
): { candidateName: string; chainLabel: string; chainRole?: 'H' | 'L' } {
  const trimmed = header.trim().replace(/\s+\[(AA|DNA)\]$/i,'') || 'Imported';
  let candidateName = trimmed;
  let chainHint = '';

  const pipeIdx = trimmed.indexOf('|');
  if (pipeIdx > 0 && pipeIdx < trimmed.length - 1) {
    candidateName = trimmed.slice(0, pipeIdx).trim();
    chainHint = trimmed.slice(pipeIdx + 1).trim();
  } else {
    const suffixMatch = /^(.*?)[_\-\s]+(heavy(?:\s*chain)?|light(?:\s*chain)?|hc|lc|vh|vl|kappa|lambda|h|l)$/i.exec(trimmed);
    if (suffixMatch && suffixMatch[1].trim()) {
      candidateName = suffixMatch[1].trim();
      chainHint = suffixMatch[2].trim();
    }
  }

  let chainRole: 'H' | 'L' | undefined;
  if (kind === 'AA') {
    const token = (chainHint || trimmed).toLowerCase();
    if (/^(heavy(?:\s*chain)?|hc|vh|h)$/.test(token) || /\b(heavy|vh|hc)\b/.test(trimmed.toLowerCase())) {
      chainRole = 'H';
    } else if (/^(light(?:\s*chain)?|lc|vl|kappa|lambda|l)$/.test(token) || /\b(light|vl|lc|kappa|lambda)\b/.test(trimmed.toLowerCase())) {
      chainRole = 'L';
    } else if (sequence.length >= 70) {
      const numbered = numberAntibodySequence(sequence, undefined, 'imgt')
        .filter((r) => r.region !== 'Unassigned' && r.domainIndex === 0 && r.chain);
      const chains = new Set(numbered.map((r) => r.chain));
      if (chains.size === 1) {
        const only = Array.from(chains)[0];
        if (only === 'H') chainRole = 'H';
        else if (only === 'K' || only === 'L') chainRole = 'L';
      }
    }
  }

  const chainLabel =
    chainHint ||
    (chainRole === 'H' ? 'Heavy chain' : chainRole === 'L' ? 'Light chain' : trimmed.slice(0, 28));

  return {
    candidateName, // Group by the full identifier. Only the UI may shorten it.
    chainLabel: chainLabel.slice(0, 28),
    chainRole,
  };
}

export interface FastaImportBatch {
  candidates: CandidateRecord[];
  components: SequenceComponent[];
  measurements: MeasurementObservation[];
}

export function buildFastaImportBatch(
  entries: FastaParsedEntry[],
  options: {
    targetCandidateId: string; // '__auto__' creates grouped candidates from headers
    fallbackLabel?: string;
    kindOverride?: 'auto' | SequenceKind;
    timestamp?: number;
  }
): FastaImportBatch {
  const ts = options.timestamp ?? Date.now();
  const resolved = entries.map((entry) => {
    const kind =
      options.kindOverride && options.kindOverride !== 'auto'
        ? options.kindOverride
        : entry.kind;
    if (kind === 'ambiguous') throw new Error('Choose AA or DNA for the ambiguous FASTA sequence.');
    const meta = inferFastaChainMetadata(entry.header, entry.sequence, kind);
    return { ...entry, kind, ...meta };
  });

  if (options.targetCandidateId !== '__auto__') {
    const components: SequenceComponent[] = resolved.map((item, idx) => ({
      id: `imp-${ts}-${idx}`,
      candidateId: options.targetCandidateId,
      label:
        resolved.length === 1 && options.fallbackLabel?.trim()
          ? options.fallbackLabel.trim()
          : item.chainLabel,
      kind: item.kind,
      chainRole: item.chainRole,
      sequence: item.sequence,
    }));
    return { candidates: [], components, measurements: [] };
  }

  // Group entries by candidateName preserving insertion order
  const groups = new Map<string, typeof resolved>();
  for (const item of resolved) {
    const key =
      resolved.length === 1 && options.fallbackLabel?.trim() && item.candidateName === item.header.trim()
        ? options.fallbackLabel.trim()
        : item.candidateName;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }

  const candidates: CandidateRecord[] = [];
  const components: SequenceComponent[] = [];
  const measurements: MeasurementObservation[] = [];

  let groupIdx = 0;
  for (const [candLabel, groupItems] of groups.entries()) {
    const idx = groupIdx++;
    const candId = `cand-imp-${ts}-${idx}`;
    candidates.push({ id: candId, label: candLabel });

    const groupComps: SequenceComponent[] = groupItems.map((item, cIdx) => ({
      id: `comp-imp-${ts}-${idx}-${cIdx}`,
      candidateId: candId,
      label:
        resolved.length === 1 && options.fallbackLabel?.trim() && !item.chainRole
          ? options.fallbackLabel.trim()
          : item.chainLabel,
      kind: item.kind,
      chainRole: item.chainRole,
      sequence: item.sequence,
    }));
    components.push(...groupComps);

    const heavy = groupComps.find((c) => c.kind === 'AA' && c.chainRole === 'H');
    const light = groupComps.find((c) => c.kind === 'AA' && c.chainRole === 'L');
    if (heavy && light) {
      measurements.push(...makeAntibodyDerivedMetrics(candId, heavy.sequence, light.sequence, true));
    }
  }

  return { candidates, components, measurements };
}

export interface MetricGlossaryEntry {
  shortLabel: string;
  compactLabel: string;
  summary: string;
  tapStatus?: 'sequence' | 'structure';
}

export function getMetricGlossaryEntry(metric: string): MetricGlossaryEntry {
  const key = metric.trim().toLowerCase();
  if (key === 'total cdr length') {
    return {
      shortLabel: 'CDR Length',
      compactLabel: 'CDR Len',
      summary:
        'Total amino acids across all 6 CDR loops (H+L); matched to 664 clinical antibodies (TAP-2).',
      tapStatus: 'sequence',
    };
  }
  if (key === 'vh hydropathy (gravy)') {
    return {
      shortLabel: 'VH Hydrophobicity (GRAVY)',
      compactLabel: 'VH Hydrophob.',
      summary:
        'Average water-repelling score of VH (Kyte-Doolittle; higher = more hydrophobic / aggregation-prone, lower = more water-soluble).',
    };
  }
  if (key === 'vh net charge (ph 7.4)') {
    return {
      shortLabel: 'VH Charge (pH 7.4)',
      compactLabel: 'VH Charge',
      summary: 'Net electrostatic charge of the VH domain at physiological pH 7.4.',
    };
  }
  if (key === 'vl net charge (ph 7.4)') {
    return {
      shortLabel: 'VL Charge (pH 7.4)',
      compactLabel: 'VL Charge',
      summary: 'Net electrostatic charge of the VL domain at physiological pH 7.4.',
    };
  }
  if (key === 'vh pi') {
    return {
      shortLabel: 'VH Isoelectric Pt (pI)',
      compactLabel: 'VH pI',
      summary: 'pH at which the VH domain has zero net electrical charge.',
    };
  }
  if (key === 'cdr-vicinity psh') {
    return {
      shortLabel: 'Surface Hydrophobicity (PSH)',
      compactLabel: 'PSH',
      summary:
        'TAP-2 CDR-vicinity surface hydrophobicity patch score; requires a 3D Fv structure model (ABodyBuilder2).',
      tapStatus: 'structure',
    };
  }
  if (key === 'cdr-vicinity ppc') {
    return {
      shortLabel: 'Positive Charge Patch (PPC)',
      compactLabel: 'PPC',
      summary:
        'TAP-2 CDR-vicinity positive charge patch score; requires a 3D Fv structure model (ABodyBuilder2).',
      tapStatus: 'structure',
    };
  }
  if (key === 'cdr-vicinity pnc') {
    return {
      shortLabel: 'Negative Charge Patch (PNC)',
      compactLabel: 'PNC',
      summary:
        'TAP-2 CDR-vicinity negative charge patch score; requires a 3D Fv structure model (ABodyBuilder2).',
      tapStatus: 'structure',
    };
  }
  if (key === 'sfvcsp') {
    return {
      shortLabel: 'Fv Charge Symmetry (SFvCSP)',
      compactLabel: 'SFvCSP',
      summary:
        'TAP-2 structural VH×VL charge symmetry score; requires a 3D Fv structure model (ABodyBuilder2).',
      tapStatus: 'structure',
    };
  }
  if (key === 'sars-cov-2 pseudovirus neutralization ic50') {
    return {
      shortLabel: 'IC50 · WT(B)',
      compactLabel: 'IC50 · WT(B)',
      summary: 'Half-maximal neutralization concentration (lower = stronger potency).',
    };
  }
  return {
    shortLabel: metric,
    compactLabel: metric,
    summary: 'Project assay or calculated candidate measurement.',
  };
}


