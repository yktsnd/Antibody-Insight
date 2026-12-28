export type PaneId = 'antibodies' | 'sequences' | 'plots' | 'structures';
export type WorkspaceTab = 'project' | 'library' | 'design';
export type SequenceKind = 'AA' | 'DNA';
export type ProvenanceKind = 'EXP' | 'REF' | 'CALC' | 'EXT';
export type NumberingScheme = 'imgt' | 'kabat';
export type StructureRepresentation = 'Cartoon' | 'Stick' | 'Sphere' | 'Surface';
export type StructureColorMode = 'default' | 'hydropathy' | 'bfactor' | 'sap' | 'positionMetric';
export type ComparisonLayout = 'overlay' | 'parallel';
export type MeasureViewMode = 'SD' | 'SEM' | 'individual';

export interface SequenceFeature {
  id: string;
  label: string;
  type: 'CDS' | 'CDR' | 'FR' | 'Signal peptide' | 'Tag' | 'Promoter' | 'Feature';
  start: number; // 1-based inclusive
  end: number;   // 1-based inclusive
  strand?: 1 | -1;
  intervals?: Array<[number, number]>;
  evidence?: 'experimental' | 'inferred' | 'mixed' | 'unknown';
  translation?: string;
  verifiedTranslation?: string;
  translationVerified?: boolean;
  codonStart?: 1 | 2 | 3;
  translationTable?: number;
  qualifierNote?: string;
}

export interface SequenceComponent {
  id: string;
  candidateId: string;
  label: string;
  kind: SequenceKind;
  chainRole?: 'H' | 'L' | 'Peptide' | 'Plasmid';
  sequence: string;
  circular?: boolean;
  features?: SequenceFeature[];
  linkedCodingComponentId?: string;
  linkedProteinComponentId?: string;
  positionMetrics?: Record<string, Record<number, number>>;
}

export interface MeasurementObservation {
  id: string;
  candidateId: string;
  metric: string;
  value: number;
  unit: string;
  kind: ProvenanceKind;
  sample?: string;
  conditions?: string;
  source?: string;
  axisName?: string;
  axisValue?: number;
  axisUnit?: string;
  sourceRow?: number;
  eventTime?: string;
  replicateSet?: string;
  statistic?: string;
  n?: number;
  sd?: number;
  sem?: number;
}

export type StructureOrigin = 'Experimental' | 'Predicted' | 'Example' | 'Unknown';
export type PdbImportOrigin = Exclude<StructureOrigin, 'Example'>;

export interface StructureBinding {
  id: string;
  candidateId: string;
  componentId: string;
  label: string;
  pdbUrl: string;
  origin: StructureOrigin;
  /** Origin reported by the person importing the coordinates. */
  originDeclared?: boolean;
  chain: string;
  partnerChain?: string;
  defaultStyle: StructureRepresentation;
  resolution?: string;
  sourceNote?: string;
  /** Locally imported coordinates, kept with the project for offline restore/export. */
  embeddedPdb?: string;
}

export interface CandidateRecord {
  id: string;
  label: string;
  format?: string;
  payload?: string;
  linker?: string;
  conjugationSites?: string;
  darDistribution?: string;
  source?: string;
  conditions?: string;
  notes?: string;
}

export interface ProjectDataset {
  receipts?: string[];
  decisions?: import('./decisions').Decision[];
  sceneLayers?: string[];
  inspection?: {scheme:NumberingScheme;distribution?: {us:boolean;field:string;highlight:string;chosen:string;owner?:string};rangeAnchor?:number;overlay?:import('./workspaceSelection').OverlayView};
  id: string;
  title: string;
  subtitle: string;
  note: string;
  candidates: CandidateRecord[];
  components: SequenceComponent[];
  measurements: MeasurementObservation[];
  structures: StructureBinding[];
  defaultComponentId: string;
  defaultCompareComponentId?: string;
  defaultPosition: number;
  defaultMetric: string;
}

export interface TapDistributionItem {
  id: string;
  label: string;
  metric: string;
  unit: string;
  kind: string;
  region: string;
  conditions: string;
  population: string;
  description: string;
  values?: number[];
  members: Array<{ id: string; value: number }>;
}

export interface TapReferencePackage {
  dataset: {
    title: string;
    version: string;
    citation: string;
    doi: string;
    license: string;
    population: string;
    attribution: string;
  };
  distributions: TapDistributionItem[];
}

export interface LibraryPart {
  id: string;
  name: string;
  category: string;
  kind: SequenceKind;
  origin: string;
  sequence: string;
  notes: string;
  sha256Short: string;
  createdAt: string;
}

export interface DesignLedgerEntry {
  id: string;
  timestamp: string;
  operation: string;
  summary: string;
  reason: string;
  beforePreview: string;
  afterPreview: string;
}

export interface BookmarkItem {
  plot?: import('./workspaceSelection').BookmarkPlot;
  id: string;
  name: string;
  projectId: string;
  componentId: string;
  compareComponentId?: string;
  position: number;
  rangeAnchor?: number;
  scheme?: NumberingScheme;
  metric: string;
  showDomains: boolean;
  showOverlay: boolean;
  createdAt: string;
}

export interface ViewPreferences {
  theme: 'light' | 'dark';
  splitWidthPct: number;
  splitHeightPct: number;
  hiddenPanes: PaneId[];
  maximizedPane: PaneId | null;
  visibleMetrics: string[];
}
