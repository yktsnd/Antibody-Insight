import {Box, ChevronDown, RotateCcw, Scan, ScanLine, Crosshair} from 'lucide-react';
import type {SapTask,SapReply} from '../../domain/sapDisplay.worker';
import {atlasNumbering,elementColor,residueAtoms} from '../../domain/residueInspection';
import { atlasRole, contactOptions } from '../../domain/atlasCatalog';
import { coordinateSource } from '../../domain/coordinateSource';
import type { PanelCapture } from '../../domain/observationCard';
import { atlasColor, authorNumberJump, alignedObservedPairs } from '../../domain/atlas';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as $3Dmol from '3dmol';
import { Network } from 'lucide-react';
import { getCandidatePalette } from './AntibodiesPane';
import { PaneActions } from './PaneActions';
import { ContactComparisonEvidence, FitComparisonEvidence } from './ComparisonEvidence';
import { contactEvidence, fitRowKey } from '../../domain/comparisonEvidence';
import './SequenceStructurePane.css';
import './StructureFocus.css';
import {

  findInterfaceContacts,
  mapSequenceToPdb,
  parsePdbText,
  superposePdbStructures,
  type InterfaceContact,
  type FitCorrespondence,
  type ParsedPdbStructure,
  type SequenceToPdbMapping,
} from '../../domain/structuralAlignment';
import { boundStructure } from '../../domain/candidateSelection';
import { structureOriginLabel } from '../../domain/webviewData';
import { alignSequences, mappedPosition, comparisonReadout } from '../../domain/alignment';
import {
  KD_HYDROPATHY,
  numberAntibodySequence,
} from '../../domain/sequenceTools';
import type {
  NumberingScheme,
  ProjectDataset,
  SequenceComponent,
  StructureBinding,
  StructureColorMode,
  StructureRepresentation,
} from '../../domain/webviewTypes';

import type { OverlayView } from '../../domain/workspaceSelection';

import {sceneColors,type AtlasLayer} from '../../domain/atlasScene';
const emptyLayers:AtlasLayer[]=[];
import {chemistry,type Feature} from '../../domain/chemistry';
import {ChemistryPicker,type ChemistryView} from '../../ChemistryPicker';

interface StructuresPaneProps {
  focusLink?:string;
  referencePartner?:string;
  chemistryView:ChemistryView;
  onFeatures:(features:Feature[])=>void;
  layers?:AtlasLayer[];
  captureRef?: React.Ref<PanelCapture>;
  project: ProjectDataset;
  component: SequenceComponent;
  compareComponent?: SequenceComponent;
  atlasComparison?: boolean;
  editableComparison?: boolean;
  position: number;
  dnaPosition?: number;
  rangeAnchor?: number;
  scheme: NumberingScheme;
  theme: 'light' | 'dark';
  overlayView?: OverlayView;
  onOverlayChange: (view: OverlayView) => void;
  isMaximized: boolean;
  onChangePosition: (pos: number) => void;
  onChangeChain?: (componentId: string) => void;
  onToggleOverlay: () => void;
  onOpenStructureValues: (binding: StructureBinding, sapTotal?: number) => void;
  onOpenImport?: () => void;
  onToggleMaximize: () => void;
  onInterfaceSeqPositionsChange?: (positions: number[]) => void;
  onStructureContext?: (text: string) => void;
}

function colorForValue(t: number): string {
  // Normalized t in [0, 1]: cool teal-blue -> pale grey -> warm amber
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.5) {
    const f = clamped * 2;
    const r = Math.round(92 + (224 - 92) * f);
    const g = Math.round(165 + (230 - 165) * f);
    const b = Math.round(208 + (231 - 208) * f);
    return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
  }
  const f = (clamped - 0.5) * 2;
  const r = Math.round(224 + (220 - 224) * f);
  const g = Math.round(230 + (158 - 230) * f);
  const b = Math.round(231 + (98 - 231) * f);
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

const byElement=(atom:$3Dmol.AtomSpec)=>elementColor(atom.elem);
function depositedFields(pdb:string|null){
    const values = new Map<string, number>();
    for (const line of (pdb ?? '').split(/\r?\n/)) {
      if (line.startsWith('ENDMDL')) break;
      if (!line.startsWith('ATOM  ') && !line.startsWith('HETATM')) continue;
      const raw = line.slice(60, 66).trim();
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) continue;
      const key = `${line[21] ?? ' '}|${Number(line.slice(22, 26).trim())}${(line[26] ?? '').trim()}|${line.slice(12, 16).trim()}`;
      values.set(key, value);
    }
    return values;
}

const missingColor = '#87939e';
const atomResidueKey = (atom: $3Dmol.AtomSpec) => `${atom.resi}${(atom.icode ?? '').trim()}`;
const residueSelection = (chain: string, key: string, model = 0) => ({
  model, chain, predicate: (atom: $3Dmol.AtomSpec) => atomResidueKey(atom) === key,
});

const aa3To1: Record<string, string> = {
  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E',
  GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F',
  PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V', MSE: 'M',
};
const proteinAtoms = { model: 0, predicate: (atom: $3Dmol.AtomSpec) => Boolean(aa3To1[atom.resn ?? '']) };
const originBadge = (binding: StructureBinding) => {
  const short = binding.origin === 'Experimental' ? 'EXP' : binding.origin === 'Predicted' ? 'PRED'
    : binding.origin === 'Example' ? 'EXAMPLE' : 'Unknown';
  return binding.originDeclared && binding.origin !== 'Unknown' ? `${short} · user` : short;
};

export const StructuresPane: React.FC<StructuresPaneProps> = ({
  captureRef,
  project,
  component,
  focusLink,referencePartner, compareComponent, editableComparison=false, atlasComparison=false,layers=emptyLayers,
  position, dnaPosition, rangeAnchor,
  scheme,
  theme,
  overlayView, onOverlayChange,
  isMaximized,
  onChangePosition,
  onChangeChain,
  onToggleOverlay,
  onOpenStructureValues,
  onOpenImport,
  onToggleMaximize,
  chemistryView,onFeatures,onInterfaceSeqPositionsChange,
  onStructureContext,
}) => {
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);
  const [representation, setRepresentation] = useState<StructureRepresentation>('Cartoon');
  const [colorMode, setColorMode] = useState<StructureColorMode>('default');
  const showOverlay = Boolean(overlayView);
  const {layout:compLayout='overlay',first:fitFirst='',last:fitLast=''} = overlayView ?? {};
  const updateOverlay = (patch: Partial<OverlayView>) => {
    if (overlayView) onOverlayChange({...overlayView,...patch});
  };

  const [showMutations, setShowMutations] = useState(false);
  useEffect(()=>{setShowMutations(false)},[atlasComparison,component.id,compareComponent?.id]);
  const [assemblyVisible, setAssemblyVisible] = useState(true);
  const [contacts, setContacts] = useState<InterfaceContact[] | null>(null);
  const [surface,setSurface]=useState(false);
  const [surfaceState,setSurfaceState]=useState<'busy'|'failed'|'ready'>('ready');
  const [selectedContact,setSelectedContact]=useState('');
  const [contactPartnerKey, setContactPartnerKey] = useState('');
  const fitEvidenceRef = useRef<HTMLDetailsElement>(null);
  const [fitFocus, setFitFocus] = useState<{key: string; position: number} | null>(null);
  const [selectedPartner, setSelectedPartner] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tag loaded coordinates with their binding: an outstanding fetch for a
  // different chain must never leave its coordinates under the new label.
  type LoadedPdb = { binding: StructureBinding; text: string };
  const [primaryPdb, setPrimaryPdb] = useState<LoadedPdb | null>(null);
  const [comparisonFailed, setComparisonFailed] = useState(false);
  const [comparePdb, setComparePdb] = useState<LoadedPdb | null>(null);

  const primaryDivRef = useRef<HTMLDivElement | null>(null);
  const overlayDivRef = useRef<HTMLDivElement | null>(null);
  const primaryViewerRef = useRef<$3Dmol.GLViewer | null>(null);
  const overlayViewerRef = useRef<$3Dmol.GLViewer | null>(null);
  const cachedModels=useRef<string[]>([]);
  const surfaceCache=useRef<{key:string;contacts:unknown;scores:unknown}|null>(null);
  const lastFeature=useRef<Feature|undefined>(undefined);
  const sceneRef = useRef<{ id: string; text: string; assembly: boolean } | null>(null);
  const cameraMode = useRef<'assembly' | 'chain' | 'residue'>('chain');
  const initialView = useRef<ReturnType<$3Dmol.GLViewer['getView']> | null>(null);
  const initialOverlayView = useRef<ReturnType<$3Dmol.GLViewer['getView']> | null>(null);
  const overlayScene = useRef<{pdb:string; binding:string; assembly:boolean} | null>(null);
  useEffect(() => () => {
    primaryViewerRef.current?.destroy();
    overlayViewerRef.current?.destroy();
    primaryViewerRef.current = null;
    overlayViewerRef.current = null;
    sceneRef.current = null;
  }, []);
  const onChangePositionRef = useRef(onChangePosition);
  onChangePositionRef.current = onChangePosition;
  const onInterfaceChangeRef = useRef(onInterfaceSeqPositionsChange);
  onInterfaceChangeRef.current = onInterfaceSeqPositionsChange;

  const primaryBinding = boundStructure(project.structures, component);
  const isAtlas = primaryBinding?.id.startsWith('atlas-') ?? false;
  // Offer only chains explicitly bound to this candidate and coordinate source.
  const chainChoices = primaryBinding ? project.structures.filter(binding =>
    binding.candidateId === primaryBinding.candidateId &&
    (binding.id === primaryBinding.id ||
      (primaryBinding.embeddedPdb
        ? binding.embeddedPdb === primaryBinding.embeddedPdb
        : !!primaryBinding.pdbUrl && binding.pdbUrl === primaryBinding.pdbUrl)) &&
    project.components.some(c => c.id === binding.componentId && c.kind === 'AA')
  ) : [];
  const chainControls = !!primaryBinding;
  const showAssembly = chainControls && assemblyVisible;
  const selectedOnly = chainControls && !showAssembly;
  useEffect(() => {
    onInterfaceChangeRef.current?.(contacts ? contacts.map((c) => c.seqPos) : []);
  }, [contacts]);
  const requestedCompareBinding = primaryBinding && compareComponent
    ? boundStructure(project.structures, compareComponent) : undefined;
  const compareBinding = atlasComparison && isAtlas && requestedCompareBinding?.id.startsWith('atlas-')
    ? requestedCompareBinding : isAtlas || requestedCompareBinding?.id.startsWith('atlas-')
    ? undefined : requestedCompareBinding;
  const primaryPdbText = primaryPdb && primaryPdb.binding === primaryBinding ? primaryPdb.text : null;
  const comparePdbText = comparePdb && comparePdb.binding === compareBinding ? comparePdb.text : null;

  useEffect(() => {
    if (primaryBinding) {
      setSurface(primaryBinding.defaultStyle==='Surface');
      setRepresentation(primaryBinding.defaultStyle==='Surface'?'Cartoon':primaryBinding.defaultStyle);
    }
    setContacts(null);
    setSelectedPartner('');
    setSelectedContact('');
    setContactPartnerKey('');
    setFitFocus(null);
    setColorMode('default');
    setAssemblyVisible(true);
  }, [primaryBinding?.id]);

  // Fetch PDB files
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    if (!primaryBinding) {
      setPrimaryPdb(null);
      return;
    }
    coordinateSource(primaryBinding)
      .then(({text:txt}) => {
        if (!cancelled) setPrimaryPdb({ binding: primaryBinding, text: txt });
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [primaryBinding]);

  useEffect(() => {
    let cancelled = false;
    setComparisonFailed(false);
    if (!showOverlay || !compareBinding) {
      setComparePdb(null);
      return;
    }
    coordinateSource(compareBinding)
      .then(({text:txt}) => {
        if (!cancelled) setComparePdb({ binding: compareBinding, text: txt });
      })
      .catch(() => {
        if (!cancelled) { setComparePdb(null); setComparisonFailed(true); }
      });
    return () => {
      cancelled = true;
    };
  }, [showOverlay, compareBinding]);

  const parsedPrimary: ParsedPdbStructure | null = useMemo(
    () => (primaryPdbText ? parsePdbText(primaryPdbText) : null),
    [primaryPdbText]
  );

  const primaryMapping: SequenceToPdbMapping | null = useMemo(() => {
    if (component.kind !== 'AA' || !parsedPrimary || !primaryBinding) return null;
    const chainRes = parsedPrimary.residuesByChain[primaryBinding.chain] ?? [];
    if (isAtlas) {
      if (chainRes.map(r => r.aa1).join('') !== component.sequence.toUpperCase()) return null;
      return {
        seqPosToResiKey: new Map(chainRes.map((r, i) => [i + 1, r.resiKey])),
        resiKeyToSeqPos: new Map(chainRes.map((r, i) => [r.resiKey, i + 1])),
        unobservedSeqPositions: [],
      };
    }
    return mapSequenceToPdb(component.sequence, chainRes);
  }, [component.kind, parsedPrimary, primaryBinding, component.sequence, isAtlas]);

  // Analyses use only verified sequence/coordinate matches. The general
  // mapping remains available for inspecting deposited coordinates.
  const analysisMapping = useMemo(() => {
    if (!primaryMapping || !parsedPrimary || !primaryBinding || parsedPrimary.modelCount !== 1) return null;
    const chainResidues = parsedPrimary.residuesByChain[primaryBinding.chain] ?? [];
    const verified=mapSequenceToPdb(component.sequence,chainResidues,true);
    return verified.seqPosToResiKey.size?verified:null;
  }, [primaryMapping, parsedPrimary, primaryBinding, component.sequence]);

  const features=useMemo(()=>primaryPdbText&&primaryBinding&&parsedPrimary?.modelCount===1
    ?chemistry(primaryPdbText,primaryBinding.chain,analysisMapping):[],[primaryPdbText,primaryBinding,analysisMapping,parsedPrimary]);
  const chooseFeature=chemistryView.choose;
  const requestedFeature=useRef(new URLSearchParams(location.search).get('feature'));
  useEffect(()=>{
    onFeatures(features);
    const code=requestedFeature.current;
    const i=code&&/^[A-Z0-9]{1,5}$/.test(code)
      ?features.findIndex(f=>f.positions.length&&f.label.endsWith(' · '+code)):-1;
    chooseFeature(i);
    if(i>=0){
      requestedFeature.current=null;
      onChangePositionRef.current(features[i].positions[0]);
    }
  },[features,onFeatures,chooseFeature]);
  const feature=features===chemistryView.features?features[chemistryView.selected]:undefined;
  const partnerOptions = useMemo(() => {
    if (!primaryBinding || !parsedPrimary || parsedPrimary.modelCount !== 1) return [];
    const available = (chain: string) => chain !== primaryBinding.chain && Boolean(parsedPrimary.residuesByChain[chain]?.length);
    if (!isAtlas) return primaryBinding.partnerChain && available(primaryBinding.partnerChain) ? [primaryBinding.partnerChain] : [];
    const role = atlasRole(component);
    const opposite = role === 'H' ? 'L' : role === 'L' ? 'H' : undefined;
    if (!opposite) return [];
    return project.structures.filter(binding => {
      const c = project.components.find(item => item.id === binding.componentId && item.candidateId === component.candidateId);
      return c && binding.candidateId === component.candidateId && atlasRole(c) === opposite &&
        (binding.embeddedPdb && primaryBinding.embeddedPdb
          ? binding.embeddedPdb === primaryBinding.embeddedPdb
          : Boolean(binding.pdbUrl && binding.pdbUrl === primaryBinding.pdbUrl)) && available(binding.chain);
    }).map(binding => binding.chain);
  }, [primaryBinding, parsedPrimary, isAtlas, component, project.structures, project.components]);
  const partnerChain = partnerOptions.length === 1 ? partnerOptions[0]
    : partnerOptions.includes(selectedPartner) ? selectedPartner : undefined;

  const contact=contactOptions(component,primaryBinding?.chain??'',
    parsedPrimary?.modelCount===1?parsedPrimary.chains:[],primaryBinding?.partnerChain);
  // A deposited light/heavy pair is not a target, regardless of author letters.
  if(!contact.known){
    const label=(chain:string)=>project.components.find(c=>c.candidateId===component.candidateId&&c.id===component.candidateId+'-'+chain)?.label??'';
    const ab=(name:string)=>/\b(heavy|light)\s+chain\b/i.test(name);
    contact.options=contact.options.filter(o=>!(ab(component.label)&&ab(label(o.id))));
  }
  const contactChain=contact.automatic?contact.options[0].id:contact.options.find(o=>o.id===selectedContact)?.id;
  const contactLabel=!contact.known?'Contacts':contact.reverse?'Antibody':'Antigen';

  // Score original coordinates off the UI thread. Each result belongs to one
  // model and chain, even when multiple files reuse the same author numbers.
  const tasks=useMemo(()=>{
    if(colorMode!=='sap'||!primaryBinding||!primaryPdbText||!analysisMapping)return [];
    const jobs:SapTask[]=[{key:'0:'+primaryBinding.chain,pdb:primaryPdbText,chain:primaryBinding.chain,
      sequence:component.sequence,partner:partnerChain,mapping:analysisMapping}];
    if(!isAtlas)return jobs;
    const models=[primaryBinding,showOverlay?compareBinding:undefined,...layers.map(l=>project.structures.find(s=>s.componentId===l.id))];
    models.forEach((model,index)=>{
      if(!model?.embeddedPdb)return;
      const bindings=project.structures.filter(s=>s.candidateId===model.candidateId&&s.embeddedPdb===model.embeddedPdb&&s.id.startsWith('atlas-'));
      for(const b of bindings){
        if(!index&&b.chain===model.chain||!showAssembly&&b.chain!==model.chain)continue;
        const c=project.components.find(c=>c.id===b.componentId);
        if(!c)continue;
        const role=atlasRole(c);
        const partners=bindings.filter(other=>{
          const a=project.components.find(a=>a.id===other.componentId);
          return a && (role==='H'&&atlasRole(a)==='L'||role==='L'&&atlasRole(a)==='H');
        });
        const partner=!index&&b.chain===partnerChain?model.chain:partners.length===1?partners[0].chain:undefined;
        jobs.push({key:index+':'+b.chain,pdb:model.embeddedPdb,chain:b.chain,sequence:c.sequence,partner});
      }
    });
    return jobs;
  },[colorMode,primaryBinding,primaryPdbText,analysisMapping,component.sequence,partnerChain,isAtlas,showAssembly,showOverlay,compareBinding,layers,project]);
  const [batch,setBatch]=useState<{jobs:SapTask[];results:Record<string,SapReply>}>();
  useEffect(()=>{
    if(!tasks.length){setBatch(undefined);return}
    const worker=new Worker(new URL('../../domain/sapDisplay.worker.ts',import.meta.url),{type:'module'});
    const results:Record<string,SapReply>={};
    let index=0;
    worker.onmessage=({data}:MessageEvent<SapReply>)=>{
      results[data.key]=data;
      setBatch({jobs:tasks,results:{...results}});
      if(++index<tasks.length)worker.postMessage(tasks[index]);else worker.terminate();
    };
    worker.onerror=()=>{
      for(const t of tasks.slice(index))results[t.key]={key:t.key,error:'Calculation unavailable'};
      setBatch({jobs:tasks,results:{...results}});worker.terminate();
    };
    worker.postMessage(tasks[0]);
    return ()=>worker.terminate();
  },[tasks]);
  const scores=batch?.jobs===tasks?batch.results:undefined;
  const activeScore=scores?.['0:'+primaryBinding?.chain];
  const sapResult=activeScore?.result;
  const pending=tasks.length-Object.keys(scores??{}).length;
  const unavailable=Object.values(scores??{}).filter(r=>r.error).length;
  const atomBFactors=useMemo(()=>depositedFields(primaryPdbText),[primaryPdbText]);
  const fields=useMemo(()=>colorMode==='bfactor'
    ?[atomBFactors,depositedFields(comparePdbText),...layers.map(l=>depositedFields(l.pdb))]:[],
    [colorMode,atomBFactors,comparePdbText,layers]);
  const propertyColor=useMemo(()=>(index:number)=>(atom:$3Dmol.AtomSpec)=>{
    if(colorMode==='hydropathy'){
      const kd=KD_HYDROPATHY[aa3To1[atom.resn??'']??''];
      return kd===undefined?missingColor:colorForValue((kd+4.5)/9);
    }
    if(colorMode==='bfactor'){
      const value=fields[index]?.get(`${atom.chain??' '}|${atomResidueKey(atom)}|${atom.atom??''}`);
      return typeof value==='number'&&Number.isFinite(value)?colorForValue((value-10)/50):missingColor;
    }
    const score=scores?.[index+':'+atom.chain]?.result?.scoresByResiKey[atomResidueKey(atom)];
    if(score===undefined)return missingColor;
    // Fixed, symmetric scale across all structures. Only the display clips.
    const t=Math.min(1,Math.abs(score)/0.30);
    const end=score<0?[20,88,196]:[223,65,11];
    return '#'+[145,205,184].map((v,i)=>Math.round(v+(end[i]-v)*t).toString(16).padStart(2,'0')).join('');
  },[colorMode,scores,fields]);

  const alignment = useMemo(() =>
    primaryBinding?.componentId === component.id && component.kind === 'AA' && compareComponent?.kind === 'AA'
      ? alignSequences(component, [compareComponent], scheme, isAtlas || !!requestedCompareBinding?.id.startsWith('atlas-'))
      : null,
    [component, compareComponent, primaryBinding, scheme, isAtlas, requestedCompareBinding]
  );

  // An atlas sequence contains exactly the observed Cα positions, in file order.
  // Fit the same alignment columns the researcher sees, including a non-unique path.
  const observedPairs = useMemo(()=>{
    if(!atlasComparison || !alignment) return undefined;
    return alignedObservedPairs(alignment);
  },[atlasComparison,alignment]);
  const fit = useMemo(() => {
    if (!showOverlay || !primaryPdbText || !comparePdbText || !primaryBinding || !compareBinding) {
      return null;
    }
    const f = Number(fitFirst);
    const l = Number(fitLast);
    return superposePdbStructures(
      primaryPdbText,
      primaryBinding.chain,
      comparePdbText,
      compareBinding.chain,
      {
        observedPairs,
        first: fitFirst ? f : undefined,
        last: fitLast ? l : undefined,
      }
    );
  }, [
    showOverlay,
    primaryPdbText,
    comparePdbText,
    primaryBinding,
    compareBinding,
    observedPairs,
    fitFirst,
    fitLast,
    observedPairs,
  ]);
  useEffect(() => { setFitFocus(null); }, [primaryPdbText, comparePdbText, primaryBinding?.id, compareBinding?.id]);
  const focusedFitRow = fitFocus?.position === position
    ? fit?.correspondence.find(row => fitRowKey(row) === fitFocus.key) : undefined;
  const selectFitRow = (row: FitCorrespondence) => {
    const seqPos = row.fixed ? primaryMapping?.resiKeyToSeqPos.get(row.fixed.resiKey) : undefined;
    setFitFocus({key: fitRowKey(row), position: seqPos ?? position});
    if (seqPos) onChangePosition(seqPos);
  };
  // Fewer than three pairs returns unchanged coordinates, never an overlay.
  const superposition = fit && fit.rmsd !== null && Number.isFinite(fit.rmsd) ? fit : null;

  const numbered = useMemo(
    () =>
      isAtlas ? atlasNumbering(project,component,scheme) : component.kind === 'AA'
        ? numberAntibodySequence(component.sequence, component.chainRole, scheme)
        : [],
    [project,component, scheme, isAtlas]
  );

  const diffPositions = useMemo(() => {
    const substitutions = new Set<number>();
    if (alignment?.tracks[1] && (alignment.tracks[1].unique || atlasComparison)) {
      for (const column of alignment.diffColumns) {
        const pos = alignment.tracks[0].positions[column];
        if (pos !== null && alignment.tracks[1].positions[column] !== null) substitutions.add(pos);
      }
    }
    return substitutions;
  }, [alignment,atlasComparison]);
  const mappedDiffPositions = useMemo(() => new Set([...diffPositions].filter(pos =>
    analysisMapping?.seqPosToResiKey.has(pos))), [diffPositions, analysisMapping]);

  const mappedRange = useMemo(() => {
    if (!rangeAnchor || !primaryMapping) return null;
    const lo = Math.min(position,rangeAnchor), hi = Math.max(position,rangeAnchor);
    const keys = new Set<string>();
    for (const [index,key] of primaryMapping.seqPosToResiKey) {
      if (index >= lo && index <= hi) keys.add(key);
    }
    return {keys,label:'Range '+lo+'–'+hi+' · '+keys.size+'/'+(hi-lo+1)+' mapped'};
  }, [rangeAnchor,position,primaryMapping]);
  const activeResiKey = primaryMapping?.seqPosToResiKey.get(position);
  const atoms=useMemo(()=>residueAtoms(parsedPrimary,primaryBinding?.chain,activeResiKey),[parsedPrimary,primaryBinding,activeResiKey]);
  const [picked,setPicked]=useState<{binding:string;key:string;name:string}>();
  const selectedAtom=picked&&picked.binding===primaryBinding?.id&&picked.key===activeResiKey?atoms.find(a=>a.name===picked.name):undefined;
  const activeStructureResidue = activeResiKey && primaryBinding
    ? parsedPrimary?.residuesByChain[primaryBinding.chain]?.find(r => r.resiKey === activeResiKey)
    : undefined;
  const palette = getCandidatePalette(theme);
  const candidateColor = (id: string) => {
    const index = project.candidates.findIndex(c => c.id === id);
    return index < 0 ? missingColor : palette[index % palette.length];
  };
  const contextCallback = useRef(onStructureContext);
  contextCallback.current = onStructureContext;
  const numberJump = isAtlas && primaryBinding && activeStructureResidue && parsedPrimary
    ? authorNumberJump(parsedPrimary.residuesByChain[primaryBinding.chain], position) : '';
  const structureContext = primaryBinding && primaryPdbText && activeStructureResidue
    ? `${primaryBinding.label} · ${structureOriginLabel(primaryBinding)} · ${primaryBinding.chain}:${activeStructureResidue.resiKey} (${activeStructureResidue.aa1})` + numberJump
    : '';
  useEffect(() => { contextCallback.current?.(structureContext); }, [structureContext]);
  useEffect(() => () => { contextCallback.current?.(''); }, []);

  const compareMapping = useMemo(() => {
    if (!comparePdbText || !compareBinding || !compareComponent) return null;
    const parsed = parsePdbText(comparePdbText);
    const residues = parsed.residuesByChain[compareBinding.chain] ?? [];
    return { ...mapSequenceToPdb(compareComponent.sequence,residues), residues };
  }, [comparePdbText, compareBinding, compareComponent]);
  const activeNumbered = numbered.find((r) => r.seqPos === position && r.region !== 'Unassigned');
  const activeSap = activeResiKey ? sapResult?.scoresByResiKey[activeResiKey] : undefined;
  const activeBfactor = useMemo(() => {
    if (!primaryBinding || !activeResiKey) return undefined;
    return atomBFactors.get(`${primaryBinding.chain}|${activeResiKey}|CA`);
  }, [atomBFactors, primaryBinding, activeResiKey]);

  const activeContact = useMemo(
    () => contacts?.find((c) => c.seqPos === position),
    [contacts, position]
  );
  useEffect(() => { setContactPartnerKey(''); }, [position, primaryBinding?.id, contacts]);
  const displayedPartnerKey = contactPartnerKey || activeContact?.partnerResiKey;
  const partnerContacts = contacts?.filter(c => c.partnerResiKey === displayedPartnerKey) ?? [];
  const comparePos = alignment && mappedPosition(alignment, 1, position);
  const compareAa = comparePos ? compareComponent?.sequence[comparePos - 1]?.toUpperCase() : undefined;
  const otherKey = comparePos ? compareMapping?.seqPosToResiKey.get(comparePos) : undefined;
  const otherResidue = compareMapping?.residues.find(r => r.resiKey === otherKey);
  // A fit row may have only one side. Never borrow the previous sequence cursor.
  const fixedKey = focusedFitRow ? focusedFitRow.fixed?.resiKey : activeResiKey;
  const movingKey = focusedFitRow ? focusedFitRow.moving?.resiKey : otherKey;
  const focusSelection = (chain:string) => fixedKey ? residueSelection(chain, fixedKey)
    : focusedFitRow && superposition && compareBinding && movingKey && compLayout === 'overlay'
      ? residueSelection(compareBinding.chain, movingKey, 1) : {model:0,chain};
  const fitLabel = (r: FitCorrespondence['fixed']) => r ? `PDB ${r.chain}:${r.resiKey} (${r.aa1})` : 'No aligned partner';
  const otherPosition = focusedFitRow ? fitLabel(focusedFitRow.moving) : comparisonReadout(alignment,position,otherResidue);
  const activeAa = component.sequence[position - 1]?.toUpperCase();
  const isMutatedPos = Boolean(compareAa && activeAa && compareAa !== activeAa);

  // Render primary 3Dmol viewer (and overlay if in overlay mode)
  useEffect(() => {
    const container = primaryDivRef.current;
    if (!container || !primaryPdbText || !primaryBinding) {
      sceneRef.current = null;
      if (primaryViewerRef.current) {
        try {
          primaryViewerRef.current.destroy();
        } catch {
          // ignore
        }
        primaryViewerRef.current = null;
      }
      if (container) container.innerHTML = '';
      return;
    }

    const bgHex = theme === 'dark' ? '#101720' : '#f5f7fa';
    let viewer = primaryViewerRef.current;
    if (!viewer) {
      try {
        container.innerHTML = '';
        viewer = $3Dmol.createViewer(container, {
          backgroundColor: bgHex,
          antialias: true,
        });
        primaryViewerRef.current = viewer;
      } catch (err) {
        setLoadError(`WebGL unavailable: ${String(err)}`);
        return;
      }
    }

    const previous = sceneRef.current;
    const sameScene = previous?.id === primaryBinding.id && previous.text === primaryPdbText && previous.assembly === showAssembly;
    const savedView = sameScene ? viewer.getView() : null;
    if (!sameScene) cameraMode.current = showAssembly ? 'assembly' : 'chain';
    sceneRef.current = { id: primaryBinding.id, text: primaryPdbText, assembly: showAssembly };
    viewer.setBackgroundColor(bgHex, 1.0);
    const models=[primaryPdbText];
    if(showOverlay&&compLayout==='overlay'&&superposition)models.push(superposition.transformedPdb);
    models.push(...layers.map(l=>l.pdb));
    const reuse=previous&&models.length===cachedModels.current.length&&models.every((m,i)=>cachedModels.current[i]===m);
    if(!reuse){
      viewer.clear();
      cachedModels.current=models;
      surfaceCache.current=null;
      for(const text of models)viewer.addModel(text,'pdb');
    }
    // Leave the triangulated surface and camera intact on selection changes.
    viewer.removeAllLabels();
    viewer.removeAllShapes();
    viewer.setStyle({model:0},{});

    // Helper for style object
    const buildRepStyle = (
      baseColor: string | ((atom: $3Dmol.AtomSpec) => string)
    ): $3Dmol.AtomStyleSpec => {
      if (representation === 'Stick' && colorMode==='default') return {stick:{radius:0.16,colorfunc:byElement}};
      if (representation === 'Sphere' && colorMode==='default') return {sphere:{scale:0.35,colorfunc:byElement}};
      if (representation === 'Stick') return { stick: { radius: 0.16, color: typeof baseColor === 'string' ? baseColor : undefined, colorfunc: typeof baseColor === 'function' ? baseColor : undefined } };
      if (representation === 'Sphere') return { sphere: { scale: 0.35, color: typeof baseColor === 'string' ? baseColor : undefined, colorfunc: typeof baseColor === 'function' ? baseColor : undefined } };
      return {
        cartoon: {
          color: typeof baseColor === 'string' ? baseColor : undefined,
          colorfunc: typeof baseColor === 'function' ? baseColor : undefined,
        },
      };
    };

    const primaryColorFn = colorMode==='default'?()=>isAtlas?sceneColors[0]:candidateColor(component.candidateId):propertyColor(0);
    const modelStyle=(index:number,color:string,opacity:number):$3Dmol.AtomStyleSpec=>colorMode==='default'
      ? {cartoon:{color,opacity}}:{cartoon:{colorfunc:propertyColor(index)}};
    // Primary chain vs partner chain vs other
    if (isAtlas) {
      viewer.setStyle({}, {});
      if (showAssembly && parsedPrimary) {
        parsedPrimary.chains.filter(chain => chain !== primaryBinding.chain).forEach(chain => {
          viewer!.setStyle({ chain, predicate: proteinAtoms.predicate }, {
            ...modelStyle(0,referencePartner?(chain===referencePartner?'#a658b2':'#a2b1bb'):(showOverlay||layers.length)?'#8fc5c1':atlasColor(project,chain),referencePartner===chain?1:0.65),
          });
        });
      }
    } else if (!selectedOnly) {
      viewer.setStyle(showAssembly ? proteinAtoms : {model:0},modelStyle(0,theme==='dark'?'#36495a':'#cfdbe4',0.55));
    }
    viewer.setStyle(
      isAtlas ? { ...proteinAtoms, chain: primaryBinding.chain } : { model: 0, chain: primaryBinding.chain },
      buildRepStyle(colorMode === 'default' ? (isAtlas?sceneColors[0]:candidateColor(component.candidateId)) : primaryColorFn)
    );
    if (partnerChain && colorMode==='default' && !isAtlas && !selectedOnly) {
      viewer.setStyle(
        { model: 0, chain: partnerChain },
        {
          cartoon: {
            color: showAssembly ? candidateColor(component.candidateId) : theme === 'dark' ? '#7b93aa' : '#89a3b8',
            opacity: 0.85,
          },
        }
      );
    }

    const surfaceKey=JSON.stringify([primaryBinding.id,primaryBinding.chain,showAssembly,selectedOnly,colorMode,
      isAtlas?sceneColors[0]:candidateColor(component.candidateId),contactChain]);
    const oldSurface=surfaceCache.current;
    const rebuild=surface&&(!oldSurface||oldSurface.key!==surfaceKey||oldSurface.contacts!==contacts||
      oldSurface.scores!==(colorMode==='sap'?scores:null));
    if(oldSurface&&(!surface||rebuild)){
      viewer.removeAllSurfaces();
      surfaceCache.current=null;
    }
    const activeKeys=new Set(contacts?.map(c=>c.resiKey));
    const otherKeys=new Set(contacts?.map(c=>c.partnerResiKey));
    if (rebuild) {
      const job={key:surfaceKey,contacts,scores:colorMode==='sap'?scores:null};
      surfaceCache.current=job;
      const colorfunc=(atom:$3Dmol.AtomSpec)=>{
        if(atom.chain===primaryBinding.chain&&activeKeys.has(atomResidueKey(atom)))return '#0ea5e9';
        if(atom.chain===contactChain&&otherKeys.has(atomResidueKey(atom)))return '#f59e0b';
        if(colorMode==='default'&&atom.chain&&atom.chain!==primaryBinding.chain)
          return isAtlas?atlasColor(project,atom.chain):'#92a3ae';
        return primaryColorFn(atom);
      };
      setSurfaceState('busy');
      const selection=selectedOnly?{...proteinAtoms,chain:primaryBinding.chain}:proteinAtoms;
      try {
        const style={opacity:0.58,colorfunc};
        Promise.resolve(viewer.addSurface($3Dmol.SurfaceType.SES,style,selection))
          .then(()=>{if(surfaceCache.current===job)setSurfaceState('ready')})
          .catch(()=>{if(surfaceCache.current===job)setSurfaceState('failed')});
      } catch {setSurfaceState('failed')}
    }

    // Highlight overlay model inside same viewer when compLayout === 'overlay'
    if (showOverlay && compLayout === 'overlay' && superposition) {
      viewer.setStyle({ model: 1 }, {});
      if (showAssembly) {
        viewer.setStyle({ ...proteinAtoms, model: 1 }, modelStyle(1,atlasComparison?'#dca675':theme==='dark'?'#36495a':'#cfdbe4',0.52));
        if (!atlasComparison && compareBinding?.partnerChain) {
          viewer.setStyle({ ...proteinAtoms, model: 1, chain: compareBinding.partnerChain },
            modelStyle(1,candidateColor(compareBinding.candidateId),0.78));
        }
      }
      viewer.setStyle(
        { model: 1, chain: compareBinding?.chain },
        modelStyle(1,atlasComparison?'#e67d27':candidateColor(compareBinding?.candidateId??''),0.78)
      );
    }

    for(const [i,layer] of layers.entries()){
      const extra=viewer.getModel(models.length-layers.length+i);
      extra.setStyle({},showAssembly?modelStyle(i+2,layer.color,0.32):{});
      extra.setStyle({chain:layer.chain},modelStyle(i+2,layer.color,0.86));
    }

    // Highlight interface contact residues in sky cyan when Interface toggle is on
    if (contacts && contacts.length > 0) {
      if(contactChain&&!selectedOnly){
        viewer.addStyle({model:0,chain:contactChain,predicate:atom=>otherKeys.has(atomResidueKey(atom))},
          {stick:{radius:0.14,color:'#f59e0b'}});
      }
      if (activeKeys.size) {
        viewer.addStyle(
          { model: 0, chain: primaryBinding.chain, predicate: (atom: $3Dmol.AtomSpec) => activeKeys.has(atomResidueKey(atom)) },
          {
            stick: { radius: 0.14, color: '#0ea5e9' },
          }
        );
      }
    }

    // Highlight all sequence differences across the 3D fold when Mut toggle is on
    if (showMutations && mappedDiffPositions.size > 0 && analysisMapping) {
      for (const pos of mappedDiffPositions) {
        if (pos === position) continue;
        const rk = analysisMapping.seqPosToResiKey.get(pos);
        if (!rk) continue;
        viewer.addStyle(
          residueSelection(primaryBinding.chain, rk),
          {
            stick: { radius: 0.17, color: '#eab308' },
            sphere: { radius: 0.28, color: '#eab308' },
          }
        );
      }
    }

    if (mappedRange?.keys.size) {
      viewer.addStyle({model:0,chain:primaryBinding.chain,predicate: (atom: $3Dmol.AtomSpec) => {
        const key = atomResidueKey(atom);
        return key !== activeResiKey && mappedRange.keys.has(key);
      }}, {stick:{radius:0.17,color:'#14978d'}});
    }

    // The other chain can have coordinates even when the active one has none.
    if (showOverlay && superposition && compLayout === 'overlay' && compareBinding && otherKey && !focusedFitRow) {
      viewer.addStyle(
        residueSelection(compareBinding.chain, otherKey, 1),
        {
          stick: { radius: 0.22, colorfunc: byElement },
          sphere: { radius: 0.38, colorfunc: byElement },
        }
      );
    }
    if (focusedFitRow?.fixed) {
      viewer.addStyle(residueSelection(primaryBinding.chain, focusedFitRow.fixed.resiKey),
        {stick:{radius:0.24,color:'#10b981'},sphere:{radius:0.36,color:'#10b981'}});
    }
    if (focusedFitRow?.moving && showOverlay && superposition && compLayout === 'overlay' && compareBinding) {
      viewer.addStyle(residueSelection(compareBinding.chain, focusedFitRow.moving.resiKey, 1),
        {stick:{radius:0.24,color:'#e67d27'},sphere:{radius:0.36,color:'#e67d27'}});
    }
    if (contacts && contactChain && displayedPartnerKey) {
      viewer.addStyle(residueSelection(contactChain, displayedPartnerKey),
        {stick:{radius:0.24,color:'#f59e0b'},sphere:{radius:0.35,color:'#f59e0b'}});
      if (activeContact?.partnerResiKey === displayedPartnerKey) {
        const a=activeContact.sourceAtom, b=activeContact.partnerAtom;
        viewer.addLine({start:{x:a.x,y:a.y,z:a.z},end:{x:b.x,y:b.y,z:b.z},color:'#f59e0b',dashed:true});
      }
    }
    // Highlight active residue with crisp sticks + sphere
    if (activeResiKey && !focusedFitRow) {
        viewer.addStyle(
          residueSelection(primaryBinding.chain, activeResiKey),
          {
            stick: { radius: 0.22, colorfunc: byElement },
            sphere: { radius: 0.38, colorfunc: byElement },
          }
        );
        if(selectedAtom){
          const {x,y,z,name,element}=selectedAtom;
          viewer.addStyle({model:0,chain:primaryBinding.chain,predicate:(a:$3Dmol.AtomSpec)=>atomResidueKey(a)===activeResiKey&&a.atom?.trim()===name},
            {sphere:{radius:0.56,color:elementColor(element)}});
          viewer.addLabel(name,{
            position:{x,y,z},screenOffset:{x:12,y:-18},fontSize:13,fontColor:'#fff',
            backgroundColor:'#213047',backgroundOpacity:0.95,borderColor:elementColor(element),
            borderThickness:2,inFront:true
          },undefined,true);
        }else if (isAtlas && activeStructureResidue) {
          const { x, y, z } = activeStructureResidue.ca;
          viewer.addLabel(`${primaryBinding.chain}:${activeResiKey}`, {
            position: { x, y, z }, screenOffset: { x: 14, y: -16 },
            fontSize: 12, fontColor: '#ffffff', backgroundColor: '#68418a',
            backgroundOpacity: 0.9, borderThickness: 1, borderColor: '#ffffff', inFront: true,
          }, undefined, true);
        }
    }

    // Click handler maps clicked PDB residue back to sequence position
    if (primaryMapping) {
      viewer.setClickable({ model: 0, chain: primaryBinding.chain }, true, (atom: $3Dmol.AtomSpec) => {
        if (!atom) return;
        const seqPos = primaryMapping.resiKeyToSeqPos.get(atomResidueKey(atom));
        if (seqPos) {
          setFitFocus(null);
          setPicked({binding:primaryBinding.id,key:atomResidueKey(atom),name:atom.atom?.trim()??''});
          onChangePositionRef.current(seqPos);
        }
      });
    }

    if (contacts && contactChain) {
      viewer.setClickable({model:0,chain:contactChain}, true, (atom: $3Dmol.AtomSpec) => {
        const key = atom && atomResidueKey(atom);
        if (key && contacts.some(c => c.partnerResiKey === key)) setContactPartnerKey(key);
      });
    }

    const featureAtoms=feature&&new Set(feature.keys);
    const featureSelection={model:0,predicate:(atom:$3Dmol.AtomSpec)=>
      !!featureAtoms?.has(atom.chain+':'+atomResidueKey(atom))};
    if(feature){
      const points=new Map(viewer.selectedAtoms(featureSelection).map(a=>
        [a.chain+':'+atomResidueKey(a)+':'+a.atom?.trim(),{x:a.x!,y:a.y!,z:a.z!}]));
      const ss=feature.kind==='SS';
      const bonds=ss?[feature.keys.map(k=>k+':SG')]:feature.bonds;
      for(const [a,b] of bonds){
        const start=points.get(a),end=points.get(b);
        if(start&&end)viewer.addCylinder({start,end,radius:0.16,color:ss?'#eab308':'#14b8a6'});
      }
      viewer.addStyle(featureSelection,{stick:{radius:0.23,colorfunc:byElement},sphere:{scale:0.21,colorfunc:byElement}});
    }
    viewer.resize();
    const focusFeature=feature&&feature!==lastFeature.current;
    lastFeature.current=feature;
    if(focusFeature){
      cameraMode.current='chain';
      viewer.zoomTo(featureSelection);
      viewer.zoom(0.67);
    } else if (cameraMode.current === 'residue') {
      viewer.zoomTo(focusSelection(primaryBinding.chain));
    } else if (savedView) {
      viewer.setView(savedView);
    } else {
      const shown=[primaryBinding.chain,...(showOverlay&&superposition&&compLayout==='overlay'&&compareBinding?[compareBinding.chain]:[]),...layers.map(l=>l.chain)];
      viewer.zoomTo(showAssembly ? (showOverlay||layers.length?{predicate:proteinAtoms.predicate}:proteinAtoms)
        : isAtlas&&shown.length>1?{predicate:(atom:$3Dmol.AtomSpec)=>shown[atom.model??0]===atom.chain}
        : {model:0,chain:primaryBinding.chain});
      if(showAssembly&&container.clientWidth<container.clientHeight)viewer.zoom(Math.max(.45,container.clientWidth/container.clientHeight));
    }
    if (!sameScene || !initialView.current) initialView.current = [...viewer.getView().slice(0, 4), 0, 0, 0, 1];
    viewer.render();
  }, [
    feature,surface,contactChain,referencePartner,
    primaryPdbText,
    primaryBinding,
    representation,
    colorMode,
    theme,
    sapResult,propertyColor,
    showOverlay,
    compLayout,
    superposition,
    compareBinding,
    activeResiKey,selectedAtom,focusedFitRow,displayedPartnerKey,activeContact,
    mappedRange,
    primaryMapping,
    showMutations,
    mappedDiffPositions,
    analysisMapping,
    partnerChain,
    position,
    contacts,
    atomBFactors,
    component.candidateId,
    project.candidates,
    palette,
    otherKey,
    isAtlas, selectedOnly,
    showAssembly,
    parsedPrimary,
    layers,atlasComparison,
    activeStructureResidue,
  ]);

  // Parallel side-by-side 2nd 3Dmol viewer
  useEffect(() => {
    const container = overlayDivRef.current;
    if (!showOverlay || compLayout !== 'parallel' || !container || !superposition || !compareBinding) {
      overlayViewerRef.current?.destroy();
      if (container) container.replaceChildren();
      overlayViewerRef.current = null;
      initialOverlayView.current = null;
      overlayScene.current = null;
      return;
    }

    const bgHex = theme === 'dark' ? '#101720' : '#f5f7fa';
    let viewer = overlayViewerRef.current;
    if (!viewer) {
      try {
        container.innerHTML = '';
        viewer = $3Dmol.createViewer(container, {
          backgroundColor: bgHex,
          antialias: true,
        });
        overlayViewerRef.current = viewer;
      } catch {
        return;
      }
    }

    const previous = overlayScene.current;
    const saved = previous?.pdb === superposition.transformedPdb &&
      previous.binding === compareBinding.id && previous.assembly === showAssembly ? viewer.getView() : null;
    viewer.setBackgroundColor(bgHex, 1.0);
    viewer.clear();
    viewer.addModel(superposition.transformedPdb, 'pdb');
    viewer.setStyle({}, {});
    if (showAssembly) {
      viewer.setStyle(proteinAtoms, colorMode!=='default'?{cartoon:{colorfunc:propertyColor(1)}}:{ cartoon: { color: theme === 'dark' ? '#36495a' : '#cfdbe4', opacity: 0.5 } });
      if (!atlasComparison && compareBinding.partnerChain && colorMode==='default') {
        viewer.setStyle({ ...proteinAtoms, chain: compareBinding.partnerChain },
          {cartoon:{color:candidateColor(compareBinding.candidateId)}});
      }
    }
    viewer.setStyle(
      { chain: compareBinding.chain },
      colorMode==='default'?{ cartoon: { color: atlasComparison ? '#e67d27' : candidateColor(compareBinding.candidateId) } }:{cartoon:{colorfunc:propertyColor(1)}}
    );
    const highlightedMoving = movingKey;
    if (highlightedMoving) {
      viewer.addStyle(
        residueSelection(compareBinding.chain, highlightedMoving),
        { stick: { radius: 0.24, colorfunc: byElement }, sphere: { radius: 0.42, colorfunc: byElement } }
      );
    }
    viewer.resize();
    if (!saved || !initialOverlayView.current) {
      viewer.zoomTo(showAssembly ? proteinAtoms : { chain: compareBinding.chain });
      overlayScene.current = {pdb:superposition.transformedPdb, binding:compareBinding.id, assembly:showAssembly};
      initialOverlayView.current = [...viewer.getView().slice(0, 4), 0, 0, 0, 1];
    }
    if (cameraMode.current === 'residue') {
      viewer.zoomTo(movingKey ? residueSelection(compareBinding.chain, movingKey) : {chain:compareBinding.chain});
    } else if (saved) viewer.setView(saved);
    viewer.render();
  }, [movingKey,propertyColor,colorMode,showAssembly,atlasComparison,showOverlay, compLayout, superposition, compareBinding, theme, otherKey, focusedFitRow, project.candidates, palette]);

  // Handle ResizeObserver so splitters re-fit canvas cleanly
  useEffect(() => {
    const el = primaryDivRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      primaryViewerRef.current?.resize();
      primaryViewerRef.current?.render();
      overlayViewerRef.current?.resize();
      overlayViewerRef.current?.render();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [primaryPdbText, primaryBinding?.id]);

  const handleResetView = () => {
    const viewer = primaryViewerRef.current;
    if (!viewer || !initialView.current) return;
    cameraMode.current = showAssembly ? 'assembly' : 'chain';
    viewer.setView(initialView.current);
    viewer.render();
    if (overlayViewerRef.current && initialOverlayView.current) {
      overlayViewerRef.current.setView(initialOverlayView.current);
      overlayViewerRef.current.render();
    }
  };

  const handleFit = () => {
    const v = primaryViewerRef.current;
    if (!v || !primaryBinding) return;
    cameraMode.current = 'chain';
    if (compareBinding && overlayViewerRef.current) {
      overlayViewerRef.current.zoomTo({chain:compareBinding.chain});
      overlayViewerRef.current.render();
    }
    v.zoomTo({ model: 0, chain: primaryBinding.chain });
    v.render();
  };

  const handleFitAll = () => {
    cameraMode.current = 'assembly';
    if (!showAssembly) {
      setAssemblyVisible(true);
      return;
    }
    const v = primaryViewerRef.current;
    if (!v) return;
    overlayViewerRef.current?.zoomTo(proteinAtoms);
    overlayViewerRef.current?.render();
    v.zoomTo(showOverlay||layers.length?{predicate:proteinAtoms.predicate}:proteinAtoms);
    const frame=primaryDivRef.current;
    if(frame&&frame.clientWidth<frame.clientHeight)v.zoom(Math.max(.45,frame.clientWidth/frame.clientHeight));
    v.render();
  };

  const handleFocusResidue = () => {
    const v = primaryViewerRef.current;
    if (!v || !primaryBinding || (!fixedKey && !(movingKey && superposition))) return;
    cameraMode.current = 'residue';
    if (compareBinding && overlayViewerRef.current) {
      overlayViewerRef.current.zoomTo(movingKey ? residueSelection(compareBinding.chain, movingKey) : {chain:compareBinding.chain});
      overlayViewerRef.current.render();
    }
    v.zoomTo(focusSelection(primaryBinding.chain));
    v.render();
  };

  const handleFindContacts = () => {
    if (contacts !== null) {
      setContacts(null);
      return;
    }
    if (!parsedPrimary || !primaryBinding || !contactChain || !analysisMapping) return;
    const found = findInterfaceContacts(
      parsedPrimary,
      primaryBinding.chain,
      contactChain,
      analysisMapping,
      4.5
    );
    setAssemblyVisible(true);
    setContacts(found);
  };

  React.useImperativeHandle(captureRef, () => async () => {
    if (!primaryBinding) return {caption:'No structure bound to this component'};
    const viewer = primaryViewerRef.current;
    if (!primaryPdbText || !viewer || sceneRef.current?.id !== primaryBinding.id ||
        sceneRef.current.text !== primaryPdbText) throw Error('Structure is not ready');
    viewer.render();
    const origin = structureContext || primaryBinding.label + ' · ' +
      structureOriginLabel(primaryBinding) + ' · Chain ' + primaryBinding.chain + ' · No mapped residue';
    const overlay = showOverlay && compLayout === 'overlay' && superposition && compareBinding;
    const original=viewer.getView();
    let png:string;
    try{
      if(activeResiKey){
        viewer.zoomTo({model:0,chain:primaryBinding.chain});
        viewer.zoom(0.71);
        viewer.render();
      }
      png=viewer.pngURI();
    }finally{viewer.setView(original);viewer.render()}
    const hashes = await Promise.all([primaryBinding,showOverlay && superposition && compareBinding]
      .map(async binding => binding && (await coordinateSource(binding)).digest));
    const fingerprints = hashes[0] && 'PDB SHA-256 · '+hashes[0].slice(0,12)+
      (hashes[1] ? ' · compared '+hashes[1].slice(0,12) : '');
    const caption = [...layers.map(l=>l.label+' '+l.chain+' · '+l.count+' pairs · RMSD '+l.rmsd+' Å'),(position?'Seq '+activeAa+position:'No mapped residue')+' · '+origin, mappedRange?.label, primaryBinding.sourceNote,
      activeContact && 'Contact · '+contactEvidence(activeContact)+' · shortest observed heavy-atom distance ≤4.5 Å · '+primaryBinding.label,
      focusedFitRow && 'Fit row · '+fitRowKey(focusedFitRow)+' · '+focusedFitRow.status,
      showOverlay && !superposition && 'Overlay unavailable · primary only',
      overlay && 'Overlay · ' + overlay.label + ' · ' + structureOriginLabel(overlay) + ' · ' + otherPosition,
      overlay && superposition && 'Fit · '+superposition.pairedCount+' pairs · RMSD '+superposition.rmsd?.toFixed(3)+' Å',
      overlay && superposition && superposition.alternatePairCount > 0 &&
        superposition.alternatePairCount+' pairs use alternate Cα positions (occupancy selection)',
      overlay && (fitFirst || fitLast) && 'Author range · '+(fitFirst || 'start')+'–'+(fitLast || 'end'),
      showOverlay && superposition && compLayout !== 'overlay' && compareBinding &&
        'Primary view only · Compared with '+compareBinding.label+' · '+structureOriginLabel(compareBinding)+' · '+otherPosition,
      fingerprints].filter(Boolean).join(' / ');
    return {png, caption};
  });

  const handleSavePng = () => {
    const v = primaryViewerRef.current;
    if (!v) return;
    try {
      const uri = v.pngURI();
      const a = (primaryDivRef.current?.ownerDocument ?? document).createElement('a');
      a.href = uri;
      a.download = `${primaryBinding?.label ?? 'structure'}.png`;
      a.click();
    } catch {
      // Ignore export error
    }
  };

  const colorScale = colorMode === 'hydropathy'
    ? { label: 'Kyte–Doolittle', min: '−4.5', max: '+4.5' }
    : colorMode === 'bfactor'
      ? { label: 'B field', min: '≤10', max: '≥60' }
      : colorMode === 'sap' && sapResult
        ? { label: 'SAP', min: '≤−0.30', max: '≥0.30' }
        : null;

  return (
    <section id="structures" className="pane-section" aria-labelledby="structuresTitle">
      <div className="pane-heading">
        <h1 id="structuresTitle"><Box className="pane-symbol" size={15} aria-hidden="true"/>
          Structures{' '}
          {component.kind==="AA"&&!primaryBinding&&<small id="structureIdentity">
            Unbound
          </small>}
        </h1>
        {focusLink&&<a className="examples-link" href={focusLink} target={project.candidates.length>1?'_blank':undefined} rel="noreferrer">Focus view</a>}
        {primaryBinding && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onOpenStructureValues(primaryBinding, sapResult?.totalPositiveSap)}
            title="Inspect chain & residue values"
          >
            Values
          </button>
        )}
        <PaneActions id="structures" isMaximized={isMaximized} onToggleMaximize={onToggleMaximize}
          onExport={handleSavePng} exportLabel="Save structure PNG" disabled={!primaryPdbText} />
      </div>

      {primaryBinding&&<div className="scene-key" aria-label="Displayed models">
          {primaryBinding&&<b style={colorMode==='default'?{borderColor:isAtlas?sceneColors[0]:candidateColor(primaryBinding.candidateId)}:undefined}>Primary · {primaryBinding.label} · {primaryBinding.chain}</b>}
          {referencePartner&&<b style={{borderColor:'#a658b2'}}>Plot partner · {referencePartner}{!showAssembly?' · hidden':colorMode!=='default'?' · property colors':''}</b>}
          {showOverlay&&compareBinding&&<b style={colorMode==='default'?{borderColor:atlasComparison?sceneColors[1]:candidateColor(compareBinding.candidateId)}:undefined}>Compared · {compareBinding.label} · {compareBinding.chain}{!superposition?' (no fit)':compLayout==='parallel'?' (split)':''}</b>}
          {layers.map(l=><b key={l.id} style={colorMode==='default'?{borderColor:l.color}:undefined} title={l.count+' pairs · RMSD '+l.rmsd+' Å'+(l.unique?'':' · One of multiple alignments')}>{l.label} · {l.chain} · {l.rmsd.toFixed(2)} Å{l.unique?'':' · ambiguous fit'}</b>)}
        </div>}
      {/* Single Compact Structure Controls Strip */}
      <div className="strip !mb-1 structure-controls">
        {onChangeChain && chainChoices.length > 1 && (
          <select aria-label="Active structure chain" value={primaryBinding?.componentId ?? ''}
            onChange={e => onChangeChain(e.target.value)} title="Change the active bound chain">
            {chainChoices.map(binding => <option key={binding.componentId} value={binding.componentId}>
              Chain {binding.chain} · {project.components.find(c => c.id === binding.componentId)?.label ?? binding.label}
            </option>)}
          </select>
        )}
        {chainControls && (
          <div className="seg-group structure-chain-toggle" role="group" aria-label="Visible protein chains">
            <button type="button" aria-pressed={showAssembly} onClick={() => setAssemblyVisible(true)}
              title="Show all protein chains in the supplied coordinates">All chains</button>
            <button type="button" aria-pressed={!showAssembly} onClick={() => setAssemblyVisible(false)}
              title={`Show selected chain ${primaryBinding?.chain} only`}>Selected chain</button>
          </div>
        )}
        <select
          aria-label="Structure representation"
          value={representation}
          onChange={(e) => setRepresentation(e.target.value as StructureRepresentation)}
        >
          <option value="Cartoon">Cartoon</option>
          <option value="Stick">Stick</option>
          <option value="Sphere">Sphere</option>
        </select>
        <button type="button" aria-label="Surface" aria-pressed={surface}
          title="Solvent-excluded surface · visible protein chains of the active model"
          onClick={()=>setSurface(v=>!v)}>Surface{surface&&surfaceState==='busy'?'…':''}</button>
        {surface&&surfaceState==='failed'&&<small role="status">Surface unavailable</small>}

        <select
          aria-label="Structure coloring"
          value={colorMode}
          title="Color visible chains. B uses the deposited field, whose meaning depends on the source."
          onChange={(e) => {
            const next = e.target.value as StructureColorMode;
            setColorMode(next);
          }}
        >
          <option value="default">Default</option>
          <option value="hydropathy">Hydropathy (KD)</option>
          <option value="bfactor" disabled={!atomBFactors.size}>B field</option>
          <option value="sap" disabled={!analysisMapping}>SAP</option>
        </select>

        {colorMode==='sap'&&partnerOptions.length > 1 && <select aria-label="SAP context chain"
          value={partnerChain ?? ''} onChange={e => { setSelectedPartner(e.target.value); }}>
          <option value="">Select partner</option>
          {partnerOptions.map(chain => <option key={chain} value={chain}>Partner {chain}</option>)}
        </select>}

        {primaryPdbText && (chemistryView.features.length > 0 || contact.options.length > 0 || mappedDiffPositions.size > 0 || atoms.length > 0 || analysisOpen) && (
          <button id="structureAnalysisToggle" type="button" aria-controls="structureAnalysisPanel"
            aria-expanded={analysisOpen} onClick={() => setAnalysisOpen(!analysisOpen)}
            title="Modifications, contacts, differences and atoms">
            Analysis{(feature || selectedAtom || contacts || (showMutations && mappedDiffPositions.size)) ? ' \u2022' : ''}
              <ChevronDown aria-hidden="true" size={13}/>
          </button>
        )}
        {!showOverlay && compareBinding && (
          <button type="button" aria-pressed={false} onClick={onToggleOverlay}
            title={`Superpose ${compareBinding.label} onto ${primaryBinding?.label ?? 'primary'}`}>Overlay</button>
        )}
      </div>
      <div id="structureAnalysisPanel" hidden={!analysisOpen}>
        <ChemistryPicker view={chemistryView} jump={onChangePosition}/>
        <div className="analysis-controls" role="group" aria-label="Structure analysis">
          <div className="seg-group">
            {contact.options.length>0&&!contact.automatic&&
              <select aria-label={contactLabel+' chain'} value={contactChain??''}
                onChange={e=>{setSelectedContact(e.target.value);setContacts(null)}}>
                <option value="">{contact.known?contactLabel:'Chain'}…</option>
                {contact.options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
              </select>}
            {contactChain && (
              <button
                type="button"
                aria-pressed={contacts !== null}
                onClick={handleFindContacts}
                disabled={!analysisMapping}
                title={`Mapped residues within 4.5 Å of chain ${contactChain} · nearest heavy-atom contact`}
              >
                {contactLabel}{contact.automatic?' · '+contact.options[0].label:''}
              </button>
            )}
            {mappedDiffPositions.size > 0 && (
              <button
                type="button"
                aria-pressed={showMutations}
                onClick={() => setShowMutations((p) => !p)}
                disabled={!primaryPdbText}
                title="Highlight all sequence differences vs compared chain on the 3D fold"
              >
                Differences {mappedDiffPositions.size} mapped / {diffPositions.size} substitutions{!alignment?.tracks[1]?.unique?' *':''}
              </button>
            )}
          </div>
        </div>
        {primaryBinding&&!focusedFitRow&&activeResiKey&&atoms.length>0&&<div className="atom-inspector">
          <details key={primaryBinding.id+':'+activeResiKey}>
            <summary>Atoms
              {selectedAtom&&<strong>{selectedAtom.name}</strong>}
            </summary>
            <div className="atom-list">
              {[false,true].map(backbone=><div key={String(backbone)}><small>{backbone?'Backbone':'Side chain'}</small>
                {atoms.filter(a=>a.backbone===backbone).map(a=><button key={a.name}
                  aria-pressed={a===selectedAtom} title={a.name+' · '+a.element+(a.altLoc?' · alt '+a.altLoc:'')}
                  onClick={()=>setPicked(a===selectedAtom?undefined:{binding:primaryBinding.id,key:activeResiKey,name:a.name})}>
                  <i style={{background:elementColor(a.element)}}/>{a.name}</button>)}
                {!atoms.some(a=>a.backbone===backbone)&&<span>—</span>}
              </div>)}
            </div>
          </details>
        </div>}
      </div>
      {showMutations && mappedDiffPositions.size>0 && !alignment?.tracks[1]?.unique &&
        <small role="status">* Shown alignment only · other alignments possible</small>}
      {colorMode==='sap' && !!tasks.length && <small role="status" className="sap-progress">
        {sapResult&&<>{primaryBinding?.chain} · {sapResult.scoredPositions}/{component.sequence.length} scored {partnerChain?'· with '+partnerChain:'· isolated'} </>}
        {pending>0&&<>Calculating SAP · {tasks.length-pending}/{tasks.length} chains</>}
        {activeScore?.error || (unavailable>0?unavailable+' chains unavailable':'')}
      </small>}
      {primaryPdbText && !analysisMapping && <small role="status">
        SAP, contacts and 3D differences unavailable · mapping ambiguous or multiple models · overlay uses aligned pairs
      </small>}

      {/* Compact Overlay Strip */}
      {showOverlay && compareBinding && (
        <div id="overlayControls" className="strip !mb-1">
          {atlasComparison && alignment?.tracks[1] && !alignment.tracks[1].unique && <small title="One of multiple optimal alignments">Ambiguous fit</small>}
          <div className="seg-group" role="group" aria-label="Comparison layout">
            <button
              type="button"
              aria-pressed={compLayout === 'overlay'}
              onClick={() => updateOverlay({layout:'overlay'})}
            >
              Overlay
            </button>
            <button
              type="button"
              disabled={!!layers.length} aria-pressed={compLayout === 'parallel'}
              onClick={() => updateOverlay({layout:'parallel'})}
            >
              Split
            </button>
          </div>

          <button id="fitSummary" type="button" aria-expanded={fitOpen} aria-controls="fitSettings"
            onClick={() => setFitOpen(!fitOpen)} title="Fit range uses active structure author numbers. Alternate Cα positions use occupancy selection." className="text-[11.5px] font-semibold text-[var(--accent)] tabular-nums">
            {layers.length?"Fit range":fit
              ? fit.rmsd === null
                ? `${fit.pairedCount} matched Cα · need at least 3`
                : `RMSD ${fit.rmsd.toFixed(3)} Å · ${fit.pairedCount} pairs` +
                  (fit.alternatePairCount ? ` · ${fit.alternatePairCount} alt` : '')
              : comparisonFailed ? 'Comparison structure unavailable' : 'Aligning…'}
            <ChevronDown aria-hidden="true" size={13}/>
          </button>
          <button type="button" aria-label="Hide overlay" aria-pressed={true} onClick={onToggleOverlay}
            title="Hide compared model">Hide</button>
          <div id="fitSettings" hidden={!fitOpen}>
            <span id="overlayRange" className="flex items-center gap-1 text-[11px] text-[var(--secondary)]">
              Author
              <input
                type="number"
                title="First author residue number on the active structure"
                aria-label="Fit first residue"
                placeholder="1st"
                className="!w-12 !py-0.5 text-center tabular-nums"
                value={fitFirst}
                onChange={(e) => updateOverlay({first:e.target.value})}
              />
              –
              <input
                type="number"
                title="Last author residue number on the active structure"
                aria-label="Fit last residue"
                placeholder="Last"
                className="!w-12 !py-0.5 text-center tabular-nums"
                value={fitLast}
                onChange={(e) => updateOverlay({last:e.target.value})}
              />
            </span>

            <button type="button" onClick={() => {
              const detail = fitEvidenceRef.current;
              if (detail) { detail.open = true; detail.scrollIntoView({block:'nearest'}); }
            }} disabled={!fit}>Fit rows</button>
          </div>
        </div>
      )}



      {/* Interactive Interface Residue Chips */}
          {contacts && contacts.length === 0 && <small role="status">No mapped contacts within 4.5 Å</small>}
          {contacts && contacts.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] flex-shrink-0">
          <span className="font-semibold text-[var(--secondary)] whitespace-nowrap">
            {primaryBinding?.chain}↔{contactChain} ({contacts.length}):
          </span>
          {contacts.map((c) => (
            <button
              key={c.resiKey}
              type="button"
              className={`!py-0.5 !px-1.5 text-[11px] tabular-nums ${
                c.seqPos === position ? 'btn-primary' : ''
              }`}
              onClick={() => { setFitFocus(null); onChangePosition(c.seqPos); }}
              title={`${c.aa1}${c.seqPos} (${c.resiKey}) ↔ ${c.partnerChain}:${c.partnerAa1}${c.partnerResiKey} (${c.minDistanceA} Å)`}
            >
              {c.aa1}{c.resiKey}
            </button>
          ))}
        </div>
      )}

      {contacts && activeContact && <ContactComparisonEvidence contact={activeContact}
        source={primaryBinding ? [primaryBinding.label, structureOriginLabel(primaryBinding), primaryBinding.sourceNote].filter(Boolean).join(' · ') : 'Unknown'}
        partnerSelected={displayedPartnerKey === activeContact.partnerResiKey}
        onSelectPartner={() => setContactPartnerKey(activeContact.partnerResiKey)} />}
      {contacts && contactPartnerKey && <div className="panel-box">
        <strong>Partner {contactChain}:{contactPartnerKey}</strong>
        <p>Mapped residues with a contact to this partner residue</p>
        {partnerContacts.map(c => <button key={c.resiKey} aria-pressed={position === c.seqPos}
          onClick={() => { setContactPartnerKey(''); setFitFocus(null); onChangePosition(c.seqPos); }}>
          {contactEvidence(c)}
        </button>)}
      </div>}

      {primaryPdbText && colorScale && (
        <div className="structure-scale-bar" role="group" aria-label="Structure color scale">
          <strong>{colorScale.label}</strong>
          <div className="structure-scale-ramp">
            <div className="structure-color-gradient" style={colorMode==='sap'?{background:'linear-gradient(90deg,#1458c4,#91cdb8,#df410b)'}:undefined} />
            <div className="structure-color-limits"><span>{colorScale.min}</span><span>{colorScale.max}</span></div>
          </div>
          <small><i className="structure-missing-swatch" /> No value</small>
          {colorMode==='bfactor'&&<small>Deposited field · meaning and units depend on source</small>}
          {showOverlay&&compareBinding&&<small>Shared scale for both models</small>}
        </div>
      )}
      {/* 3Dmol Viewer Canvas Container */}
      <div id="structureViewport">
        <div className="view-actions" hidden={!primaryPdbText} role="group" aria-label="Structure tools">
          <button
            aria-label={chainControls ? 'Fit chain' : 'Fit'} type="button"
            onClick={handleFit}
            disabled={!primaryPdbText}
            title="Fit selected chain to viewport"
          >
            <ScanLine className="tool-symbol" aria-hidden="true"/>
          </button>
          {chainControls && (
            <button aria-label="Fit all" type="button" onClick={handleFitAll} disabled={!primaryPdbText}
              title="Fit all protein chains in the supplied coordinates"><Scan className="tool-symbol" aria-hidden="true"/></button>
          )}
          <button aria-label="Reset view" type="button" onClick={handleResetView} disabled={!primaryPdbText}
            title="Restore the initial orientation and zoom"><RotateCcw className="tool-symbol" aria-hidden="true"/></button>
          <button
            aria-label="Focus" type="button"
            onClick={handleFocusResidue}
            disabled={!primaryPdbText || (!fixedKey && !(focusedFitRow && movingKey && superposition))}
            title="Zoom to active residue"
          >
            <Crosshair className="tool-symbol" aria-hidden="true"/>
          </button>
        </div>

        <div className="mol-box">
          {primaryBinding && primaryPdbText && (
            <div className="mol-label-overlay">
              <span className="swatch" style={{ background: isAtlas ? sceneColors[0] : candidateColor(primaryBinding.candidateId) }} />{' '}
              {primaryBinding.label} · {primaryBinding.chain}
              {primaryBinding.resolution ? ` · ${primaryBinding.resolution}` : ''}
              <span
                className="inline-block ml-1 px-1 rounded text-[9px] font-bold tracking-wide"
                title={structureOriginLabel(primaryBinding)}
                aria-label={structureOriginLabel(primaryBinding)}
                style={{
                  background: primaryBinding.origin === 'Experimental' ? 'var(--exp)' : primaryBinding.origin === 'Predicted' ? 'var(--ext)' : 'var(--ref)',
                  color: primaryBinding.origin === 'Experimental' ? 'var(--exp-fg)' : primaryBinding.origin === 'Predicted' ? 'var(--ext-fg)' : 'var(--ref-fg)',
                }}
              >
                {originBadge(primaryBinding)}
              </span>
            </div>
          )}

          {/* Floating Active Coordinate Readout */}
          {primaryBinding && primaryPdbText && (
            <div id="structureContext" role="status" aria-live="polite" className="mol-coord-pill structure-coordinate-readout">
              {dnaPosition && <span>nt {dnaPosition} · </span>}
              {mappedRange && <span>{mappedRange.label} · </span>}
              {focusedFitRow ? <strong>Fit · {fitLabel(focusedFitRow.fixed)}{focusedFitRow.status !== 'no aligned partner' && ' · '+focusedFitRow.status}</strong> : activeResiKey ? (
                <>
                  <strong>
                    PDB {primaryBinding.chain}:{activeResiKey}
                  </strong>{' '}
                  {isAtlas ? activeStructureResidue?.resn : `· Seq ${activeAa}${position}`}
                  {numberJump}
                  {activeStructureResidue && activeStructureResidue.aa1 !== activeAa
                    ? ` · PDB ${activeStructureResidue.aa1}` : ''}
                  {isMutatedPos ? ` · Δ${compareAa}→${activeAa}` : ''}
                  {activeNumbered ? ` · ${scheme==='imgt'?'IMGT':'Kabat'} ${activeNumbered.schemePos} (${activeNumbered.region})` : ''}
                  {(!isAtlas||colorMode==='bfactor') && activeBfactor !== undefined ? ` · B ${activeBfactor.toFixed(1)}` : ''}
                  {activeSap !== undefined ? ` · SAP ${activeSap.toFixed(2)}` : ''}
                  {activeContact
                    ? ` · ↔${activeContact.partnerChain}:${activeContact.partnerResiKey} (${activeContact.minDistanceA}Å)`
                    : ''}
                  {sapResult ? ` · ΣSAP+ ${sapResult.totalPositiveSap.toFixed(2)}` : ''}
                </>
              ) : (
                <span>
                  {!position?'No mapped residue':isAtlas ? 'Coordinate mapping unavailable' : `Seq ${activeAa}${position} · No mapped coordinates`}
                </span>
              )}
              {position>0 && showOverlay && superposition && compareBinding && compLayout === 'overlay' &&
                <div>Compared · {otherPosition}</div>}
            </div>
          )}



          {!primaryBinding ? (
            <div key="unbound-empty" className="structure-empty">
              <Network size={32} strokeWidth={1.4} aria-hidden="true" />
              <span className="structure-empty-title">
                {component.kind === 'AA'
                  ? 'No structure bound'
                  : component.linkedProteinComponentId?'No structure mapped to this base':'No protein linked to this DNA'}
              </span>
              {component.kind==='DNA' && onChangeChain && project.components.filter(c=>
                c.kind==='AA' && c.candidateId===component.candidateId && boundStructure(project.structures,c)
              ).map(c=><button type="button" className="structure-import-button" key={c.id}
                onClick={()=>onChangeChain(c.id)}>View {c.label}</button>)}
              {component.kind === 'AA' && <span className="structure-empty-caption">{component.label}</span>}
              {component.kind === 'AA' && onOpenImport && (
                <button type="button" onClick={onOpenImport} className="structure-import-button">
                  Import PDB…
                </button>
              )}
            </div>
          ) : loadError ? (
            <div key="load-error" className="p-4 text-[12px] text-[var(--diff-mark)]">
              {loadError}
            </div>
          ) : !primaryPdbText ? (
            <div className="structure-empty" role="status">Loading structure…</div>
          ) : parsedPrimary && !parsedPrimary.residuesByChain[primaryBinding.chain]?.length ? (
            <div className="structure-empty" role="status">No coordinates for chain {primaryBinding.chain}</div>
          ) : (
            <div key="molecule-canvas" ref={primaryDivRef} id="molecule" className="mol-canvas"
              role="img" aria-label={`${primaryBinding.label}, ${showAssembly ? 'all protein chains' : 'selected chain'}; selected PDB chain ${primaryBinding.chain}`} />
          )}
        </div>

        {showOverlay && compLayout === 'parallel' && superposition && compareBinding && (
          <div className="mol-box">
            <div className="mol-label-overlay">
              <span className="swatch" style={{ background: atlasComparison ? '#e67d27' : candidateColor(compareBinding.candidateId) }} />{' '}
              {compareBinding.label} · {compareBinding.chain}
              {compareBinding.resolution ? ` · ${compareBinding.resolution}` : ''}
              <span
                className="inline-block ml-1 px-1 rounded text-[9px] font-bold tracking-wide"
                title={structureOriginLabel(compareBinding)}
                aria-label={structureOriginLabel(compareBinding)}
                style={{
                  background: compareBinding.origin === 'Experimental' ? 'var(--exp)' : compareBinding.origin === 'Predicted' ? 'var(--ext)' : 'var(--ref)',
                  color: compareBinding.origin === 'Experimental' ? 'var(--exp-fg)' : compareBinding.origin === 'Predicted' ? 'var(--ext-fg)' : 'var(--ref-fg)',
                }}
              >
                {originBadge(compareBinding)}
              </span>
            </div>
            <div role="status" className="mol-coord-pill structure-coordinate-readout">
              <strong>{otherPosition}</strong>
            </div>
            <div ref={overlayDivRef} id="overlayMolecule" className="mol-canvas"
              role="img" aria-label={`${compareBinding.label}, selected PDB chain ${compareBinding.chain}`} />
          </div>
        )}
      </div>
      {showOverlay && fit && primaryBinding && compareBinding && <FitComparisonEvidence
        evidenceRef={fitEvidenceRef} fit={fit} fixedLabel={primaryBinding.label + ' · ' + primaryBinding.chain}
        movingLabel={compareBinding.label + ' · ' + compareBinding.chain}
        fixedSource={[structureOriginLabel(primaryBinding), primaryBinding.sourceNote].filter(Boolean).join(' · ')}
        movingSource={[structureOriginLabel(compareBinding), compareBinding.sourceNote].filter(Boolean).join(' · ')}
        method={observedPairs ? 'Displayed sequence alignment' : 'Observed Cα sequence alignment (+4 match, −1 mismatch, −2 gap)'}
        selectedKey={focusedFitRow && fitRowKey(focusedFitRow)} onSelect={selectFitRow}
        onSetBound={(bound, number) => updateOverlay({[bound]:String(number)})}
        onClearRange={() => updateOverlay({first:'',last:''})}
        missingFixed={primaryMapping?.unobservedSeqPositions} missingMoving={compareMapping?.unobservedSeqPositions} />}
    </section>
  );
};
