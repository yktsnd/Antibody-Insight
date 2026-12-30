import {receiptInput,reviewReceipt,buildReviewedBatch,receiptCsv,type ReviewedBatch} from './domain/receiptReview';
import {DecisionPanel,saveLocalText} from './DecisionPanel';
import {serializeSelection} from './domain/workspaceSelection';
import {sequenceSpreadsheet} from './domain/sequenceSpreadsheet';
import {readImportFile} from './domain/importFile';
import {populatedProject} from './domain/webviewData';
import {Recovery, recoveryLabels, type RecoveryMode} from './Recovery';
import {legacyRows,previews} from './domain/recovery';
import { encodeView, decodeView, viewLimit } from './domain/sharedView';
import { observationPng, type PanelCapture } from './domain/observationCard';
import {inspectionProject,initialInspection} from './domain/inspectionProject';
import {atlasNumbering} from './domain/residueInspection';
import {chainTable,dnaTable,proteinTable} from './domain/chainTable';
import {fitLayer,sceneColors,compatibleChain} from './domain/atlasScene';

import {takeSelection} from './WindowsWorkspace';
import {openCoordinates} from './domain/localCoordinates';
import { entries } from './domain/atlas';
import { StructureAtlas } from './StructureAtlas';
import { AtlasComparison, DifferenceMap, PdbPanel } from './AtlasComparison';
import { demoStorageKey } from './domain/demoMode';
import { CircleHelp, ListTree, AlignLeft, ChartColumn, Box, ChevronDown, Moon, Sun, Upload, Menu, FilePlus2, FolderOpen, PanelsTopLeft, FileJson, FileText, FileSpreadsheet, Keyboard, X, BookMarked, NotebookPen, PanelsLeftBottom } from 'lucide-react';
import { PaneFrame } from './components/webview/PaneActions';
import { t, paneOrder } from './workspaceText';
import { getCandidatePalette } from './components/webview/AntibodiesPane';
import { mappedCodon, comparisonChoices } from './domain/sequenceTools';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AntibodiesPane } from './components/webview/AntibodiesPane';
import { DesignWorkspace } from './components/webview/DesignWorkspace';
import { LibraryWorkspace } from './components/webview/LibraryWorkspace';
import { PlotsPane } from './components/webview/PlotsPane';
import { SequencesPane } from './components/webview/SequencesPane';
import { StructuresPane } from './components/webview/StructuresPane';
import {
  type ActiveDialog,
  WebViewDialogs,
} from './components/webview/WebViewDialogs';
import {
  aaPosToDnaPos,
  areComponentsComparable,
  dnaPosToAaPos,
  formatFasta,
  mapPositionOnComponentSwitch,
  numberAntibodySequence,
  parseFastaText, invalidFastaRecords,
  parseGenBankText,
  parseMeasurementDelimitedTextDetailed,
} from './domain/sequenceTools';
import { boundStructure, candidatePosition, importReference, referenceForComponent, resolveCandidateComponent } from './domain/candidateSelection';
import { parsePdbText } from './domain/structuralAlignment';
import { projectSlot, isProjectSlot, workspaceKey } from './domain/demoMode';
import { loadReference, openProjectFiles, projectFiles, projectOpenError } from './domain/openProject';
import { addProject, entrySelection, loadLocalProject, saveLocalProject } from './domain/localProjectStore';
import {
  bookmarkPlot, resolveBookmarkPlot, readInspectionPlot, type InspectionPlotState,
  sameReference, usesReference, validPin, type ReferencePin,
  rememberWorkspaceSelection,
  restoreWorkspaceSelection,
  type PlotView,
  type WorkspaceSelection, overlayForPair, type OverlayView,
} from './domain/workspaceSelection';
import {
  buildFastaImportBatch,
  createInitialLibraryParts,
  createPublicMaturationProject,
  createSyntheticExampleProject,
  isProjectDataset,
  makeAntibodyDerivedMetrics,
  measurementCsv,
  normalizeStructureOrigins,
} from './domain/webviewData';
import type {
  BookmarkItem,
  CandidateRecord,
  LibraryPart,
  MeasurementObservation,
  NumberingScheme,
  PaneId,
  PdbImportOrigin,
  ProjectDataset,
  SequenceComponent,
  SequenceKind,
  TapReferencePackage,
  WorkspaceTab,
} from './domain/webviewTypes';

const PREFS_KEY = demoStorageKey('antibody-insight-webview-prefs-v1');
const BOOKMARKS_KEY = workspaceKey('antibody-insight-webview-bookmarks-v1');
const LIBRARY_KEY = demoStorageKey('antibody-insight-webview-library-v1');
const PROJECT_STORAGE_KEY = workspaceKey('antibody-insight-webview-project-v1');

function loadSavedProject(): ProjectDataset {
  try {
    const raw = exampleOnly ? null : localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isProjectDataset(parsed)) return populatedProject(normalizeStructureOrigins(parsed));
    }
  } catch {
    // ignore storage errors
  }
  return createPublicMaturationProject();
}

interface SavedPrefs {
  theme: 'light' | 'dark';
  splitWidthPct: number;
  splitHeightPct: number | null;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        splitWidthPct:
          typeof parsed.splitWidthPct === 'number' ? parsed.splitWidthPct : 39,
        splitHeightPct:
          Number.isFinite(parsed.splitHeightPct) && (parsed.manualHeight || parsed.splitHeightPct !== 44)
          ? Math.min(78,Math.max(20,parsed.splitHeightPct)) : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return { theme: systemDark ? 'dark' : 'light', splitWidthPct: 39, splitHeightPct: null };
}

import {count,markReady,paneOpened} from './usage';
const route = new URLSearchParams(location.search);
const openPlots = route.get('plot') === 'tap2';
const synthetic = route.get('example') === 'synthetic';
const atlasExample = route.get('example') === 'atlas' || (route.has('pdb') && !route.has('focus'));
const exampleOnly = atlasExample || synthetic || route.get('example') === 'compare';

export function App() {
  useEffect(()=>{if(!exampleOnly)markReady(false)},[]);
  const [preview,setPreview]=useState<ProjectDataset>();
  const [resetKey,resetPreview]=useState(0);
  const [history,setHistory]=useState<ProjectDataset[]>([]);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    if(route.get("selection")!=="1")return;
    void takeSelection().then(p=>{if(p)setPreview(p)}).catch(e=>setNotice(String(e.message)));
  },[]);
  async function previewFile(file:File){
    try{setPreview((await openCoordinates(file)).project);count('file_read');setNotice('')}
    catch(e){count('file_error');setNotice((e as Error).message)}
  }
  useEffect(()=>{
    if(!exampleOnly||preview||atlasExample)return;
    let active=true;
    const drag=(e:DragEvent)=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()};
    const drop=async(e:DragEvent)=>{
      const files=e.dataTransfer?.files;
      if(!files?.length)return;
      e.preventDefault();e.stopPropagation();
      try{
        if(files.length!==1)throw Error('Drop one PDB at a time.');
        const result=await openCoordinates(files[0]);count('file_read');
        if(active){setNotice('');setPreview(result.project)}
      }catch(err){count('file_error');if(active)setNotice((err as Error).message)}
    };
    window.addEventListener('dragover',drag,true);
    window.addEventListener('drop',drop,true);
    return ()=>{active=false;window.removeEventListener('dragover',drag,true);window.removeEventListener('drop',drop,true)};
  },[preview]);
  if(preview)return <Workbench key={resetKey+'-'+history.length+'-'+preview.id} pair={preview} reset={()=>resetPreview(i=>i+1)}
    open={(p,previous)=>{setHistory(h=>[...h,previous]);setPreview(p)}}
    back={()=>{setPreview(history.at(-1));setHistory(h=>h.slice(0,-1))}}/>;
  if(notice)return <main className="pdb-error" role="alert">{notice} <button onClick={()=>setNotice('')}>Back</button></main>;
  if (atlasExample) return <AtlasComparison route={route} render={pair=><Workbench pair={pair} open={(p,previous)=>{setHistory([previous]);setPreview(p)}}/>}/>;
  if (route.has('copy') && !isProjectSlot(projectSlot))
    return <main role="alert">Invalid project link. <a href="?">All examples</a></main>;
  if (synthetic || route.get('example') === 'compare' || (route.has('workspace'))) return <Workbench />;
  return <StructureAtlas id={route.get('pdb') ?? ''} onPreview={previewFile} />;
}

function Workbench({pair,open,back,reset}:{reset?:()=>void;pair?:ProjectDataset;open?:(p:ProjectDataset,previous:ProjectDataset)=>void;back?:()=>void}) {
  // A private file opened on the local home page must never autosave over a workspace.
  useEffect(()=>{if(exampleOnly)markReady(true)},[]);
  const readOnly = exampleOnly || !!pair;
  const [inspectionPlot,setInspectionPlot]=useState<InspectionPlotState>();
  const differences=useRef<HTMLDetailsElement>(null);
  const candidatePicker=useRef<HTMLDialogElement>(null);
  const titleSheet=useRef<HTMLDialogElement>(null);
  const [reviewing,setReviewing]=useState(false);
  const saveSheet = useRef<HTMLDialogElement>(null);
  const [copyError,setCopyError]=useState('');
  const [copyBusy,setCopyBusy]=useState(false);
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [theme, setTheme] = useState<'light' | 'dark'>(initialPrefs.theme);
  const [splitWidthPct, setSplitWidthPct] = useState(initialPrefs.splitWidthPct);
  const [manualHeight, setSplitHeightPct] = useState(initialPrefs.splitHeightPct);
  const [tab, setTab] = useState<WorkspaceTab>('project');

  const [project, storeProject] = useState<ProjectDataset>(() => pair ? pair : synthetic ? createSyntheticExampleProject() : readOnly ? createPublicMaturationProject() : loadSavedProject());
  // Estimate once per project. Filtering, expanding rows or adding data should not move a divider.
  const suggestedHeight = useRef(new Map<string,number>());
  if (!suggestedHeight.current.has(project.id)) {
    const n=project.candidates.length;
    suggestedHeight.current.set(project.id,n<=1?33:n===2?38:n<=5?44:50);
  }
  const splitHeightPct=manualHeight??suggestedHeight.current.get(project.id)??44;
  const [structureContext, setStructureContext] = useState('');
  const setProject:React.Dispatch<React.SetStateAction<ProjectDataset>>=React.useCallback(next=>{
    storeProject(p=>populatedProject(typeof next==='function'?next(p):next));
  },[]);
  const [savedAt,setSavedAt]=useState('');
  const [storage, setStorage] = useState<'saving' | 'saved' | 'failed'>('saving');
  const shortcuts = useRef<HTMLDialogElement>(null);
  const [missingCopy, setMissingCopy] = useState(false);
  const [projectHydrated, setProjectHydrated] = useState(false);
  const datasetOpened = useRef(false);
  const currentProject = useRef(project);
  currentProject.current = project;
  const bookmarkRequest = useRef(0);
  // Do not replace a recoverable selection with startup defaults during a temporary outage.
  const preserveSavedView = useRef(false);
  const allowViewChanges = () => { preserveSavedView.current = false; };
  const [plotView, setPlotView] = useState<PlotView>();
  const [plotGeneration, setPlotGeneration] = useState(0);
  const [projectGeneration, setProjectGeneration] = useState(0);
  const [rangeAnchor, setRangeAnchor] = useState<number|undefined>(pair?.inspection?.rangeAnchor);
  const [selectedComponentId, changeComponent] = useState(
    project.defaultComponentId
  );
  const [compareComponentId, setCompareComponentId] = useState<string>(
    project.defaultCompareComponentId ?? ''
  );
  const [position, changePosition] = useState<number>(project.defaultPosition);
  function setSelectedComponentId(id: string) {
    if(!pair&&id!==selectedComponentId&&!visibleModels.includes(id))setExtraIds([]);
    changeComponent(id);
    setRangeAnchor(undefined);
  }
  function setPosition(next: number, anchor?: number) {
    changePosition(next);
    setRangeAnchor(anchor !== next ? anchor : undefined);
  }
  const [scheme, setScheme] = useState<NumberingScheme>(pair?.inspection?.scheme??(pair&&route.get('scheme')==='kabat'?'kabat':'imgt'));
  const [showDomains, setShowDomains] = useState(true);
  const [extraIds,setExtraIds]=useState<string[]>(pair?.sceneLayers??[]);
  const [sceneError,setSceneError]=useState('');
  const [requestedOverlay, setOverlay] = useState<OverlayView|undefined>(()=>{
    if(!readOnly)return;
    if(pair?.inspection)return initialInspection(pair)?.overlay;
    const a=project.structures.find(b=>b.componentId===project.defaultComponentId);
    const b=project.structures.find(b=>b.componentId===project.defaultCompareComponentId);
    if(!a||!b||a.id===b.id)return;
    return {fixed:a.id,moving:b.id,layout:'overlay',first:'',last:''};
  });
  const [featureSet,setFeatureSet]=useState<import('./domain/chemistry').Feature[]>([]);
  const [selectedFeature,chooseFeature]=useState(-1);
  const chemistryView={features:featureSet,selected:selectedFeature,choose:chooseFeature};
  const [interfacePositions, setInterfacePositions] = useState<number[]>([]);
  const [inspectedRefSnapshot, setInspectedRefSnapshot] = useState<{
    compId: string;
    compareId: string;
    pos: number;
  } | null>(null);

  const [selectedMetric, setSelectedMetric] = useState(project.measurements[plotView?.yRow ?? -1]?.metric ?? project.defaultMetric);
  const [visibleMetrics, setVisibleMetrics] = useState<string[]>(() => {
    return [...new Set([project.defaultMetric,...project.measurements.map(m=>m.metric)].filter(Boolean))];
  });
  const [mobilePane, setMobilePane] = useState<PaneId>(openPlots?'plots':route.has('residue')&&!route.has('vs')?'structures':'antibodies');
  const [alignRequest, setAlignRequest] = useState(readOnly&&project.defaultCompareComponentId ? 1 : 0);
  const [showHint, setShowHint] = useState(() => {
    try { return readOnly || !localStorage.getItem(demoStorageKey('ai.compare-hint.v1')); } catch { return true; }
  });
  function dismissHint() {
    setShowHint(false);
    try { if (!readOnly) localStorage.setItem(demoStorageKey('ai.compare-hint.v1'), 'seen'); } catch { /* Session only */ }
  }
  const [hiddenPanes, setHiddenPanes] = useState<PaneId[]>([]);
  const [maximizedPane, setMaximizedPane] = useState<PaneId | null>(null);
  const [dialog, setDialog] = useState<ActiveDialog>(null);
  const [designInitialPos, setDesignInitialPos] = useState<number>(project.defaultPosition);
  const capturePlot = useRef<PanelCapture>(null);
  const captureStructure = useRef<PanelCapture>(null);
  const cardDialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState('');
  const [cardError, setCardError] = useState('');
  const cardRequest = useRef(0);
  const [recovery,setRecovery]=useState<RecoveryMode>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Ready');
  const [installed, setInstalled] = useState<{pkg: TapReferencePackage; pin: ReferencePin} | null>();
  const [showValues, setShowValues] = useState(false);
  const [savedPin, setSavedPin] = useState<ReferencePin>();
  const applicable = useMemo(() => installed && usesReference(project,installed.pkg),[installed,project.measurements]);
  const pin = savedPin ?? (applicable ? installed?.pin : undefined);
  const paused = pin !== undefined && !sameReference(pin,installed?.pin);
  // Withhold a mismatched package from all four panes, including the table and card.
  const tapReference = paused ? null : installed?.pkg ?? null;
  const referenceWarning = installed === undefined ? '' : paused
    ? 'TAP-2 paused · Saved reference unavailable · '+(pin && validPin(pin) ? pin.version+' ('+pin.digest.slice(0,12)+')' : 'invalid selection')
    : !installed ? 'TAP-2 unavailable' : '';

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    try {
      const raw = readOnly ? null : localStorage.getItem(BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [libraryParts, setLibraryParts] = useState<LibraryPart[]>(() => {
    try {
      const raw = readOnly ? null : localStorage.getItem(LIBRARY_KEY);
      return raw ? JSON.parse(raw) : createInitialLibraryParts();
    } catch {
      return createInitialLibraryParts();
    }
  });

  useEffect(()=>{
    if(readOnly||!crypto.subtle)return;
    let live=true;
    void Promise.all(libraryParts.map(async part=>{
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(part.sequence));
      const sha256Short=Array.from(new Uint8Array(bytes).slice(0,6),n=>n.toString(16).padStart(2,'0')).join('');
      return {...part,sha256Short};
    })).then(parts=>{
      if(live&&parts.some((p,i)=>p.sha256Short!==libraryParts[i].sha256Short))setLibraryParts(parts);
    }).catch(()=>{if(live)setStatusMessage('Library checksums unavailable')});
    return ()=>{live=false};
  },[libraryParts,readOnly]);

  const workspaceRef = useRef<HTMLElement | null>(null);
  const openJsonInputRef = useRef<HTMLInputElement | null>(null);
  const [actionsOpen,setActionsOpen]=useState(false);
  const [contextOpen,setContextOpen]=useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  // Close header menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  // Sync data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ theme, splitWidthPct, splitHeightPct:manualHeight, manualHeight:manualHeight!==null })
      );
    } catch {
      // ignore
    }
  }, [theme, splitWidthPct, manualHeight]);

  const persistedBookmarks = useRef(bookmarks);
  useEffect(() => {
    if (readOnly || persistedBookmarks.current === bookmarks) return;
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
      persistedBookmarks.current = bookmarks;
    } catch {
      setStatusMessage('Bookmark changes are temporary. Browser storage is unavailable.');
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      if (!readOnly) localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryParts));
    } catch {
      // ignore
    }
  }, [libraryParts]);

  useEffect(() => {
    if (readOnly || projectSlot || !projectHydrated) return;
    try {
      const serializable: ProjectDataset = {
        ...project,
        structures: project.structures
          .filter((s) => !s.pdbUrl.startsWith('mem://') || Boolean(s.embeddedPdb))
      };
      if (!readOnly) localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore storage quota errors
    }
  }, [project, projectHydrated]);

  // Load TAP-2 664 clinical-stage Fv reference package once
  useEffect(() => {
    const controller = new AbortController();
    loadReference(controller.signal)
      .then(result => { if (!controller.signal.aborted) setInstalled(result); })
      .catch(() => { if (!controller.signal.aborted) setInstalled(null); });
    return () => controller.abort();
  }, []);

  const allMetrics = useMemo(() => {
    const set = new Set<string>();
    for (const m of project.measurements) set.add(m.metric);
    return Array.from(set);
  }, [project.measurements]);

  const activeComponent = useMemo(
    () =>
      project.components.find((c) => c.id === selectedComponentId) ??
      project.components[0],
    [project.components, selectedComponentId]
  );

  const compareComponent = useMemo(
    () => project.components.find((c) => c.id === compareComponentId && areComponentsComparable(activeComponent, c)),
    [project.components, compareComponentId, activeComponent]
  );
  // Project the structure only. The selected sequence and saved position stay in DNA coordinates.
  function linkedChain(dna:SequenceComponent){
    return project.components.find(c=>c.kind==='AA' && c.candidateId===dna.candidateId &&
      c.id===dna.linkedProteinComponentId && c.linkedCodingComponentId===dna.id);
  }
  const linked=activeComponent.kind==='DNA'?linkedChain(activeComponent):undefined;
  const mappedBase=useMemo(()=>linked?dnaPosToAaPos(activeComponent,position,linked.sequence):null,
    [linked,activeComponent,position]);
  const projected=linked&&boundStructure(project.structures,linked)?linked:undefined;
  // Structure positions are one-based. Zero means no residue, including outside the CDS.
  const projectedPosition=useMemo(()=>projected&&mappedBase&&
    mappedCodon(activeComponent,projected,mappedBase.aaPos)?.positions.includes(position)
      ?mappedBase.aaPos:0,[activeComponent,projected,mappedBase,position]);
  const structureChain=projected??activeComponent;
  const otherChain=projected&&compareComponent?linkedChain(compareComponent):compareComponent;
  const structureCompare=otherChain&&areComponentsComparable(structureChain,otherChain)?otherChain:undefined;
  const fixed = boundStructure(project.structures,structureChain)?.id;
  const atlasLocation=useMemo(()=>{
    if(projected||!fixed?.startsWith('atlas-'))return undefined;
    const binding=boundStructure(project.structures,activeComponent);
    if(!binding?.embeddedPdb)return undefined;
    return {pdb:binding.label,chain:binding.chain,residues:parsePdbText(binding.embeddedPdb).residuesByChain[binding.chain]};
  },[fixed,project,activeComponent]);
  const atlasURL=atlasLocation?'?'+new URLSearchParams({pdb:atlasLocation.pdb,chain:atlasLocation.chain,residue:atlasLocation.residues[position-1]?.resiKey??''}):'?';
  const coordinateChain=!projected&&!!fixed?.startsWith('atlas-');
  const defaultDistribution=project.inspection?.distribution??{us:false,field:'',highlight:'',chosen:''};
  const currentDistribution=inspectionPlot?.distribution??defaultDistribution;
  const validChoice=!currentDistribution.chosen||(currentDistribution.owner??project.defaultComponentId)===activeComponent.id;
  const distribution=validChoice?currentDistribution:{...currentDistribution,chosen:''};
  const mode=inspectionPlot?.mode??(readOnly||(!project.measurements.length&&coordinateChain)?'reference':'measurements');
  useEffect(()=>{
    if(!validChoice)setInspectionPlot(prev=>({...prev,mode,distribution}));
  },[validChoice,activeComponent.id]);
  const moving = structureCompare && boundStructure(project.structures,structureCompare)?.id;
  const coordinatePair=coordinateChain && !!moving?.startsWith('atlas-');
  const overlay = useMemo(() => overlayForPair(requestedOverlay,fixed,moving),[requestedOverlay,fixed,moving]);
  useEffect(() => {
    if (requestedOverlay && !overlay) {
      if (readOnly && project.candidates.length>1 && fixed && moving && fixed!==moving) {
        setOverlay({fixed,moving,layout:requestedOverlay.layout,first:'',last:''});
        return;
      }
      setOverlay(undefined);
      setStatusMessage(activeComponent.kind==='DNA'?'':'Overlay cleared. Check the structure pair and fit range.');
    }
  },[requestedOverlay,overlay,readOnly,project.candidates.length,fixed,moving]);

  const layers=useMemo(()=>{
    if(!coordinateChain || (compareComponent&&!overlay))return [];
    const selected=new Set([activeComponent.candidateId]);
    if(overlay&&compareComponent)selected.add(compareComponent.candidateId);
    return extraIds.flatMap(id=>{
      const c=project.components.find(item=>item.id===id);
      if(!c||selected.has(c.candidateId))return [];
      const layer=fitLayer(project,activeComponent,id,overlay?.first?Number(overlay.first):undefined,overlay?.last?Number(overlay.last):undefined);
      if(!layer)return [];
      const color=sceneColors[selected.size];selected.add(c.candidateId);
      return [{...layer,color}];
    });
  },[project,pair,coordinateChain,extraIds,activeComponent,overlay,compareComponent]);
  const visibleModels=useMemo(()=>[activeComponent.id,...(overlay&&compareComponent?[compareComponent.id]:[]),...layers.map(l=>l.id)],[activeComponent,overlay,compareComponent,layers]);
  const [chainChoices,setChainChoices]=useState<Record<string,string>>({});
  const [chainColumns,setChainColumns]=useState(['Chain length','Chain pI','Chain mass','Chain GRAVY']);
  const [chainMetric,setChainMetric]=useState('Chain length');
  const [plotChains,setPlotChains]=useState(false);
  const coordinatesOnly=coordinateChain&&project.components.every(c=>project.structures.some(s=>s.componentId===c.id&&s.id.startsWith('atlas-')));
  const registeredScene=!coordinateChain&&!!fixed&&activeComponent.kind==='AA'&&project.candidates.length>1&&project.candidates.every(c=>project.structures.some(b=>b.candidateId===c.id&&!b.id.startsWith('atlas-')));
  const models=useMemo(()=>coordinatesOnly||registeredScene?chainTable(project,activeComponent,visibleModels,chainChoices):undefined,
    [coordinatesOnly,registeredScene,project,activeComponent,visibleModels,chainChoices]);
  const scene=coordinatesOnly?models:undefined;
  const chainData=scene&&!project.measurements.length?scene.project:undefined;
  const tableColumns=chainData?chainColumns:visibleMetrics;
  const changeColumns=chainData?setChainColumns:setVisibleMetrics;
  const species=inspectionPlot?.prefs?.species??'Human';
  const propertyData=useMemo(()=>activeComponent.kind==='DNA'?dnaTable(project,activeComponent,species):
    (models?.project??proteinTable(project,activeComponent)),[project,activeComponent,models,species]);
  const chainPlot=!!propertyData&&plotChains;
  function toggleRegistered(id:string){
    const next=project.components.find(c=>c.id===id);
    const other=next&&boundStructure(project.structures,next);
    if(!next||!fixed||!other||!areComponentsComparable(activeComponent,next))return;
    setSceneError('');
    if(visibleModels.includes(id)){setOverlay(undefined);return}
    setCompareComponentId(id);
    setAlignRequest(n=>n+1);
    setOverlay({fixed,moving:other.id,layout:'overlay',first:'',last:''});
  }
  function changeSceneChain(id:string){
    const chain=project.components.find(c=>c.id===id);
    if(!chain)return;
    setChainChoices(prev=>({...prev,[chain.candidateId]:id}));
    if(!scene){
      if(chain.candidateId===activeComponent.candidateId)handleSelectComponent(id);
      else if(visibleModels.some(key=>project.components.find(c=>c.id===key)?.candidateId===chain.candidateId))toggleRegistered(id);
      return;
    }
    if(chain.candidateId===activeComponent.candidateId)inspectModel(id);
    else if(visibleModels.some(key=>project.components.find(c=>c.id===key)?.candidateId===chain.candidateId))toggleObject(id);
  }
  function chooseObjects(ids:string[]){
    if(ids.length>=sceneColors.length){setSceneError('Six visible. Hide one to continue.');return}
    setSceneError('');
    const first=project.components.find(c=>c.id===ids[0]);
    const second=first&&areComponentsComparable(activeComponent,first)?first:undefined;
    setCompareComponentId(second?.id??'');
    setOverlay(second&&fixed?{fixed,moving:second.id,layout:'overlay',first:'',last:''}:undefined);
    setExtraIds(second?ids.slice(1):ids);
    if(second)setAlignRequest(n=>n+1);
  }
  function toggleObject(id:string){
    const c=project.components.find(c=>c.id===id);
    if(!c||!compatibleChain(activeComponent,c))return;
    const ids=visibleModels.slice(1).filter(key=>project.components.find(v=>v.id===key)?.candidateId!==c.candidateId);
    if(!visibleModels.includes(id)){
      if(!fitLayer(project,activeComponent,id)){setSceneError('No valid fit for this chain.');return}
      ids.push(id);
    }
    chooseObjects(ids);
  }
  function soloObject(id:string){
    setExtraIds([]);setSceneError('');setOverlay(undefined);setCompareComponentId('');
    if(id!==activeComponent.id){setSelectedComponentId(id);setPosition(1)}
  }

  const activeNumbered = useMemo(() => {
    if(activeComponent.kind!=='AA')return undefined;
    if(project.structures.some(s=>s.componentId===activeComponent.id&&s.id.startsWith('atlas-'))){
      const row=atlasNumbering(project,activeComponent,scheme)[position-1];
      return row?.schemePos?row:undefined;
    }
    const nums = numberAntibodySequence(
      activeComponent.sequence,
      activeComponent.chainRole,
      scheme
    );
    return nums.find((r) => r.seqPos === position && r.region !== 'Unassigned');
  }, [activeComponent, position, scheme, project]);

  const loadProjectDataset = (next: ProjectDataset, view?: WorkspaceSelection) => {
    next = populatedProject(normalizeStructureOrigins(next));
    datasetOpened.current = true;
    setProject(next);
    applyProjectView(next,view);
    setStatusMessage(`Loaded ${next.title}`);
  };

  const applyProjectView = (next: ProjectDataset, view?: WorkspaceSelection) => {
    view ??= initialInspection(next);
    setPlotChains(false);setChainChoices({});setChainColumns(['Chain length']);
    setInspectionPlot(readInspectionPlot(view?.inspectionPlot));
    const extras=Array.isArray(next.sceneLayers)?next.sceneLayers.filter(id=>typeof id==='string' &&
      next.structures.some(s=>s.id===id && s.id.startsWith('atlas-'))).slice(0,4):[];

    if(view?.overlay)setAlignRequest(n=>n+1);
    setProjectGeneration((generation) => generation + 1);
    setSelectedComponentId(view?.componentId ?? next.defaultComponentId);
    setExtraIds((view?.componentId??next.defaultComponentId)===next.defaultComponentId && (view?.compareId??next.defaultCompareComponentId??'')===(next.defaultCompareComponentId??'')?extras:[]);
    setCompareComponentId(view?.compareId ?? next.defaultCompareComponentId ?? '');
    const defaultComponent = next.components.find(c => c.id === next.defaultComponentId);
    setPosition(view?.position ?? Math.max(1, Math.min(defaultComponent?.sequence.length ?? 1, next.defaultPosition || 1)), view?.rangeAnchor);
    setShowValues(view?.showValues === true);
    setSavedPin(view?.reference);
    setPlotView(view?.plot);
    const metric = next.measurements[view?.plot?.yRow ?? -1]?.metric ?? next.defaultMetric;
    setSelectedMetric(metric);
    const metrics = Array.from(new Set(next.measurements.map((m) => m.metric)));
    const vis = metric ? [metric,...metrics.filter(m=>m!==metric)] : metrics;
    setVisibleMetrics(vis);
    setOverlay(view?.overlay);
    setShowDomains(view?.showDomains ?? true);
    setScheme(view?.scheme ?? 'imgt');
    setInterfacePositions([]);
    setInspectedRefSnapshot(null);
    setMobilePane("antibodies");
    setHiddenPanes([]);
    setMaximizedPane(null);
    setDialog(null);
    setTab('project');
  };

  useEffect(() => {
    let cancelled = false;
    if (readOnly) { setProjectHydrated(true); return; }
    let canSave = !projectSlot;
    void loadLocalProject()
      .catch(() => null) // Fall back to the synchronous localStorage snapshot.
      .then(async (stored) => {
        if (projectSlot && !isProjectDataset(stored)) {
          if (!cancelled) setMissingCopy(true);
          return;
        }
        canSave = true;
        const next = isProjectDataset(stored) ? stored : project;
        let mismatch = false;
        let received = false;
        const entry = await entrySelection().catch(()=>undefined);
        const storage = entry ? { getItem:(key:string) => {
          try {
            const saved = localStorage.getItem(key);
            if (saved !== null) return saved;
          } catch { /* IndexedDB still has the initial selection. */ }
          received = true;
          return entry;
        }} : undefined;
        const view = await restoreWorkspaceSelection(next,storage,() => { mismatch = true; });
        if (!cancelled && !datasetOpened.current) {
          if (next !== project || view) loadProjectDataset(next, view);
          if (received && view) {
            setMobilePane('sequences');
            setStatusMessage('Shared view opened in a separate local copy.');
          }
          preserveSavedView.current = mismatch;
          if (mismatch) setStatusMessage('Saved view skipped. Structure files could not be verified.');
        }
      })
      .finally(() => {
        if (!cancelled && canSave) setProjectHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (readOnly || !projectHydrated) return;
    let current = true;
    setStorage('saving');
    void saveLocalProject(project).then(() => {
      if (current) { setStorage('saved'); setSavedAt(new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})); }
    }).catch((error: unknown) => {
      if (!current) return;
      setStorage('failed');
      const detail = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Local save failed; export the project JSON. ${detail}`);
    });
    return () => { current = false; };
  }, [project, projectHydrated]);

  useEffect(() => {
    if (readOnly || !projectHydrated) return;
    if (installed === undefined || preserveSavedView.current) return;
    return rememberWorkspaceSelection(project, {
      reference: pin, showValues, showDomains, overlay, inspectionPlot,
      componentId: selectedComponentId, compareId: compareComponent?.id ?? '', position, rangeAnchor, scheme, plot: plotView,
    });
  }, [projectHydrated, project, selectedComponentId, compareComponent, position, rangeAnchor, scheme, plotView, installed, pin, showValues, showDomains, overlay,inspectionPlot]);

  const referenceIdFor = (next: SequenceComponent) =>
    referenceForComponent(project.components, activeComponent, next, compareComponent)?.id ?? '';

  const handleSelectComponent = (compId: string, alignedPosition?: number) => {
    const nextComp = project.components.find((c) => c.id === compId);
    if (!nextComp) return;
    if (alignedPosition !== undefined && (!areComponentsComparable(activeComponent, nextComp) ||
        !Number.isInteger(alignedPosition) || alignedPosition < 1 || alignedPosition > nextComp.sequence.length)) return;
    setInspectedRefSnapshot(null);
    setSelectedComponentId(compId);
    setPosition(alignedPosition ?? mapPositionOnComponentSwitch(activeComponent, nextComp, position));
    setStatusMessage('Ready');

    setCompareComponentId(alignedPosition !== undefined ? activeComponent.id : referenceIdFor(nextComp));
  };

  const selectCandidateComponent = (next: SequenceComponent) => {
    if (next.id === activeComponent.id) return;
    const aligned = candidatePosition(activeComponent, next, position, scheme);
    setInspectedRefSnapshot(null);
    setSelectedComponentId(next.id);
    setPosition(aligned ?? 1);
    setCompareComponentId(referenceIdFor(next));
    setStatusMessage(aligned === null ? 'No unique position match. Showing the start of the sequence.' : 'Ready');
  };

  const handleSelectCandidate = (candidateId: string) => {
    const candidate = project.candidates.find(c => c.id === candidateId);
    if (!candidate) return;
    const id=scene?.selected.get(candidateId);
    if(id)return inspectModel(id);
    const next = resolveCandidateComponent(project.components, activeComponent, candidateId);
    if (next) selectCandidateComponent(next);
    else if (project.components.some(c => c.candidateId === candidateId)) {
      setDialog({ type: 'chooseComponent', candidate });
    } else {
      setStatusMessage(`${candidate.label} has no sequence. Selection unchanged.`);
    }
  };

  function compareWith(reference: SequenceComponent) {
    if (!areComponentsComparable(activeComponent, reference)) return;
    count('sequence');
    setInspectedRefSnapshot(null);
    if(scene){
      const rest=visibleModels.slice(1).filter(key=>project.components.find(c=>c.id===key)?.candidateId!==reference.candidateId);
      chooseObjects([reference.id,...rest]);
      return;
    }
    setCompareComponentId(reference.id);
    const binding=boundStructure(project.structures,projected?linkedChain(reference)??reference:reference);
    if(fixed&&binding)setOverlay({fixed,moving:binding.id,layout:'overlay',first:'',last:''});
    setAlignRequest(n => n + 1);
    setStatusMessage('Ready');
    dismissHint();
  }

  function toggleComparison(candidateId:string){
    if(compareComponent?.candidateId!==candidateId)return requestComparison(candidateId);
    if(scene)chooseObjects(visibleModels.slice(1).filter(id=>id!==compareComponent.id));
    else {setCompareComponentId('');setOverlay(undefined)}
    setStatusMessage('Ready');
  }

  function requestComparison(candidateId: string) {
    const candidate = project.candidates.find(c => c.id === candidateId);
    if (!candidate || candidateId === activeComponent.candidateId) return;
    const selected=project.components.find(c=>c.id===models?.selected.get(candidateId));
    if(selected&&areComponentsComparable(activeComponent,selected))return compareWith(selected);
    const references = comparisonChoices(project.components, activeComponent, candidateId);
    if (references.length === 1) compareWith(references[0]);
    else if (references.length) setDialog({ type: 'chooseComponent', candidate, references });
    else setStatusMessage(`No matching chain in ${candidate.label}. Comparison unchanged.`);
  }

  // A direct click supplies its own observed position. A plot click does not:
  // transfer only a unique alignment, otherwise start at the first residue.
  function inspectModel(id:string,pos?:number){
    const next=project.components.find(c=>c.id===id);
    if(!next)return;
    if(id===activeComponent.id){if(pos)setPosition(pos);return}
    const mapped=pos??candidatePosition(activeComponent,next,position,scheme);
    const others=visibleModels.filter(key=>{
      const c=project.components.find(item=>item.id===key);
      return c && compatibleChain(next,c);
    });
    const partner=others.find(key=>areComponentsComparable(next,project.components.find(c=>c.id===key)!));
    setInspectedRefSnapshot(null);
    setSelectedComponentId(id);
    setPosition(mapped??1);
    setCompareComponentId(partner??'');
    setOverlay(partner?{fixed:id,moving:partner,layout:'overlay',first:'',last:''}:undefined);
    setExtraIds(others.filter(key=>key!==partner));
    if(partner)setAlignRequest(n=>n+1);
    const chain=project.structures.find(s=>s.componentId===id)?.chain??next.chainRole??next.label;
    setStatusMessage(mapped==null
      ?`Chain ${chain} · position 1 · previous position not transferred (no unique match)`
      :next.label);
  }
  function pickMarker(id:string){
    inspectModel(id);
    focusPane('sequences');
  }
  function appendCoordinates(next:ProjectDataset){
    if(!isProjectDataset(next)){setStatusMessage('Cannot add this structure.');return}
    const compare=next.defaultCompareComponentId;
    setProject(next);
    setCompareComponentId(compare??'');
    setExtraIds(next.sceneLayers??[]);
    if(compare && overlay?.moving!==compare)setOverlay({fixed:activeComponent.id,moving:compare,layout:'overlay',first:'',last:''});
    if(compare)setAlignRequest(n=>n+1);
    focusPane(compare||next.sceneLayers?.length?'structures':'antibodies');
  }

  const handleSwapCompare = (alignedPosition: number) => {
    if (!compareComponent || !areComponentsComparable(activeComponent, compareComponent)) return;
    setInspectedRefSnapshot(null);
    setSelectedComponentId(compareComponent.id);
    setCompareComponentId(activeComponent.id);
    setPosition(alignedPosition);
    setStatusMessage(`Swapped active sequence to ${compareComponent.label}`);
  };

  const handleInspectAlignedReference = (nextPos: number | null) => {
    if (inspectedRefSnapshot) {
      setSelectedComponentId(inspectedRefSnapshot.compId);
      setCompareComponentId(inspectedRefSnapshot.compareId);
      setPosition(inspectedRefSnapshot.pos);
      setInspectedRefSnapshot(null);
      setStatusMessage('Returned to aligned candidate');
      return;
    }
    if (!compareComponent || nextPos === null) return;
    setInspectedRefSnapshot({
      compId: activeComponent.id,
      compareId: compareComponent.id,
      pos: position,
    });
    setSelectedComponentId(compareComponent.id);
    setCompareComponentId(activeComponent.id);
    setPosition(nextPos);
    setStatusMessage(`Inspecting aligned reference (${compareComponent.label} pos ${nextPos})`);
  };

  const handleJumpToLinkedDna = (aaPos: number) => {
    if (!activeComponent.linkedCodingComponentId) return;
    const dnaComp = project.components.find(
      (c) => c.id === activeComponent.linkedCodingComponentId
    );
    if (!dnaComp) return;
    const dnaPos = aaPosToDnaPos(dnaComp, aaPos, activeComponent.sequence);
    setInspectedRefSnapshot(null);
    setSelectedComponentId(dnaComp.id);
    setCompareComponentId(referenceIdFor(dnaComp));
    setPosition(dnaPos ?? 1);
    setStatusMessage(
      `${activeComponent.sequence[aaPos - 1] ?? ''}${aaPos} → ${dnaComp.label} ${dnaPos ?? 1} bp`
    );
  };

  const handleJumpToLinkedProtein = (dnaPos: number) => {
    if (!activeComponent.linkedProteinComponentId) return;
    const protComp = project.components.find(
      (c) => c.id === activeComponent.linkedProteinComponentId
    );
    if (!protComp) return;
    const mapped = dnaPosToAaPos(activeComponent, dnaPos, protComp.sequence);
    setInspectedRefSnapshot(null);
    setSelectedComponentId(protComp.id);
    setCompareComponentId(referenceIdFor(protComp));
    setPosition(mapped?.aaPos ?? 1);
    setStatusMessage(
      mapped
        ? `${mapped.codon} → ${protComp.label} ${mapped.aa}${mapped.aaPos}`
        : `${activeComponent.label} → ${protComp.label}`
    );
  };

  // Drag splitters
  const startDrag = (axis: 'col' | 'row', e: React.PointerEvent) => {
    e.preventDefault();
    const container = workspaceRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      if (axis === 'col') {
        const pct = ((ev.clientX - rect.left) / rect.width) * 100;
        setSplitWidthPct(Math.max(20, Math.min(75, Math.round(pct))));
      } else {
        const pct = ((ev.clientY - rect.top) / rect.height) * 100;
        setSplitHeightPct(Math.max(20, Math.min(78, Math.round(pct))));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleExportFasta = () => {
    if(!project.components.some(c=>c.sequence)){setStatusMessage('No sequences to export');return}
    const fasta = project.components.filter(c=>c.sequence)
      .map((c) => {
        const cand = project.candidates.find((x) => x.id === c.candidateId);
        return formatFasta(`${cand?.label ?? c.candidateId} | ${c.label}`, c.sequence, c.kind);
      })
      .join('\n\n');
    const blob = new Blob([fasta], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}.fasta`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage(`Exported ${project.components.length} sequences to FASTA`);
  };

  const handleExportCsv = () => {
    const blob = new Blob([measurementCsv(project)], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-results.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage(`Exported ${project.measurements.length} measurements to CSV`);
  };

  const transferView = async (file?: File) => {
    const request = ++bookmarkRequest.current;
    const current = () => project === currentProject.current && request === bookmarkRequest.current;
    setDialog(null);
    if (installed === undefined || paused || (file && file.size > viewLimit)) {
      setStatusMessage(file && file.size > viewLimit ? 'Invalid Web view file.' : 'Check the TAP-2 reference first.');
      return;
    }
    try {
      if (!file) {
        const text = await encodeView(project,{
          componentId:activeComponent.id, compareId:compareComponent?.id ?? '', position, rangeAnchor,
          scheme, plot:plotView, showDomains, showValues, overlay, reference:pin,
        });
        if (!current()) return;
        const url = URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Observation.aiview';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url),1000);
        setStatusMessage('Web view saved. Open it with the same project.');
        return;
      }
      const view = await decodeView(project,await file.text(),applicable ? installed?.pin : undefined);
      if (!current()) return;
      applyProjectView(project,view);
      setPlotGeneration(n => n+1);
      setMobilePane('sequences');
      setStatusMessage('Web view restored from the matching project.');
    } catch (error) {
      if (!current()) return;
      const reason = error instanceof Error && ['Open the identical Web project first.','TAP-2 reference differs.',
        'Structure files differ or are unavailable.','This older view has no structure fingerprint.'].includes(error.message)
        ? error.message : 'Check the file and selection.';
      setStatusMessage((file ? 'View unchanged. ' : 'View not saved. ')+reason);
    }
  };

  function currentInspection(){
    if(!pair)return {...project,defaultComponentId:activeComponent.id,defaultPosition:position,
      defaultCompareComponentId:compareComponent?.id,inspection:{scheme,rangeAnchor,overlay,distribution}};
    const result=inspectionProject(project,{componentId:activeComponent.id,compareId:compareComponent?.id??'',
      position,rangeAnchor,scheme,overlay},layers.map(layer=>layer.id));
    result.inspection!.distribution=distribution;
    return result;
  }
  useEffect(()=>{
    if(!projectHydrated||readOnly||!projectSlot||route.get('import')!=='1')return;
    const url=new URL(location.href);
    url.searchParams.delete('import');
    window.history.replaceState(null,'',url);
    setDialog({type:'import'});
  },[projectHydrated,readOnly]);
  async function editCopy(withImport=false){
    if(copyBusy)return;
    setCopyBusy(true);
    try{
      const key=await addProject('local-file',currentInspection());
      location.assign('?workspace=1&copy='+key+(withImport?'&import=1':''));
    }catch{
      setCopyError('Could not save a separate copy. Check browser storage or export JSON.');
      saveSheet.current?.showModal();
      setCopyBusy(false);
    }
  }
  const currentSelection=():WorkspaceSelection=>({
    reference:pin,showValues,showDomains,overlay,inspectionPlot:inspectionPlot??{mode,distribution},
    componentId:activeComponent.id,compareId:compareComponent?.id??'',position,rangeAnchor,scheme,plot:plotView
  });
  async function saveSnapshot(){
    const data=readOnly?currentInspection():project;
    const savedSelection=await serializeSelection(data,currentSelection());
    saveLocalText(data.id+'-snapshot.json',JSON.stringify({...data,savedSelection}));
  }
  const handleExportProjectJson = () => {
    const json = JSON.stringify(readOnly?currentInspection():project, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage(`Exported ${project.id}.json`);
  };

  const opening = useRef(false);
  const openSeparate = async (create:()=>Promise<string>) => {
    if (opening.current || readOnly) return;
    if (storage !== 'saved') {
      setStatusMessage(storage === 'saving' ? 'Still saving. Try again shortly.' : 'Local save failed. Export JSON before leaving this page.');
      return;
    }
    opening.current = true;
    try {
      const key = await create();
      location.assign('?workspace=1&copy='+key);
    } catch (error) {
      setStatusMessage(projectOpenError(error));
      opening.current = false;
    }
  };

  const handleNewBlankProject = () => {
    void openSeparate(() => addProject('local-new',{
      id: `project-${Date.now()}`,
      title: 'Untitled antibody project',
      subtitle: 'Local blank workspace — import FASTA or PDB to start',
      note: '',
      candidates: [
        {
          id: 'cand-1',
          label: 'Candidate 1',
        },
      ],
      components: [
        {
          id: 'cand-1-sequence',
          candidateId: 'cand-1',
          label: 'Sequence',
          kind: 'AA',
          sequence: '',
        },
      ],
      measurements: [],
      structures: [],
      defaultComponentId: 'cand-1-sequence',
      defaultPosition: 1,
      defaultMetric: '',
    }));
  };

  const isVisible = (pane: PaneId) => {
    if (hiddenPanes.includes(pane)) return false;
    // Maximizing keeps sibling panes mounted for card capture and view state.
    return true;
  };

  const importGenBankPayload = (candidateId: string, text: string) => {
    const parsed = parseGenBankText(text);
    if (!parsed) {
      setStatusMessage('Invalid GenBank');
      return false;
    }
    const ts = Date.now();
    const dnaId = `gb-dna-${ts}`;
    const verifiedCds = parsed.features.filter(
      (feature) => feature.type === 'CDS' && feature.translationVerified && feature.verifiedTranslation
    );
    const cds = verifiedCds.length === 1 ? verifiedCds[0] : undefined;
    const protId = cds ? `gb-aa-${ts}` : undefined;
    const newComps: ProjectDataset['components'] = [
      {
        id: dnaId,
        candidateId,
        label: parsed.label,
        kind: parsed.kind,
        circular: parsed.circular,
        sequence: parsed.sequence,
        features: parsed.features,
        linkedProteinComponentId: protId,
      },
    ];
    if (cds?.verifiedTranslation && protId) {
      newComps.push({
        id: protId,
        candidateId,
        label: cds.label,
        kind: 'AA',
        sequence: cds.verifiedTranslation,
        linkedCodingComponentId: dnaId,
      });
    }
    setProject((prev) => ({
      ...prev,
      components: [...prev.components, ...newComps],
    }));
    setSelectedComponentId(dnaId);
    setCompareComponentId('');
    setPosition(cds ? cds.start : 1);
    setTab('project');
    setStatusMessage(`Imported ${parsed.label} (${parsed.sequence.length} ${parsed.kind === 'DNA' ? 'bp' : 'aa'})`);
    return true;
  };

  const importMeasurementsPayload = (text: string) => {
    let batch;
    try { batch=sequenceSpreadsheet(text,project); }
    catch(error){window.alert(error instanceof Error?error.message:'Invalid sequence table.');return false;}
    if(batch){
      const {components,candidates}=batch;
      setProject(prev=>({...prev,candidates:[...prev.candidates,...candidates],components:[...prev.components,...components]}));
      setSelectedComponentId(components[0].id);
      setPosition(1);setCompareComponentId('');setOverlay(undefined);setTab('project');
      setStatusMessage('Imported '+components.length+' sequences');
      return true;
    }
    const parsedResult = parseMeasurementDelimitedTextDetailed(text, project.candidates);
    const parsed = parsedResult.rows;
    const issueDetails=parsedResult.issues?.map(issue=>
      `Record ${issue.record}, ${issue.column}: ${issue.reason}`).join('\n');
    if (!parsed.length) {
      window.alert(parsedResult.error ?? [
        'No matching rows. Check candidate IDs, numeric values, SD/SEM and kind (Measured, EXP, REF, CALC or EXT).',
        issueDetails
      ].filter(Boolean).join('\n'));
      return false;
    }
    const fingerprint=(row:typeof parsed[number])=>JSON.stringify(Object.entries(row)
      .filter(([k,v])=>k!=='id'&&k!=='sourceRow'&&v!=null&&v!=='').sort(([a],[b])=>a.localeCompare(b)));
    const seen=new Map<string,{existing:number;prior:number;examples:number[]}>();
    for(const row of project.measurements){
      const key=fingerprint(row);
      const group=seen.get(key)??{existing:0,prior:0,examples:[]};
      group.existing++;seen.set(key,group);
    }
    const duplicates:string[]=[];
    let duplicateCount=0;
    for(const [index,row] of parsed.entries()){
      const key=fingerprint(row);
      const group=seen.get(key)??{existing:0,prior:0,examples:[]};
      const record=parsedResult.recordNumbers?.[index]??index+2;
      if(group.existing||group.prior){
        duplicateCount++;
        if(duplicates.length<10){
        const candidate=project.candidates.find(c=>c.id===row.candidateId)?.label??row.candidateId;
        duplicates.push(`Record ${record} · ${candidate} · ${row.metric}: ${group.existing} existing`+
          (group.prior?`, ${group.prior} prior CSV record(s) (${group.examples.join(', ')}${group.prior>group.examples.length?', …':''})`:''));
        }
      }
      group.prior++;
      if(group.examples.length<3)group.examples.push(record);
      seen.set(key,group);
    }
    const warnings=[
      parsed.some(r=>r.sd!=null&&r.sem!=null&&r.n!=null&&Math.abs(r.sd/Math.sqrt(r.n)-r.sem)>1e-6)?
        'SD and SEM differ from the usual SD / √n relation. Check the uncertainty method. Both values will be preserved.':'',
      parsedResult.ignored?.length?'Columns not imported: '+parsedResult.ignored.join(', '):'',
      parsedResult.skippedRows?'Excluded CSV records (header = 1): '+parsedResult.rejected?.join(', '):'',
      issueDetails??'',
      duplicateCount?duplicateCount+' possible duplicate(s). Continue only for independent readings.':'',
      ...duplicates,
      duplicateCount>duplicates.length?`Showing ${duplicates.length} duplicate examples.`:'',
      !/^(?:[^\r\n]*[,\t])?\"?(kind|type)\"?(?:[,\t]|$)/i.test(text.split(/\r?\n/)[0])?'No kind column. Confirm these are experimental (EXP).':''
    ].filter(Boolean);
    if(warnings.length&&!window.confirm([...warnings,'Append '+parsed.length+' readings to '+project.title+'?'].join('\n')))return false;
    const ts = Date.now();
    const obs: MeasurementObservation[] = parsed.map((r, i) => ({
      sourceRow:r.sourceRow ?? parsedResult.recordNumbers?.[i] ?? i+2,
      id: `import-v2-${ts}-${i}`,
      ...r,
    }));
    const newMetrics = Array.from(new Set(obs.map((o) => o.metric)));
    setProject((prev) => ({
      ...prev,
      measurements: [...prev.measurements, ...obs],
    }));
    setVisibleMetrics((prev) => {
      const next = [...prev];
      for (const m of newMetrics) {
        if (!next.includes(m)) next.push(m);
      }
      return next;
    });
    setPlotChains(false);setSelectedMetric(newMetrics[0]);
    setInspectionPlot(state=>({prefs:{...state?.prefs,source:'assay'},distribution:state?.distribution??project.inspection?.distribution??{us:false,field:'',highlight:'',chosen:''},mode:'measurements'}));
    setPlotView({xRow:-1,yRow:project.measurements.length,plotStyle:'bar',measureMode:'SD',profileScope:'tap',logX:false,logY:false,showTapOverlay:false});
    setPlotGeneration(n=>n+1);
    setTab('project');
    setStatusMessage(
      parsedResult.skippedRows > 0
        ? `Imported ${obs.length} measurements; skipped ${parsedResult.skippedRows} invalid or unmatched rows`
        : `Imported ${obs.length} measurements`
    );
    return true;
  };

  function acceptReviewed(batch:ReviewedBatch){
    const measurements=batch.measurements.map(r=>({...r,id:'review-'+crypto.randomUUID()}));
    const first=batch.components[0];
    setProject(prev=>({...prev,candidates:[...prev.candidates,...batch.candidates],
      components:[...prev.components,...batch.components],measurements:[...prev.measurements,...measurements]}));
    if(first){setSelectedComponentId(first.id);setCompareComponentId('');setPosition(1)}
    if(measurements.length){
      setVisibleMetrics(prev=>[...new Set([...prev,...measurements.map(m=>m.metric)])]);
      setSelectedMetric(measurements[0].metric);setPlotView(undefined);setPlotChains(false);
      setInspectionPlot(prev=>({mode:'measurements',distribution,prefs:{...prev?.prefs,source:'assay'}}));setPlotGeneration(n=>n+1);
    }
    setStatusMessage('Review saved · '+batch.components.length+' sequences · '+measurements.length+' measurements');
  }

  const handleWorkspaceDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    if (files.length === 1 && /\.aiview$/i.test(files[0].name)) return transferView(files[0]);
    if (files.some(file => /\.(json|aip|aiview)$/i.test(file.name))) {
      return openSeparate(() => openProjectFiles(files));
    }
    let pendingPdb = false;
    for (const file of files) {
      const lower = file.name.toLowerCase();
      let text:string;
      try { text=await readImportFile(file); }
      catch(error){window.alert(file.name+' · '+(error instanceof Error?error.message:'Could not read file.'));continue;}
      if(files.length===1 && /\.(csv|tsv|xlsx|fasta|fa|txt)$/.test(lower)){
        const kind=/\.(csv|tsv|xlsx)$/.test(lower)?'csv':'fasta';
        const label=file.name.replace(/\.[^.]+$/,'');
        const input=receiptInput(text,kind,label);
        const rows=reviewReceipt(input,{},project,{},'auto');
        if(input.error || !rows.length || rows.some(r=>r.status==='Held'||r.warning||r.row.type==='ledger') ||
            (kind==='fasta'&&invalidFastaRecords(text).length)){
          const uncertainty=rows.find(r=>r.warning?.includes('SD and SEM'));
          if(uncertainty&&!window.confirm(uncertainty.warning+' · Review rows?'))return;
          setDialog({type:'import',receipt:{kind,text,name:file.name,label}});
        }else{
          const batch=buildReviewedBatch(rows,{},project,'auto');
          acceptReviewed(batch);
          const record=receiptCsv(input,rows,{file:file.name,version:'',source:'',received:''},project,{},batch);
          setProject(prev=>({...prev,receipts:[...prev.receipts??[],record]}));
        }
        return;
      }
      if (lower.endsWith('.gb') || lower.endsWith('.gbk') || lower.endsWith('.genbank') || lower.endsWith('.dna')) {
        importGenBankPayload(activeComponent.candidateId, text);
      } else if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.xlsx')) {
        importMeasurementsPayload(text);
      } else if (/\.(pdb|ent|cif|mmcif)$/.test(lower)) {
        if (pendingPdb) {
          setStatusMessage('Review one PDB at a time in Import.');
          continue;
        }
        const parsed = parsePdbText(text);
        if (parsed.chains.length === 0) {
          setStatusMessage(`No polymer chains found in ${file.name}`);
          continue;
        }
        const label = file.name.replace(/\.(pdb|ent|cif|mmcif)$/i, '');
        pendingPdb = true;
        setDialog({
          type: 'import',
          pdbComponentId: activeComponent.kind === 'AA' ? activeComponent.id : undefined,
          pdbText: text,
          pdbLabel: label,
          pdbChain: parsed.chains.length === 1 ? parsed.chains[0] : '',
        });
        setStatusMessage(`Review PDB origin and chain for ${file.name}`);
      } else if (lower.endsWith('.fasta') || lower.endsWith('.fa') || lower.endsWith('.txt')) {
        const invalid=invalidFastaRecords(text);
        if(invalid.length){setStatusMessage(file.name+' not imported: '+invalid.join('; '));continue}
        const entries = parseFastaText(text);
        if (entries.length === 0) continue;
        if (entries.some((entry) => entry.kind === 'ambiguous')) {
          setStatusMessage(`${file.name} not imported: choose AA or DNA in Import.`);
          continue;
        }
        const batch = buildFastaImportBatch(entries, {
          targetCandidateId: '__auto__',
          fallbackLabel: file.name.replace(/\.(fasta|fa|txt)$/i, ''),
          kindOverride: 'auto',
        });
        if (batch.components.length === 0) continue;
        const newMetrics = Array.from(new Set(batch.measurements.map((m) => m.metric)));
        setProject((prev) => ({
          ...prev,
          candidates: [...prev.candidates, ...batch.candidates],
          components: [...prev.components, ...batch.components],
          measurements: [...prev.measurements, ...batch.measurements],
        }));
        if (newMetrics.length > 0) {
          setVisibleMetrics((prev) => Array.from(new Set([...prev, ...newMetrics])));
          setSelectedMetric((cur) => cur || newMetrics[0]);
        }
        setSelectedComponentId(batch.components[0].id);
        setPosition(1);
        setTab('project');
        setStatusMessage(
          `Imported ${batch.components.length} seq${batch.candidates.length > 1 ? ` (${batch.candidates.length} candidates)` : ''}`
        );
      }
    }
  };

  const coding = useMemo(() => {
    const dna = project.components.find(c => c.id === activeComponent.linkedCodingComponentId);
    if (!dna) return '';
    const match = mappedCodon(dna, activeComponent, position);
    if (!match) return '';
    const [a, b, c] = match.positions;
    const span = b === a + 1 && c === b + 1 ? a + '–' + c : match.positions.join(',');
    return 'DNA nt ' + span + ' (' + match.codon + ')';
  }, [activeComponent, position, project.components]);

  const currentPane = maximizedPane ?? (hiddenPanes.includes(mobilePane)
    ? paneOrder.find(id => !hiddenPanes.includes(id)) : mobilePane);
  function focusPane(id: PaneId) {
    paneOpened(id);
    setMobilePane(id);
    setTab('project');
    setHiddenPanes(previous => previous.filter(pane => pane !== id));
    if (maximizedPane !== id) setMaximizedPane(null);
    requestAnimationFrame(() => {
      const dock = document.querySelector<HTMLElement>('[data-dock="' + id + '"]');
      const vacancy = dock?.querySelector<HTMLButtonElement>('.pane-vacancy button');
      if (vacancy) return vacancy.click();
      const selected = id === 'antibodies' ? '.candidate-row.is-active button[draggable]' :
        id === 'sequences' ? '.is-selected .aln-res' : '.pane-host';
      (dock?.querySelector<HTMLElement>(selected) ?? dock?.querySelector<HTMLElement>('.pane-host'))?.focus();
    });
  }

  async function openCard() {
    setMenuOpen(false);
    const request = ++cardRequest.current;
    setCard('');
    setCardError('');
    cardDialog.current?.showModal();
    try {
      if (!capturePlot.current || !captureStructure.current) throw Error('Missing panes');
      const [plot, structure] = await Promise.all([capturePlot.current(),captureStructure.current()]);
      const image = await observationPng({
        title:project.title,
        candidate:project.candidates.find(c=>c.id===activeComponent.candidateId)?.label ?? 'Unknown candidate',
        component:activeComponent.label, sequence:activeComponent.sequence, position, rangeAnchor,
        numbering:activeNumbered ? scheme.toUpperCase()+' '+activeNumbered.schemePos+' · '+activeNumbered.region : '',
        compare:compareComponent && [project.candidates.find(c=>c.id===compareComponent.candidateId)?.label,
          compareComponent.label].filter(Boolean).join(' / '),
        plot, structure,
      });
      if (request === cardRequest.current) setCard(image);
    } catch {
      if (request === cardRequest.current) setCardError('Could not prepare the card. Show all four panes and wait for them to load, then retry.');
    }
  }

  function workspaceKeys(event: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || !projectHydrated || event.defaultPrevented || event.isComposing || dialog || cardDialog.current?.open || shortcuts.current?.open) return;
    const target = event.target as HTMLElement;
    if (!target.closest) return;
    if (event.key === 'Escape') {
      if(differences.current?.open)differences.current.open=false;
      else if (menuOpen) setMenuOpen(false);
      else if (maximizedPane) setMaximizedPane(null);
      return;
    }
    if (target.closest('input,textarea,select,[contenteditable=true]')) return;
    if (target.matches('[role=tab]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      const tabs = Array.from(target.parentElement!.querySelectorAll<HTMLButtonElement>('[role=tab]'));
      const index = tabs.indexOf(target as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
        (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
      event.preventDefault();
      tabs[next].click();
      tabs[next].focus();
      return;
    }
    if (event.key === '?') {
      shortcuts.current?.showModal();
      return;
    }
    if (!event.ctrlKey || event.metaKey || event.repeat) return;
    const pane = paneOrder[Number(event.key) - 1];
    const key = event.key.toLowerCase();
    if (pane) focusPane(pane);
    else if (key === 'd') setTheme(theme === 'dark' ? 'light' : 'dark');
    else if (key === 'i') {if(readOnly)void editCopy(true);else setDialog({ type: 'import' });}
    else if (key === 'e') event.shiftKey ? handleExportCsv() : handleExportFasta();
    else return;
    event.preventDefault();
    setMenuOpen(false);
  }

  useEffect(() => {
    window.addEventListener('keydown', workspaceKeys);
    return () => window.removeEventListener('keydown', workspaceKeys);
  });

  const palette = getCandidatePalette(theme);
  function candidateTag(component: SequenceComponent, label: string) {
    const index = project.candidates.findIndex(candidate => candidate.id === component.candidateId);
    const binding=scene&&project.structures.find(s=>s.componentId===component.id);
    const name = binding?.label??project.candidates[index]?.label;
    const layer=visibleModels.indexOf(component.id);
    if (!name) return null;
    return <span className="context-tag" title={label + ' · ' + name + ' · ' + component.label}>
      <i className="swatch" style={{ background: scene&&layer>=0?sceneColors[layer]:palette[index % palette.length] }} />
      <span>{name} · {binding?.chain??component.label}</span>
    </span>;
  }

  if (missingCopy) return <main role="alert">This local project is unavailable in this browser. <a href="?">All examples</a></main>;
  if (!projectHydrated) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3" style={{ background: 'var(--chrome)' }}>
        <span className="brand" style={{ fontSize: 18, color: 'var(--accent)', letterSpacing: '-0.4px' }}>
          Antibody Insight
        </span>
        <span className="text-xs" style={{ color: 'var(--secondary)' }}>
          Restoring local workspace…
        </span>
      </main>
    );
  }

  return (
    <div
      className={'wv-shell' + (tab === 'project' ? ' project-shell' : '') + (readOnly ? ' sample-only' : '')}
      onPointerDownCapture={allowViewChanges}
      onKeyDownCapture={allowViewChanges}
      onDropCapture={allowViewChanges}
      onKeyDown={event => {
        if ((event.target as HTMLElement).ownerDocument === document) return;
        workspaceKeys(event.nativeEvent);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          if (readOnly) { e.preventDefault(); return; }
          e.preventDefault();
          if (!isDraggingFile) setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => readOnly ? e.preventDefault() : void handleWorkspaceDrop(e)}
    >
      {reviewing&&!readOnly&&<DecisionPanel project={project} view={currentSelection()} close={()=>setReviewing(false)}
        add={d=>setProject(prev=>({...prev,decisions:[...prev.decisions??[],d]}))}
        restore={v=>{setReviewing(false);applyProjectView(project,v);setPlotGeneration(n=>n+1);setMobilePane('sequences')}}
        backup={saveSnapshot}/>}
      {isDraggingFile && <div className="wv-drop-overlay">Drop FASTA / GB / .dna / PDB / CSV / XLSX / JSON</div>}
      {/* Header Chrome Matching WebView */}
      <header className="wv-header" data-expanded={actionsOpen} onKeyDown={e=>{if(e.key==='Escape')setActionsOpen(false)}}>
        <button className="mobile-actions" aria-label="More workspace actions" aria-expanded={actionsOpen} onClick={()=>setActionsOpen(v=>!v)}>{actionsOpen?'×':'•••'}</button>
        {!readOnly&&recovery&&<Recovery mode={recovery} onClose={()=>setRecovery(undefined)} key={'review-'+projectGeneration} project={project} ready={storage==='saved'} onCopy={copy=>void openSeparate(()=>addProject('local-new',copy))}/>}
        <a href="?" className="brand" title="All structure examples"><img className="brand-mark" src={import.meta.env.BASE_URL+"antibody-insight.svg"} width="23" height="23" alt="" />Antibody Insight</a>
        <a href="?" className="examples-link">Examples</a>
        {readOnly&&!pair&&project.candidates.length>1&&<>
          <button className="add-structure" onClick={()=>candidatePicker.current?.showModal()}>+ Compare</button>
          <dialog ref={candidatePicker} className="shortcut-sheet inspection-save" aria-label="Compare candidates">
            <button aria-label="Close" onClick={()=>candidatePicker.current?.close()}><X size={15}/></button>
            <h2>Compare with {project.candidates.find(c=>c.id===activeComponent.candidateId)?.label}</h2>
            <div className="save-choices">{project.candidates.filter(c=>c.id!==activeComponent.candidateId).map(c=>
              <button key={c.id} onClick={()=>{candidatePicker.current?.close();requestComparison(c.id)}}>{c.label}</button>)}</div>
          </dialog>
        </>}
        {pair&&open&&<PdbPanel scheme={scheme} visible={visibleModels} key={activeComponent.id} project={project} active={activeComponent} position={position} open={p=>open({...p,inspection:{scheme,distribution:distribution,overlay:p.defaultCompareComponentId?
          {fixed:p.defaultComponentId,moving:p.defaultCompareComponentId,layout:'overlay',first:'',last:''}:undefined}},currentInspection())}/>}
        {!readOnly&&tab==='project'&&coordinateChain&&boundStructure(project.structures,activeComponent)?.embeddedPdb&&
          <PdbPanel editable key={activeComponent.id} scheme={scheme} visible={visibleModels} project={project}
            active={activeComponent} position={position} open={appendCoordinates}/>}
        {tab==='project'&&inspectedRefSnapshot&&currentPane==='structures'&&
          <button onClick={()=>{handleInspectAlignedReference(null);focusPane('sequences')}}>↩ Sequence</button>}
        {readOnly&&<button className="edit-copy" disabled={copyBusy} onClick={()=>void editCopy()} title="Edit a copy to import your files">Edit copy</button>}
        {readOnly&&<button disabled={copyBusy} title="Import files into a local copy" onClick={()=>void editCopy(true)}>Import…</button>}
        {readOnly&&<button aria-label="Save options" onClick={()=>saveSheet.current?.showModal()}>Save</button>}
        {readOnly&&<button onClick={()=>reset?reset():location.reload()}>Reset</button>}
        <dialog ref={saveSheet} className="shortcut-sheet inspection-save" aria-label="Save options">
          <button aria-label="Close" onClick={()=>saveSheet.current?.close()}><X size={15}/></button>
          <h2>Save a copy</h2>
          <div className="save-choices">
          <button disabled={copyBusy} onClick={()=>{saveSheet.current?.close();void editCopy()}}>Save in this browser</button>
          <button onClick={()=>openJsonInputRef.current?.click()}>Open project JSON…</button>
          <button onClick={()=>{saveSheet.current?.close();void openCard()}}>Observation card…</button>
          <button onClick={()=>void saveSnapshot().then(()=>saveSheet.current?.close()).catch(()=>setCopyError('Could not save this view. Check the structure files.'))}>Save project + view</button>
          {!readOnly&&<button onClick={()=>{saveSheet.current?.close();setReviewing(true)}}>Review decisions…</button>}
          <button onClick={()=>{handleExportProjectJson();saveSheet.current?.close()}}>Export project JSON</button>
          <button onClick={()=>{handleExportFasta();saveSheet.current?.close()}}>All sequences · FASTA</button>
          {!!project.measurements.length&&<button onClick={()=>{handleExportCsv();saveSheet.current?.close()}}>Results · CSV</button>}
          </div>
          <p>Project + view keeps the current selection in one JSON file. Includes source records and decisions.</p>
          <details><summary>Storage &amp; privacy</summary>
            <p>Browser copies stay in this profile on this site. Clearing site data removes them. Keep a JSON backup.</p>
            <p>Opening the site loads the app and examples from this host. Files you open stay on this device. Reopening the hosted site may require internet access.</p>
          </details>
          {copyError&&<p role="alert">{copyError}</p>}
        </dialog>

        <div className="wv-tabs" role="tablist" aria-label="Workspace tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'project'}
            tabIndex={tab === 'project' ? 0 : -1}
            onClick={() => setTab('project')}
          >
            {t('project')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'library'}
            tabIndex={tab === 'library' ? 0 : -1}
            onClick={() => {paneOpened('library');setTab('library')}}
          >
            {t('library')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'design'}
            tabIndex={tab === 'design' ? 0 : -1}
            onClick={() => {
              setDesignInitialPos(position);
              setTab('design');
            }}
          >
            {t('design')}
          </button>
        </div>

        <button
          type="button"
          id="projectTitle"
          className="project-pill"
          aria-haspopup="dialog"
          title={readOnly ? 'Current selection' : `${project.subtitle} (click to switch)`}
          onClick={() => readOnly ? titleSheet.current?.showModal() : setDialog({ type: 'example' })}
        >
          {!readOnly && <i className={'storage-dot ' + storage} title={t(storage)} aria-label={t(storage)} />}
          <span>{pair&&scene&&project.candidates.length>1?project.candidates.map(c=>project.structures.find(s=>s.candidateId===c.id)?.label).join(' ↔ '):project.title.replace(/ vs /g,' ↔ ')}</span>
          <small>{project.candidates.length} {t(project.candidates.length === 1 ? 'candidate' : 'candidates')}</small>
          <ChevronDown size={13} />
        </button>

        <dialog ref={titleSheet} className="shortcut-sheet inspection-save" aria-label="Current selection"
          onClick={e=>{if(e.target===e.currentTarget)titleSheet.current?.close()}}>
          <button aria-label="Close" onClick={()=>titleSheet.current?.close()}><X size={15}/></button>
          <h2>{project.title.replace(/ vs /g,' ↔ ')}</h2>
          <div className="save-choices">
            {paneOrder.map(id=><button key={id} onClick={()=>{titleSheet.current?.close();focusPane(id)}}>
              {t(id)}{id==='sequences'?' · '+activeComponent.label:id==='structures'&&atlasLocation?' · '+atlasLocation.pdb+' '+atlasLocation.chain:''}
            </button>)}
        {back?<button onClick={back}>Back</button>:pair?.defaultCompareComponentId&&<a href={atlasURL} className="examples-link">Back</a>}
            <a href="?">All examples ↗</a>
          </div>
        </dialog>
        <nav className="wv-nav" aria-label="Workspace actions">
          <button type="button" aria-label="Workspace help" title="Workspace help (?)"
            onClick={() => shortcuts.current?.showModal()}><CircleHelp size={15} /></button>
          <button
            type="button"
            onClick={() => setDialog({ type: 'import' })}
            title="Import FASTA or PDB"
          >
            <Upload size={14} /> Import
          </button>

          <input
            ref={openJsonInputRef}
            type="file"
            accept={projectFiles} multiple aria-label="Web project and optional view"
            className="hidden"
            onChange={e => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (!files.length) return;
              if (!readOnly) { void openSeparate(() => openProjectFiles(files)); return; }
              if (opening.current) return;
              opening.current=true;
              void openProjectFiles(files).then(key=>location.assign('?workspace=1&copy='+key)).catch(error=>{
                opening.current=false;
                setCopyError(projectOpenError(error));
                if (!saveSheet.current?.open) saveSheet.current?.showModal();
              });
            }}
          />

          <div ref={menuWrapRef} className="wv-menu-wrap">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <Menu size={14} /> Menu
            </button>
            {menuOpen && (
              <div className="wv-menu" role="menu">
                {!readOnly&&tab==='project'&&<button type="button" role="menuitem" onClick={()=>{setMenuOpen(false);setReviewing(true)}}>Review decisions…</button>}
                {tab==='project'&&<button type="button" role="menuitem" onClick={()=>{setMenuOpen(false);saveSheet.current?.showModal()}}>Save options…</button>}
                {tab==='project'&&<button type="button" role="menuitem" onClick={()=>{
                  setMenuOpen(false);
                  const title=window.prompt('Project name',project.title)?.trim();
                  if(title)setProject(p=>({...p,title}));
                }}>Rename project…</button>}
                {tab === 'project' && <button type="button" role="menuitem" onClick={openCard}>
                  <PanelsTopLeft size={14}/><span>Observation card…</span>
                </button>}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    handleNewBlankProject();
                  }}
                >
                  <FilePlus2 size={14} /><span>New project</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    openJsonInputRef.current?.click();
                  }}
                >
                  <FolderOpen size={14} /><span>Open JSON…</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDialog({ type: 'example' });
                  }}
                >
                  <PanelsTopLeft size={14} /><span>Switch example…</span>
                </button>
                {tab==='project'&&(['csv','sequences'] as const).map(mode=>{
                  const available=mode==='csv'?legacyRows(project):previews(project);
                  return available.length>0&&<button type="button" role="menuitem" key={mode}
                    onClick={()=>{setMenuOpen(false);setRecovery(mode)}}>{recoveryLabels[mode]}…</button>;
                })}
                <div className="wv-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    handleExportProjectJson();
                  }}
                >
                  <FileJson size={14} /><span>Export JSON</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    handleExportFasta();
                  }}
                >
                  <FileText size={14} /><span>Export FASTA</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    handleExportCsv();
                  }}
                >
                  <FileSpreadsheet size={14} /><span>Results CSV</span>
                </button>
                <div className="wv-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDialog({ type: 'bookmarks' });
                  }}
                >
                  <BookMarked size={14} /><span>{readOnly ? 'Bookmarks…' : 'Bookmarks & sharing…'}</span>
                  {bookmarks.length > 0 && (
                    <span className="text-[10.5px] text-[var(--secondary)] tabular-nums">
                      {bookmarks.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDialog({ type: 'note' });
                  }}
                >
                  <NotebookPen size={14} /><span>Project note</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDialog({ type: 'view' });
                  }}
                >
                  <PanelsLeftBottom size={14} /><span>Layout & panes</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            id="themeToggle"
            className="btn-ghost"
            aria-label="Toggle dark theme"
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </nav>
      </header>

      {tab === 'project' && !readOnly && !chainPlot && mode!=='reference' && activeComponent.kind==='AA' && showHint && project.candidates.length > 1 && (
        <aside className="compare-hint">
          {compareComponent ? <span>Select a highlighted difference to find it in 3D.</span> : <span>Choose a chain, then tap <b>Compare</b> on another candidate to compare. <span className="wide-hint">Shift+click also works.</span></span>}
          <button type="button" aria-label="Dismiss comparison tip" onClick={dismissHint}><X size={14} /></button>
        </aside>
      )}
      {/* Main 4-Pane Project Workspace */}
      {tab === 'project' && (
        <main
          ref={workspaceRef}
          id="workspace"
          className={maximizedPane ? 'has-maximized' : undefined}
          style={
            maximizedPane
              ? undefined
              : {
                  gridTemplateColumns: `minmax(0, ${splitWidthPct}fr) 7px minmax(0, ${
                    100 - splitWidthPct
                  }fr)`,
                  gridTemplateRows: `minmax(0, ${splitHeightPct}fr) 7px minmax(0, ${
                    100 - splitHeightPct
                  }fr)`,
                }
          }
        >
          {/* Top-Left: Antibodies */}
          {isVisible('antibodies') && (
            <div className={currentPane === 'antibodies' ? "workspace-slot current" : "workspace-slot"} style={{ gridColumn: maximizedPane ? '1' : '1', gridRow: maximizedPane ? '1' : '1', minWidth: 0, minHeight: 0, display: 'flex' }}>
              <PaneFrame id="antibodies" theme={theme} onMessage={setStatusMessage} onCandidate={handleSelectCandidate}>
                <AntibodiesPane
                  scene={models?{observed:coordinatesOnly,active:activeComponent,visible:visibleModels,selected:models.selected,change:changeSceneChain,
                    toggle:scene?toggleObject:toggleRegistered,solo:soloObject,error:sceneError||(extraIds.length!==layers.length?'One or more fits unavailable.':'')}:undefined}
                  key={projectGeneration}
                  showValues={showValues}
                  setShowValues={setShowValues}
                  referenceDigest={tapReference ? installed?.pin.digest : undefined}
                  referenceWarning={referenceWarning}
                  plotIndex={plotView?.yRow}
                  onPlotRow={(index,reference) => {
                    count('plot');
                    if(chainData){
                      setChainMetric(chainData.measurements[index].metric);setPlotChains(true);
                      setInspectionPlot(prev=>({mode:'measurements',distribution,prefs:{...prev?.prefs,source:'sequence',aaMetric:chainData.measurements[index].metric,aaProfile:false}}));setPlotGeneration(n=>n+1);focusPane('plots');return;
                    }
                    setPlotChains(false);
                    // A table row may contain a submitted value even when no VH/VL is available.
                    setInspectionPlot(prev=>({mode:'measurements',distribution,prefs:{...prev?.prefs,source:'assay'}}));
                    setSelectedMetric(project.measurements[index].metric);
                    setPlotView({xRow:-1, yRow:index, plotStyle:reference?'dist':'bar',
                      measureMode:'SD', profileScope:'tap', logX:false, logY:false, showTapOverlay:reference});
                    setPlotGeneration(n=>n+1);
                    focusPane('plots');
                  }}
                  project={chainData??project}
                  selectedComponentId={activeComponent.id}
                  selectedCandidateId={activeComponent.candidateId}
                  compareCandidateId={compareComponent?.candidateId}
                  visibleMetrics={tableColumns}
                  onPreset={changeColumns}
                  theme={theme}
                  tapReference={tapReference}
                  isMaximized={maximizedPane === 'antibodies'}
                  onSelectComponent={scene?inspectModel:handleSelectComponent}
                  onSelectCandidate={handleSelectCandidate}
                  onCompareCandidate={toggleComparison}
                  onOpenColumns={() => setDialog({ type: 'columns' })}
                  onOpenRecords={() => setDialog({ type: 'records' })}
                  onOpenCandidateDetails={(cand) =>
                    setDialog({ type: 'candidateDetails', candidate: project.candidates.find(c=>c.id===cand.id)??cand })
                  }
                  onToggleMaximize={() =>
                    setMaximizedPane((p) => (p === 'antibodies' ? null : 'antibodies'))
                  }
                />
              </PaneFrame>
            </div>
          )}

          {/* Vertical Splitter */}
          {!maximizedPane && (
            <button
              type="button"
              className="splitter splitter-col"
              style={{ gridColumn: '2', gridRow: '1 / 4' }}
              aria-label="Resize left and right columns"
              title="Drag or use arrow keys to resize. Double-click to reset column width."
              onPointerDown={(e) => startDrag('col', e)}
              onDoubleClick={()=>setSplitWidthPct(39)}
              onKeyDown={e=>{
                if(e.key==='Home'||e.key==='Enter'){e.preventDefault();setSplitWidthPct(39)}
                if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
                  e.preventDefault();setSplitWidthPct(Math.max(20,Math.min(75,splitWidthPct+(e.key==='ArrowLeft'?-2:2))));
                }
              }}
            />
          )}

          {/* Top-Right: Sequences */}
          {isVisible('sequences') && (
            <div className={currentPane === 'sequences' ? "workspace-slot current" : "workspace-slot"} style={{ gridColumn: maximizedPane ? '1' : '3', gridRow: maximizedPane ? '1' : '1', minWidth: 0, minHeight: 0, display: 'flex' }}>
              <PaneFrame id="sequences" theme={theme} onMessage={setStatusMessage} onCandidate={handleSelectCandidate}>
                <SequencesPane gcWidth={inspectionPlot?.prefs?.gcWidth??25} species={species} differences={tab==='project'&&activeComponent.kind==='AA'&&compareComponent&&<details ref={differences} className="sequence-changes"><summary>Differences</summary>
          <DifferenceMap key={activeComponent.id+compareComponent.id} close={()=>{if(differences.current)differences.current.open=false}} active={activeComponent} other={compareComponent} position={position} select={pos=>{count('residue');if(differences.current)differences.current.open=false;setPosition(pos);focusPane('structures')}}/></details>} layerIds={coordinateChain?extraIds:undefined}
                  key={projectGeneration}
                  project={project}
                  component={activeComponent}
                  compareComponent={compareComponent}
                  alignRequest={alignRequest}
                  position={position}
                  rangeAnchor={rangeAnchor}
                  scheme={scheme}
                  theme={theme}
                  showDomains={showDomains}
                  inspectedReferenceActive={Boolean(inspectedRefSnapshot)}
                  isMaximized={maximizedPane === 'sequences'}
                  chemistryView={projected?undefined:chemistryView}
                  interfaceSeqPositions={projected?undefined:interfacePositions}
                  onChangePosition={pos=>{count('residue');setPosition(pos)}}
                  onSelectComponent={(id,pos)=>{
                    count('residue');
                    if(coordinateChain&&visibleModels.includes(id))inspectModel(id,pos);
                    else if(scene)inspectModel(id,pos);
                    else handleSelectComponent(id,pos);
                  }}
                  onChangeCompare={scene?id=>{count('sequence');if(id)chooseObjects([id,...visibleModels.slice(1).filter(key=>project.components.find(c=>c.id===key)?.candidateId!==project.components.find(c=>c.id===id)?.candidateId)]);else chooseObjects([])}:id=>{count('sequence');setExtraIds([]);setCompareComponentId(id)}}
                  onSwapCompare={handleSwapCompare}
                  onChangeScheme={next=>{if(next!==scheme)count('scheme',next);setScheme(next)}}
                  onToggleDomains={() => setShowDomains((p) => !p)}
                  onInspectAlignedReference={pos=>{handleInspectAlignedReference(pos);focusPane('structures')}}
                  onOpenInDesign={readOnly ? undefined : (compId) => {
                    setSelectedComponentId(compId);
                    setDesignInitialPos(position);
                    setTab('design');
                  }}
                  onJumpToLinkedDna={handleJumpToLinkedDna}
                  onJumpToLinkedProtein={handleJumpToLinkedProtein}
                  onToggleMaximize={() =>
                    setMaximizedPane((p) => (p === 'sequences' ? null : 'sequences'))
                  }
                />
              </PaneFrame>
            </div>
          )}

          {/* Horizontal Splitter */}
          {!maximizedPane && (
            <button
              type="button"
              className="splitter splitter-row"
              style={{ gridColumn: '1 / 4', gridRow: '2' }}
              aria-label="Resize top and bottom rows"
              title="Drag or use arrow keys to resize. Double-click to reset row height."
              onPointerDown={(e) => startDrag('row', e)}
              onDoubleClick={()=>setSplitHeightPct(null)}
              onKeyDown={e=>{
                if(e.key==='Home'||e.key==='Enter'){e.preventDefault();setSplitHeightPct(null)}
                if(e.key==='ArrowUp'||e.key==='ArrowDown'){
                  e.preventDefault();setSplitHeightPct(Math.max(20,Math.min(78,splitHeightPct+(e.key==='ArrowUp'?-2:2))));
                }
              }}
            />
          )}

          {/* Bottom-Left: Plots */}
          {isVisible('plots') && (
            <div className={currentPane === 'plots' ? "workspace-slot current" : "workspace-slot"} style={{ gridColumn: maximizedPane ? '1' : '1', gridRow: maximizedPane ? '1' : '3', minWidth: 0, minHeight: 0, display: 'flex' }}>
              <PaneFrame id="plots" theme={theme} onMessage={setStatusMessage} onCandidate={handleSelectCandidate}>
                <PlotsPane scheme={scheme}
                  switchMolecule={kind=>kind==='DNA'?handleJumpToLinkedDna(position):handleJumpToLinkedProtein(position)}
                  onPickComponent={id=>{count('plot');if(coordinateChain)pickMarker(id);else{
                    const component=project.components.find(c=>c.id===id);
                    if(component)handleSelectCandidate(component.candidateId);
                    focusPane('sequences');
                  }}}
                  chainData={propertyData} plotChains={chainPlot} onPlotChains={setPlotChains}
                  chainMetric={propertyData?.measurements.some(row=>row.metric===chainMetric)?chainMetric:propertyData?.defaultMetric} onChainMetric={setChainMetric}
                  position={position} move={setPosition} other={compareComponent} inspectionState={{mode,distribution,prefs:inspectionPlot?.prefs}} onInspectionChange={next=>{count('plot');setInspectionPlot(next)}}
                  atlas={{active:activeComponent,visible:coordinateChain?visibleModels:[activeComponent.id,...(compareComponent?[compareComponent.id]:[])],registered:!coordinateChain,locked:!!pair&&!project.measurements.length}}
                  onOpenImport={readOnly ? undefined : () => setDialog({ type:'import' })}
                  key={projectGeneration+'-'+plotGeneration}
                  project={project}
                  selectedCandidateId={activeComponent.candidateId}
                  selectedMetric={selectedMetric}
                  initialView={plotView}
                  referenceWarning={referenceWarning}
                  referenceDigest={installed?.pin.digest.slice(0,12)}
                  replacement={paused && installed ? installed.pin.version+' ('+installed.pin.digest.slice(0,12)+')' : undefined}
                  onReplaceReference={() => {
                    if (installed) {
                      setSavedPin(installed.pin);
                      setStatusMessage('Using the installed TAP-2 reference. Existing bookmarks retain their versions.');
                    }
                  }}
                  captureRef={capturePlot}
                  onViewChange={setPlotView}
                  theme={theme}
                  tapReference={tapReference}
                  isMaximized={maximizedPane === 'plots'}
                  onChangeMetric={metric=>{count('plot');setSelectedMetric(metric)}}
                  onSelectCandidate={handleSelectCandidate}
                  onOpenRecords={() => setDialog({ type: 'records' })}
                  onOpenReference={() => setDialog({ type: 'reference' })}
                  onToggleMaximize={() =>
                    setMaximizedPane((p) => (p === 'plots' ? null : 'plots'))
                  }
                />
              </PaneFrame>
            </div>
          )}

          {/* Bottom-Right: Structures */}
          {isVisible('structures') && (
            <div className={currentPane === 'structures' ? "workspace-slot current" : "workspace-slot"} style={{ gridColumn: maximizedPane ? '1' : '3', gridRow: maximizedPane ? '1' : '3', minWidth: 0, minHeight: 0, display: 'flex' }}>
              <PaneFrame id="structures" theme={theme} onMessage={setStatusMessage} onCandidate={handleSelectCandidate}>
                <StructuresPane onChangeChain={changeSceneChain} focusLink={atlasLocation&&entries.some(e=>e.id===atlasLocation.pdb)?atlasURL+'&focus=1&scheme='+scheme:undefined} referencePartner={project.structures.find(s=>s.candidateId===activeComponent.candidateId&&s.componentId!==activeComponent.id&&
                    s.componentId===distribution.chosen)?.chain} layers={layers} atlasComparison={coordinatePair} editableComparison={coordinatePair}
                  key={projectGeneration}
                  project={project}
                  component={structureChain}
                  compareComponent={structureCompare}
                  position={projected?projectedPosition:position}
                  dnaPosition={projected?position:undefined}
                  rangeAnchor={projected?undefined:rangeAnchor}
                  scheme={scheme}
                  theme={theme}
                  overlayView={overlay}
                  onOverlayChange={setOverlay}
                  isMaximized={maximizedPane === 'structures'}
                  onChangePosition={aa=>{
                    count('structure');
                    if(!projected){setPosition(aa);return}
                    const nt=mappedCodon(activeComponent,projected,aa)?.positions[0];
                    if(nt && aa!==projectedPosition)setPosition(nt);
                  }}
                  onToggleOverlay={() => {count('structure');setOverlay(overlay || !fixed || !moving ? undefined :
                    {fixed,moving,first:'',last:'',layout:'overlay'})}}
                  onOpenStructureValues={(binding, sapTotal) =>
                    setDialog({ type: 'structureValues', binding, sapTotal })
                  }
                  onOpenImport={readOnly ? undefined : () => setDialog({ type: 'import', pdbComponentId: activeComponent.id })}
                  onToggleMaximize={() =>
                    setMaximizedPane((p) => (p === 'structures' ? null : 'structures'))
                  }
                  chemistryView={chemistryView} onFeatures={setFeatureSet}
                  onInterfaceSeqPositionsChange={setInterfacePositions}
                  captureRef={captureStructure}
                  onStructureContext={setStructureContext}
                />
              </PaneFrame>
            </div>
          )}
        </main>
      )}

      {/* Library Workspace Tab */}
      {tab === 'library' && (
        <LibraryWorkspace
          key={'LibraryWorkspace-'+projectGeneration}
          project={project}
          parts={libraryParts}
          onAddPart={(part) => {
            const hash = '';
            setLibraryParts((prev) => [
              {
                ...part,
                id: `lib-${Date.now()}`,
                sha256Short: hash,
                createdAt: new Date().toISOString().slice(0, 10),
              },
              ...prev,
            ]);
            setStatusMessage(`Registered Library part "${part.name}"`);
          }}
          onUpdatePart={(id, patch) => {
            setLibraryParts((prev) =>
              prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
            );
            setStatusMessage('Updated Library part details');
          }}
          onDeletePart={(id) => {
            setLibraryParts((prev) => prev.filter((p) => p.id !== id));
            setStatusMessage('Deleted Library part');
          }}
          onUseInProject={(part, candidateId, label) => {
            const newId = `comp-${Date.now()}`;
            setProject((prev) => ({
              ...prev,
              components: [
                ...prev.components,
                {
                  id: newId,
                  candidateId,
                  label,
                  kind: part.kind,
                  sequence: part.sequence,
                },
              ],
            }));
            setSelectedComponentId(newId);
            setTab('project');
            setStatusMessage(`Added "${label}" from Library to Project`);
          }}
        />
      )}

      {/* Design EXT Tab */}
      {tab === 'design' && (
        <DesignWorkspace
          key={'DesignWorkspace-'+projectGeneration}
          project={project}
          parts={libraryParts}
          initialBaseComponentId={activeComponent.id}
          initialPosition={designInitialPos}
          onAddComponentToProject={(candidateId, label, kind, sequence, note, baseComponentId) => {
            const baseComp =
              project.components.find((c) => c.id === baseComponentId) ?? activeComponent;
            const ts = Date.now();
            const newCompId = `design-${ts}`;

            if (candidateId === '__new__') {
              const newCandId = `cand-design-${ts}`;
              const newCandLabel = label.trim() || `${baseComp.label} var`;
              const basePartner = project.components.find(
                (c) =>
                  c.candidateId === baseComp.candidateId &&
                  c.kind === 'AA' &&
                  c.chainRole &&
                  c.chainRole !== baseComp.chainRole
              );
              const clonedPartnerId = basePartner ? `design-partner-${ts}` : undefined;
              const newComps: ProjectDataset['components'] = [
                {
                  id: newCompId,
                  candidateId: newCandId,
                  label: baseComp.chainRole === 'L' ? 'Light chain' : baseComp.label,
                  kind,
                  chainRole: baseComp.chainRole ?? 'H',
                  sequence,
                },
              ];
              if (basePartner && clonedPartnerId) {
                newComps.push({
                  ...basePartner,
                  id: clonedPartnerId,
                  candidateId: newCandId,
                });
              }
              const heavySeq =
                baseComp.chainRole === 'L' ? (basePartner?.sequence ?? '') : sequence;
              const lightSeq =
                baseComp.chainRole === 'L' ? sequence : (basePartner?.sequence ?? '');
              const derived =
                kind === 'AA' && heavySeq && lightSeq
                  ? makeAntibodyDerivedMetrics(newCandId, heavySeq, lightSeq)
                  : [];

              const parentStruct =
                project.structures.find((s) => s.componentId === baseComp.id) ??
                project.structures.find((s) => s.candidateId === baseComp.candidateId);
              const newStructures = parentStruct
                ? [
                    {
                      ...parentStruct,
                      id: `str-design-${ts}`,
                      candidateId: newCandId,
                      componentId: newCompId,
                      label: `${parentStruct.label}*`,
                    },
                  ]
                : [];

              setProject((prev) => ({
                ...prev,
                candidates: [
                  ...prev.candidates,
                  {
                    id: newCandId,
                    label: newCandLabel,
                    format:
                      project.candidates.find((c) => c.id === baseComp.candidateId)?.format ?? 'Fab',
                    source: 'Design',
                    notes: note || `Derived from ${baseComp.label}`,
                  },
                ],
                components: [...prev.components, ...newComps],
                measurements: [...prev.measurements, ...derived],
                structures: [...prev.structures, ...newStructures],
              }));
              setVisibleMetrics((prev) => [...new Set([...prev, ...derived.map((item) => item.metric)])]);
              setSelectedComponentId(newCompId);
              setCompareComponentId(baseComp.id);
              setTab('project');
              setStatusMessage(`Saved candidate "${newCandLabel}"${note ? ` (${note})` : ''}`);
              return;
            }

            setProject((prev) => ({
              ...prev,
              components: [
                ...prev.components,
                {
                  id: newCompId,
                  candidateId,
                  label,
                  kind,
                  chainRole: baseComp.chainRole,
                  sequence,
                },
              ],
            }));
            setSelectedComponentId(newCompId);
            setCompareComponentId(baseComp.id);
            setTab('project');
            setStatusMessage(`Saved "${label}"${note ? ` (${note})` : ''}`);
          }}
          onOpenInSequences={(compId) => {
            setSelectedComponentId(compId);
            setTab('project');
          }}
          onViewBaseStructure={(compId) => {
            setSelectedComponentId(compId);
            setTab('project');
          }}
        />
      )}

      {/* Footer */}
      <footer className="wv-footer" data-expanded={contextOpen}>
        <button className="mobile-context" aria-label="Selection and save details" aria-expanded={contextOpen} onClick={()=>setContextOpen(v=>!v)}>
          {candidateTag(activeComponent,t('active'))}
          <code>{activeComponent.sequence[position-1]}{activeComponent.sequence.length?position:''} {activeNumbered&&scheme.toUpperCase()+' '+activeNumbered.schemePos+' '+activeNumbered.region}</code>
          {contextOpen?'▾':'▴'}
        </button>
        <div id="activeContext">
          {candidateTag(activeComponent, t('active'))}
          {compareComponent && <><small>↔</small>{candidateTag(compareComponent, t('compare'))}</>}
          <code>{activeComponent.sequence.length ? (activeComponent.sequence[position - 1] ?? '—') + position : '—'}
            {activeNumbered && ' · ' + scheme.toUpperCase() + ' ' + activeNumbered.schemePos + ' · ' + activeNumbered.region}
          </code>
          {coding && <code title={coding}>{coding}</code>}
          {structureContext && <span title={structureContext}>{structureContext}</span>}
        </div>
        <span id="status" role="status" title={statusMessage}>{statusMessage === 'Ready' ? '' : statusMessage}</span>
        {readOnly ? <small>{project.candidates.some(c=>c.id.startsWith('atlas-local-'))?'Local file · Unsaved':'Example · Unsaved'}</small> : <small title={t(storage)}>{storage === 'saved' ? 'Saved in browser · '+savedAt : t(storage)}</small>}
        <button type="button" title={t('shortcuts') + ' (?)'} aria-label={t('shortcuts')}
          onClick={() => shortcuts.current?.showModal()}><Keyboard size={15} /></button>
      </footer>
      {tab === 'project' && <nav className="pane-nav" aria-label="Project panes">
        {paneOrder.map((id, i) => {
          const Icon = [ListTree, AlignLeft, ChartColumn, Box][i];
          return <button key={id} type="button" aria-pressed={currentPane === id} onClick={() => focusPane(id)}>
            <Icon size={17} />{t(id)}
          </button>;
        })}
      </nav>}
      <dialog ref={cardDialog} className="shortcut-sheet observation-preview" aria-label="Observation card"
        onClose={()=>{cardRequest.current++;setCard('');setCardError('');}}>
        <button type="button" aria-label="Close" onClick={()=>cardDialog.current?.close()}><X size={15}/></button>
        <h2>Observation card</h2>
        {card ? <>
          <img src={card} alt="Observation card preview"/>
          <p>Check names, sequences and values before sharing.</p>
          <a download="Observation.png" href={card}>Save PNG</a>
        </> : <p role="status">{cardError || 'Preparing preview…'}</p>}
      </dialog>
      <dialog ref={shortcuts} className="shortcut-sheet" aria-label={t('shortcuts')}>
        <button type="button" aria-label="Close" onClick={() => shortcuts.current?.close()}><X size={15} /></button>
        <h2>Compare candidates</h2>
        <p>Select a chain, then press <b>Compare</b> beside a second candidate or Shift+click its name.
          Choose a marked difference in Sequences to inspect its position in Structures when coordinates are available.</p>
        <p>The bottom bar follows your selection. A dot marks a sequence difference. A hatched bar slot means missing data.</p>
        <h2>{t('shortcuts')}</h2>
        <dl>
          <dt>Ctrl + Alt + 1–4</dt><dd>{paneOrder.map(id => t(id)).join(' · ')}</dd>
          <dt>← / →</dt><dd>Move along a sequence or switch tabs</dd>
          <dt>Shift + ← / →</dt><dd>Select a sequence range</dd>
          <dt>Ctrl + D{!readOnly && " / I"}</dt><dd>Toggle theme{!readOnly && " / Import"}</dd>
          <dt>Ctrl + Alt + E / + Shift</dt><dd>Project FASTA / Results CSV</dd>
          <dt>Esc</dt><dd>Close dialog, menu or enlarged pane</dd>
        </dl>
      </dialog>

      {/* Modal Dialogs */}
      <WebViewDialogs
        key={'WebViewDialogs-'+projectGeneration}
        onReceipt={receipt=>setProject(prev=>({...prev,receipts:[...prev.receipts??[],receipt]}))}
        onReviewedImport={acceptReviewed}
        dialog={dialog}
        activeCandidateId={activeComponent.candidateId}
        project={project}
        allMetrics={chainData?[...new Set(chainData.measurements.map(r=>r.metric))]:allMetrics}
        visibleMetrics={tableColumns}
        hiddenPanes={hiddenPanes}
        tapReference={tapReference}
        bookmarks={bookmarks}
        onClose={() => setDialog(null)}
        onChooseComponent={dialog?.type === 'chooseComponent' && dialog.references ? compareWith : selectCandidateComponent}
        onSwitchProject={(id) => {
          location.assign(id === 'synthetic-example' ? '?example=synthetic' : '?example=compare');
        }}
        onToggleMetricColumn={(metric) => {
          changeColumns((prev) =>
            prev.includes(metric) ? prev.filter((m) => m !== metric) : [...prev, metric]
          );
        }}
        onTogglePaneVisibility={(pane) => {
          setHiddenPanes((prev) =>
            prev.includes(pane) ? prev.filter((p) => p !== pane) : [...prev, pane]
          );
        }}
        onResetLayout={() => {
          setSplitWidthPct(39);
          setSplitHeightPct(44);
          setHiddenPanes([]);
          setMaximizedPane(null);
        }}
        onSaveProjectNote={(note) => {
          setProject((prev) => ({ ...prev, note }));
          setStatusMessage('Saved project note');
        }}
        onSaveCandidateDetails={(id, patch: Partial<CandidateRecord>) => {
          setProject((prev) => ({
            ...prev,
            candidates: prev.candidates.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          }));
          setStatusMessage('Saved candidate molecular details');
        }}
        onAddMeasurement={(obs: Omit<MeasurementObservation, 'id'>) => {
          setProject((prev) => ({
            ...prev,
            measurements: [
              ...prev.measurements,
              { ...obs, id: `obs-${Date.now()}` },
            ],
          }));
          setVisibleMetrics((prev) =>
            prev.includes(obs.metric) ? prev : [...prev, obs.metric]
          );
          setPlotChains(false);setSelectedMetric(obs.metric);
          setInspectionPlot(prev=>({mode:'measurements',distribution,prefs:{...prev?.prefs,source:'assay'}}));
          // The newly added reading may share its name with another source.
          setPlotView({ xRow:-1, yRow:project.measurements.length, plotStyle:'bar',
            measureMode:'SD', profileScope:'tap', logX:false, logY:false, showTapOverlay:false });
          setPlotGeneration(n => n+1);
          setStatusMessage(`Added ${obs.metric} = ${obs.value} ${obs.unit}`);
        }}
        onDeleteMeasurement={(id) => {
          setProject((prev) => ({
            ...prev,
            measurements: prev.measurements.filter((m) => m.id !== id),
          }));
          setStatusMessage('Removed measurement record');
        }}
        onTransferView={readOnly ? undefined : transferView}
        onAddBookmark={async (name) => {
          const plot = plotView && await bookmarkPlot(project,activeComponent.id,compareComponent?.id,plotView,overlay)
            .catch(() => undefined);
          if (installed === undefined || !plot || project !== currentProject.current) {
            setStatusMessage('Could not verify this view. Bookmark not saved.');
            return;
          }
          setBookmarks((prev) => [
            {
              id: `bm-${Date.now()}`,
              name,
              projectId: project.id,
              componentId: activeComponent.id,
              compareComponentId: compareComponent?.id,
              position, rangeAnchor, scheme,
              metric: selectedMetric, plot: {...plot,reference:pin,showValues,inspectionPlot},
              showDomains,
              showOverlay: Boolean(overlay),
              createdAt: new Date().toLocaleDateString(),
            },
            ...prev,
          ]);
          setStatusMessage(`Saved bookmark "${name}"`);
        }}
        onRestoreBookmark={async (bm) => {
          const request = ++bookmarkRequest.current;
          const targetProject = bm.projectId === project.id
            ? project
            : bm.projectId === 'synthetic-example'
              ? createSyntheticExampleProject()
              : bm.projectId === 'public-maturation-pair'
                ? createPublicMaturationProject()
                : null;
          if (!targetProject) {
            setStatusMessage(`Bookmark "${bm.name}" belongs to an unavailable project`);
            return;
          }
          const component = targetProject.components.find((item) => item.id === bm.componentId);
          if (!component) {
            setStatusMessage(`Bookmark "${bm.name}" no longer matches its sequence`);
            return;
          }
          const compare = targetProject.components.find((item) => item.id === bm.compareComponentId);
          const restored = bm.plot && await resolveBookmarkPlot(targetProject,bm.componentId,bm.compareComponentId,bm.plot)
            .catch(() => undefined);
          if (request !== bookmarkRequest.current || project !== currentProject.current) return;
          if (bm.plot && restored === undefined) {
            setStatusMessage('Bookmark unavailable. Check the original sequence, structures and measurement sources.');
            return;
          }
          if (targetProject.id !== project.id) loadProjectDataset(targetProject);
          if (bm.plot) {
            setInspectionPlot(readInspectionPlot(bm.plot.inspectionPlot));
            setSavedPin(bm.plot.reference);
            setShowValues(bm.plot.showValues === true);
          }
          setSelectedComponentId(bm.componentId);
          setCompareComponentId(compare && areComponentsComparable(component, compare) ? compare.id : '');
          const validAnchor = bm.rangeAnchor && Number.isInteger(bm.rangeAnchor) && bm.rangeAnchor > 0 &&
            bm.rangeAnchor <= component.sequence.length && bm.position >= 1 && bm.position <= component.sequence.length;
          setPosition(Math.max(1, Math.min(component.sequence.length || 1, bm.position || 1)),
            validAnchor ? bm.rangeAnchor : undefined);
          if (bm.scheme === 'imgt' || bm.scheme === 'kabat') setScheme(bm.scheme);
          if (restored) {
            setPlotView(restored);
            setPlotGeneration(n => n+1);
            setSelectedMetric(targetProject.measurements[restored.yRow]?.metric ?? targetProject.defaultMetric);
          }
          setShowDomains(bm.showDomains);
          const fixedId = boundStructure(targetProject.structures,component)?.id;
          const movingId = compare && boundStructure(targetProject.structures,compare)?.id;
          setOverlay(bm.plot?.overlay ?? (bm.showOverlay && fixedId && movingId
            ? {fixed:fixedId,moving:movingId,first:'',last:'',layout:'overlay'} : undefined));
          setStatusMessage(restored ? `Restored bookmark "${bm.name}"`
            : `Restored sequence only. No saved plot for "${bm.name}".`);
        }}
        onDeleteBookmark={(id) =>
          setBookmarks((prev) => prev.filter((b) => b.id !== id))
        }
        onImportGenBank={importGenBankPayload}
        onImportPdb={(componentId, label, chain, pdbText, origin: PdbImportOrigin) => {
          const comp = project.components.find((c) => c.id === componentId);
          if (!comp) return;
          const parsedPdb = parsePdbText(pdbText);
          if (!parsedPdb.chains.includes(chain)) {
            setStatusMessage(`Chain ${chain} is not present in ${label}`);
            return;
          }
          const memUrl = `mem://imported-${Date.now()}.pdb`;
          setProject((prev) => ({
            ...prev,
            structures: [
              ...prev.structures.filter((s) => s.componentId !== componentId),
              {
                id: `str-imp-${Date.now()}`,
                candidateId: comp.candidateId,
                componentId,
                label,
                pdbUrl: memUrl,
                origin,
                originDeclared: origin !== 'Unknown',
                chain,
                defaultStyle: 'Cartoon',
                embeddedPdb: pdbText,
              },
            ],
          }));
          setSelectedComponentId(componentId);
          setStatusMessage(`Bound local PDB "${label}" (Chain ${chain})`);
        }}
      />
    </div>
  );
}

export default App;
