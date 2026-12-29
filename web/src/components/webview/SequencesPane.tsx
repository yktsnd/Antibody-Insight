import {translationTrack,substitution} from '../../domain/translationTrack';
import {AlignLeft, WrapText} from 'lucide-react';
import {cai,type Host} from '../../domain/codonReadout';
import {GcReadout} from './GcReadout';
import {gcWindow} from '../../domain/gcDisplay';
import {NumberingSwitch} from './NumberingSwitch';
import {atlasNumbering} from '../../domain/residueInspection';
import {sceneColors} from '../../domain/atlasScene';
import {SequenceWindow} from './SequenceWindow';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCandidatePalette } from './AntibodiesPane';
import { PaneActions } from './PaneActions';
import './SequenceStructurePane.css';
import './QuietSequences.css';
import { alignSequences, mappedPosition } from '../../domain/alignment';
import { SequenceComparisonEvidence } from './ComparisonEvidence';
import {
  aaPosToDnaPos,
  areComponentsComparable,
  buildDomainBands,
  buildSequenceSvg,

  calculatePrimerTm,
  calculateProteinProperties,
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
  type NumberedResidue,
  type RegionIdentityRow,
  translateDna,
} from '../../domain/sequenceTools';
import type {
  NumberingScheme,
  ProjectDataset,
  SequenceComponent,
} from '../../domain/webviewTypes';

type AaColorMode = 'cdrs' | 'chemistry' | 'hydropathy' | 'charge';
type SequenceViewMode = 'single' | 'align';

// Coordinate extracts can omit residues. Only shared numbered positions are
// comparable, and an unobserved position is never counted as a substitution.
function observedRegionIdentities(left: NumberedResidue[], right: NumberedResidue[]): RegionIdentityRow[] {
  const key = (r: NumberedResidue) => `${r.chain}:${r.domainIndex}:${r.schemePos}`;
  const valid = (r: NumberedResidue) => r.region !== 'Unassigned' && !!r.chain && r.domainIndex !== undefined && !!r.schemePos;
  const a = new Map(left.filter(valid).map(r => [key(r), r]));
  const b = new Map(right.filter(valid).map(r => [key(r), r]));
  const domains = (rows: NumberedResidue[]) => new Set(rows.filter(valid).map(r => `${r.chain}:${r.domainIndex}`));
  const leftDomains = domains(left), rightDomains = domains(right);
  const shared = new Set([...leftDomains].filter(d => rightDomains.has(d)));
  if (!shared.size) return [];
  for (const [k, r] of a) if (!shared.has(`${r.chain}:${r.domainIndex}`)) a.delete(k);
  for (const [k, r] of b) if (!shared.has(`${r.chain}:${r.domainIndex}`)) b.delete(k);
  const rows: RegionIdentityRow[] = [];
  for (const region of ['FR1', 'CDR1', 'FR2', 'CDR2', 'FR3', 'CDR3', 'FR4']) {
    const keys = new Set([...a, ...b].filter(([, r]) => r.region === region).map(([k]) => k));
    let matches = 0, mismatches = 0, gaps = 0;
    for (const k of keys) {
      const x = a.get(k), y = b.get(k);
      if (!x || !y || x.region !== y.region) gaps++;
      else if (x.aa === y.aa) matches++;
      else mismatches++;
    }
    const length = matches + mismatches;
    if (length || gaps) rows.push({ region, length, matches, mismatches, gaps,
      identityPct: length ? Math.round(matches / length * 1000) / 10 : 0 });
  }
  return rows;
}

function featureToneClass(type: NonNullable<SequenceComponent['features']>[number]['type']): string {
  if (type === 'Signal peptide') return 'feat-signal';
  if (type === 'Tag') return 'feat-tag';
  if (type === 'CDS') return 'feat-cds';
  return 'feat-other';
}

function featurePriority(type: NonNullable<SequenceComponent['features']>[number]['type']): number {
  if (type === 'Signal peptide') return 4;
  if (type === 'Tag') return 3;
  if (type === 'Promoter' || type === 'Feature') return 2;
  if (type === 'CDS') return 1;
  return 0;
}

function isPosInFeature(
  feature: NonNullable<SequenceComponent['features']>[number],
  pos: number
): boolean {
  const intervals = feature.intervals ?? [[feature.start, feature.end]];
  return intervals.some(([s, e]) => pos >= s && pos <= e);
}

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

import {ChemistryPicker,type ChemistryView} from '../../ChemistryPicker';
interface SequencesPaneProps {
  species?:Host; gcWidth?:number;
  differences?:React.ReactNode;
  chemistryView?:ChemistryView;
  project: ProjectDataset;
  component: SequenceComponent;
  compareComponent?: SequenceComponent;
  layerIds?:string[];
  position: number;
  scheme: NumberingScheme;
  theme?: 'light' | 'dark';
  showDomains: boolean;
  inspectedReferenceActive: boolean;
  alignRequest?: number;
  isMaximized: boolean;
  interfaceSeqPositions?: number[];
  rangeAnchor?: number;
  onChangePosition: (pos: number, anchor?: number) => void;
  onSelectComponent?: (compId: string, alignedPosition?: number) => void;
  onChangeCompare: (compId: string) => void;
  onSwapCompare?: (pos: number) => void;
  onChangeScheme: (scheme: NumberingScheme) => void;
  onToggleDomains: () => void;
  onInspectAlignedReference: (pos: number | null) => void;
  onOpenInDesign?: (compId: string) => void;
  onJumpToLinkedDna?: (aaPos: number) => void;
  onJumpToLinkedProtein?: (dnaPos: number) => void;
  onToggleMaximize: () => void;
}

export const SequencesPane: React.FC<SequencesPaneProps> = ({
  species="Human",gcWidth=25,
  project,
  component,
  compareComponent,layerIds,differences,
  position,
  scheme,
  theme = 'light',
  showDomains,
  inspectedReferenceActive,
  alignRequest,
  isMaximized,
  chemistryView,interfaceSeqPositions,
  onChangePosition, rangeAnchor,
  onSelectComponent,
  onChangeCompare,
  onSwapCompare,
  onChangeScheme,
  onToggleDomains,
  onInspectAlignedReference,
  onOpenInDesign,
  onJumpToLinkedDna,
  onJumpToLinkedProtein,
  onToggleMaximize,
}) => {
  const seqBodyRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<SequenceViewMode>(() =>
    compareComponent ? 'align' : 'single'
  );
  const [searchText, setSearchText] = useState('');
  const [showIdentityTable, setShowIdentityTable] = useState(false);
  const [showSequenceTools, setShowSequenceTools] = useState(false);
  const [showComparisonEvidence, setShowComparisonEvidence] = useState(false);
  const [showProperties, setShowProperties] = useState(false);
  const [showRisks, setShowRisks] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [stackMode, setStackMode] = useState(false);
  const [propPh, setPropPh] = useState(7.4);
  const [primerSeq, setPrimerSeq] = useState('GAATTCGCCACCATGGACTGG');
  const [wrap,setWrap]=useState(true);
  const [zoomChunk, setZoomChunk] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 640 ? 20 : 30
  );
  const [userSetZoom, setUserSetZoom] = useState(false);
  const [aaColorMode, setAaColorMode] = useState<AaColorMode>('cdrs');
  const residueRange = rangeAnchor ? { anchor: rangeAnchor, end: position } : null;
  const keyboardFocusPending = useRef(false);
  useEffect(() => {
    if (alignRequest && alignRequest > 0) {
      setViewMode('align');
      setStackMode(false);
    }
  }, [alignRequest]);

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
    layerIds ? sceneColors[0] : candidateIndex >= 0 ? palette[candidateIndex % palette.length] : '#87939e';
  const atlasComponentIds = useMemo(() => new Set(project.structures
    .filter(binding => binding.id.startsWith('atlas-') &&
      project.components.some(c => c.id === binding.componentId && c.candidateId === binding.candidateId))
    .map(binding => binding.componentId)), [project.structures, project.components]);
  const isAtlas = atlasComponentIds.has(component.id);

  // The same candidate can have several comparable records. Keep their
  // short labels distinct and stable across swaps and changes in row order.
  const trackNames = useMemo(() => {
    if(layerIds)return new Map(project.structures.map(s=>[s.componentId,s.label+' '+s.chain]));
    const groups = new Map<string, SequenceComponent[]>();
    const names = new Map<string, string>();
    const labels = new Map(project.candidates.map(c => [c.id, c.label.split(' · ')[0]]));
    for (const c of project.components) {
      const name = labels.get(c.candidateId) ?? c.candidateId;
      const key = [c.kind, c.chainRole, name].join(':');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(c);
      names.set(c.id, name);
    }
    for (const group of groups.values()) {
      if (group.length > 1) group.forEach((c, i) => names.set(c.id, `#${i + 1} ${names.get(c.id)}`));
    }
    return names;
  }, [project.candidates, project.components]);
  const shortTrackNames = useMemo(() => {
    const names = new Map<string, string>();
    project.components.forEach((comp, index) => {
      const name = trackNames.get(comp.id) ?? comp.candidateId;
      names.set(comp.id, name.length > 14 ? `${name.slice(0, 9)}… #${index + 1}` : name);
    });
    return names;
  }, [project.components, trackNames]);
  const candidateLabel = (comp: SequenceComponent) =>
    project.candidates.find(c => c.id === comp.candidateId)?.label ?? comp.candidateId;
  const compareChoices = useMemo(
    () => project.components.filter((c) => (!layerIds||component.candidateId!==c.candidateId)&&areComponentsComparable(component, c)),
    [project.components, component,layerIds]
  );

  const validCompareComponent = useMemo(
    () =>
      compareComponent && areComponentsComparable(component, compareComponent)
        ? compareComponent
        : undefined,
    [component, compareComponent]
  );

  const effectiveViewMode: SequenceViewMode =
    viewMode === 'align' && compareChoices.length > 0 ? 'align' : 'single';
  const activeCompare = effectiveViewMode === 'align' ? validCompareComponent : undefined;

  const numbered = useMemo(
    () =>
      isAtlas ? atlasNumbering(project,component,scheme) : component.kind === 'AA'
        ? numberAntibodySequence(component.sequence, component.chainRole, scheme)
        : [],
    [project,component, scheme, isAtlas]
  );

  const stackCount = Math.min(24, compareChoices.length + 1);
  const effectiveStackMode = !isAtlas && effectiveViewMode === 'align' && stackMode && stackCount >= 3;
  const alignment = useMemo(() => {
    const references = activeCompare ? [activeCompare] : [];
    if(isAtlas&&effectiveViewMode==='align'&&layerIds)references.push(...layerIds.flatMap(id=>compareChoices.filter(c=>c.id===id&&c.id!==activeCompare?.id)));
    if (effectiveStackMode) references.push(...compareChoices.filter(c => c.id !== activeCompare?.id).slice(0, 23 - references.length));
    const coordinateOnly = isAtlas || references.some(c => atlasComponentIds.has(c.id));
    return alignSequences(component, references, scheme, coordinateOnly);
  }, [component, activeCompare, effectiveStackMode, compareChoices, scheme, isAtlas, atlasComponentIds,layerIds,effectiveViewMode]);

  const basePositions = alignment.tracks[0].positions;
  const effectiveDiffPositions = alignment.diffPositions;
  const [gapFocus, setGapFocus] = useState<number | null>(null);
  useEffect(() => { if (alignRequest && alignRequest > 0) setGapFocus(null); }, [alignRequest]);
  useEffect(() => setGapFocus(null), [alignment, position]);
  const secondaryTracks = useMemo(() => alignment.tracks.slice(1).map((track, i) => {
    const comp = track.component;
    const candIdx = project.candidates.findIndex(c => c.id === comp.candidateId);
    const fullLabel = project.candidates[candIdx]?.label ?? comp.candidateId;
    return {
      comp,
      candLabel: trackNames.get(comp.id) ?? fullLabel,
      fullLabel,
      color: layerIds?sceneColors[i+1]:candIdx >= 0 ? palette[candIdx % palette.length] : '#87939e',
      positions: track.positions,
      unique: track.unique,
      target: gapFocus === null ? mappedPosition(alignment, i + 1, position) : null,
    };
  }), [alignment, palette, project.candidates, position, trackNames, gapFocus]);
  const refPosition = activeCompare ? secondaryTracks[0]?.target ?? null : null;
  const uncertain = secondaryTracks.some(t => !t.unique);

  const domainBands = useMemo(
    () => (component.kind === 'AA' ? buildDomainBands(numbered, effectiveDiffPositions) : []),
    [component.kind, numbered, effectiveDiffPositions]
  );

  const liabilityHits = useMemo(
    () => {
      if (component.kind !== 'AA') return [];
      if (!isAtlas) return detectSequenceLiabilities(component.sequence, component.chainRole, scheme);
      // Never report a sequence motif across a missing segment.
      const first = numbered.find(r => r.chain && r.region !== 'Unassigned');
      if (!first?.chain) return [];
      const positions = new Set(numbered.filter(r => r.chain === first.chain && r.domainIndex === first.domainIndex && r.region !== 'Unassigned').map(r => r.seqPos));
      return detectSequenceLiabilities(component.sequence, first.chain === 'H' ? 'H' : 'L', scheme)
        .filter(hit => Array.from({ length: hit.endPos - hit.startPos + 1 }, (_, i) => hit.startPos + i).every(p => positions.has(p)&&
          (p===hit.startPos||!numbered[p-1].polymerPos||numbered[p-1].polymerPos===Number(numbered[p-2].polymerPos)+1)));
    },
    [component.kind, component.sequence, component.chainRole, scheme, isAtlas, numbered]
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
    () => {
      if (!activeCompare || component.kind !== 'AA') return [];
      const compareIsAtlas = atlasComponentIds.has(activeCompare.id);
      if (!isAtlas && !compareIsAtlas) return computeRegionIdentities(component, activeCompare, scheme);
      const right = compareIsAtlas ? atlasNumbering(project, activeCompare, scheme)
        : numberAntibodySequence(activeCompare.sequence, activeCompare.chainRole, scheme);
      return observedRegionIdentities(numbered, right);
    },
    [component, activeCompare, scheme, isAtlas, atlasComponentIds, project, numbered]
  );

  const compareNumbering = useMemo(() => {
    if (!activeCompare || activeCompare.kind !== 'AA') return [];
    return atlasComponentIds.has(activeCompare.id) ? atlasNumbering(project, activeCompare, scheme)
      : numberAntibodySequence(activeCompare.sequence, activeCompare.chainRole, scheme);
  }, [activeCompare, atlasComponentIds, project, scheme]);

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
    [component, propPh, isAtlas]
  );

  const primerMetrics = useMemo(() => isAtlas
    ? { tmC: null, length: 0, gcPct: null }
    : calculatePrimerTm(primerSeq), [primerSeq, isAtlas]);

  const restrictionHits = useMemo(
    () => (component.kind === 'DNA' ? findRestrictionSites(component.sequence, component.circular) : []),
    [component]
  );

  const restrictionByPos = useMemo(() => {
    const map = new Map<number, string[]>();
    if (component.kind !== 'DNA') return map;
    const len = component.sequence.length;
    for (const hit of restrictionHits) {
      for (let i = 0; i < hit.site.length; i++) {
        const p = ((hit.position - 1 + i) % len) + 1;
        const list = map.get(p) ?? [];
        if (!list.includes(hit.enzyme)) list.push(hit.enzyme);
        map.set(p, list);
      }
    }
    return map;
  }, [component.kind, component.sequence.length, restrictionHits]);

  const componentFeatures = component.features ?? [];
  const dnaFeaturesSorted = useMemo(
    () =>
      [...componentFeatures].sort(
        (a, b) => featurePriority(b.type) - featurePriority(a.type) || a.start - b.start
      ),
    [componentFeatures]
  );

  const primaryFeatureAtPos = useMemo(() => {
    const map = new Map<number, NonNullable<SequenceComponent['features']>[number]>();
    if (!showDomains || dnaFeaturesSorted.length === 0) return map;
    for (let pos = 1; pos <= component.sequence.length; pos++) {
      const hit = dnaFeaturesSorted.find((f) => isPosInFeature(f, pos));
      if (hit) map.set(pos, hit);
    }
    return map;
  }, [showDomains, dnaFeaturesSorted, component.sequence.length]);

  const activeFeature = useMemo(
    () => dnaFeaturesSorted.find((f) => isPosInFeature(f, position)),
    [dnaFeaturesSorted, position]
  );

  const codingComp = useMemo(() => {
    if (!component.linkedCodingComponentId) return undefined;
    return project.components.find((c) => c.id === component.linkedCodingComponentId);
  }, [project.components, component.linkedCodingComponentId]);

  const linkedProtComp = useMemo(() => {
    if (!component.linkedProteinComponentId) return undefined;
    return project.components.find((c) => c.id === component.linkedProteinComponentId);
  }, [project.components, component.linkedProteinComponentId]);

  const siteLabels=useMemo(()=>{
    const labels=new Map<number,string>();
    for(const f of chemistryView?.features??[])for(const pos of f.positions){
      labels.set(pos,[labels.get(pos),f.kind+' '+f.label].filter(Boolean).join(', '));
    }
    return labels;
  },[chemistryView?.features]);
  const interfaceSet = useMemo(
    () => new Set(interfaceSeqPositions ?? []),
    [interfaceSeqPositions]
  );

  const [showCaiNote,setShowCaiNote]=useState(false);
  const dnaStats = useMemo(() => {
    if (component.kind !== 'DNA') return null;
    const codingSequence = getCodingSequence(component);
    return { codingSequence, cai: codingSequence ? cai(codingSequence,species) : null };
  }, [component,species]);

  const codons=useMemo(()=>alignment.tracks.map(t=>translationTrack(t.component,project.components,scheme)),[alignment,project.components,scheme]);
  const dnaCursorMap=codons[0].get(position);
  const columns=useMemo(()=>{
    const map=new Map<number,number>();
    if(component.kind==='DNA')basePositions.forEach((p,i)=>{if(p)map.set(p,i)});
    return map;
  },[basePositions,component.kind]);
  const changes=useMemo(()=>alignment.tracks.map((track,index)=>{
    const found=new Map<number,string>();
    if(!index||!track.unique||!codons[index].size)return found;
    for(const [pos,left] of codons[0]){
      const column=columns.get(pos);
      if(column===undefined)continue;
      const right=codons[index].get(track.positions[column]??0);
      if(!right)continue;
      const change=substitution(left,right,columns,track.positions);
      if(change)found.set(column,change);
    }
    return found;
  }),[alignment,codons,columns]);
  const activeChange=changes.length===2?changes[1].get(columns.get(position)??-1):undefined;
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

  useEffect(() => {
    keyboardFocusPending.current = false;
  }, [component.id]);

  useEffect(() => {
    if (!keyboardFocusPending.current) return;
    keyboardFocusPending.current = false;
    seqBodyRef.current?.querySelector<HTMLButtonElement>(`[data-sequence-cell="${position}"]`)?.focus({ preventScroll: true });
  }, [position]);

  // Keep selected position visible inside sequenceBody (both axes) without scrolling outer page
  useEffect(() => {
    const container = seqBodyRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(gapFocus === null
      ? `[data-pos="${position}"]` : `[data-column="${gapFocus + 1}"]`);
    if (!target) return;
    const reveal=()=>{
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if(component.kind==='DNA'&&codons[0].has(position)){
        const top=target.querySelector('.aln-res')?.getBoundingClientRect().top??tRect.top;
        const start=Math.max(tRect.top,top-Math.max(0,cRect.height-(tRect.bottom-top)-3));
        if(start<cRect.top||tRect.bottom>cRect.bottom)container.scrollTop+=start-cRect.top-1;
      }else if (tRect.top < cRect.top + 28) {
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
    };
    reveal();
    if(component.kind!=='DNA')return;
    const observer=new ResizeObserver(reveal);
    observer.observe(container);
    return ()=>observer.disconnect();
  }, [position, component.id, alignment, gapFocus, zoomChunk,wrap,codons]);

  const stepDiff = (dir: -1 | 1) => {
    if (!alignment.diffColumns.size) return;
    const current = gapFocus ?? basePositions.indexOf(position);
    const diffs = [...alignment.diffColumns];
    if (dir === -1) diffs.reverse();
    const next = diffs.find(c => (c - current) * dir > 0) ?? diffs[0];
    const nextPos = basePositions[next];
    // An insertion has no base residue. Focus its column without changing the
    // selected molecule or inventing a coordinate for the structure viewer.
    setGapFocus(nextPos === null ? next : null);
    if (nextPos !== null) onChangePosition(nextPos);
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
    const svg = buildSequenceSvg(title, component.sequence, position, effectiveDiffPositions);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${component.id}-sequence.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveFasta = () => {
    const header = `${candidate?.label ?? component.candidateId} · ${component.label}`.replace(/[\r\n]/g, ' ');
    const lines = component.sequence.match(/.{1,60}/g) ?? [];
    const url = URL.createObjectURL(new Blob([`>${header}\n${lines.join('\n')}\n`], { type: 'text/plain' }));
    const a = (seqBodyRef.current?.ownerDocument ?? document).createElement('a');
    a.href = url;
    a.download = `${component.id}.fasta`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };


  const continuous=!wrap;
  const rowSize=continuous?Math.max(1,basePositions.length):zoomChunk;
  const sequenceRows = useMemo(() => {
    const seq = component.sequence.toUpperCase();
    const rows: Array<{ column: number; startPos: number | string; chars: string[] }> = [];
    for (let column = 0; column < basePositions.length;) {
      let end=Math.min(column+rowSize,basePositions.length);
      // Keep the active codon intact at a line break.
      while(end>column+1&&end<basePositions.length){
        const c=codons[0].get(basePositions[end]??0);
        if(!c||c!==codons[0].get(basePositions[end-1]??0))break;
        end--;
      }
      const positions = basePositions.slice(column,end);
      rows.push({
        column,
        startPos: positions.find(p => p !== null) ?? '–',
        chars: positions.map(p => p === null ? '-' : seq[p - 1]),
      });
      column=end;
    }
    return rows;
  }, [component.sequence, basePositions, rowSize,codons]);

  const queryTrackName = trackNames.get(component.id) ?? 'Query';
  const compareTrackName = trackNames.get(activeCompare?.id ?? '') ?? 'Ref';

  // Split bands at alignment gaps. Row fragments retain the full run length.
  const regionRuns = useMemo(() => {
    const spans: Array<{ start: number; length: number; label: string; cdr: boolean; domainIndex?: number }> = [];
    if (!showDomains || component.kind !== 'AA') return spans;
    for (let offset = 0; offset < basePositions.length; offset++) {
      const pos = basePositions[offset];
      const info = pos ? numbered[pos - 1] : undefined;
      if (!info || info.region === 'Unassigned') continue;
      const chain = info.chain ?? component.chainRole;
      const label = info.isCdr && (chain === 'H' || chain === 'L' || chain === 'K')
        ? info.region.replace('CDR', `CDR-${chain === 'H' ? 'H' : 'L'}`)
        : info.region;
      const previous = spans[spans.length - 1];
      if (previous && previous.start + previous.length === offset && previous.label === label &&
          previous.domainIndex === info.domainIndex) {
        previous.length++;
      } else spans.push({ start: offset, length: 1, label, cdr: info.isCdr, domainIndex: info.domainIndex });
    }
    return spans;
  }, [showDomains, component.kind, component.chainRole, basePositions, numbered]);

  const handleSectionKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target !== e.currentTarget && !target.dataset.sequenceCell) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.max(1, Math.min(component.sequence.length, position + (e.key === 'ArrowLeft' ? -1 : 1)));
      setGapFocus(null);
      if (next !== position) {
        keyboardFocusPending.current = true;
        onChangePosition(next, e.shiftKey ? rangeAnchor ?? position : undefined);
      }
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
        <h1 id="sequencesTitle"><AlignLeft className="pane-symbol" size={15} aria-hidden="true"/>
          Sequences{' '}
          <small>
            {queryTrackName} · {component.label} ({component.sequence.length})
          </small>
        </h1>
        {differences}
        {!isAtlas && onOpenInDesign && <button
          type="button"
          className="btn-ghost"
          onClick={() => onOpenInDesign(component.id)}
        >
          Design ↗
        </button>}
        <button type="button" className="btn-ghost" title="Export the active sequence only" onClick={handleSaveSvg}>
          SVG
        </button>
        <button onClick={()=>setWrap(!wrap)} title="Wrap sequence lines" aria-pressed={wrap}><WrapText className="tool-symbol" aria-hidden="true"/>Wrap</button>
        <PaneActions id="sequences" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
          onExport={handleSaveFasta} exportLabel="Save active sequence FASTA" disabled={!component.sequence} />
      </div>

      {/* Primary Sequence Mode & Controls Bar */}
      <div className="strip sequence-control-bar">
        <div className="seg-group sequence-mode" role="group" aria-label="Sequence view mode">
          <button
            type="button"
            id="modeSingleBtn"
            aria-pressed={effectiveViewMode === 'single'}
            onClick={() => setViewMode('single')}
            title="Annotation-focused view for one sequence (switch sequences via selector)"
          >
            Single
          </button>
          <button
            type="button"
            id="modeAlignBtn"
            disabled={compareChoices.length === 0}
            aria-pressed={effectiveViewMode === 'align'}
            onClick={() => setViewMode('align')}
            title={
              compareChoices.length > 0
                ? 'Alignment view comparing same-type chains'
                : 'No comparable chain (same type/chain role) available in this project'
            }
          >
            Align
          </button>
        </div>

        {effectiveViewMode === 'single' ? (
          <select
            id="seqSelect"
            aria-label="Active sequence"
            value={component.id}
            onChange={(e) => onSelectComponent?.(e.target.value)}
            className="sequence-target-select"
          >
            {project.components.map((c) => {
              const candLabel = trackNames.get(c.id);
              return (
                <option key={c.id} value={c.id}>
                  {isAtlas?c.label.slice(-1)+' · '+candidateLabel(c):shortTrackNames.get(c.id) ?? candLabel} · {c.label} ({c.kind})
                </option>
              );
            })}
          </select>
        ) : (
          <>
            <select
              id="compareSelect"
              title={activeCompare?candidateLabel(activeCompare)+' · '+activeCompare.label:'Choose comparison'}
              aria-label="Compare sequence"
              value={activeCompare?.id ?? ''}
              onChange={(e) => onChangeCompare(e.target.value)}
              className="sequence-target-select"
            >
              <option value="">Compare with…</option>
              {compareChoices.map((c) => {
                const candLabel = trackNames.get(c.id);
                return (
                  <option key={c.id} value={c.id}>
                    {isAtlas?c.label.slice(-1)+' · '+candidateLabel(c):shortTrackNames.get(c.id) ?? candLabel} · {c.label}
                  </option>
                );
              })}
            </select>

            {activeCompare && onSwapCompare && (
              <button
                type="button"
                id="swapCompareBtn"
                className="btn-ghost !px-1.5"
                disabled={refPosition === null}
                onClick={() => refPosition !== null && onSwapCompare(refPosition)}
                aria-label="Swap active and reference sequences"
                title={refPosition === null ? 'No unique aligned residue' : `Swap ${queryTrackName} and ${compareTrackName}`}
              >
                ⇄
              </button>
            )}

            {activeCompare && (
              <button
                type="button"
                id="inspectReferenceBtn"
                className="btn-ghost !px-1.5"
                aria-pressed={inspectedReferenceActive}
                disabled={!inspectedReferenceActive && refPosition === null}
                onClick={() => onInspectAlignedReference(refPosition)}
                title={inspectedReferenceActive ? 'Return to active candidate in 3D'
                  : refPosition === null ? 'No unique aligned residue'
                  : `Inspect compared structure (${compareTrackName} · ${refPosition})`}
              >
                {inspectedReferenceActive?'↩ ':'3D → '}{shortTrackNames.get(activeCompare.id)??compareTrackName}
              </button>
            )}

            {!isAtlas && stackCount >= 3 && (
              <button
                type="button"
                id="stackAlignBtn"
                aria-pressed={effectiveStackMode}
                onClick={() => setStackMode((p) => !p)}
                title={`Stack ${stackCount} of ${compareChoices.length + 1} comparable ${component.chainRole ?? component.kind} sequences`}
              >
                Stack {stackCount}{compareChoices.length >= 24 ? `/${compareChoices.length + 1}` : ''}
              </button>
            )}

            {alignment.error && <small role="status">{alignment.error}</small>}
            {uncertain && <small className="sequence-uncertain" role="status">Ambiguous alignment</small>}
            {gapFocus !== null && <small role="status">Base gap</small>}
            {alignment.diffColumns.size > 0 && (
              <div className="seg-group sequence-diff-step" title="Different columns, including insertions and deletions">
                <button
                  type="button"
                  aria-label="Previous difference"
                  onClick={() => stepDiff(-1)}
                >
                  ‹
                </button>
                <span className="px-1.5 text-[11px] font-semibold text-[var(--diff-mark)] tabular-nums">
                  {alignment.diffColumns.has(gapFocus ?? basePositions.indexOf(position))
                    ? ([...alignment.diffColumns].indexOf(gapFocus ?? basePositions.indexOf(position))+1)+' / '
                    : ''}{alignment.diffColumns.size} Δ
                </span>
                <button
                  type="button"
                  aria-label="Next difference"
                  onClick={() => stepDiff(1)}
                >
                  ›
                </button>
              </div>
            )}
          </>
        )}

        <input
          id="pos"
          type="search"
          placeholder="Find / #pos"
          aria-label="Find motif or position"
          className="sequence-search"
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

        <ChemistryPicker view={chemistryView} jump={onChangePosition}/>
        <div className="seg-group sequence-view-tools">
          {(!isAtlas||domainBands.length>0) && ((component.kind === 'AA' && (component.sequence.length >= 70 || componentFeatures.length > 0)) ||
            (component.kind === 'DNA' && (componentFeatures.length > 0 || restrictionHits.length > 0))) && (
            <button
              type="button"
              id="toggleDomainsBtn"
              aria-pressed={showDomains}
              onClick={onToggleDomains}
              title={
                component.kind === 'DNA'
                  ? 'Show annotated plasmid features and restriction cut sites'
                  : 'Show IMGT/Kabat CDR & framework regions and domain tags'
              }
            >
              Regions
            </button>
          )}
          <button type="button" className="sequence-tools-toggle"
            title="Sequence tools and details"
            aria-controls="sequenceTools" aria-expanded={showSequenceTools}
            onClick={() => setShowSequenceTools(open => !open)}>
            More <span aria-hidden="true">{showSequenceTools ? '▴' : '▾'}</span>
          </button>
        </div>
        <div id="sequenceTools" hidden={!showSequenceTools}>
          <div className="seg-group">
            {component.kind === 'AA' && component.sequence.length >= 70 && (!isAtlas || numbered.some(r => r.region !== 'Unassigned')) && (
              <button
                type="button"
                aria-pressed={showRisks}
                onClick={() => setShowRisks((p) => !p)}
                title="Flag chemical instability motifs (deamidation NG/NS, isomerization DG, N-glycosylation, unpaired Cys)"
              >
                Risk{liabilityHits.length > 0 ? ` ${liabilityHits.length}` : ''}
              </button>
            )}
            {effectiveViewMode === 'align' && activeCompare && component.kind === 'AA' && (
              <button
                type="button"
                aria-pressed={showIdentityTable}
                onClick={() => setShowIdentityTable((p) => !p)}
                title="Region-by-region % sequence identity breakdown"
              >
                % ID
              </button>
            )}
            <button
              type="button"
              aria-pressed={showProperties}
              onClick={() => setShowProperties((p) => !p)}
              title={
                component.kind === 'AA'
                  ? 'Calculated molecular weight, isoelectric point (pI), net charge, and hydrophobicity'
                  : 'Calculate DNA primer annealing melting temperature (Tm)'
              }
            >
              Props
            </button>
            {component.kind === 'DNA' && (
              <button
                type="button"
                aria-pressed={showMap}
                onClick={() => setShowMap((p) => !p)}
                title="Circular/linear plasmid feature map and restriction cut sites"
              >
                Map
              </button>
            )}
          </div>
          {effectiveViewMode === 'align' && <>
            {activeCompare && <button type="button" aria-label="Sequence comparison evidence"
              aria-expanded={showComparisonEvidence} onClick={() => setShowComparisonEvidence(v => !v)}>
              {component.sequence.toUpperCase() === activeCompare.sequence.toUpperCase()
                ? 'Full record equal' : 'Full record differs'}
            </button>}
            {alignment.method && (
              <details className="sequence-alignment-info">
                <summary title="Alignment method and uncertainty" aria-label="Alignment method">ⓘ</summary>
                <div>{alignment.method}{uncertain ? ' · Multiple optimal paths' : ''}{gapFocus !== null ? ' · Base gap' : ''}
                  <p>{isAtlas || (activeCompare && atlasComponentIds.has(activeCompare.id))
                    ? 'Coordinate sequences use pairwise alignment (+2 match, −1 mismatch, −5 gap open, −1 extend). IMGT/Kabat annotations do not alter the fit.'
                    : 'Shared domains use chain and scheme positions. Unnumbered spans use independent global pairs to the first row (+2 match, −1 mismatch, −5 gap open, −1 extend).'}</p>
                </div>
              </details>
            )}
          </>}
          <details className="sequence-identity-details">
            <summary aria-label="Full sequence and candidate identities">Names</summary>
            <div>
              <strong>Active</strong>
              <span>{candidateLabel(component)} · {component.label}</span>
              <small>{component.candidateId} · {component.id}</small>
              {activeCompare && <>
                <strong>Compare</strong>
                <span>{candidateLabel(activeCompare)} · {activeCompare.label}</span>
                <small>{activeCompare.candidateId} · {activeCompare.id}</small>
              </>}
            </div>
          </details>
        </div>
      </div>

      {effectiveViewMode === 'align' && activeCompare && showComparisonEvidence &&
        <SequenceComparisonEvidence alignment={alignment} position={position}
          gapColumn={gapFocus} leftNumbering={numbered} rightNumbering={compareNumbering} scheme={scheme}
          regionalAvailable={regionRows.length > 0} observed={isAtlas || atlasComponentIds.has(activeCompare.id)} />}

      {/* Slim Region & Feature Strip for AA */}
      {isAtlas&&!domainBands.length&&<small className="unassigned-domain">IMGT / Kabat · no verified complete domain · check SEQRES and missing sites</small>}
      {(!isAtlas||domainBands.length>0) && component.kind === 'AA' &&
          (component.kind === 'AA' ||
          (showDomains && (domainBands.length > 0 || componentFeatures.length > 0)) ||
          (codingComp && onJumpToLinkedDna) ||
          activeCompare ||
          activeAaCodon ||
          activeNumbered) && (
          <div id="numberingPanel" className={"domain-strip sequence-detail-bar"+(isAtlas?" coordinate-numbering":"")}>
            <select
              aria-label="Color scheme"
              value={aaColorMode}
              onChange={(e) => setAaColorMode(e.target.value as AaColorMode)}
              title="Color residues by CDR, chemistry, Kyte–Doolittle hydropathy, or charge"
            >
              <option value="cdrs">CDRs</option>
              <option value="chemistry">Chemistry</option>
              <option value="hydropathy">Water-repelling</option>
              <option value="charge">Charge</option>
            </select>
            {showDomains && domainBands.length > 0 && (
              <>
                <NumberingSwitch scheme={scheme} change={onChangeScheme}/>
                <div className="seg-group" role="group" aria-label="Antibody regions">
                  {domainBands.map((band) => {
                    const isActive =
                      position >= band.startSeqPos && position <= band.endSeqPos;
                    return (
                      <button
                        ref={el=>{if(el&&isActive&&el.parentElement){
                          const box=el.parentElement;
                          const left=el.getBoundingClientRect().left-box.getBoundingClientRect().left;
                          if(left<0||left+el.offsetWidth>box.clientWidth)box.scrollLeft+=left-box.clientWidth/2+el.offsetWidth/2;
                        }}}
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

            {showDomains && effectiveViewMode === 'single' && componentFeatures.length > 0 && (
              <div className="seg-group" role="group" aria-label="Sequence features">
                {componentFeatures.map((f) => {
                  const isActiveFeat = isPosInFeature(f, position);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={isActiveFeat}
                      className="text-[10.5px] !py-0.5 !px-1.5"
                      title={`${f.label} (${f.type}: ${f.start}..${f.end})`}
                      onClick={() => onChangePosition(f.start)}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            )}

            <span className="text-[11px] font-mono font-semibold text-[var(--secondary)] tabular-nums ml-1">
              {activeResidue}
              {position}
              {activeAaCodon ? ` · ${activeAaCodon}` : ''}
              {activeNumbered?.schemePos ? ` · ${scheme==='kabat'?'Kabat':'IMGT'} ${activeNumbered.schemePos}` : isAtlas?' · —':''}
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
            </div>
          </div>
        )}

      {/* DNA Feature Strip + Reverse Codon→AA Jump */}
      {component.kind === 'DNA' && (
        <div id="dnaFeatureStrip" className="domain-strip text-[11px] tabular-nums text-[var(--secondary)]">
          <span className="font-mono font-semibold text-[var(--ink)]">
            {activeResidue}
            {position}
          </span>
          {dnaCursorMap ? (
            <span className="font-mono">
              · {dnaCursorMap.codon}→{dnaCursorMap.aa}
              {dnaCursorMap.aaPos}{dnaCursorMap.region&&' · '+dnaCursorMap.region}
              {activeChange&&' · '+activeChange}
            </span>
          ) : activeFeature ? (
            <span>· {activeFeature.label}</span>
          ) : linkedProtComp ? (
            <span>· Non-coding flank</span>
          ) : null}
          {dnaStats && (
            <span className="font-mono">
              <GcReadout scope="Full" sequence={component.sequence}/>{' · '}
              {dnaStats.codingSequence&&<><GcReadout scope="CDS" sequence={dnaStats.codingSequence}/>{' · '}</>}
              <GcReadout scope="Local" fractional sequence={gcWindow(component.sequence,position,component.circular,gcWidth)}/>{' · '}
              <button type="button" className="metric-number" aria-expanded={showCaiNote} onClick={()=>setShowCaiNote(!showCaiNote)}>
                CAI {dnaStats.cai?.toFixed(3) ?? '—'}{showCaiNote&&<small> · {species} · Kazusa {dnaStats.cai==null?(dnaStats.codingSequence?' · No usable CDS':' · No verified CDS'):''}</small>}
              </button>
            </span>
          )}

          {showDomains&&!!(componentFeatures.length||restrictionHits.length)&&<details className="dna-sites">
            <summary>Features</summary>
          {showDomains && componentFeatures.length > 0 && (
            <div className="seg-group" role="group" aria-label="DNA features">
              {componentFeatures.map((f) => {
                const isActiveFeat = isPosInFeature(f, position);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={isActiveFeat}
                    className="text-[10.5px] !py-0.5 !px-1.5"
                    title={`${f.label} (${f.type}: ${f.start}..${f.end}${f.strand === -1 ? ' −' : f.strand===1?' +':' ?'})`}
                    onClick={() => onChangePosition(f.start)}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}

          {showDomains && restrictionHits.length > 0 && (
            <div className="seg-group" role="group" aria-label="Restriction cut sites">
              {restrictionHits.slice(0, 6).map((hit) => (
                <button
                  key={`${hit.enzyme}-${hit.position}`}
                  type="button"
                  aria-pressed={position >= hit.position && position < hit.position + hit.site.length}
                  className="text-[10.5px] !py-0.5 !px-1.5"
                  title={`${hit.enzyme} (${hit.site}) at ${hit.position} bp`}
                  onClick={() => onChangePosition(hit.position)}
                >
                  {hit.enzyme} {hit.position}
                </button>
              ))}
            </div>
          )}

          </details>}
          {linkedProtComp && onJumpToLinkedProtein && (
            <button
              type="button"
              id="jumpToProteinBtn"
              className="ml-auto text-[11px] font-sans"
              onClick={() => onJumpToLinkedProtein(position)}
              title={
                dnaCursorMap
                  ? `Jump to ${linkedProtComp.label} ${dnaCursorMap.aa}${dnaCursorMap.aaPos}`
                  : `Jump to ${linkedProtComp.label}`
              }
            >
              AA ↗
            </button>
          )}
        </div>
      )}

      {continuous&&<SequenceWindow key={component.id} body={seqBodyRef} columns={basePositions.length}
        selected={basePositions.indexOf(position)} diffs={alignment.diffColumns}/>}
      <div id="sequenceBody" ref={seqBodyRef}>
        {/* Identity Breakdown Table */}
        {showRisks && isAtlas && <small role="status">{numbered.some(r => r.region !== 'Unassigned')
          ? 'Observed variable domain · motif flags only' : 'Risk flags unavailable · no complete coordinate-mapped variable domain'}</small>}
        {showIdentityTable && activeCompare && regionRows.length === 0 && (
          <small role="status">Regional identity unavailable · no shared numbered domain</small>
        )}
        {showIdentityTable && activeCompare && regionRows.length > 0 && (
          <div className="panel-box overflow-auto">
            {(isAtlas || atlasComponentIds.has(activeCompare.id)) && <small>Shared numbered positions · unpaired positions excluded from % ID</small>}
            <table className="w-full text-[11.5px] border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--secondary)]">
                  <th className="py-1 px-2 text-left">Region</th>
                  <th className="py-1 px-2 text-right">{isAtlas || atlasComponentIds.has(activeCompare.id) ? 'Paired' : 'Len'}</th>
                  <th className="py-1 px-2 text-right">Match</th>
                  <th className="py-1 px-2 text-right">Diff</th>
                  <th className="py-1 px-2 text-right">Unpaired</th>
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
                    <td className="py-1 px-2 text-right">{r.gaps}</td>
                    <td className="py-1 px-2 text-right font-semibold">{isAtlas || atlasComponentIds.has(activeCompare.id) ? (r.length ? `${r.identityPct}%` : '—') : `${r.identityPct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Properties Panel */}
        {showProperties && (
          <div id="propertiesPanel" className="panel-box">
            {isAtlas&&<small>Observed chain · {component.sequence.length} aa</small>}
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
                  <div title="Molecular weight of the displayed amino-acid sequence">
                    <dt>Mol. Weight (MW)</dt>
                    <dd>{proteinProps.molecularWeightDa.toLocaleString()} Da</dd>
                  </div>
                  <div title="Isoelectric point: pH where this chain carries zero net electrical charge">
                    <dt>Isoelectric Pt (pI)</dt>
                    <dd>{proteinProps.theoreticalPi === null ? '—' : proteinProps.theoreticalPi.toFixed(2)}</dd>
                  </div>
                  <div title="Net electrostatic charge at the chosen pH">
                    <dt>Net Charge</dt>
                    <dd>
                      {proteinProps.netCharge > 0 ? '+' : ''}{proteinProps.netCharge.toFixed(2)}
                    </dd>
                  </div>
                  <div title="Kyte-Doolittle average water-repelling score (GRAVY: higher = more hydrophobic / aggregation-prone)">
                    <dt>Hydrophob. (GRAVY)</dt>
                    <dd>{proteinProps.gravy.toFixed(3)}</dd>
                  </div>
                  <div title="Molar UV absorbance coefficient at 280 nm assuming disulfide-paired Cys">
                    <dt>UV Extinct. ε280</dt>
                    <dd>{proteinProps.extinctionCystine.toLocaleString()}</dd>
                  </div>
                  <div title="Kyte-Doolittle residue hydrophobicity at cursor (>0 water-repelling, <0 water-loving)">
                    <dt>Pos {position} Hydrophob.</dt>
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
                  aria-label="Primer sequence"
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
                    <circle cx={x} cy={y} r="4.5" fill="var(--diff-mark)" stroke="var(--surface)" strokeWidth="1.2" />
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
                        ({f.strand === -1 ? '−' : f.strand===1?'+':'?'})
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

        {residueRange && (
          <div className="sequence-range-readout" role="status">
            {component.kind==='DNA'&&<><GcReadout scope="Selected" sequence={component.sequence.slice(Math.min(residueRange.anchor,residueRange.end)-1,Math.max(residueRange.anchor,residueRange.end))}/>{' · '}</>}
            Selected {component.kind === 'AA' ? 'residues' : 'bases'} {Math.min(residueRange.anchor, residueRange.end)}–{Math.max(residueRange.anchor, residueRange.end)}
            {' '}· {Math.abs(residueRange.end - residueRange.anchor) + 1} {component.kind === 'AA' ? 'aa' : 'nt'}
          </div>
        )}
        {/* Alignment tracks */}
        <div className="aln-grid">
          {sequenceRows.map((row) => {
            const blocks = [{ offset: 0, chars: row.chars }];
            const end=row.column+row.chars.length;
            const shown=codons.map((map,i)=>map.size>0&&alignment.tracks[i].positions.slice(row.column,end).some(p=>map.has(p??0)));
            const translationCell=(i:number,col:number)=>{
              if(!shown[i])return null;
              const track=alignment.tracks[i],map=codons[i];
              const residue=(n:number)=>map.get(track.positions[n]??0);
              const c=residue(col);
              if(!c||col>row.column&&residue(col-1)===c)return <span className="aa-spacer"/>;
              let stop=col+1;
              while(stop<end&&residue(stop)===c)stop++;
              const span=stop-col;
              const selected=i===0?c===dnaCursorMap:track.unique&&c===residue(columns.get(position)??-1);
              const change=changes[i|| (changes.length===2?1:0)].get(col);
              const label=[c.codon+' → '+c.aa+c.aaPos,c.region,'nt '+c.positions.join(', '),change,c.reverse?'reverse':''].filter(Boolean).join(' · ');
              const target=track.positions[col]!;
              return <span className="aa-spacer"><button type="button" className="translation-cell"
                data-region={c.region} data-change={change} data-aa={c.aaPos} data-track={i}
                style={{width:'calc('+span+' * var(--sequence-cell-width))'}}
                aria-label={label} title={label} aria-pressed={selected}
                disabled={i>0&&!onSelectComponent}
                onClick={()=>{setGapFocus(null);if(i)onSelectComponent?.(track.component.id,target);else onChangePosition(target)}}>
                {c.aa}{span>1&&(selected||c.aaPos%10===0)&&<small>{c.aaPos}</small>}
              </button></span>;
            };
            const gutter=(i:number)=>shown[i]?<div className="aa-gutter">AA {codons[i].values().next().value?.reverse?'←':'→'}</div>:null;
            return (
              <div key={row.column} className="aln-row">
                {/* Left Track Label Gutter */}
                <div className="aln-gutter">
                  {showDomains && component.kind === 'AA' && (!isAtlas||domainBands.length>0) && <div className="sequence-band-gutter" aria-hidden="true" />}
                  <div className="aln-gutter-ruler">{row.startPos}</div>
                  <div className="aln-track-label" title={`${candidate?.label ?? queryTrackName} · ${component.label}`}>
                    <span className="swatch" style={{ background: candidateColor }} />
                    <span className="truncate sequence-long-name">{queryTrackName}</span>
                    <span className="truncate sequence-short-name">{shortTrackNames.get(component.id) ?? queryTrackName}</span>
                  </div>
                  {gutter(0)}
                  {secondaryTracks.map((track,i) => (
                    <React.Fragment key={track.comp.id}><button
                      key={track.comp.id}
                      type="button"
                      className="aln-track-label is-ref is-clickable"
                      disabled={track.target === null && (effectiveStackMode || !inspectedReferenceActive)}
                      onClick={() => effectiveStackMode && track.target !== null
                        ? onSelectComponent?.(track.comp.id, track.target)
                        : onInspectAlignedReference(track.target)}
                      title={`${track.fullLabel} · ${track.comp.label} · ${track.target ?? 'No unique aligned residue'}`}
                    >
                      <span className="swatch" style={{ background: track.color }} />
                      <span className="truncate sequence-long-name">{track.candLabel}</span>
                      <span className="truncate sequence-short-name">{shortTrackNames.get(track.comp.id) ?? track.candLabel}</span>
                    </button>{gutter(i+1)}</React.Fragment>
                  ))}
                </div>

                {/* Aligned 10-residue blocks */}
                <div className="aln-blocks">
                  <div className="sequence-aligned-row">
                    {showDomains && component.kind === 'AA' && (!isAtlas||domainBands.length>0) && (
                      <div className="sequence-region-bands" style={{ gridTemplateColumns: `repeat(${row.chars.length}, var(--sequence-cell-width))` }}>
                        {regionRuns.filter(span => span.start < row.column + row.chars.length && span.start + span.length > row.column).map(span => {
                          const start = Math.max(span.start, row.column);
                          const length = Math.min(span.start + span.length, row.column + row.chars.length) - start;
                          return <span key={span.start} className={`sequence-region-band ${span.cdr ? 'is-cdr-band' : 'is-fr-band'}`}
                            style={{ gridColumn: `${start - row.column + 1} / span ${length}` }}
                            title={`${span.label} · ${span.length} aa`}
                            aria-label={`${span.label}, ${span.length} amino acids`}>
                            {length >= 6 ? `${span.label} (${span.length} aa)`
                              : length >= (span.cdr ? 5 : 4) ? `${span.label} (${span.length})`
                                : length >= 3 ? span.label : ''}
                          </span>;
                        })}
                      </div>
                    )}
                  {blocks.map((block) => (
                    <div key={block.offset} className="aln-block">
                      {block.chars.map((ch, bIdx) => {
                        const column = row.column + block.offset + bIdx;
                        const pos = basePositions[column] ?? 0; // 0 is never a selectable record position
                        const numInfo = numbered[pos - 1];
                        const isRowStart = block.offset === 0 && bIdx === 0;
                        const isSelected = pos > 0 && pos === position;
                        const isDiff = alignment.diffColumns.has(column);
                        const isMotif = motifHitPositions.has(pos);
                        const comparePos = secondaryTracks.length === 1 ? secondaryTracks[0].positions[column] : null;
                        const compareCh = comparePos ? secondaryTracks[0].comp.sequence[comparePos - 1].toUpperCase() : null;
                        const dnaFeat = component.kind === 'DNA' ? primaryFeatureAtPos.get(pos) : undefined;
                        const prevDnaFeat =
                          component.kind === 'DNA' && pos > 1
                            ? primaryFeatureAtPos.get(pos - 1)
                            : undefined;
                        const isDnaFeatStart =
                          Boolean(dnaFeat) && (isRowStart || prevDnaFeat?.id !== dnaFeat?.id);
                        const dnaTone = dnaFeat ? featureToneClass(dnaFeat.type) : '';
                        const resiteList = component.kind === 'DNA' && showDomains ? restrictionByPos.get(pos) : undefined;
                        const aaCls =
                          component.kind === 'AA'
                            ? getAaColorClass(ch, aaColorMode, Boolean(numInfo?.isCdr))
                            : dnaTone;
                        const riskHits = showRisks ? liabilityByPos.get(pos) : undefined;
                        const isRisk = Boolean(riskHits && riskHits.length > 0);
                        const isIface = component.kind === 'AA' && interfaceSet.has(pos);
                        const deltaTag = isDiff && pos && compareCh && !uncertain
                          ? ` · Δ ${compareCh}→${ch}${component.kind === 'AA' ? ' (' + describeMutationDelta(compareCh, ch) + ')' : ''}`
                          : '';
                        const riskTag =
                          riskHits && riskHits.length > 0
                            ? ` · ${riskHits.map((h) => `${h.label} (${h.motif})`).join(', ')}`
                            : '';
                        const featTag = dnaFeat ? ` · ${dnaFeat.label} (${dnaFeat.type})` : '';
                        const resiteTag =
                          resiteList && resiteList.length > 0 ? ` · Cut: ${resiteList.join(', ')}` : '';
                        const gapBefore=pos>1&&numInfo?.polymerPos&&numbered[pos-2]?.polymerPos
                          ?numInfo.polymerPos-numbered[pos-2].polymerPos!-1:0;
                        const siteLabel=siteLabels.get(pos);
                        const ifaceTag = (gapBefore>0?' · '+gapBefore+' unobserved before':'')+(isIface ? ' · Interchain contact' : '')+(siteLabel?' · '+siteLabel:'');
                        const showTick = pos > 0 && pos % 10 === 0;
                        const inRange = Boolean(pos && residueRange &&
                          pos >= Math.min(residueRange.anchor, residueRange.end) &&
                          pos <= Math.max(residueRange.anchor, residueRange.end));

                        return (
                          <div
                            key={column}
                            data-column={column + 1}
                            data-missing={gapBefore>0?gapBefore:undefined}
                            data-pos={pos || undefined}
                            style={gapFocus === column ? { outline: '2px solid var(--pick)' } : undefined}
                            className={`aln-col ${isSelected ? 'is-selected' : ''} ${
                              isDiff ? 'is-diff-col' : ''
                            }`}
                          >
                            {/* Clean 10-residue Ruler + continuous CDR or DNA Feature bar */}
                            <div className="aln-ruler-cell">
                              {dnaFeat && (
                                <span className={`aln-feat-bar ${dnaTone}`}>
                                  {isDnaFeatStart && (
                                    <span className={`aln-feat-tag ${dnaTone}`}>
                                      {dnaFeat.label}
                                    </span>
                                  )}
                                </span>
                              )}
                              {showTick && <span className="aln-tick-num">{pos}</span>}
                            </div>

                            {/* Primary Sequence Cell */}
                            <button
                              type="button"
                              data-triplet={dnaCursorMap&&codons[0].get(pos)===dnaCursorMap?true:undefined}
                              data-sequence-cell={pos || undefined}
                              className={`aln-res ${aaCls} ${isDiff ? 'is-diff' : ''} ${inRange ? 'is-range-selected' : ''} ${
                                isMotif ? 'is-motif' : ''
                              } ${isRisk ? 'is-risk' : ''} ${
                                resiteList && resiteList.length > 0 ? 'is-resite' : ''
                              } ${isIface ? 'is-iface' : ''} ${siteLabel?'chem-site':''}`}
                              aria-pressed={isSelected ? 'true' : undefined}
                              aria-label={pos ? `${queryTrackName} ${ch}${pos}${siteLabel?', '+siteLabel:''}${isDiff ? ', aligned difference' : ''}${inRange ? ', in selected range' : ''}` : 'Alignment gap'}
                              title={
                                !pos ? `${queryTrackName} · gap` : numInfo?.schemePos
                                  ? `${queryTrackName} ${ch}${pos} · ${scheme.toUpperCase()} ${numInfo.schemePos} (${numInfo.region})${ifaceTag}${deltaTag}${riskTag}`
                                  : `${queryTrackName} ${ch}${pos}${featTag}${resiteTag}${ifaceTag}${deltaTag}${riskTag}`
                              }
                              disabled={!pos}
                              onClick={(e) => {
                                setGapFocus(null);
                                onChangePosition(pos, e.shiftKey ? rangeAnchor ?? position : undefined);
                              }}
                            >
                              {ch}
                              {component.kind==='AA' && isDiff && <span className="sequence-diff-dot" aria-hidden="true" />}
                            </button>

                            {translationCell(0,column)}
                            {/* Compared / Stacked Reference Tracks */}
                            {secondaryTracks.map((track,i) => {
                              const trackPos = track.positions[column];
                              const mappedCh = trackPos === null ? '-' : track.comp.sequence[trackPos - 1].toUpperCase();
                              const isTrackDiff = mappedCh !== ch;
                              let detail = '';
                              if (isTrackDiff && trackPos === null) detail = ` · deletion of ${ch}${pos}`;
                              else if (isTrackDiff && !pos) detail = ' · insertion';
                              else if (isTrackDiff && track.unique) detail = ` · Δ ${mappedCh}→${ch}`;
                              return (
                                <React.Fragment key={track.comp.id}><button
                                  key={track.comp.id}
                                  type="button"
                                  className={`aln-ref ${isTrackDiff ? 'is-diff' : ''}`}
                                  aria-label={`${track.fullLabel} · ${trackPos === null ? 'alignment gap' : mappedCh + trackPos}${isTrackDiff ? ', aligned difference' : ''}`}
                                  title={`${track.fullLabel} · ${track.comp.label} · ${trackPos === null ? 'gap' : mappedCh + trackPos}${detail}`}
                                  disabled={trackPos === null || !onSelectComponent}
                                  onClick={() => trackPos !== null && onSelectComponent?.(track.comp.id, trackPos)}
                                >
                                  {component.kind==='DNA'||isTrackDiff || trackPos === null ? mappedCh : '·'}
                                  {component.kind==='AA' && isTrackDiff && <span className="sequence-diff-dot" aria-hidden="true" />}
                                </button>{translationCell(i+1,column)}</React.Fragment>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  </div>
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
