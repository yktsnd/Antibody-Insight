"use strict";
const by = id => document.getElementById(id);
const api = () => window.pywebview.api;
let detachedPaneId=null, nativeWindowId="main";
const candidateMetadataInputs=[
  ["molecule_format","candidateMoleculeFormat"],["payload","candidatePayload"],
  ["linker","candidateLinker"],["conjugation_sites","candidateConjugationSites"],
  ["dar_distribution","candidateDarDistribution"],["source","candidateDetailsSource"],
  ["conditions","candidateDetailsConditions"],["notes","candidateDetailsNotes"],
];
const node = (tag, text) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  return el;
};
const opt = (label, value) => new Option(label, value);
const safeLabel = text => String(text).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
let project, view, detail, reference, coordinates, viewer, structureScript, packet;
let aiWorkbook=null;
let aaindexLoadedSource=null, aaindexSourceSession=null;
let alignment=null, stackAlignment=null, aligning=false;
let sequenceRangeDrag=null, suppressRangeClick=false;
let ticket = 0, modelTicket = 0, refTicket = 0, statusRevision=0, pendingSave = Promise.resolve();
let queuedView = null, saving = false;
let metricGroups = [], plotDraw = Promise.resolve();
let comparison=null, comparisonTicket=0;
let referenceComparison=null, referenceTicket=0;
let plotTicket=0, renderedPlot=null;
let profileReferenceCache=null, profileReferenceRequest=null;
let fixedModel, movingModel, overlayFit, overlayTicket=0, activeInterfaceContacts=null;
let parallelViewer, movingViewer, syncingCamera=false;
let activeStructurePositionMetric=null, structurePositionMetricRequest=null, activeStructureSAP=null;
let applyingSharedView=false, lastSharedRevision=0, sharedViewQueue=Promise.resolve();
const seriesKey=r=>JSON.stringify([r.metric,r.unit,r.kind,r.conditions,r.source,...(r.region?[r.region]:[])]);
const metricHost=row=>String(row.conditions||"").match(/(?:^|[;·]\s*)Host:\s*([^;·]+)/i)?.[1].trim()
  ||String(row.metric||"").split(" · ").find(part=>/^Host:/i.test(part))?.replace(/^Host:\s*/i,"");
const metricLabel=row=>[String(row.metric||"Metric").split(" · ")[0],metricHost(row),row.unit]
  .filter(Boolean).join(" · ");
const fullMetricLabel=row=>[row.metric,row.unit,row.kind,
  row.conditions?"Conditions: "+row.conditions:"conditions unknown",row.source&&"Source: "+row.source,row.region]
  .filter(Boolean).join(" · ");
const msg = text => { statusRevision++; by("status").textContent = text; };
const report = error => {
  const message = error?.message || String(error);
  msg(message);
  if (by("importDialog").open) by("importError").textContent = message;
};
function action(id, fn, event="click") {
  by(id).addEventListener(event, e => Promise.resolve().then(() => fn(e)).catch(report));
}
const residueViewFields=["position","sequenceRange","alignmentWindow","codingLink","featureSelection"];
function save(forceFields=[]) {
  if (!project || (applyingSharedView && !forceFields.length)) return Promise.resolve();
  const session=project.session;
  const queuedFields=queuedView?.session===session?queuedView.forceFields||[]:[];
  queuedView = {session, snapshot:structuredClone(view),
    forceFields:[...new Set([...queuedFields,...forceFields])]};
  if (!saving) {
    saving = true;
    pendingSave = (async () => {
      try {
        while (queuedView) {
          const write = queuedView;
          queuedView = null;
          await api().save_view(write.session, write.snapshot, write.forceFields);
        }
      } finally { saving = false; }
    })();
  }
  return pendingSave;
}
function selectedComponent() {return project?.components.find(r => r.id === view.component);}
function owner(id) {return project?.candidates.find(c => c.id === id)?.label || "";}
function openCandidateDetails(candidate) {
  const details=candidate.molecular_details||{};
  by("candidateDetailsDialog").dataset.candidate=candidate.id;
  by("candidateDetailsName").textContent=candidate.label;
  by("candidateDetailsError").textContent="";
  for(const [key,id] of candidateMetadataInputs)by(id).value=details[key]||"";
  by("candidateDetailsDialog").showModal();
}
function candidateTextSearchCorpus(candidate, parts) {
  const componentIds=new Set(parts.map(part=>part.id));
  const history=(project?.design_history||[]).filter(record=>componentIds.has(record.component));
  const designText=history.flatMap(record=>[
    record.intent,record.base_dataset,record.base_label,
    ...(record.operations||[]).flatMap(operation=>[
      operation.type,operation.reason,operation.source?.label
    ]),
    record.chain_pair?.role,record.chain_pair?.candidate_label,
    record.chain_pair?.source?.label,record.chain_pair?.partner?.label
  ]);
  return [candidate.label,...parts.map(part=>part.label),
    ...Object.values(candidate.molecular_details||{}),...designText]
    .filter(value=>typeof value==="string").join("\n").toLowerCase();
}
// Smart initial state: auto-select a meaningful view when opening a fresh project.
async function initializeSmartState() {
  // 1. Expand all candidates in the tree
  for (const el of by("tree").querySelectorAll("details.candidate")) el.open = true;

  // 2. Auto-select the metric with data for the most candidates
  if (metricGroups.length) {
    let bestKey = metricGroups[0][0], bestCount = 0;
    for (const [key, rows] of metricGroups) {
      const count = new Set(rows.map(r => r.candidate)).size;
      if (count > bestCount) { bestCount = count; bestKey = key; }
    }
    view.metric = bestKey;
    by("metric").value = bestKey;
    // drawPlot will be called by select() below
  }

  // 3. Select first candidate's first protein sequence; prefer AA over DNA
  const firstAA = project.components.find(c => c.kind === "AA");
  const target = firstAA || project.components[0];
  if (target) {
    // Find a matching component from a different candidate for comparison
    let compareWith = "";
    if (project.candidates.length >= 2) {
      const match = project.components.find(
        c => c.kind === target.kind && c.candidate !== target.candidate && c.label === target.label
      );
      if (match) compareWith = match.id;
    }
    // 4. Use Cartoon style for structures (harmless if none exist)
    view.style = "Cartoon";
    await select(target.id, false, 1, null, compareWith);
  } else {
    msg("Select a component or import data.");
  }
}
function updateSummaryBar() {
  const bar = by("summaryBar");
  if (!bar || !project) { if (bar) bar.hidden = true; return; }
  const parts = [];

  // Candidate count
  const n = project.candidates.length;
  parts.push(n + " candidate" + (n !== 1 ? "s" : ""));

  // Most populated metric with candidate count
  if (metricGroups.length) {
    let bestLabel = "", bestCount = 0;
    for (const [, rows] of metricGroups) {
      const count = new Set(rows.map(r => r.candidate)).size;
      if (count > bestCount) { bestCount = count; bestLabel = metricLabel(rows[0]); }
    }
    if (bestLabel && bestCount > 0) {
      parts.push(bestCount + " have " + bestLabel + " values");
    }
  }

  // Structure count from representatives (candidates with structures set)
  const reps = project.representatives || {};
  const structureCount = Object.keys(reps).length;
  if (structureCount) parts.push(structureCount + " with representative structures");

  // Sequence type summary
  const aaComponents = project.components.filter(c => c.kind === "AA");
  const dnaComponents = project.components.filter(c => c.kind === "DNA");
  const typeParts = [];
  if (aaComponents.length) typeParts.push(aaComponents.length + " protein sequence" + (aaComponents.length !== 1 ? "s" : ""));
  if (dnaComponents.length) typeParts.push(dnaComponents.length + " DNA sequence" + (dnaComponents.length !== 1 ? "s" : ""));
  if (typeParts.length) parts.push(typeParts.join(", "));

  bar.textContent = parts.join(" \u00b7 ");
  bar.hidden = !parts.length;
}
async function setProject(data) {
  const keepAaindexPanelOpen=by("aaindexCdrPanel")?.open===true;
  ticket++; refTicket++; modelTicket++; referenceTicket++;
  if(aaindexSourceSession!==data?.session){
    aaindexSourceSession=data?.session||null;aaindexLoadedSource=null;
    if(by("aaindexSourceFile"))by("aaindexSourceFile").value="";
    if(by("aaindexAccession"))by("aaindexAccession").replaceChildren(opt("Load a local AAindex1 file",""));
    if(by("aaindexEntryDetails"))by("aaindexEntryDetails").textContent="";
    if(by("aaindexIssuesPanel"))by("aaindexIssuesPanel").hidden=true;
  }
  comparison=null;referenceComparison=null;
  project = data; detail = reference = coordinates = alignment = stackAlignment = null;
  clearAiWorkbook();
  if(Number.isInteger(data?.view_revision))lastSharedRevision=Math.max(lastSharedRevision,data.view_revision);
  aligning=false;
  view = {component:null, position:1, reference:"", metric:"", model:"", style:"Stick", cameras:{}, note:"",propertyPH:7.0,
    interfaceContexts:{},
    featureSpace:false,featureSpaceAxes:[],featureSpaceStatus:"__any_measured__",featureSpaceClusterCount:null,
    featureSpaceCdrMetric:"hydropathy",featureSpaceCdrPH:7.0,featureSpaceCdrResidue:"A",
    aaindexCdrScheme:"imgt",aaindexCdrChain:"heavy",aaindexCdrRegion:"CDR3",
    aaindexCdrAggregation:"mean",aaindexCdrSourceHash:"",aaindexCdrFileName:"",aaindexCdrAccession:"",
    featureSpaceCdrScheme:"imgt",featureSpaceCdrChain:"heavy",featureSpaceCdrRegion:"CDR3",
    referenceDistribution:"",includeConditionMismatch:false,plotStyle:"bar",profileScope:"tap",...data?.state};
  if(!Object.hasOwn(data?.state||{},"plotStyle"))view.plotStyle=view.referenceDistribution?"dist":"bar";
  if(!Object.hasOwn(data?.state||{},"plotBars"))view.plotBars=true;
  view.positionMetricByComponent ??={};
  view.interfaceContexts ??={};
  view.rnaAnalysisIdByComponent ??={};
  if(view.positionMetric&&view.component){
    const metricComponent=view.positionMetricComponent||view.component;
    view.positionMetricByComponent[metricComponent] ??=view.positionMetric;
    view.positionMetricComponent=metricComponent;
  }
  if(view.rnaAnalysisId&&view.component)view.rnaAnalysisIdByComponent[view.component] ??=view.rnaAnalysisId;
  window.libraryUI?.setProject(data);
  window.designUI?.setProject(data);
  window.libraryUI?.setHeaderTitle();
  by("import").disabled = by("note").disabled = by("bookmarks").disabled = by("addReference").disabled = !data;
  by("observationCard").disabled=!data;
  if(by("exportSnapshot"))by("exportSnapshot").disabled=!data;
  if(by("importSnapshot"))by("importSnapshot").disabled=!data;
  by("export").disabled = true; by("exportDataCsv").disabled = !data;
  by("featureSpaceToggle").disabled=by("calculateCdrFeature").disabled=!data;
  if(by("aaindexSourceFile"))by("aaindexSourceFile").disabled=!data;
  updateAaindexControls();
  by("filter").value = ""; by("count").textContent = data ? String(data.candidates.length) : "";
  prepareWorkspace();
  if (data && (nativeWindowId === "main" || detachedPaneId === "sequences")) await window.libraryUI?.refreshForProject();
  prepareMetric(); drawTree(); drawSequence(); clearModel(); drawPlot();
  if (data && selectedComponent()) await select(view.component, true);
  else if (data && project.candidates.length) await initializeSmartState();
  else msg(data ? "Select a component or import data." : "Open a project or try the example.");
  updateSummaryBar();
  if (data && nativeWindowId === "main") {
    await api().sync_pane_windows(project.session, view.presentation?.poppedPanes || []);
  }
  if(keepAaindexPanelOpen&&by("aaindexCdrPanel"))by("aaindexCdrPanel").open=true;
  window.dispatchEvent(new CustomEvent("ai-project-loaded",{detail:{session:data?.session||null}}));
}
window.projectUI = {
  setProject,
  assistantContext: () => ({session:project?.session||null,windowId:nativeWindowId,
    selectedComponent:view?.component||null}),
  flushAssistantView: async () => {
    await pendingSave;
    await save();
    await pendingSave;
  },
  getSearchIndex: () => ({project, metricGroups, candidateTarget,
    select: id => id===view.component ? undefined : select(id)}),
};
async function openProject(mode) {
  await pendingSave;
  const data = await api().open_project(mode);
  if (data) await setProject(data);
}

function equalStateValue(one, two) {
  return JSON.stringify(one) === JSON.stringify(two);
}
async function applySharedView(event) {
  const message = event.detail;
  if (!message || !project || message.session !== project.session || !message.state) return;
  await pendingSave;
  if(message.revision <= lastSharedRevision)return;
  lastSharedRevision = message.revision;
  const previous = structuredClone(view);
  for(const key of Object.keys(view))if(!(key in message.state))delete view[key];
  Object.assign(view, structuredClone(message.state));
  const presentationChanged=!equalStateValue(view.presentation,previous.presentation);
  const themeChanged=view.presentation?.theme!==previous.presentation?.theme;
  if(presentationChanged)applyLayout();
  if(themeChanged)applyTheme();
  applyingSharedView = true;
  try {
    if (view.component !== previous.component && selectedComponent()) {
      await select(view.component, true);
      by("metric").value = view.metric || "";
      by("xMetric").value = view.xMetric || "";
      await prepareAxes();
      return;
    }
    const referenceChanged = view.reference !== previous.reference;
    const modelChanged = view.model !== previous.model;
    const positionChanged = view.position !== previous.position;
    const rangeChanged = !equalStateValue(view.sequenceRange, previous.sequenceRange);
    const cameraChanged = !equalStateValue(view.cameras, previous.cameras);
    const plotChanged = ["metric", "xMetric", "measureView", "plotBars", "plotStyle", "profileScope", "profileReferenceKey", "referenceDistribution",
      "includeConditionMismatch", "featureSpace", "featureSpaceStatus"].some(key => view[key] !== previous[key])
      || !equalStateValue(view.featureSpaceAxes,previous.featureSpaceAxes)
      || !equalStateValue(view.plotSelection,previous.plotSelection);
    const sequenceChanged = ["alignRecords", "alignmentWindow", "cdsFeature", "codingLink", "windowSpans",
      "numberingOpen", "numberingScheme", "numberingRegion", "regionsOpen", "regions", "propertiesOpen",
      "propertiesScope", "propertyPH", "positionMetric", "positionMetricByComponent", "positionMetricComponent",
      "rnaScope", "rnaAnalysisId", "rnaAnalysisIdByComponent", "structureColor", "style", "mapOpen", "mapFeatures"].some(key => !equalStateValue(view[key], previous[key]));

    if (referenceChanged) {
      by("reference").value = view.reference || "";
      await readReference();
    }
    if (view.style !== previous.style) by("style").value = view.style || "Stick";
    if (modelChanged) {
      by("model").value = view.model || "";
      await readModel();
    } else if (cameraChanged && viewer && coordinates && view.cameras[view.model]) {
      const camera = view.cameras[view.model];
      if (camera.some((value, index) => Math.abs(value - viewer.getView()[index]) > 1e-6)) {
        viewer.setView(camera);
        viewer.render();
      }
    }
    by("metric").value = view.metric || "";
    by("xMetric").value = view.xMetric || "";
    if (view.measureView) by("measureView").value = view.measureView;
    if (positionChanged || rangeChanged) {
      by("pos").value = String(view.position);
      drawSequence();
      if(!by("sequences").hidden)revealSequenceSelection();
      highlight();
      updateActiveContext();
    } else if (sequenceChanged) {
      drawSequence();
      if (view.structureColor !== previous.structureColor || view.style !== previous.style) highlight();
    }
    if (plotChanged) {
      by("includeConditionMismatch").checked = Boolean(view.includeConditionMismatch);
      if (["metric", "xMetric", "plotStyle", "referenceDistribution", "includeConditionMismatch"]
          .some(key => view[key] !== previous[key]) || !equalStateValue(view.plotSelection,previous.plotSelection)) await prepareAxes();
      else await drawPlot();
    }
    drawTree();
    updateStructureContext(coordinates);
  } finally {
    try {
      if(project?.session===message.session)await api().acknowledge_view(message.session,structuredClone(view));
    } finally {
      applyingSharedView = false;
    }
  }
}
window.addEventListener("ai-shared-view",event=>{
  sharedViewQueue=sharedViewQueue.then(()=>applySharedView(event)).catch(report);
});
window.addEventListener("ai-project-changed",event=>{
  if (project && event.detail?.session === project.session) api().current().then(setProject).catch(report);
});
function drawTree() {
  const tree = by("tree");
  const open = new Set([...tree.querySelectorAll("details[open]")].map(r => r.dataset.key));
  const scroll=tree.scrollLeft;
  tree.replaceChildren();
  if (!project) return;
  const needle = by("filter").value.trim().toLowerCase();
  const groups = new Map();
  for (const component of project.components) {
    if (!groups.has(component.candidate)) groups.set(component.candidate,[]);
    groups.get(component.candidate).push(component);
  }
  const keys=metricColumns(), values=matrixValues(keys), componentValues=componentMatrixValues(keys);
  tree.style.setProperty("--columns",keys.length?`minmax(133px,1.3fr) repeat(${keys.length},minmax(120px,1fr))`:"minmax(133px,1fr)");
  tree.style.setProperty("--matrix-min",133+120*keys.length+"px");
  const header=node("div");header.className="matrix-head";
  header.append(node("span","Candidate"),...keys.map(matrixColumn));
  tree.append(header);
  let visibleCandidates=0;
  for (const c of matrixSort(project.candidates,values)) {
    const parts = componentMatrixSort(groups.get(c.id) || [],componentValues,
      view.tableSort?.key,view.tableSort?.desc);
    if (needle&&!candidateTextSearchCorpus(c,parts).includes(needle)) continue;
    visibleCandidates++;
    const group = node("details"), head = node("summary");
    group.className = "candidate"; group.dataset.key = c.id;
    const compareComponent=project.components.find(part=>part.id===view.reference);
    const isCompare=compareComponent?.candidate===c.id;
    group.style.setProperty("--candidate-color",candidateColor(c.id));
    group.dataset.compare=String(isCompare);
    group.open = open.has(c.id) || parts.some(p=>p.id===view.component) || project.candidates.length <= 5;
    group.dataset.selected=String(selectedComponent()?.candidate===c.id);
    const identity=node("span");identity.className="candidate-identity";
    const selectCandidate=node("button");selectCandidate.replaceChildren(candidateLabelView(c.label));selectCandidate.title=c.label+" · Shift-click to compare";
    selectCandidate.setAttribute("aria-label","Inspect candidate "+c.label);
    selectCandidate.disabled=!parts.length;
    selectCandidate.onclick=event=>{
      event.preventDefault();
      if(event.shiftKey)return compareCandidate(c.id).catch(report);
      const target=candidateTarget({candidate:c.id});
      if(!target)return requestComponent(c.id);
      if(target.id!==view.component)select(target.id).catch(report);
    };
    const detailsButton=node("button","i");detailsButton.className="candidate-details-button";
    detailsButton.setAttribute("aria-label","Molecular details for "+c.label);
    detailsButton.title=c.molecular_details?.molecule_format
      ?"Molecular details · "+c.molecular_details.molecule_format:"Candidate molecular details";
    detailsButton.dataset.hasDetails=String(Boolean(c.molecular_details&&
      Object.values(c.molecular_details).some(value=>Boolean(value))));
    detailsButton.onclick=event=>{
      event.preventDefault();event.stopPropagation();
      const current=project?.candidates.find(candidate=>candidate.id===c.id);
      if(current)openCandidateDetails(current);
    };
    identity.append(candidateSwatch(c.id),selectCandidate);
    if(isCompare&&group.dataset.selected!=="true"){
      const badge=node("small","vs");badge.className="candidate-compare-badge";
      badge.title="Comparison candidate";badge.setAttribute("aria-label","Comparison candidate");identity.append(badge);
    }
    identity.append(detailsButton);head.append(identity);
    head.append(...keys.map(key=>matrixCell(values.get(key).get(c.id),c.id,key,c.label)));
    group.append(head);
    for (const part of parts) {
      const row=node("div");row.className="component-row";row.dataset.key=part.id;
      row.dataset.selected=String(part.id===view.component);
      row.dataset.compare=String(part.id===view.reference);
      row.style.setProperty("--candidate-color",candidateColor(c.id));
      const btn = node("button"); btn.className="part"; btn.dataset.key=part.id;
      const partName=node("span",part.label);partName.className="component-label";btn.append(partName);
      btn.title=part.label+" · Shift-click to compare";
      btn.setAttribute("aria-current",String(part.id===view.component));
      const badge=node("small",part.kind);badge.className="alphabet-badge";btn.prepend(badge);
      const size=node("small",part.size+" "+(part.kind==="DNA"?"nt":"aa"));size.className="component-size";btn.append(size);
      if(part.id===view.reference&&part.id!==view.component){
        const badge=node("small","vs");badge.className="candidate-compare-badge";badge.title="Comparison component";btn.append(badge);
      }
      btn.onclick = event => (event.shiftKey?compareCandidate(c.id,part.id):select(part.id)).catch(report);
      row.append(btn,...keys.map(key=>componentMatrixCell(componentValues.get(key).get(part.id),part,key)));
      group.append(row);
    }
    tree.append(group);
  }
  by("count").textContent=needle?`${visibleCandidates}/${project.candidates.length}`:String(project.candidates.length);
  if(needle&&!visibleCandidates){const empty=node("p","No matching candidates.");empty.className="filter-empty";tree.append(empty);}
  tree.scrollLeft=scroll;
  paintMatrixSelection();
}
// Compare against the active sequence without changing its component,
// position, structure or plot. Candidate-only requests require an exact
// same-kind, same-label counterpart; explicit component clicks resolve ambiguity.
async function compareCandidate(candidate,component=null){
  const active=selectedComponent();
  if(!active||detail?.id!==active.id||active.candidate===candidate)return;
  const matches=project.components.filter(part=>part.candidate===candidate&&part.kind===active.kind);
  const target=component?matches.find(part=>part.id===component):
    matches.filter(part=>part.label===active.label).length===1
      ?matches.find(part=>part.label===active.label):null;
  if(!target){
    requestComponent(candidate);
    msg(matches.length?"Shift-click a "+active.kind+" component from "+owner(candidate)+" to compare.":"No matching component. Comparison unchanged.");
    return;
  }
  view.reference=target.id;view.alignRecords=true;view.alignmentWindow=null;
  view.stackSequences=false;stackAlignment=null;view.referenceSource=null;
  by("reference").value=target.id;
  await Promise.all([readReference(),save()]);
}
async function select(id, restore=false, position=1, feature=null, compareWith="", referenceSource=null, model="") {
  const item = project.components.find(c=>c.id===id);
  if (!item) return;
  const messageAtStart=statusRevision;
  const token = ++ticket; refTicket++; modelTicket++;
  const previous = view.component;
  view.positionMetricByComponent ??={};
  view.rnaAnalysisIdByComponent ??={};
  const metricComponent=view.positionMetricComponent||previous;
  if(view.positionMetric&&metricComponent)view.positionMetricByComponent[metricComponent]=view.positionMetric;
  if(view.rnaAnalysisId&&previous)view.rnaAnalysisIdByComponent[previous]=view.rnaAnalysisId;
  view.component = id;
  view.positionMetric=view.positionMetricByComponent[id]||"";
  view.positionMetricComponent=id;
  view.rnaAnalysisId=view.rnaAnalysisIdByComponent[id]||"";
  if (!restore && previous !== id) {
    view.sequenceRange = null;
    view.featureSelection = null;
    view.position=position;view.model=model;view.reference=compareWith;view.cdsFeature=feature;
    view.alignRecords=Boolean(compareWith);view.alignmentWindow=null;view.referenceSource=referenceSource;
    view.stackSequences=false;
  }
  reference = detail = coordinates = alignment = stackAlignment = null;aligning=false;
  drawTree(); clearModel(); drawSequence(); drawPlot(); by("export").disabled=true;
  const result = await api().inspect(project.session,id);
  if (token!==ticket) return;
  detail = result;
  view.position = Math.max(1,Math.min(detail.seq.length,parseInt(view.position)||1));
  const candidates = project.components.filter(c => c.id !== id && c.kind === item.kind);
  const libraryParts = window.libraryUI?.partsForAlignment(item.kind) || [];
  const referenceOptions = [...candidates.map(c=>opt(owner(c.candidate)+" / "+c.label,c.id)),
    ...libraryParts.map(c=>opt("Library / "+c.category+" · "+c.label,"library:"+c.id))];
  const designBase = (project.design_history || []).find(record=>record.component===item.id);
  if (designBase) referenceOptions.push(opt("Design base / "+designBase.base_label,"design:"+item.id));
  if (!referenceOptions.some(option=>option.value===view.reference)) {
    if(view.reference?.startsWith("library:")) {
      const unavailable=opt("Open the Library to restore comparison",view.reference);
      unavailable.dataset.unavailable="true";
      referenceOptions.push(unavailable);
    } else view.reference="";
  }
  by("reference").replaceChildren(opt("None",""),...referenceOptions);
  by("reference").value=view.reference;
  const files=detail.structures;
  if (!files.some(r=>r.id===view.model)) view.model=files[0]?.id || "";
  by("model").replaceChildren(...files.map(r=>opt([r.filename,r.origin,r.chain?"Chain "+r.chain:"Unmapped"].join(" · "),r.id)));
  by("model").value=view.model; by("style").value=view.style;
  by("export").disabled=false;
  drawSequence();
  revealSequenceSelection();
  if(statusRevision===messageAtStart)msg("");
  await Promise.all([readReference(),readModel(),save()]);
  if(view.stackSequences)await alignStack(true);
}
async function readReference() {
  const version=++refTicket, key=view.reference;
  reference=alignment=null;aligning=false;
  drawTree();
  const libraryVisibleHere=!detachedPaneId||detachedPaneId==="sequences";
  if(key && (!key.startsWith("library:")||libraryVisibleHere) &&
      by("reference").selectedOptions[0]?.dataset.unavailable!=="true") {
    const result=key.startsWith("library:")
      ? await api().inspect_library_part(project.session,key.slice(8))
      : key.startsWith("design:")
        ? await api().inspect_design_base(project.session,key.slice(7))
      : await api().inspect(project.session,key);
    if(version!==refTicket) return;
    reference=result;
  }
  drawSequence();
  if(reference && view.alignRecords)await alignRecords();
}
async function alignRecords() {
  const version=refTicket, session=project.session, query=detail.id, ref=reference.id;
  aligning=true;drawSequence();
  try {
    const result=reference?.dataset==="Library"
      ? await api().align_library(session,query,ref.replace(/^library:/,""))
      : reference?.dataset==="Design base"
        ? await api().align_design_base(session,query,ref.replace(/^design:/,""))
        : await api().align(session,query,ref);
    if(version!==refTicket)return;
    alignment=result;stackAlignment=null;view.stackSequences=false;view.alignRecords=true;
    await save();
  } finally {
    if(version===refTicket){aligning=false;drawSequence();}
  }
}
function stackComparableComponents(){
  if(!detail||!project)return [];
  const role=componentChainRole(detail.label,detail.kind);
  return project.components.filter(item=>{
    if(item.kind!==detail.kind)return false;
    const otherRole=componentChainRole(item.label,item.kind);
    if(role||otherRole)return role!==null&&role===otherRole;
    return item.label.trim().toLocaleLowerCase()===detail.label.trim().toLocaleLowerCase();
  });
}
function componentChainRole(label,kind){
  if(kind!=="AA")return null;
  const tokens=new Set(String(label).toLocaleLowerCase().split(/[^a-z0-9]+/));
  if(["heavy","hc","vh","h"].some(token=>tokens.has(token)))return "H";
  if(["light","lc","vl","kappa","lambda","l"].some(token=>tokens.has(token)))return "L";
  return null;
}
async function alignStack(restore=false){
  if(!detail||aligning)return;
  const version=ticket,session=project.session,component=detail.id;
  aligning=true;
  drawSequence();
  try{
    const result=await api().align_stack(session,component);
    if(version!==ticket||session!==project?.session||component!==view.component)return;
    stackAlignment=result;alignment=null;view.alignRecords=false;
    if(!restore){
      view.stackSequences=true;
      // null follows the selected residue; a saved numeric offset is a
      // deliberate page choice even if the selection is on another page.
      view.alignmentWindow=null;
      await save();
    }
  }finally{
    if(version===ticket){aligning=false;drawSequence();}
  }
}
function at(position) {
  if (!detail || !Number.isInteger(position) || position<1 || position>detail.seq.length) return;
  clearFeatureSelectionOutside({start:position,end:position});
  view.position=position;view.sequenceRange=null;view.alignmentWindow=null;
  if(view.codingLink)view.codingLink.sourceRange=null;
  drawSequence();highlight();save(residueViewFields).catch(report);
}
function activeSequenceRange() {
  const range=view?.sequenceRange;
  if(!detail || range?.component!==detail.id) return null;
  const first=Number(range.start),last=Number(range.end);
  if(!Number.isInteger(first)||!Number.isInteger(last)) return null;
  const low=Math.max(1,Math.min(detail.seq.length,Math.min(first,last)));
  const high=Math.max(1,Math.min(detail.seq.length,Math.max(first,last)));
  return {start:low,end:high};
}
function clearFeatureSelectionOutside(range){
  const selected=view?.featureSelection;
  if(!selected)return;
  const part=selected.part;
  if(selected.component!==detail?.id||!Array.isArray(part)||part.length!==2||
      Number(part[0])>range.end||Number(part[1])<range.start)view.featureSelection=null;
}
function beginSequenceRange(event,position) {
  if(event.pointerType!=="mouse"||event.button!==0||!detail) return;
  sequenceRangeDrag={pointerId:event.pointerId,component:detail.id,anchor:position,end:position};
}
function paintSequenceRangePreview() {
  const drag=sequenceRangeDrag;
  if(!drag) return;
  const low=Math.min(drag.anchor,drag.end),high=Math.max(drag.anchor,drag.end);
  for(const base of by("sequenceBody").querySelectorAll(".base[data-base]")){
    const position=Number(base.dataset.base);
    base.classList.toggle("range-preview",position>=low&&position<=high);
  }
}
function clearSequenceRangePreview() {
  by("sequenceBody").querySelectorAll(".base.range-preview").forEach(base=>base.classList.remove("range-preview"));
}
function setSequenceRange(first,last,activePosition=last) {
  if(!detail) return;
  const start=Math.max(1,Math.min(detail.seq.length,Math.min(first,last)));
  const end=Math.max(1,Math.min(detail.seq.length,Math.max(first,last)));
  clearFeatureSelectionOutside({start,end});
  if(start===end){at(end);return;}
  view.sequenceRange={component:detail.id,start,end};
  view.position=Math.max(start,Math.min(end,activePosition));
  view.windowSpans??={};
  view.windowSpans[detail.id]=Math.min(detail.seq.length,
    Math.max(end-start+1,Math.min(sequenceWindow().width,24)));
  if(view.codingLink)view.codingLink.sourceRange=null;
  view.alignmentWindow=null;
  drawSequence();revealSequenceSelection();highlight();save(residueViewFields).catch(report);
}
function revealSequenceSelection(){
  if(!detail)return;
  const range=activeSequenceRange();
  const body=by("sequenceBody");
  if(range){
    const first=body.querySelector('.base[data-base="'+range.start+'"]');
    const last=body.querySelector('.base[data-base="'+range.end+'"]');
    if(!first||!last)return;
    let bodyRect=body.getBoundingClientRect();
    const firstRect=first.getBoundingClientRect(),lastRect=last.getBoundingClientRect();
    if(lastRect.bottom-firstRect.top<=body.clientHeight){
      if(firstRect.top<bodyRect.top)body.scrollTop-=bodyRect.top-firstRect.top;
      bodyRect=body.getBoundingClientRect();
      const visibleLast=last.getBoundingClientRect();
      if(visibleLast.bottom>bodyRect.bottom)body.scrollTop+=visibleLast.bottom-bodyRect.bottom;
      return;
    }
  }
  const position=range?Math.floor((range.start+range.end)/2):view.position;
  body.querySelector('.base[data-base="'+position+'"]')
    ?.scrollIntoView({block:"center",inline:"nearest"});
}
document.addEventListener("pointermove",event=>{
  const drag=sequenceRangeDrag;
  if(!drag||event.pointerId!==drag.pointerId||drag.component!==detail?.id)return;
  const base=document.elementFromPoint(event.clientX,event.clientY)?.closest?.(".base[data-base]");
  if(!base||!by("sequenceBody").contains(base))return;
  const position=Number(base.dataset.base);
  if(Number.isInteger(position)&&position>=1&&position<=detail.seq.length){
    drag.end=position;paintSequenceRangePreview();event.preventDefault();
  }
});
document.addEventListener("pointerup",event=>{
  const drag=sequenceRangeDrag;
  if(!drag||event.pointerId!==drag.pointerId)return;
  sequenceRangeDrag=null;clearSequenceRangePreview();
  if(drag.component!==detail?.id||drag.anchor===drag.end)return;
  suppressRangeClick=true;
  requestAnimationFrame(()=>{suppressRangeClick=false;});
  setSequenceRange(drag.anchor,drag.end);
});
document.addEventListener("pointercancel",event=>{
  if(!sequenceRangeDrag||event.pointerId!==sequenceRangeDrag.pointerId)return;
  sequenceRangeDrag=null;clearSequenceRangePreview();
});
document.addEventListener("click",event=>{
  if(!suppressRangeClick||!event.detail)return;
  if(!event.target.closest?.(".base[data-base]"))return;
  event.preventDefault();event.stopImmediatePropagation();suppressRangeClick=false;
},true);
function atomPositionsSelection(data,positions) {
  const residues=new Map();
  for(const position of positions){
    const key=data.mapping[position-1];
    if(key)residues.set(JSON.stringify([key[0],key[1]||""]),
      {chain:data.chain,resi:key[0],icode:key[1]||" ",hetflag:false});
  }
  const selectors=[...residues.values()];
  if(!selectors.length)return null;
  return selectors.length===1?selectors[0]:{or:selectors};
}
function atomRangeSelection(data,range) {
  const positions=Array.from({length:range.end-range.start+1},(_,index)=>range.start+index);
  return atomPositionsSelection(data,positions);
}
function sequenceWindow(){
  const length=detail.seq.length;
  const requested=view.windowSpans?.[detail.id];
  const width=Math.min(length,Math.max(1,Math.round(requested)||96));
  const centered=view.position-1-Math.floor((width-1)/2);
  const start=requested?Math.max(0,Math.min(length-width,centered)):Math.floor((view.position-1)/width)*width;
  return {width,start,end:Math.min(length,start+width)};
}
function setWindow(width){
  if(!detail)return;
  view.windowSpans??={};
  view.windowSpans[detail.id]=Math.max(1,Math.min(detail.seq.length,width));
  drawSequence();
  save().catch(report);
}
function featureEvidenceStatus(feature){
  const qualifiers=feature.qualifiers||{};
  const values=key=>{
    const raw=qualifiers[key];
    return (Array.isArray(raw)?raw:raw==null?[]:[raw]).flat().map(value=>String(value).trim()).filter(Boolean);
  };
  const evidence=values("evidence").map(value=>value.toLowerCase());
  const nonExperimental=/(?:non|not)[-_ ]experimental\b/;
  const experimental=evidence.some(value=>/\bexperimental\b/.test(value)&&!nonExperimental.test(value))||
    values("experiment").length>0||values("experimental").length>0;
  const inferred=values("inference").length>0||evidence.some(value=>nonExperimental.test(value));
  if(experimental&&inferred)return {label:"Mixed",code:"mixed",detail:"The source states both experimental evidence and inference."};
  if(experimental)return {label:"Experimental",code:"experimental",detail:"The source explicitly reports experimental evidence."};
  if(inferred)return {label:"Inferred",code:"inferred",detail:"The source explicitly reports inference or non-experimental evidence."};
  return {label:"Status unknown",code:"unknown",detail:"The source does not specify a recognized evidence status."};
}
function featureTooltip(feature){
  const positions=(feature.parts||[]).map(([low,high])=>low===high?String(low):low+"–"+high).join(", ");
  const evidence=featureEvidenceStatus(feature);
  const qualifiers=Object.entries(feature.qualifiers||{}).flatMap(([key,raw])=>
    (Array.isArray(raw)?raw:[raw]).map(value=>key+": "+String(value)));
  return [feature.label===feature.type?feature.type:feature.label+" · "+feature.type,
    positions?"Source positions "+positions:feature.location,
    detail?.filename?"Source file "+detail.filename:"Source file unavailable",
    "Evidence status: "+evidence.label,
    ...qualifiers].filter(Boolean).join("\n");
}
function featuresAtRange(range){
  if(!detail||!range)return [];
  return (detail.features||[]).filter(feature=>(feature.parts||[]).some(part=>
    Array.isArray(part)&&Number(part[0])<=range.end&&Number(part[1])>=range.start));
}
function currentInterfaceContacts(){
  return activeInterfaceContacts&&coordinates&&detail?.id===coordinates.component&&
    activeInterfaceContacts.component===detail.id&&activeInterfaceContacts.structure_id===view?.model&&
    activeInterfaceContacts.structure_hash===coordinates.hash?activeInterfaceContacts:null;
}
function focusInterfacePosition(position){
  at(position);
  const selection=atomSelection(coordinates,position),key=view?.model;
  if(selection&&viewer&&fixedModel&&key){
    const contacts=currentInterfaceContacts();
    const participants=new Map([[selection.chain+"|"+selection.resi+"|"+selection.icode,selection]]);
    for(const pair of (contacts?.pairs||[]).filter(item=>item.target?.sequence_position===position)){
      const author=pair.partner?.author_residue||[];
      if(pair.partner?.chain&&Number.isInteger(author[0])){
        const partner={chain:pair.partner.chain,resi:author[0],icode:author[1]||" ",hetflag:false};
        participants.set(partner.chain+"|"+partner.resi+"|"+partner.icode,partner);
      }
    }
    const residues=[...participants.values()],focus=residues.length>1?{or:residues}:residues[0];
    viewer.zoomTo({...focus,model:fixedModel});viewer.render();
    view.cameras[key]=viewer.getView().slice();save().catch(report);
  }
}
function drawFeatureScale(body,start,end){
  const width=end-start;
  const pane=node("div");pane.className="feature-scale";
  const ruler=node("button");ruler.type="button";ruler.className="coordinate-ruler";
  ruler.title="Choose a position on the sequence";ruler.setAttribute("aria-label","Select a position on the visible sequence");
  const marker=node("i");
  marker.style.left=(100*(view.position-start-.5)/(end-start))+"%";ruler.append(marker);
  ruler.onclick=event=>{
    const rect=ruler.getBoundingClientRect();
    if(event.detail)at(start+1+Math.max(0,Math.min(end-start-1,Math.floor((event.clientX-rect.left)*(end-start)/rect.width))));
    else by("pos").focus();
  };
  pane.append(ruler);
  for(const [index,feature] of detail.features.entries()){
    const parts=feature.parts.filter(([low,high])=>high>start && low<=end);
    if(!parts.length)continue;
    const label=feature.label===feature.type?feature.type:feature.label+" · "+feature.type;
    const evidence=featureEvidenceStatus(feature);
    const row=node("div"), title=node("span",label);row.className="feature-row";title.className="feature-label";
    title.title=featureTooltip(feature);row.append(title);
    const badge=node("small",evidence.label);badge.className="feature-evidence status-"+evidence.code;
    badge.title=evidence.detail;badge.setAttribute("aria-label","Evidence status: "+evidence.label);row.append(badge);
    for(const [low,high,strand] of parts){
      const left=Math.max(start,low-1),right=Math.min(end,high);
      const bar=node("button");bar.className="feature-bar";bar.dataset.feature=index;bar.dataset.low=low;
      bar.title=featureTooltip(feature)+"\nSelected segment "+low+"–"+high+
        (strand===1?" (+)":strand===-1?" (−)":"");
      bar.setAttribute("aria-label",bar.title);
      bar.style.left=100*(left-start)/(end-start)+"%";bar.style.width=100*(right-left)/(end-start)+"%";
      if(feature.type==="CDS")bar.classList.add("cds-bar");
      if(view.position>=low && view.position<=high)bar.classList.add("at-position");
      const activeFeature=view.featureSelection?.component===detail.id&&view.featureSelection?.feature===index&&
        view.featureSelection?.part?.[0]===low&&view.featureSelection?.part?.[1]===high;
      if(activeFeature)bar.classList.add("selected-feature");
      bar.setAttribute("aria-pressed",String(Boolean(activeFeature)));
      bar.onclick=event=>{
        if(feature.type==="CDS")view.cdsFeature=index;
        const rect=ruler.getBoundingClientRect();
        const fraction=rect.width?Math.max(0,Math.min(.999999,(event.clientX-rect.left)/rect.width)):0;
        const clicked=start+1+Math.floor(fraction*(end-start));
        view.featureSelection={component:detail.id,feature:index,part:[low,high]};
        setSequenceRange(low,high,Math.max(low,Math.min(high,clicked)));
      };
      row.append(bar);
    }
    pane.append(row);
  }
  const mappedStructure=coordinates?.component===detail.id&&coordinates.chain&&
    (Array.isArray(coordinates.disulfides)||Array.isArray(coordinates.glycans)||currentInterfaceContacts())
    ?coordinates:null;
  const linkTracks=[
    {name:"Glycan",links:mappedStructure?.glycans||[]},
    {name:"Disulfide",links:mappedStructure?.disulfides||[]},
  ];
  for(const track of linkTracks)for(const link of track.links){
    const endpoints=Array.isArray(link.endpoints)?link.endpoints:[];
    const visible=endpoints.filter(endpoint=>Number.isInteger(endpoint.sequence_position)&&
      endpoint.sequence_position>=start+1&&endpoint.sequence_position<=end);
    if(!visible.length)continue;
    const describe=endpoint=>{
      const author=endpoint.author_residue||[];
      const authorLabel=(endpoint.chain||"?")+":"+(author[0]??"?")+String(author[1]||"");
      return Number.isInteger(endpoint.sequence_position)
        ?"sequence "+endpoint.sequence_position+" · "+authorLabel
        :endpoint.chemical_type
          ?endpoint.residue_name+" · "+authorLabel+" (sugar)"
          :(endpoint.residue_name?endpoint.residue_name+" ":"")+authorLabel+" (unmapped)";
    };
    const originLabel=mappedStructure.origin||"Unknown";
    const sourceLabel=(mappedStructure.filename||"structure file")+" · "+originLabel+" coordinates";
    const sourceRecord=link.source_record?" · "+link.source_record:"";
    const linkKind=track.name.toLowerCase();
    const chemicalType=link.chemical_type?" · "+link.chemical_type:"";
    const inference=track.name==="Glycan"?" · no sequence/geometry-based inference":" · no geometry-based inference";
    const titleText="Source-defined "+linkKind+" connection"+sourceRecord+" · "+sourceLabel+
      " · "+endpoints.map(describe).join(" ↔ ")+chemicalType+inference;
    const labels=endpoints.map(endpoint=>{
      if(!Number.isInteger(endpoint.sequence_position))return describe(endpoint);
      return "seq "+endpoint.sequence_position+(track.name==="Glycan"&&endpoint.residue_name
        ?" "+endpoint.residue_name:"");
    });
    const row=node("div");row.className="feature-row "+linkKind+"-row";
    const label=node("span",track.name+" · "+labels.join(" ↔ "));label.title=titleText;row.append(label);
    const trackElement=node("div");trackElement.className="disulfide-track";
    const mapped=endpoints.filter(endpoint=>Number.isInteger(endpoint.sequence_position));
    if(mapped.length===2&&mapped.every(endpoint=>endpoint.sequence_position>=start+1&&endpoint.sequence_position<=end)){
      const first=mapped[0].sequence_position,second=mapped[1].sequence_position;
      const bridge=node("i");bridge.className="disulfide-bridge";
      bridge.style.left=100*(Math.min(first,second)-start-.5)/width+"%";
      bridge.style.width=Math.max(.5,100*Math.abs(second-first)/width)+"%";
      trackElement.append(bridge);
    }
    for(const endpoint of visible){
      const position=endpoint.sequence_position,author=endpoint.author_residue||[];
      const marker=node("button");marker.type="button";marker.className=linkKind+"-endpoint";
      marker.style.left=100*(position-start-.5)/width+"%";
      marker.title="Select sequence "+position+" · "+(endpoint.chain||"?")+":"+
        (author[0]??"?")+String(author[1]||"")+" · "+sourceLabel;
      marker.setAttribute("aria-label",marker.title);marker.dataset.position=String(position);
      marker.onclick=event=>{event.stopPropagation();at(position);};trackElement.append(marker);
    }
    row.append(trackElement);pane.append(row);
  }
  const interfaces=currentInterfaceContacts();
  if(interfaces){
    const grouped=new Map();
    for(const pair of interfaces.pairs||[]){
      const position=pair.target?.sequence_position;
      if(!Number.isInteger(position))continue;
      if(!grouped.has(position))grouped.set(position,[]);
      grouped.get(position).push(pair);
    }
    const positions=[...grouped.keys()].sort((a,b)=>a-b);
    const row=node("div");row.className="feature-row interface-contact-row";
    const label=node("span","Interface proximity · "+interfaces.target_chain+" / "+interfaces.partner_chain+
      " · ≤"+Number(interfaces.cutoff_angstrom).toFixed(1)+" Å · "+positions.length+" residues / "+
      (interfaces.pairs||[]).length+" residue pairs");
    label.title=(interfaces.filename||"Structure file")+" · "+(interfaces.origin||"Unknown")+
      " coordinates · observed heavy-atom distances only · geometric proximity is not binding evidence";
    row.append(label);
    const picker=node("select");picker.id="interfaceContactPosition";picker.className="interface-contact-select";
    picker.setAttribute("aria-label","Select an interface residue");
    picker.title="Select a mapped position to highlight partner residues.";
    picker.append(opt("Select interface residue…",""));
    for(const position of positions){
      const pairs=grouped.get(position),partners=pairs.map(pair=>{
        const author=pair.partner?.author_residue||[];
        return (pair.partner?.chain||"?")+":"+(author[0]??"?")+String(author[1]||"")+" ("+
          Number(pair.minimum_distance_angstrom).toFixed(2)+" Å)";
      });
      const label="seq "+position+" · "+partners.length+" partner"+(partners.length===1?"":"s")+
        " · "+partners.slice(0,2).join(", ")+(partners.length>2?", +"+(partners.length-2):"");
      const option=opt(label,String(position));option.title=partners.join("; ");
      option.selected=position===view.position;picker.append(option);
    }
    picker.onchange=()=>{const position=Number(picker.value);if(Number.isInteger(position)&&position>0)focusInterfacePosition(position);};
    row.append(picker);
    const track=node("div");track.className="interface-contact-track";
    for(const position of positions.filter(value=>value>=start+1&&value<=end)){
      const pairs=grouped.get(position);
      const partnerText=pairs.map(pair=>{
        const author=pair.partner?.author_residue||[];
        return (pair.partner?.chain||"?")+":"+(author[0]??"?")+String(author[1]||"")+" ("+
          Number(pair.minimum_distance_angstrom).toFixed(2)+" Å)";
      }).join(", ");
      const marker=node("button");marker.type="button";marker.className="interface-contact-endpoint";
      marker.style.left=100*(position-start-.5)/width+"%";
      marker.title="Select sequence "+position+" · partner "+partnerText+
        " · observed heavy-atom distance ≤"+Number(interfaces.cutoff_angstrom).toFixed(1)+" Å";
      marker.setAttribute("aria-label",marker.title);marker.dataset.position=String(position);
      marker.onclick=event=>{event.stopPropagation();focusInterfacePosition(position);};track.append(marker);
    }
    row.append(track);pane.append(row);
  }
  body.append(pane);
}
function drawSequence() {
  const body=by("sequenceBody"); body.replaceChildren();
  updateNumbering();
  updateRegions();
  updateProperties();
  updateActiveContext();
  updateSequenceSearch();
  updatePlasmidMap();
  for(const id of ["identity","structureIdentity"]){
    const identity=by(id);identity.replaceChildren();
    if(detail)identity.append(candidateSwatch(detail.candidate),document.createTextNode(owner(detail.candidate)+" / "+detail.label));
  }
  by("exportSequence").disabled=!detail;
  by("pos").disabled=by("reference").disabled=by("prev").disabled=by("next").disabled=!detail;
  by("seqScale").hidden=!detail||Boolean(alignment)||Boolean(stackAlignment)||view.regionsOpen||(detail.kind==="AA"&&view.numberingOpen);
  if(!detail) {body.append(node("p","Select a sequence."));return;}
  const seq=detail.seq, pos=view.position, range=activeSequenceRange();
  const {start,end,width}=sequenceWindow();
  by("exportSequence").disabled=Boolean(stackAlignment)||(!alignment&&width>96);
  by("exportSequence").title=stackAlignment
    ?"Return to a single sequence to export its diagram."
    :!alignment&&width>96
    ?"Zoom to 96 residues or less to save a letter-level image."
    :"Save visible sequence with positions, differences, and sources.";
  by("sequenceZoom").value=seq.length===1?1000:Math.round(1000*(1-Math.log(width)/Math.log(seq.length)));
  const rangeText=(start+1)+"–"+end+(detail.kind==="DNA"?" nt":" aa");
  by("sequenceZoom").setAttribute("aria-valuetext",rangeText);
  by("visibleRange").textContent=rangeText;
  const positionField=by("pos"), positionKey=detail.id+"|"+pos;
  if(positionField.dataset.position!==positionKey || document.activeElement!==positionField){
    positionField.value=pos;positionField.dataset.position=positionKey;
  }
  positionField.max=seq.length;
  by("prev").disabled=start===0;by("next").disabled=end>=seq.length;
  const meta=node("div",detail.kind+" · "+seq.length+(detail.kind==="DNA"?" nt":" aa")+
    (detail.topology?" · "+detail.topology:"")+(reference && !alignment&&!stackAlignment?" · differences at unaligned record positions":""));
  if(detail.observed_ca_only)meta.append(" · Observed Cα only");
  meta.className="sequence-meta";body.append(meta);
  const codingFeatures=detail.features.map((f,index)=>({f,index})).filter(({f})=>f.type==="CDS");
  if(!alignment&&!stackAlignment&&(detail.features.length||(coordinates?.component===detail.id&&
    (coordinates?.disulfides?.length||coordinates?.glycans?.length))||currentInterfaceContacts()))
    drawFeatureScale(body,start,end);
  const zoomedLetters=!alignment&&!stackAlignment&&width<=96&&Boolean(view.windowSpans?.[detail.id]);
  if(codingFeatures.length&&!zoomedLetters&&(alignment||stackAlignment||width<=96))drawCoding(body,codingFeatures);
  const row=(s,offset,other,isReference)=>{
    const line=node("div"); line.className="sequence-line";
    line.dataset.sequenceRole=isReference?"compare":"active";
    line.append(reference?sequenceRoleLabel(isReference?"Compare":"Active",isReference?reference:detail,offset+1):
      node("span",String(offset+1)));
    for(let i=offset;i<Math.min(offset+24,end);i++){
      const base=node("button",s[i] || "–");base.className="base";
      if(!isReference)base.dataset.base=i+1;
      if(!isReference && motifIncludes(i+1))base.classList.add("motif-hit");
      if(other && s[i]!==other[i]) base.classList.add("diff");
      const inRange=!isReference&&range&&i+1>=range.start&&i+1<=range.end;
      base.dataset.rangeSelected=String(Boolean(inRange));
      base.setAttribute("aria-pressed",String(!isReference&&i+1===pos));
      if(isReference&&i+1===pos)base.classList.add("comparison-position");
      base.title=(isReference?"Compare (record position)":"Active")+" position "+(i+1)+(inRange?" · selected range":"");
      if(!isReference){base.onpointerdown=event=>beginSequenceRange(event,i+1);base.onclick=()=>at(i+1);}
      line.append(base);
    }
    body.append(line);
  };
  if(stackAlignment) drawStackAlignment(body);
  else if(alignment && reference) drawAlignment(body);
  else {
    for(let i=start;width<=96 && i<end;i+=24){
      row(seq,i,reference?.seq,false); if(reference) row(reference.seq,i,seq,true);
    }
    if(codingFeatures.length && zoomedLetters)drawCoding(body,codingFeatures);
    if(reference){
      const align=node("button",aligning?"Aligning…":"Align sequences");
      align.disabled=aligning;align.onclick=()=>alignRecords().catch(report);
      body.append(align,node("small",reference.dataset==="Library"
        ? " Reference · Library / "+reference.category+" / "+reference.label
        : " Reference · "+owner(reference.candidate)+" / "+reference.label));
    }
    const comparable=stackComparableComponents();
    if(comparable.length>=3){
      const stack=node("button",aligning?"Aligning…":"Stack "+Math.min(24,comparable.length));
      stack.disabled=aligning;stack.title="Pairwise-align same-type sequences to the selected sequence.";
      stack.onclick=()=>alignStack().catch(report);body.append(stack);
    }
  }
  if(view.referenceSource && view.referenceSource.reference===detail.id){
    const link=view.referenceSource, other=project.components.find(c=>c.id===link.query);
    if(other){
      const back=node("button","Return to aligned candidate");
      back.onclick=async()=>{
        const version=ticket, position=view.position;
        try{
          const a=await api().align(project.session,other.id,detail.id);
          if(version!==ticket || position!==view.position)return;
          const q=a.unique && a.columns.find(([,r])=>r===position)?.[0];
          if(!q){msg("This reference position has no unique aligned candidate residue.");return;}
          await select(other.id,false,q,null,detail.id);
        }catch(error){report(error);}
      };
      body.append(node("p","Reference for "+owner(other.candidate)+" / "+other.label),back);
    }
  }
  if(detail.kind==="AA" && view.codingLink?.protein===detail.id){
    const savedRange=view.codingLink.sourceRange;
    const canRestoreRange=Number.isInteger(savedRange?.start)&&Number.isInteger(savedRange?.end)&&
      savedRange.start>=1&&savedRange.end>=savedRange.start;
    const back=node("button",canRestoreRange?"Go to source DNA selection":"Go to source codon");
    back.onclick=async()=>{
      const link=view.codingLink, active=ticket, position=view.position, session=project.session;
      try {
        const targets=await api().protein_targets(session,link.dna,link.feature);
        if(active!==ticket || view.position!==position)return;
        const target=targets.find(c=>c.id===detail.id && c.region===(link.region??null));
        if(!target)throw new Error("The saved CDS correspondence is unavailable.");
        const precursor=target.start+position-1;
        const ctx=await api().codons(session,link.dna,link.feature,null,precursor);
        if(active!==ticket || view.position!==position)return;
        const row=ctx.rows.find(r=>r.index===precursor);
        if(!row)throw new Error("The saved codon correspondence is unavailable.");
        const sourcePosition=canRestoreRange&&Number.isInteger(link.sourcePosition)
          ?link.sourcePosition
          :Number.isInteger(link.sourcePosition)&&position===link.sourceProteinPosition
            ?link.sourcePosition:row.bases[0];
        await select(link.dna,false,sourcePosition,link.feature);
        if(!canRestoreRange || view.component!==link.dna || detail?.id!==link.dna)return;
        view.sequenceRange={component:link.dna,start:savedRange.start,end:savedRange.end};
        view.position=sourcePosition;
        drawSequence();highlight();save().catch(report);
      } catch(error){report(error);}
    };
    body.append(back);
  }
  if(detail.features.length){
    const list=node("details"), title=node("summary","Annotations ("+detail.features.length+")");
    list.append(title);
    for(const f of detail.features){
      const line=node("div"), go=node("button",featureCaption(f));
      go.disabled=!f.parts.length; go.onclick=()=>at(f.parts[0][2]===-1?f.parts[0][1]:f.parts[0][0]);
      line.append(go,node("small"," "+(featureSpans(f).join(", ")||f.location)));
      if(f.open_peptide_end)line.append(node("small"," · annotated peptide extends beyond this span"));
      if(f.translation_issue) line.append(node("p",f.translation_issue));
      list.append(line);
    }
    body.append(list);
  }
  const info=node("details");info.append(node("summary","Source"),node("p",detail.filename+" · SHA-256 "+detail.hash),node("p","Imported "+detail.imported));
  if(detail.derivation){
    const source=detail.derivation, coding=source.coding||{}, provenance=node("details");
    provenance.append(node("summary","CDS translation source"),
      node("p",[source.source_candidate_label,source.source_component_label,source.feature_label].join(" / ")),
      node("p","CDS feature "+(source.feature_index+1)+" · "+source.feature_location),
      node("p","Coding strand "+(source.feature_parts?.[0]?.[2]===-1?"−":"+")+" · codon_start "+
        (Number(coding.frame_offset)+1)+" · translation table "+coding.table),
      node("p","Source file SHA-256 "+source.source_hash),
      node("p","Translated sequence SHA-256 "+source.translation_sha256+" · "+source.translation_length+" aa"));
    info.append(provenance);
  }
  const libraryLink=project?.library_imports?.find(row=>row.component===detail.id);
  if(libraryLink){
    const provenance=node("details");provenance.append(node("summary","Library adoption"),
      node("p",libraryLink.library_name+" · "+libraryLink.category+" · "+libraryLink.library_file),
      node("p","Library source SHA-256 "+libraryLink.source_hash));
    if(libraryLink.origin)provenance.append(node("p","Origin / host · "+libraryLink.origin));
    if(libraryLink.notes)provenance.append(node("p","Notes · "+libraryLink.notes));
    info.append(provenance);
  }
  const designRecord=project?.design_history?.find(row=>row.component===detail.id);
  if(designRecord){
    const provenance=node("details"), title=node("summary","Design history · "+designRecord.created);
    provenance.append(title,node("p","Base · "+designRecord.base_dataset+" / "+
      (designRecord.base_candidate?designRecord.base_candidate+" / ":"")+designRecord.base_label+
      " · source file SHA-256 "+designRecord.base_hash),node("p","Intent · "+designRecord.intent));
    if(designRecord.chain_pair){
      const pair=designRecord.chain_pair, partner=pair.partner||{}, source=pair.source||{};
      provenance.append(node("p","Chain pair · "+pair.role+" / "+pair.candidate_label+" · pair ID "+pair.pair_id));
      provenance.append(node("p","Source sequence SHA-256 · "+(source.sequence_sha256||"Unavailable")));
      provenance.append(node("p","Paired with · "+[partner.dataset,partner.candidate_label,partner.label].filter(Boolean).join(" / ")+
        " · source file SHA-256 "+(partner.hash||"Unavailable")));
      provenance.append(node("p","Partner sequence SHA-256 · "+(partner.sequence_sha256||"Unavailable")));
      if(partner.library_file)provenance.append(node("p","Library file · "+partner.library_file));
      for(const warning of pair.warnings||[])provenance.append(node("p","Review note · "+warning));
    }
    const operations=designRecord.operations||[];
    if(operations.length){
      const table=node("table"),head=node("tr");
      for(const label of ["#","Operation","Position","Before → after","Reason / source"])head.append(node("th",label));
      table.append(head);
      for(const [index,operation] of operations.entries()){
        const row=node("tr"),source=operation.source
          ? operation.source.label+" · SHA-256 "+operation.source.source_hash
          : operation.reason||"—";
        for(const value of [String(index+1),operation.type,
          operation.start===operation.end?String(operation.start):operation.start+"–"+operation.end,
          (operation.before||"∅")+" → "+(operation.after||"∅"),source])row.append(node("td",value));
        table.append(row);
      }
      provenance.append(table);
    }
    provenance.append(node("p",designRecord.chain_pair
      ? "Copied unchanged; structure and results stay with the base."
      : "Base retained; structure and metrics stay with it."));
    info.append(provenance);
  }
  body.append(info);
}
function sequenceRoleLabel(role,record,position=null){
  const label=node("span");label.className="sequence-role-label";
  if(record?.candidate&&project?.candidates.some(c=>c.id===record.candidate))label.append(candidateSwatch(record.candidate));
  label.append(document.createTextNode(role+(position==null?"":" "+position)));
  label.title=[role,record?.candidate?owner(record.candidate):record?.dataset,record?.label].filter(Boolean).join(" · ");
  return label;
}
function drawStackAlignment(body){
  const stack=stackAlignment, tracks=stack.tracks, index=stack.columns.findIndex(column=>column.base_position===view.position);
  const range=activeSequenceRange(), width=24;
  const start=Math.max(0,Math.min(stack.columns.length-1,view.alignmentWindow??Math.floor(Math.max(0,index)/width)*width));
  const stop=Math.min(stack.columns.length,start+width);
  const strip=node("div");strip.className="strip";
  strip.append(node("strong",tracks.length+" sequences · base-anchored"));
  const raw=node("button","Return to sequence");
  raw.onclick=()=>{stackAlignment=null;view.stackSequences=false;view.alignmentWindow=null;drawSequence();save().catch(report);};
  strip.append(raw);body.append(strip);
  for(let t=0;t<tracks.length;t++){
    const track=tracks[t], line=node("div");line.className="sequence-line stack-sequence-line";
    const label=node("span");label.className="stack-track-label";
    label.append(candidateSwatch(track.candidate),node("span",track.candidate_label+" / "+track.label));
    label.title=track.candidate_label+" / "+track.label;line.append(label);
    for(let i=start;i<stop;i++){
      const column=stack.columns[i], position=track.positions[i], letter=track.letters[i];
      const basePosition=column.base_position, isBase=t===0;
      const button=node("button",letter);button.className="base";
      if(isBase&&basePosition!==null){
        button.dataset.base=basePosition;
        if(motifIncludes(basePosition))button.classList.add("motif-hit");
        const inRange=range&&basePosition>=range.start&&basePosition<=range.end;
        button.dataset.rangeSelected=String(Boolean(inRange));
        button.setAttribute("aria-pressed",String(basePosition===view.position));
        button.title="Selected sequence position "+basePosition;
        button.onpointerdown=event=>beginSequenceRange(event,basePosition);
        button.onclick=()=>at(basePosition);
      }else{
        button.dataset.rangeSelected="false";button.setAttribute("aria-pressed","false");
        button.disabled=true;
        const anchor=column.insertion_after;
        button.title=basePosition===null
          ?"Insertion after selected sequence position "+anchor+" · pairwise position "+(position??"gap")
          :"Selected sequence position "+basePosition+" · pairwise position "+(position??"gap");
      }
      if(!isBase&&letter!==tracks[0].letters[i])button.classList.add("diff");
      line.append(button);
    }
    body.append(line);
  }
  const nav=node("div");nav.className="strip";
  for(const [name,offset] of [["Previous columns",-width],["Next columns",width]]){
    const button=node("button",name);button.disabled=offset<0?start===0:stop===stack.columns.length;
    button.onclick=()=>{view.alignmentWindow=Math.max(0,start+offset);drawSequence();save().catch(report);};nav.append(button);
  }
  nav.append(node("small","Columns "+(start+1)+"–"+stop+" of "+stack.columns.length));body.append(nav);
  if(stack.truncated)body.append(node("small","Showing 24 of "+stack.comparable_count+" comparable sequences."));
  if(!stack.all_unique)body.append(node("p","Multiple optimal pairwise paths; review inserted positions before transferring residues."));
  const method=node("details");method.append(node("summary","Alignment method"),
    node("p",stack.method),node("p","Each sequence is aligned independently to the selected base. Insertions share a base gap; this display is not a global multiple sequence alignment."));
  body.append(method);
}
function drawAlignment(body) {
  const a=alignment, index=a.columns.findIndex(([q])=>q===view.position);
  const range=activeSequenceRange();
  const width=24;
  const start=Math.max(0,Math.min(a.columns.length-1,view.alignmentWindow??(Math.floor(Math.max(0,index)/width)*width)));
  const stop=Math.min(a.columns.length,start+width);
  const strip=node("div");strip.className="strip";
  const identity=a.paired?(100*a.matches/a.paired).toFixed(1)+"%":"Unavailable";
  strip.append(node("strong",identity+" letter identity"),
    node("small",a.matches+"/"+a.paired+" paired columns · "+(a.columns.length-a.paired)+" gap columns"));
  const raw=node("button","Raw positions");
  raw.onclick=()=>{alignment=null;view.alignRecords=false;drawSequence();save().catch(report);};
  strip.append(raw);body.append(strip);
  for(const [label,n,record] of [["Active",0,detail],["Compare",1,reference]]){
    const line=node("div");line.className="sequence-line";line.dataset.sequenceRole=n?"compare":"active";
    line.append(sequenceRoleLabel(label,record));
    for(let i=start;i<stop;i++){
      const pair=a.columns[i], p=pair[n], q=pair[0], r=pair[1];
      const btn=node("button",p===null?"–":record.seq[p-1]);btn.className="base";
      if(!n && q!==null && motifIncludes(q))btn.classList.add("motif-hit");
      if(q===null || r===null || detail.seq[q-1]!==reference.seq[r-1])btn.classList.add("diff");
      const inRange=!n&&q!==null&&range&&q>=range.start&&q<=range.end;
      btn.dataset.rangeSelected=String(Boolean(inRange));
      btn.disabled=q===null;btn.setAttribute("aria-pressed",String(!n&&q===view.position));
      if(n&&q===view.position&&r!==null)btn.classList.add("comparison-position");
      btn.title="Column "+(i+1)+" · query "+(q??"gap")+" · reference "+(r??"gap");
      if(q!==null){btn.onpointerdown=event=>beginSequenceRange(event,q);btn.onclick=()=>at(q);}
      line.append(btn);
    }
    body.append(line);
  }
  const nav=node("div");nav.className="strip";
  for(const [name,offset] of [["Previous columns",-width],["Next columns",width]]){
    const b=node("button",name);b.disabled=offset<0?start===0:stop===a.columns.length;
    b.onclick=()=>{view.alignmentWindow=Math.max(0,start+offset);drawSequence();save().catch(report);};nav.append(b);
  }
  nav.append(node("small","Columns "+(start+1)+"–"+stop+" of "+a.columns.length));body.append(nav);
  const r=a.columns[index]?.[1];
  if(!a.unique)body.append(node("p","Multiple optimal alignments; showing one. Residue transfer disabled."));
  else if(r==null)body.append(node("p","Selected query residue aligns to a gap in the reference."));
  else {
    const inspect=node("button",reference.dataset==="Library"?"Open Library part":"Inspect aligned reference");
    inspect.onclick=()=>{
      if(reference.dataset==="Library")window.libraryUI?.openPart(reference.id.replace(/^library:/,""),r);
      else select(reference.id,false,r,null,"",{query:detail.id,reference:reference.id}).catch(report);
    };
    body.append(node("span","Query "+view.position+" "+detail.seq[view.position-1]+" → reference "+r+" "+reference.seq[r-1]+" "));
    if(reference.dataset!=="Library"||nativeWindowId==="main")body.append(inspect);
  }
  const methods=node("details");methods.append(node("summary","Alignment method"),node("p",a.method),
    node("p","Identity counts exact letter matches in columns containing two letters. Ambiguous letters retain their input symbols."));
  body.append(methods);
}
function saveSequenceDiagram(){
  if(!detail)return;
  const currentAlignment=alignment, currentReference=reference;
  const selectedRange=activeSequenceRange();
  let columns, windowLabel, isAligned=Boolean(currentAlignment);
  if(currentAlignment){
    const index=currentAlignment.columns.findIndex(([query])=>query===view.position);
    const start=Math.max(0,Math.min(currentAlignment.columns.length-1,
      view.alignmentWindow??Math.floor(Math.max(0,index)/24)*24));
    const end=Math.min(currentAlignment.columns.length,start+24);
    columns=currentAlignment.columns.slice(start,end).map(([query,ref],offset)=>({
      column:start+offset+1,
      query:query===null?null:{position:query,letter:detail.seq[query-1]},
      reference:ref===null?null:{position:ref,letter:currentReference.seq[ref-1]}
    }));
    windowLabel="Alignment columns "+(start+1)+"–"+end+" of "+currentAlignment.columns.length;
  }else{
    const {start,end,width}=sequenceWindow();
    if(width>96)throw new Error("Zoom to 96 residues or less to save a letter-level sequence image.");
    columns=Array.from({length:end-start},(_,offset)=>{
      const position=start+offset;
      return {column:position+1,
        query:{position:position+1,letter:detail.seq[position]},
        reference:currentReference&&position<currentReference.seq.length
          ?{position:position+1,letter:currentReference.seq[position]}:null};
    });
    windowLabel="Record positions "+(start+1)+"–"+end+" of "+detail.seq.length+
      (detail.kind==="DNA"?" nt":" aa");
  }
  const escape=value=>String(value??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"")
    .replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&apos;"}[char]));
  const queryName=owner(detail.candidate)+" / "+detail.label;
  const referenceName=currentReference
    ?(currentReference.candidate?owner(currentReference.candidate)+" / ":
      currentReference.dataset==="Library"?"Library / ":currentReference.dataset==="Design base"?"Design base / ":"")+
      currentReference.label
    :"None";
  const recordLine=(label,record)=>label+" source · "+(record.filename||record.dataset||"source unavailable")+
    (record.hash?" · SHA-256 "+record.hash:"");
  const metadata=[
    "Query · "+queryName+" · "+detail.kind+" · "+detail.seq.length+(detail.kind==="DNA"?" nt":" aa")+" · component key "+detail.id,
    recordLine("Query",detail),
    "Reference · "+referenceName+(currentReference?" · "+currentReference.kind+" · "+currentReference.seq.length+
      (currentReference.kind==="DNA"?" nt":" aa")+" · component key "+currentReference.id:""),
    ...(currentReference?[recordLine("Reference",currentReference)]:[]),
    windowLabel,
    ...(selectedRange?["Selected query range · "+selectedRange.start+"–"+selectedRange.end+
      (detail.kind==="DNA"?" nt":" aa")]:[]),
    "Selected query position · "+view.position+" "+detail.seq[view.position-1]
  ];
  const wrapped=metadata.flatMap(line=>{
    const out=[];for(let index=0;index<line.length;index+=142)out.push(line.slice(index,index+142));return out;
  });
  const width=1080, left=248, cellWidth=32, cellsPerLine=24;
  const metaTop=68, metaLineHeight=17, gridTop=metaTop+wrapped.length*metaLineHeight+22;
  const lineCount=Math.ceil(columns.length/cellsPerLine), rowCount=currentReference?2:1;
  const lineHeight=rowCount===2?82:48, gridHeight=lineCount*lineHeight;
  const footerTop=gridTop+gridHeight+20, height=footerTop+112;
  const out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<title>${escape("Sequence view · "+queryName+(currentReference?" compared with "+referenceName:""))}</title>`,
    `<desc>${escape(metadata.join(". "))}</desc>`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="40" y="42" fill="#172a3b" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="22" font-weight="700">${escape(currentReference?"Sequence comparison":"Sequence view")}</text>`];
  wrapped.forEach((line,index)=>out.push(`<text x="40" y="${metaTop+index*metaLineHeight}" fill="#5a6e82" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="12">${escape(line)}</text>`));
  for(let line=0;line<lineCount;line++){
    const lineColumns=columns.slice(line*cellsPerLine,(line+1)*cellsPerLine);
    const top=gridTop+line*lineHeight;
    const rows=[{key:"query",label:"Query",record:detail}];
    if(currentReference)rows.push({key:"reference",label:"Reference",record:currentReference});
    rows.forEach((row,rowIndex)=>{
      const y=top+22+rowIndex*38;
      out.push(`<text x="40" y="${y+4}" fill="#172a3b" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="13" font-weight="700">${escape(row.label)}</text>`);
      lineColumns.forEach((column,index)=>{
        const cell=column[row.key],query=column.query,referenceCell=column.reference;
        const difference=Boolean(currentReference)&&(!query||!referenceCell||query.letter!==referenceCell.letter);
        const selected=row.key==="query"&&query?.position===view.position;
        const inRange=row.key==="query"&&selectedRange&&query&&query.position>=selectedRange.start&&query.position<=selectedRange.end;
        const fill=selected?"#076b62":difference?"#ffdfb5":inRange?"#d5eee5":"#eaf3f0";
        const ink=selected?"#ffffff":"#15383b";
        const x=left+index*cellWidth;
        out.push(`<rect x="${x}" y="${y-17}" width="28" height="29" rx="2" fill="${fill}"/>`);
        out.push(`<text x="${x+14}" y="${y+2}" fill="${ink}" font-family="JetBrains Mono,Consolas,monospace" font-size="15" font-weight="700" text-anchor="middle">${escape(cell?.letter||"–")}</text>`);
        const position=cell?.position;
        if(index===0||index%5===0||index===lineColumns.length-1){
          out.push(`<text x="${x+14}" y="${y+20}" fill="#5a6e82" font-family="JetBrains Mono,Consolas,monospace" font-size="9" text-anchor="middle">${escape(position??"–")}</text>`);
        }
      });
    });
    if(lineCount>1)out.push(`<text x="${width-40}" y="${top+14}" fill="#5a6e82" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="10" text-anchor="end">Block ${line+1}/${lineCount}</text>`);
  }
  const notes=[];
  if(isAligned){
    const identity=currentAlignment.paired?(100*currentAlignment.matches/currentAlignment.paired).toFixed(1)+"%":"Unavailable";
    notes.push("Alignment · "+currentAlignment.method,
      identity+" letter identity · "+currentAlignment.matches+" matches / "+currentAlignment.paired+
        " paired columns · "+(currentAlignment.columns.length-currentAlignment.paired)+" gap columns");
    if(!currentAlignment.unique)notes.push("Multiple optimal alignments · one displayed alignment is shown; residue transfer is unavailable.");
  }else if(currentReference){
    notes.push("Unaligned record-position comparison · differences compare equal record positions without alignment.");
  }
  if(currentReference){
    if(selectedRange)notes.push("Selected query residue · dark teal · selected range · pale green · difference/gap · amber");
    else notes.push("Selected query residue · dark teal · difference/gap · amber");
  }else if(selectedRange)notes.push("Selected query residue · dark teal · selected range · pale green");
  else notes.push("Selected query residue · dark teal");
  notes.forEach((line,index)=>out.push(`<text x="40" y="${footerTop+index*18+12}" fill="#5a6e82" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="12">${escape(line)}</text>`));
  out.push("</svg>");
  const snapshot=out.join("");
  return api().export_sequence_svg(project.session,snapshot).then(saved=>{if(saved)msg("Sequence SVG saved.");});
}
function drawCoding(body, features) {
  const strip=node("div"), label=node("label","CDS "), choose=node("select");
  strip.className="strip coding-controls";choose.id="cdsFeature";
  choose.append(opt("Select an annotation",""),...features.map(({f,index})=>{
    const spans=featureSpans(f);
    return opt(f.label+" · "+(spans.join(", ")||"coordinates unavailable"),index);
  }));
  const current=features.find(({index})=>index===view.cdsFeature) || (features.length===1?features[0]:null);
  choose.value=current ? String(current.index) : "";
  choose.onchange=()=>{view.cdsFeature=choose.value===""?null:Number(choose.value);drawSequence();save().catch(report);};
  label.append(choose);strip.append(label);body.append(strip);
  if(!current)return;
  if(!current.f.coding){body.append(node("small",current.f.translation_issue||"Codon correspondence unavailable for this CDS."));return;}
  const pane=node("div");pane.className="coding-track";body.append(pane);
  const jump=node("input"), jumpLabel=node("label","Translation position ");
  jump.type="number";jump.min=1;jump.max=current.f.translation.length+(current.f.coding.terminal_stop===false?0:1);jump.id="translationPosition";
  jumpLabel.append(jump);strip.append(jumpLabel);
  const request = async (residue=null) => {
    const session=project.session, dnaId=detail.id;
    const selectedRange=residue===null&&detail.kind==="DNA"?activeSequenceRange():null;
    const context=await api().codons(session,dnaId,current.index,view.position,residue);
    if(!pane.isConnected)return;
    if(residue!==null) {
      const row=context.rows.find(r=>r.index===residue);
      if(row)at(row.bases[0]);
      return;
    }
    const rangeContext=selectedRange
      ?await api().codon_range(session,dnaId,current.index,selectedRange.start,selectedRange.end,view.position)
      :null;
    if(!pane.isConnected)return;
    jump.value=context.selected??"";
    const active=context.rows.find(r=>r.index===context.selected);
    const summary=node("p",active?
      (active.aa==="*"?"Stop codon":"Translation "+active.index+" · "+active.aa)+" · "+active.codon+" · DNA ":
      "Selected base is outside the translated codons.");
    if(active) active.bases.forEach((base,index)=>{
      if(index)summary.append(", ");
      const jumpBase=node("button",base);jumpBase.className="base-link";
      jumpBase.title="Go to DNA base "+base;jumpBase.onclick=()=>at(base);summary.append(jumpBase);
    });
    summary.id="codonIdentity";pane.append(summary);
    if(active)for(const n of active.bases)body.querySelector('[data-base="'+n+'"]')?.classList.add("in-codon");
    if(rangeContext){
      const residues=rangeContext.residues, note=node("small");note.id="translationRange";
      note.dataset.residues=residues.join(",");
      note.dataset.outsideBases=String(rangeContext.outside_translated_codon_bases);
      const mapped=residues.length?"translated residues "+residues[0]+"–"+residues[residues.length-1]:"no translated residues";
      note.textContent="DNA "+rangeContext.start+"–"+rangeContext.end+" · "+mapped+
        (rangeContext.outside_translated_codon_bases?" · "+rangeContext.outside_translated_codon_bases+
          " bases outside translated codons":"");
      pane.append(note);
    }
    const track=node("div");track.className="codons";
    for(const row of context.rows) {
      const btn=node("button");btn.type="button";btn.dataset.codon=row.index;
      const selectedCodon=rangeContext?.rows.find(item=>item.index===row.index);
      const selectedBases=selectedCodon?.selected_bases||[];
      btn.dataset.rangeSelected=String(selectedBases.length>0);
      btn.dataset.rangeComplete=String(selectedBases.length===3);
      btn.setAttribute("aria-pressed",String(row.index===context.selected));
      btn.setAttribute("aria-label",(row.aa==="*"?"Stop":"Residue "+row.index+" "+row.aa)+" · "+row.codon+" · DNA "+row.bases.join(", "));
      btn.append(node("small",row.index),node("strong",row.aa),node("code",row.codon));
      btn.onclick=()=>at(row.bases[0]);track.append(btn);
    }
    const codingNotes=["Coding strand "+(current.f.parts[0][2]===1?"+":"−"),
      "codon_start "+(current.f.coding.frame_offset+1),"translation table "+current.f.coding.table];
    if(current.f.coding.partial_start) codingNotes.push("partial 5′ boundary · "+current.f.coding.protein_id);
    if(current.f.coding.terminal_stop===false) codingNotes.push("no terminal stop"+
      (current.f.coding.partial_start?"":" · deposited segment "+current.f.coding.protein_id));
    pane.append(track,node("small",codingNotes.join(" · ")));
    if(active && active.aa!=="*"){
      for(const region of current.f.mature_fragments||[]){
        if(active.index>=region.start && active.index<=region.end){
          const fragment=node("p","Mature peptide · position "+(active.index-region.start+1)+" · annotated end unresolved");
          fragment.className="mature-fragment";pane.append(fragment);
        }
      }
      for(const region of current.f.mature_regions||[]){
        if(active.index<region.start || active.index>region.end)continue;
        const f=detail.features[region.feature_index], info=node("div");info.className="strip mature-region";
        info.append(node("span","Annotated mature peptide · "+f.label+" · position "+(active.index-region.start+1)));
        const button=node("button","Export mature FASTA…");
        button.onclick=async()=>{
          try{if(await api().export_peptide(session,dnaId,current.index,region.feature_index))msg("Annotated mature peptide exported.");}
          catch(error){report(error);}
        };
        info.append(button);pane.append(info);
      }
    }
    if(!rangeContext && (!active || active.aa==="*")){revealSequenceSelection();return;}
    detail.proteinTargets ??= new Map();
    if(!detail.proteinTargets.has(current.index)){
      detail.proteinTargets.set(current.index,api().protein_targets(session,dnaId,current.index));
    }
    const targets=await detail.proteinTargets.get(current.index);
    let targetRange=null;
    if(rangeContext && rangeContext.residues.length){
      const residues=rangeContext.residues;
      if(residues[residues.length-1]-residues[0]+1===residues.length)
        targetRange={start:residues[0],end:residues[residues.length-1]};
    }
    const applicable=rangeContext
      ?targetRange?targets.filter(c=>c.start<=targetRange.start&&c.end>=targetRange.end):[]
      :targets.filter(c=>active.index>=c.start && active.index<=c.end);
    const activeResidue=rangeContext?.active_residue;
    const registrationResidue=rangeContext&&targetRange
      ?activeResidue>=targetRange.start&&activeResidue<=targetRange.end?activeResidue:targetRange.end
      :active&&active.aa!=="*"?active.index:null;
    if(!pane.isConnected)return;
    if(applicable.length){
      const links=node("div");links.className="strip";
      links.append(node("small","Matching protein in this candidate"));
      for(const c of applicable){
        const proteinStart=rangeContext?targetRange.start-c.start+1:active.index-c.start+1;
        const proteinEnd=rangeContext?targetRange.end-c.start+1:proteinStart;
        const label=rangeContext
          ?"Inspect "+c.label+(c.region===null?" · residues ":" · mature ")+proteinStart+"–"+proteinEnd
          :"Inspect "+c.label+(c.region===null?"":" · mature "+proteinStart);
        const btn=node("button",label);
        btn.onclick=async()=>{
          const sourceRange=rangeContext?{start:rangeContext.start,end:rangeContext.end}:null;
          const sourcePosition=view.position;
          const activeResidue=rangeContext?.active_residue;
          const targetPosition=rangeContext&&activeResidue>=targetRange.start&&activeResidue<=targetRange.end
            ?activeResidue-c.start+1:proteinEnd;
          view.codingLink={dna:dnaId,feature:current.index,protein:c.id,region:c.region,
            sourceRange,sourcePosition,sourceProteinPosition:targetPosition};
          try{
            await select(c.id,false,targetPosition);
            if(view.component!==c.id||detail?.id!==c.id)return;
            view.position=targetPosition;
            view.sequenceRange=proteinStart<proteinEnd
              ?{component:c.id,start:proteinStart,end:proteinEnd}:null;
            drawSequence();highlight();save().catch(report);
          }catch(error){report(error);}
        };
        links.append(btn);
      }
      pane.append(links);
    }
    if(registrationResidue&&!targets.some(target=>target.region===null)){
      const registration=node("form"),name=node("input"),label=node("label","Protein component "),add=node("button","Register translation");
      registration.className="strip";registration.id="cdsTranslationRegistration";
      name.id="cdsProteinComponentName";name.maxLength=120;name.required=true;
      name.value=(current.f.label||"CDS")+" translation";name.setAttribute("aria-label","Protein component name");
      add.id="registerCdsTranslation";add.type="submit";
      label.append(name);registration.append(label,add);
      const status=node("output");status.id="cdsTranslationStatus";status.setAttribute("role","status");
      registration.append(status);
      registration.onsubmit=async event=>{
        event.preventDefault();status.textContent="";add.disabled=true;
        const sourcePosition=view.position,sourceRange=rangeContext?{start:rangeContext.start,end:rangeContext.end}:null;
        const proteinPosition=registrationResidue;
        try{
          const created=await api().register_cds_translation(session,dnaId,current.index,name.value);
          await setProject(created.project);
          view.codingLink={dna:dnaId,feature:current.index,protein:created.component_id,region:null,
            sourceRange,sourcePosition,sourceProteinPosition:proteinPosition};
          await select(created.component_id,false,proteinPosition);
          view.position=proteinPosition;
          view.sequenceRange=targetRange
            ?{component:created.component_id,start:targetRange.start,end:targetRange.end}:null;
          drawSequence();highlight();await save();
          msg("The validated CDS translation was added to this candidate.");
        }catch(error){status.textContent=error?.message||String(error);}
        finally{add.disabled=false;}
      };
      pane.append(registration);
    }
    revealSequenceSelection();
  };
  jump.onchange=()=>{if(jump.checkValidity() && jump.value)request(Number(jump.value)).catch(report);};
  request().catch(error=>{if(pane.isConnected)report(error);});
}
function clearModel() {
  ++modelTicket; coordinates=null;activeInterfaceContacts=null;activeStructureSAP=null;
  clearStructureSurfaces();
  syncStructureColor();
  updateStructureContext(null);
  ++overlayTicket;overlayFit=movingModel=fixedModel=null;
  resetParallel();
  by("overlayControls").hidden=true;by("focusResidue").disabled=true;
  by("structureMetrics").disabled=by("calculateSAP").disabled=by("findInterfaceResidues").disabled=true;
  by("exportStructure").disabled=true;
  const query=project?.components.find(c=>c.id===view.referenceSource?.query);
  const showingReference=query && view.component===view.referenceSource.reference;
  by("referenceScope").hidden=!showingReference;
  by("referenceScope").textContent=showingReference?"Reference coordinates for "+owner(query.candidate)+" / "+query.label:"";
  if(viewer){viewer.setViewChangeCallback(null);viewer.clear();viewer.render();}
  by("coordinate").textContent="";by("sapStatus").textContent=by("interfaceStatus").textContent="";
  by("model").replaceChildren();by("fit").disabled=by("style").disabled=true;
}
function library() {
  if(!structureScript) structureScript=new Promise((resolve,reject)=>{
    const script=node("script");script.src="vendor/3dmol/3Dmol-min.js";
    script.onload=resolve;script.onerror=()=>reject(new Error("The local structure viewer could not load."));document.head.append(script);
  });
  return structureScript;
}
function coordinateProteinChains(pdbText){
  const standardResidues=new Set(["ALA","ARG","ASN","ASP","CYS","GLN","GLU","GLY","HIS","ILE","LEU","LYS","MET","PHE","PRO","SER","THR","TRP","TYR","VAL"]);
  const chains=new Set();
  for(const line of String(pdbText||"").split(/\r?\n/)){
    if(!line.startsWith("ATOM  "))continue;
    const chain=line.slice(21,22);
    const residue=line.slice(17,20).trim().toUpperCase();
    if(chain.trim()&&standardResidues.has(residue))chains.add(chain);
  }
  return [...chains].sort();
}
function installSAPContextOptions(data){
  const select=by("sapContext"),key=view?.model;
  select.replaceChildren(new Option("Analysis · isolated chain",""));
  const available=coordinateProteinChains(data.display_pdb).filter(chain=>chain!==data.chain);
  for(const chain of available)select.add(new Option("Analysis · with chain "+chain,chain));
  if(!view.sapContexts||typeof view.sapContexts!=="object")view.sapContexts={};
  if(!view.interfaceContexts||typeof view.interfaceContexts!=="object")view.interfaceContexts={};
  let selected=view.sapContexts[key]||view.interfaceContexts[key]||"";
  if(selected&&!available.includes(selected)){
    delete view.sapContexts[key];delete view.interfaceContexts[key];selected="";
    save().catch(report);
  }
  select.value=selected;
  select.disabled=detail?.kind!=="AA"||available.length===0;
  select.hidden=available.length===0;
  return selected||null;
}
function sapStatusText(action,result){
  const context=result.context_chain?" · context "+result.context_chain:" · isolated chain";
  const incomplete=Number(result.context_incomplete_sidechains)||0;
  const contextGaps=incomplete?" · "+incomplete+" incomplete context sidechain"+(incomplete===1?"":"s")+" ignored":"";
  return action+" static SAP"+context+" · positions "+result.first_position+"–"+result.last_position+
    " · "+result.scored_positions+"/"+result.mapped_positions+" scored"+contextGaps;
}
function interfaceStatusText(result){
  const positions=new Set((result.pairs||[]).map(pair=>pair.target?.sequence_position).filter(Number.isInteger));
  return "Interface proximity · "+result.target_chain+" / "+result.partner_chain+
    " · ≤"+Number(result.cutoff_angstrom).toFixed(1)+" Å · "+positions.size+" residues / "+
    (result.pairs||[]).length+" pairs · observed geometry only, not binding evidence";
}
async function readModel(){
  const key=view.model, token=++modelTicket;coordinates=null;activeStructureSAP=null;activeInterfaceContacts=null;
  drawSequence();
  clearStructureSurfaces();
  syncStructureColor();
  updateStructureContext(null);
  ++overlayTicket;overlayFit=movingModel=fixedModel=null;
  resetParallel();
  by("overlayControls").hidden=true;by("focusResidue").disabled=true;by("calculateSAP").disabled=true;
  by("findInterfaceResidues").disabled=true;
  by("sapContext").disabled=true;by("sapContext").hidden=true;
  by("sapStatus").textContent="";
  by("interfaceStatus").textContent="";
  by("structureMetrics").disabled=true;
  by("exportStructure").disabled=true;
  if(viewer){viewer.setViewChangeCallback(null);viewer.clear();viewer.render();}
  by("fit").disabled=by("style").disabled=true;
  if(detachedPaneId && detachedPaneId!=="structures"){
    by("coordinate").textContent=view.model?"Open Structures for coordinates.":"No structure selected";
    return;
  }
  if(!key){by("coordinate").textContent="No coordinates registered";return;}
  by("coordinate").textContent="Loading coordinates…";
  const [data,,catalog]=await Promise.all([
    api().coordinates(project.session,view.component,key),library(),api().model_catalog(project.session)]);
  if(token!==modelTicket)return;
  const contextChain=installSAPContextOptions(data);
  let cachedSAP=null;
  if(detail?.kind==="AA"&&data.mapping.some(Boolean))
    cachedSAP=await api().sap_values(project.session,view.component,key,contextChain);
  if(token!==modelTicket)return;
  let savedInterfaces=null,interfaceError="";
  const interfaceContext=view.interfaceContexts?.[key];
  if(interfaceContext&&interfaceContext===contextChain&&detail?.kind==="AA"&&data.mapping.some(Boolean)){
    try{savedInterfaces=await api().interface_contacts(project.session,view.component,key,interfaceContext);}
    catch(error){interfaceError=error?.message||String(error);}
  }
  if(token!==modelTicket)return;
  activeStructureSAP=cachedSAP?{...cachedSAP,component:view.component,structureId:key,structureHash:data.hash}:null;
  if(view.structureColor==="sap"&&!activeStructureSAP){view.structureColor="default";await save();}
  by("sapStatus").textContent=activeStructureSAP?sapStatusText("Saved",activeStructureSAP):"";
  const holder=by("molecule");
  if(!viewer){holder.replaceChildren();viewer=$3Dmol.createViewer(holder,{backgroundColor:themeColor("--molecule-bg")});}
  const model=viewer.addModel(data.display_pdb,"pdb");coordinates=data;fixedModel=model;
  activeInterfaceContacts=savedInterfaces;
  if(savedInterfaces)by("interfaceStatus").textContent=interfaceStatusText(savedInterfaces);
  else if(interfaceError)by("interfaceStatus").textContent=interfaceError;
  drawSequence();
  if(data.mapping.length){
    model.setClickable({chain:data.chain,hetflag:false},true,atom=>{
      if(atom.hetflag)return;
      const index=data.mapping.findIndex(r=>r && r[0]===atom.resi && r[1]===(atom.icode||"").trim());
      if(index>=0) at(index+1);
    });
  }
  by("fit").disabled=by("style").disabled=by("structureMetrics").disabled=false;
  by("calculateSAP").disabled=detail?.kind!=="AA"||!data.mapping.some(Boolean);
  by("findInterfaceResidues").disabled=detail?.kind!=="AA"||!data.mapping.some(Boolean)||!contextChain;
  if(view.cameras[key])viewer.setView(view.cameras[key]);
  else{
    viewer.setView([0,0,0,0,0,0,0,1]);
    viewer.zoomTo();
  }
  highlight();
  by("exportStructure").disabled=false;
  let observedCamera=viewer.getView();
  viewer.setViewChangeCallback(camera=>{
    if(token!==modelTicket || !camera.every(Number.isFinite))return;
    if(camera.every((value,i)=>value===observedCamera[i]))return;
    observedCamera=camera.slice();
    view.cameras[key]=camera.slice();
    syncStructureCamera(viewer,parallelViewer,camera);
    save().catch(report);
  });
  const choices=catalog.filter(row=>row.id!==key);
  if(data.mapping.length && choices.length){
    by("movingModel").replaceChildren(opt("Overlay structure…",""),...choices.map(row=>{
      const part=project.components.find(c=>c.id===row.component);
      return opt(owner(part.candidate)+" / "+part.label+" · "+row.filename+" · "+row.origin+" · "+(row.chain.trim()||"Blank chain"),
                 JSON.stringify([row.component,row.id]));
    }));
    by("overlayControls").hidden=false;
    const saved=view.overlays?.[key];
    by("movingModel").value=choices.some(row=>JSON.stringify([row.component,row.id])===saved?.target)?saved.target:"";
    by("fitFirst").value=saved?.bounds?.[0]??"";
    by("fitLast").value=saved?.bounds?.[1]??"";
    by("fitSummary").textContent="";
    by("toggleOverlay").hidden=!by("movingModel").value;
    await readOverlay();
  }
}
async function readOverlay(){
  const version=++overlayTicket, key=view.model, target=by("movingModel").value;
  if(movingModel)movingViewer.removeModel(movingModel);
  movingModel=overlayFit=null;
  resetParallel();
  by("toggleOverlay").hidden=true;
  by("structureLayout").hidden=true;
  by("overlayRange").hidden=!target;
  by("fitSummary").textContent=target?"Fitting matched Cα atoms…":"";
  highlight();
  if(!target || !fixedModel)return;
  let fit;
  try{
    const [component,id]=JSON.parse(target);
    fit=await api().overlay(project.session,view.component,key,component,id,view.overlays?.[key]?.bounds??null);
  }catch(error){
    if(version===overlayTicket)by("fitSummary").textContent=error.message||String(error);
    return;
  }
  if(version!==overlayTicket)return;
  overlayFit=fit;
  by("toggleOverlay").hidden=false;
  by("structureLayout").hidden=false;
  by("structureLayout").value=view.overlays[key].layout||"overlay";
  mountOverlay();
}
function resetParallel(){
  by("overlayMolecule").hidden=true;
  if(parallelViewer){
    parallelViewer.setViewChangeCallback(null);
    parallelViewer.clear();
    parallelViewer.render();
  }
}
function syncStructureCamera(source,target,camera){
  if(!target || syncingCamera || by("overlayMolecule").hidden)return;
  const current=target.getView();
  if(camera.every((v,i)=>current[i]===v))return;
  syncingCamera=true;
  try{
    target.setView(camera);
    target.render();
    if(source===parallelViewer){
      view.cameras[view.model]=camera.slice();
      save().catch(report);
    }
  }finally{syncingCamera=false;}
}
function mountOverlay(){
  if(!overlayFit)return;
  if(movingModel)movingViewer.removeModel(movingModel);
  const state=view.overlays[view.model],fit=overlayFit;
  resetParallel();
  movingViewer=viewer;
  if(state.layout==="parallel" && state.shown!==false){
    by("overlayMolecule").hidden=false;
    parallelViewer??=$3Dmol.createViewer(by("overlayMolecule"),{backgroundColor:themeColor("--molecule-bg")});
    parallelViewer.resize();
    parallelViewer.setView(viewer.getView());
    parallelViewer.setViewChangeCallback(camera=>syncStructureCamera(parallelViewer,viewer,camera));
    movingViewer=parallelViewer;
  }
  movingModel=movingViewer.addModel(fit.moving.display_pdb,"pdb");
  const matrix=fit.rotation, offset=fit.translation;
  for(const atom of movingModel.selectedAtoms({})){
    const point=[atom.x,atom.y,atom.z];
    [atom.x,atom.y,atom.z]=offset.map((value,j)=>value+point.reduce((sum,v,i)=>sum+v*matrix[i][j],0));
  }
  movingModel.setClickable({chain:fit.moving.chain,hetflag:false},true,atom=>{
    if(atom.hetflag)return;
    const moving=fit.moving.mapping.findIndex(r=>r && r[0]===atom.resi && r[1]===(atom.icode||"").trim())+1;
    const pair=fit.correspondence.find(([,b])=>b===moving);
    if(pair)at(pair[0]);
  });
  highlight();
}
function atomSelection(data,position){
  const key=data.mapping[position-1];
  return key && {chain:data.chain,resi:key[0],icode:key[1]||" ",hetflag:false};
}
function setStructurePositionMetric(component,packet,range){
  const complete=range?.first===1&&range.last===range.length;
  activeStructurePositionMetric=packet?.selected&&complete?{
    component,key:packet.selected.key,selected:packet.selected,values:packet.values||[],
    structureId:packet.selected.structure_id||null,complete
  }:null;
  if(coordinates&&detail?.id===component)highlight();
}
window.setStructurePositionMetric=setStructurePositionMetric;
function loadStructurePositionMetric(){
  const component=detail?.id,key=view?.positionMetric,structureId=view?.model||"";
  if(!project||!component||detail.kind!=="AA"||!key||detail.seq.length>10001)return Promise.resolve(null);
  if(activeStructurePositionMetric?.component===component&&activeStructurePositionMetric.key===key&&
     (!activeStructurePositionMetric.structureId||activeStructurePositionMetric.structureId===structureId)&&activeStructurePositionMetric.complete)
    return Promise.resolve(activeStructurePositionMetric);
  const requestKey=component+"|"+structureId+"|"+key;
  if(structurePositionMetricRequest?.key===requestKey)return structurePositionMetricRequest.promise;
  const request={key:requestKey};
  request.promise=api().position_metrics(project.session,component,1,detail.seq.length,key,structureId).then(packet=>{
    if(view?.component!==component||view?.model!==structureId||view.positionMetric!==key)return null;
    setStructurePositionMetric(component,packet,{first:1,last:detail.seq.length,length:detail.seq.length});
    if(!activeStructurePositionMetric){
      view.structureColor="default";
      return save();
    }
    return activeStructurePositionMetric;
  }).catch(error=>{
    if(view?.component===component&&view.positionMetric===key){
      view.structureColor="default";
      report(error);save().catch(report);
    }
    return null;
  }).finally(()=>{
    if(structurePositionMetricRequest===request)structurePositionMetricRequest=null;
  });
  structurePositionMetricRequest=request;
  return request.promise;
}
function structurePositionMetricColor(data,track){
  const byCoordinate=new Map();
  data.mapping.forEach((key,index)=>{
    if(key)byCoordinate.set(key[0]+"|"+(key[1]||""),index+1);
  });
  const byPosition=new Map(track.values.map(row=>[row.position,row.value]));
  return atom=>{
    if(atom.chain!==data.chain||atom.hetflag)return "#aebbbb";
    const position=byCoordinate.get(atom.resi+"|"+(atom.icode||"").trim());
    return positionMetricColor(byPosition.get(position),track.selected.minimum,track.selected.maximum);
  };
}
function structureSAPColor(data,track){
  const byCoordinate=new Map();
  data.mapping.forEach((key,index)=>{
    if(key)byCoordinate.set(key[0]+"|"+(key[1]||""),index+1);
  });
  const byPosition=new Map(track.residues.map(row=>[row.position,row.value]));
  const values=track.residues.map(row=>row.value).filter(Number.isFinite);
  const minimum=values.length?Math.min(...values):null,maximum=values.length?Math.max(...values):null;
  return atom=>{
    if(atom.chain!==data.chain||atom.hetflag)return "#aebbbb";
    const position=byCoordinate.get(atom.resi+"|"+(atom.icode||"").trim());
    return positionMetricColor(byPosition.get(position),minimum,maximum);
  };
}
// Author labels need not be consecutive. A jump does not establish missing residues.
function authorNumberJump(mapping,index){
  const pairs=[];
  for(const i of [index-1,index]){
    const a=mapping[i],b=mapping[i+1];
    if(a&&b&&b[0]-a[0]>1)pairs.push(String(a[0])+(a[1]||"")+"→"+b[0]+(b[1]||""));
  }
  return pairs.length?" · PDB numbering "+pairs.join(", "):"";
}

function highlight(){
  if(!viewer || !fixedModel || !coordinates)return;
  const data=coordinates, mode=by("style").value.toLowerCase();
  const selectedRange=detail.kind==="AA"?activeSequenceRange():null;
  const overlayShown=Boolean(movingModel && view.overlays?.[view.model]?.shown!==false);
  updateStructureContext(data);
  const colorMode=syncStructureColor(), hydropathy=colorMode==="hydropathy",sapMode=colorMode==="sap";
  const positionMetric=colorMode==="positionMetric";
  const fixedColor=hydropathy?{colorfunc:structureHydropathy(data)}:
    sapMode?{colorfunc:structureSAPColor(data,activeStructureSAP)}:
    positionMetric?{colorfunc:structurePositionMetricColor(data,activeStructurePositionMetric)}:
    overlayShown?{color:candidateColor(selectedComponent().candidate)}:{colorscheme:"Jmol"};
  const surface=mode==="surface";
  const surfaceSpecs=[{holder:viewer,model:fixedModel,data,style:fixedColor}];
  fixedModel.setStyle({},overlayShown||surface?{}:{[mode]:fixedColor});
  if(overlayShown && !surface)fixedModel.setStyle({chain:data.chain,hetflag:false},{[mode]:fixedColor});
  if(selectedRange){
    const selection=atomRangeSelection(data,selectedRange);
    if(selection)fixedModel.setStyle(selection,{stick:{color:"#40a89c"},sphere:{scale:.2,color:"#40a89c"}});
  }
  const r=data.mapping[view.position-1];
  const outsideDeposited=data.coverage && (view.position<data.coverage[0] || view.position>data.coverage[1]);
  if(r) fixedModel.setStyle(atomSelection(data,view.position),{stick:{color:"#d77217"},sphere:{scale:.3,color:"#d77217"}});
  if(r){
    const contacts=currentInterfaceContacts();
    const partnerResidues=new Map((contacts?.pairs||[]).filter(pair=>pair.target?.sequence_position===view.position)
      .map(pair=>[pair.partner?.chain+"|"+pair.partner?.author_residue?.join("|"),pair.partner]));
    for(const partner of partnerResidues.values()){
      const author=partner?.author_residue||[];
      if(partner?.chain&&Number.isInteger(author[0]))
        fixedModel.setStyle({chain:partner.chain,resi:author[0],icode:author[1]||" ",hetflag:false},
          {stick:{color:"#178ca2"},sphere:{scale:.27,color:"#178ca2"}});
    }
  }
  by("focusResidue").disabled=!r;
  const mappedRange=selectedRange?Array.from({length:selectedRange.end-selectedRange.start+1},(_,i)=>data.mapping[selectedRange.start+i-1]).filter(Boolean).length:null;
  const rangeLabel=selectedRange?" · Range "+selectedRange.start+"–"+selectedRange.end+" · "+mappedRange+"/"+
    (selectedRange.end-selectedRange.start+1)+" positions with coordinates":"";
  by("coordinate").textContent=(r ? "Chain "+data.chain+" · "+r[0]+r[1]+" · sequence "+view.position :
    data.mapping.length ? "Chain "+data.chain+" · sequence "+view.position+" · "+
      (outsideDeposited?"not in deposited construct":"no observed coordinates") : "Sequence correspondence unavailable");
  if(detail.observed_ca_only && r)by("coordinate").textContent+=authorNumberJump(data.mapping,view.position-1);
  by("coordinate").textContent+=rangeLabel;
  if(movingModel){
    const moving=overlayFit.moving, shown=view.overlays?.[view.model]?.shown!==false;
    const position=overlayFit.correspondence.find(([a])=>a===view.position)?.[1];
    const match=moving.mapping[position-1];
    const [targetComponent]=JSON.parse(view.overlays[view.model].target);
    const targetCandidate=project.components.find(p=>p.id===targetComponent)?.candidate;
    const movingColor=hydropathy?{colorfunc:structureHydropathy(moving)}:
      {color:targetCandidate&&targetCandidate!==selectedComponent().candidate?candidateColor(targetCandidate):"#4772b3"};
    if(shown)surfaceSpecs.push({holder:movingViewer,model:movingModel,data:moving,style:movingColor});
    movingModel.setStyle({},{});
    if(!surface)movingModel.setStyle({chain:moving.chain,hetflag:false},{[mode]:{...movingColor,opacity:movingViewer===viewer ? .55 : 1}});
    if(selectedRange){
      const movingPositions=overlayFit.correspondence.filter(([position])=>position>=selectedRange.start&&position<=selectedRange.end)
        .map(([,position])=>position);
      const rangeSelection=atomPositionsSelection(moving,movingPositions);
      if(rangeSelection)movingModel.setStyle(rangeSelection,{stick:{color:"#40a89c"},sphere:{scale:.2,color:"#40a89c"}});
    }
    if(match)movingModel.setStyle(atomSelection(moving,position),{stick:{color:"#235ac5"},sphere:{scale:.33,color:"#235ac5"}});
    if(shown)movingModel.show();else movingModel.hide();
    by("toggleOverlay").setAttribute("aria-pressed",String(shown));
    by("toggleOverlay").textContent=shown?"Hide overlay":"Show overlay";
    by("fitSummary").title="Sequence positions on the active chain. Disordered Cα atoms are excluded.";
    by("fitSummary").textContent=overlayFit.pairs.length+"/"+overlayFit.fit_positions+" paired positions with Cα · RMSD "+overlayFit.rmsd.toFixed(3)+" Å · "+
      (match?"Overlay "+moving.chain+" "+match[0]+match[1]+" · sequence "+position:
        position?"Overlay sequence "+position+" · no mapped coordinates":"No aligned overlay position");
  }
  updateStructureSurfaces(surface,surfaceSpecs,colorMode);
  viewer.render();
  if(!by("overlayMolecule").hidden && parallelViewer)parallelViewer.render();
}
async function saveStructureImage(){
  if(!coordinates)return;
  if([...surfaceJobs.values()].some(job=>!job.ready))throw new Error("Wait for the surface to finish, or change representation.");
  const session=project.session,version=modelTicket;
  const caption=[owner(detail.candidate)+" / "+detail.label,coordinates.filename+" · "+coordinates.origin,
    by("coordinate").textContent,by("referenceScope").textContent].filter(Boolean);
  if(!by("surfaceScope").hidden)caption.push(by("surfaceScope").textContent);
  if(!by("structurePalette").hidden)caption.push(by("structurePalette").textContent);
  if(overlayFit && by("toggleOverlay").getAttribute("aria-pressed")==="true"){
    const bounds=overlayFit.bounds?overlayFit.bounds.join("–"):"all paired positions";
    caption.push("Overlay "+overlayFit.moving.filename+" · fit range "+bounds,by("fitSummary").textContent);
  }
  const images=await Promise.all((by("overlayMolecule").hidden?[viewer]:[viewer,parallelViewer]).map(async option=>{
    const image=new Image();
    image.src=option.pngURI();
    await image.decode();
    return image;
  }));
  if(version!==modelTicket)throw new Error("The displayed structure changed.");
  const canvas=node("canvas"),context=canvas.getContext("2d");
  context.font='16px "IBM Plex Sans",system-ui,sans-serif';
  const width=images.reduce((sum,image)=>sum+image.width,0);
  const height=Math.max(...images.map(image=>image.height));
  canvas.width=Math.ceil(Math.max(width,...caption.map(s=>context.measureText(s).width+36)));
  canvas.height=height+26*caption.length+24;
  context.fillStyle="#eef2f6";context.fillRect(0,0,canvas.width,canvas.height);
  let x=(canvas.width-width)/2;
  for(const image of images){
    context.drawImage(image,x,canvas.height-height);
    x+=image.width;
  }
  context.font='16px "IBM Plex Sans",system-ui,sans-serif';context.fillStyle="#172a3b";
  caption.forEach((line,i)=>context.fillText(line,18,26+i*26));
  if(await api().export_structure_image(session,canvas.toDataURL()))msg("Structure image saved.");
}
function bookmarkList(names){
  by("bookmarkList").replaceChildren(...names.map(n=>opt(n,n)));
  by("openBookmark").disabled=!names.length;
}
function prepareMetric(){
  const groups=new Map();
  for(const r of project?.observations||[]){
    const key=seriesKey(r);
    if(!groups.has(key))groups.set(key,[]); groups.get(key).push(r);
  }
  metricGroups=[...groups];const select=by("metric");
  const counts=new Map();
  for(const [,[row]] of metricGroups)counts.set(metricLabel(row),(counts.get(metricLabel(row))||0)+1);
  select.replaceChildren(...metricGroups.map(([key,[r]])=>{
    const short=metricLabel(r),full=fullMetricLabel(r);
    const option=opt(counts.get(short)>1?full:short,key);option.title=full;return option;
  }));
  select.append(opt("Component length · amino acids","AA"),opt("Component length · nucleotides","DNA"));
  if(![...select.options].some(o=>o.value===view.metric))view.metric=select.options[0].value;
  select.value=view.metric;
  return prepareAxes().catch(report);
}
function prepareAxes(){
  const x=by("xMetric"), y=by("metric");
  const options=[...y.options].filter(o=>metricGroups.some(([key])=>key===o.value)&&o.value!==view.metric);
  x.replaceChildren(opt("X · Candidate",""),...options.map(o=>{
    const option=opt("X · "+o.text,o.value);option.title=o.title;return option;
  }));
  if(!metricGroups.some(([key])=>key===view.metric)||!options.some(o=>o.value===view.xMetric))view.xMetric="";
  x.value=view.xMetric;by("xlabel").hidden=!options.length||!metricGroups.some(([key])=>key===view.metric);
  prepareReferenceOptions();
  return Promise.all([refreshComparison(),refreshReference()]);
}
function referenceFitsAxis(reference,metric){
  // Method conditions are handled separately by the explicit values-only override.
  return metric&&reference.metric===metric.metric&&reference.unit===metric.unit&&
    reference.kind===metric.kind&&reference.region===(metric.region||"");
}
function prepareReferenceOptions(){
  if (view?.plotStyle==="profile") return null;
  const select=by("referenceDistribution"), metric=metricGroups.find(([key])=>key===view.metric)?.[1]?.[0];
  const references=project?.reference_distributions||[];
  const issues=project?.reference_issues||[];
  const known=references.find(r=>r.key===view.referenceDistribution);
  const missing=Boolean(view.referenceDistribution&&!known);
  const messages=missing?["Import the original reference file to restore this comparison."]:[];
  if(issues.length)messages.push("Some local reference files are unavailable · "+issues.join(" · "));
  by("referenceStatus").textContent=messages.join(" · ");
  by("referenceStatus").hidden=!messages.length;
  const compatible=references.filter(r=>referenceFitsAxis(r,metric));
  const options=[opt("None", ""),...compatible.map(r=>{
    const duplicate=compatible.some(other=>other!==r&&other.label===r.label&&other.dataset.version===r.dataset.version);
    const version=r.dataset.version+(duplicate?" · "+r.hash.slice(0,12):"");
    return opt(r.label+" · n="+r.n+"/"+r.members_total+" · "+version+
      (r.conditions===metric.conditions?"":" · conditions differ"),r.key);
  })];
  if(view.referenceDistribution&&!compatible.some(r=>r.key===view.referenceDistribution)){
    options.push(opt(known?"Paused for this metric · "+known.label:"Unavailable reference version · "+view.referenceDistribution.slice(0,12),view.referenceDistribution));
  }
  select.replaceChildren(...options);select.value=view.referenceDistribution||"";
  const selected=compatible.find(r=>r.key===view.referenceDistribution);
  const mismatch=Boolean(selected&&metric&&selected.conditions!==metric.conditions);
  by("referenceMismatchWrap").hidden=!mismatch;
  by("includeConditionMismatch").checked=Boolean(mismatch&&view.includeConditionMismatch);
  if(!mismatch&&!missing)view.includeConditionMismatch=false;
  by("referenceDetails").disabled=!selected||!referenceComparison||referenceComparison.reference.key!==selected.key;
  by("exportReference").disabled=!selected||!referenceComparison||referenceComparison.reference.key!==selected.key;
  return selected;
}
async function refreshComparison(){
  const version=++comparisonTicket;
  comparison=null;
  if(!view.xMetric)return;
  const candidateIds=Array.isArray(view.plotSelection?.candidateIds)?view.plotSelection.candidateIds:null;
  const result=await api().compare_metrics(project.session,JSON.parse(view.xMetric),JSON.parse(view.metric),candidateIds);
  if(version!==comparisonTicket)return;
  comparison=result;drawPlot();
}
async function refreshReference(){
  const version=++referenceTicket, key=view?.referenceDistribution, session=project?.session;
  referenceComparison=null;
  const active=prepareReferenceOptions();
  if(!active){drawPlot();return;}
  const result=await api().compare_reference(session,key,JSON.parse(view.metric),Boolean(view.includeConditionMismatch));
  if(version!==referenceTicket||project?.session!==session||view.referenceDistribution!==key)return;
  referenceComparison=result;prepareReferenceOptions();drawPlot();
}
function selectedSummaries(){
  const rows=metricGroups.find(([key])=>key===view.metric)?.[1];
  if(!rows?.length)return [];
  return [...project.summaries.filter(s=>seriesKey(s)===view.metric),
    ...rows.filter(r=>r.kind==="Structure computed")];
}
async function showStructureValues(){
  const token=modelTicket, model=view.model, component=view.component;
  const records=await api().structure_values(project.session,component,model);
  if(token!==modelTicket)return;
  const target=coordinates;
  by("structureTarget").textContent=target.filename+" · "+target.origin+" · "+(target.chain?"Chain "+target.chain:"Unmapped");
  const representative=project.representatives?.[selectedComponent().candidate];
  const active=representative===model;
  by("representativeStatus").textContent=active?"This structure supplies candidate metrics.":
    representative?"A different structure supplies candidate metrics.":"Choose a representative for candidate comparisons.";
  by("setRepresentative").disabled=active;
  const table=node("table"), head=node("tr");
  for(const text of ["Metric","Value","Unit","Region","Conditions","Source","File"])head.append(node("th",text));
  table.append(head);
  for(const row of records){
    const tr=node("tr");
    for(const key of ["metric","value","unit","region","conditions","source","filename"])tr.append(node("td",row[key]));
    table.append(tr);
  }
  by("structureRows").replaceChildren(records.length?table:node("p","No values. Import for the selected structure."));
  if(!by("structureDialog").open)by("structureDialog").showModal();
}
function showMeasurementRecords(){
  const rows=metricGroups.find(([key])=>key===view.metric)?.[1]||[];
  const selected=selectedComponent()?.candidate;
  const box=by("recordRows");
  box.replaceChildren();
  const first=rows[0];
  if(first)box.append(node("p",[selected?owner(selected):"All candidates",first.metric,first.unit,first.conditions||"Conditions unknown",first.source].join(" · ")));
  function table(title,headers,data){
    if(!data.length)return;
    const t=node("table"), head=node("tr");
    for(const name of headers)head.append(node("th",name));
    t.append(head);
    for(const row of data){
      const tr=node("tr");
      for(const value of row)tr.append(node("td",value==null||value===""?"—":value));
      t.append(tr);
    }
    box.append(node("h3",title),t);
  }
  if(comparison){
    const uncertainty=(type,value,n)=>{
      if(type&&value!=null)return type+" "+value+" · "+(n==null?"n not reported":"n="+n);
      return n==null?null:"n="+n;
    };
    table("Candidate pairs",["Candidate","X","X basis","X error / n","Y","Y basis","Y error / n"],comparison.pairs
      .map(p=>{
        return [p.label,p.x,p.x_basis,uncertainty(p.x_error_type,p.x_error,p.x_n),
          p.y,p.y_basis,uncertainty(p.y_error_type,p.y_error,p.y_n)];
      }));
    for(const [axis,key] of [["X",view.xMetric],["Y",view.metric]]){
      const source=metricGroups.find(([k])=>k===key)[1];
      table(axis+" · "+source[0].metric,["Candidate","Sample","Value","Unit","Record","Error / n","Set"],
        source.filter(r=>!selected||r.candidate===selected).map(r=>[
          owner(r.candidate),r.sample,r.value,r.unit,r.statistic,
          uncertainty(r.error_type,r.error,r.n),
          r.replicate_set]));
      box.append(node("p",[source[0].conditions||"Conditions unknown",source[0].source].join(" · ")));
    }
    by("recordsDialog").showModal();
    return;
  }
  const matching=rows.filter(r=>!selected||r.candidate===selected);
  table("Summary values",["Candidate","Record","Replicate set","Origin","Value","SD","SEM","n"],selectedSummaries()
    .filter(r=>r.origin&&(!selected||r.candidate===selected)).map(r=>[
      owner(r.candidate),r.statistic==="Reported"?"Reported value":r.statistic,r.replicate_set,r.origin,r.value,r.sd,r.sem,r.n]));
  if(first?.kind==="Structure computed"){
    table("Representative structures",["Candidate","Component","Coordinate file","Chain","Region","Value","Source file"],
      matching.map(r=>[owner(r.candidate),r.coordinate_component,r.coordinate_file,r.chain,r.region,r.value,r.filename]));
  }else{
    table("Imported records",["Candidate","Replicate set","Record","Value","Sample","Event time","Source file"],matching
      .map(r=>[owner(r.candidate),r.replicate_set,r.statistic,r.value,r.sample,r.event_time,r.filename]));
  }
  if(!matching.length)box.append(node("p","No matching records."));
  by("recordsDialog").showModal();
}
async function showReferenceDetails(){
  const token=referenceComparison?.token, session=project?.session;
  if(!token)return;
  const result=await api().reference_details(session,token);
  if(project?.session!==session||referenceComparison?.token!==token)return;
  const ref=result.reference, source=ref.dataset;
  by("referenceTitle").textContent=ref.label;
  by("saveReferencePackage").dataset.token=token;
  by("referenceSaveStatus").textContent="";
  const metadata=by("referenceMetadata");metadata.replaceChildren();
  for(const [label,value] of [
    ["Population",ref.population],["Metric",ref.metric+" · "+ref.unit+" · "+ref.kind],
    ["Region",ref.region||"Whole metric scope"],["Method conditions",ref.conditions],
    ["Dataset version",source.version],["Citation",source.citation],["DOI",source.doi||"Not supplied"],
    ["Source URL",source.source_url],["Source file",source.source_file||"Not supplied"],
    ["Source file SHA-256",source.source_sha256||"Not supplied"],["Reference package SHA-256",ref.hash],
    ["License",source.license+" · "+source.license_url],["Attribution",source.attribution||source.citation],
    ["Members",ref.members_total+" · "+ref.n+" numeric · "+ref.missing+" missing"],
    ["Candidate conditions",result.conditions_match?"Match":"Differ"+(result.condition_mismatch_included?" · explicitly included":" · excluded")]
  ]){const line=node("p");line.append(node("strong",label+" · "),node("span",value));metadata.append(line);}
  function table(host,headers,rows){
    const t=node("table"),head=node("tr");for(const label of headers)head.append(node("th",label));t.append(head);
    for(const values of rows){const tr=node("tr");for(const value of values)tr.append(node("td",value==null||value===""?"—":value));t.append(tr);}
    host.replaceChildren(t);
  }
  const limit=2000, members=result.members.slice(0,limit);
  table(by("referenceMembers"),["Source identifier","Value","Unit"],
    members.map(member=>[member.id,member.value,ref.unit]));
  if(result.members.length>limit)by("referenceMembers").prepend(node("p","Showing the first "+limit+" of "+result.members.length+" members. Export the comparison workbook for the complete set."));
  table(by("referenceCandidates"),["Candidate","Value","Basis","Conditions","Included","Reason","Source file","Source SHA-256"],
    result.pairs.map(pair=>[pair.label,pair.value,pair.basis,pair.conditions.join(" · "),pair.included?"Yes":"No",pair.reason,
      pair.sources.map(item=>item.file+(item.row?" · row "+item.row:"")).join("; "),pair.sources.map(item=>item.sha256).join("; ")]));
  by("referenceDialog").showModal();
}
function featureSpaceAxisLabel(feature){
  return [feature.metric,feature.unit,feature.region].filter(Boolean).join(" · ");
}
function featureSpaceChoiceLabel(row){
  return [metricLabel(row),row.kind,row.region].filter(Boolean).join(" · ");
}
function featureSpaceInputs(){
  const computedKinds=new Set(["Computed","Reference computed","Sequence computed","Structure computed"]);
  const measuredKinds=new Set(["Measured","Reference measured"]);
  const selected=new Set(Array.isArray(view.featureSpaceAxes)?view.featureSpaceAxes:[]);
  const features=metricGroups.filter(([,rows])=>rows.length&&computedKinds.has(rows[0].kind));
  const featureBox=by("featureSpaceFeatures");
  featureBox.replaceChildren();
  for(const [key,rows] of features){
    const row=rows[0],label=node("label");label.className="feature-space-feature";
    const checkbox=node("input");checkbox.type="checkbox";checkbox.value=key;
    checkbox.checked=selected.has(key);checkbox.setAttribute("aria-label",fullMetricLabel(row));
    const text=node("span",featureSpaceChoiceLabel(row));text.title=fullMetricLabel(row);
    label.append(checkbox,text);featureBox.append(label);
  }
  if(!features.length)featureBox.append(node("span","No calculated metric series is available in this Project."));
  view.featureSpaceAxes=[...selected].filter(key=>features.some(([available])=>available===key));
  by("cdrFeatureScheme").value=view.featureSpaceCdrScheme||"imgt";
  by("cdrFeatureChain").value=view.featureSpaceCdrChain||"heavy";
  by("cdrFeatureRegion").value=view.featureSpaceCdrRegion||"CDR3";
  by("cdrFeatureMetric").value=view.featureSpaceCdrMetric||"hydropathy";
  by("cdrFeaturePH").value=Number.isFinite(view.featureSpaceCdrPH)?String(view.featureSpaceCdrPH):"7.0";
  by("cdrFeatureResidue").value=view.featureSpaceCdrResidue||"A";
  by("cdrFeaturePHWrap").hidden=by("cdrFeatureMetric").value!=="charge";
  by("cdrFeatureResidueWrap").hidden=by("cdrFeatureMetric").value!=="composition";
  by("aaindexCdrScheme").value=view.aaindexCdrScheme||"imgt";
  by("aaindexCdrChain").value=view.aaindexCdrChain||"heavy";
  by("aaindexCdrRegion").value=view.aaindexCdrRegion||"CDR3";
  by("aaindexAggregation").value=view.aaindexCdrAggregation||"mean";
  if(!aaindexLoadedSource)by("aaindexSourceStatus").textContent=view.aaindexCdrSourceHash
    ?`Previously selected source ${view.aaindexCdrFileName||""} is not loaded. Select it again to verify its hash.`:"Load a local AAindex1 file to choose a scale.";
  updateAaindexControls();
  by("featureSpaceClusterCount").value=Number.isInteger(view.featureSpaceClusterCount)
    ?String(view.featureSpaceClusterCount):"";

  const status=by("featureSpaceMeasurement"), measured=metricGroups.filter(([,rows])=>
    rows.length&&measuredKinds.has(rows[0].kind));
  const options=[opt("Any measured value in this Project", "__any_measured__"),
    ...measured.map(([key,rows])=>{
      const option=opt(featureSpaceChoiceLabel(rows[0]),key);option.title=fullMetricLabel(rows[0]);return option;
    })];
  status.replaceChildren(...options);
  if(!options.some(option=>option.value===view.featureSpaceStatus))view.featureSpaceStatus="__any_measured__";
  status.value=view.featureSpaceStatus;
}
function renderAaindexEntryDetails(){
  const entry=aaindexLoadedSource?.entries.find(row=>row.accession===by("aaindexAccession").value);
  const citation=entry?[entry.authors,entry.title,entry.journal,entry.reference_id].filter(Boolean).join(" · "):"";
  by("aaindexEntryDetails").textContent=entry
    ?`${entry.accession} · ${entry.description}${citation?` · ${citation}`:""}`:"";
  updateAaindexControls();
}
function updateAaindexControls(){
  if(!by("aaindexSourceFile"))return;
  const hasProject=!!project,hasSource=!!aaindexLoadedSource;
  by("aaindexSourceFile").disabled=!hasProject;
  by("aaindexAccession").disabled=!hasSource;
  by("calculateAaindexFeature").disabled=!hasProject||!hasSource||!by("aaindexAccession").value;
}
async function loadAaindexSource(event){
  const file=event.target.files?.[0],status=by("aaindexSourceStatus");
  if(!file||!project)return;
  const session=project.session;status.textContent=`Reading ${file.name} locally…`;
  try{
    if(file.size>5*1024*1024)throw new Error("Choose an AAindex1 file no larger than 5 MiB.");
    const dataUrl=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onerror=()=>reject(reader.error||new Error("Could not read the selected file."));
      reader.onload=()=>resolve(String(reader.result));reader.readAsDataURL(file);
    });
    const encoded=dataUrl.split(",",2)[1];
    const result=await api().load_aaindex_source(session,file.name,encoded);
    if(project?.session!==session)return;
    const restore=view.aaindexCdrSourceHash===result.source_sha256?view.aaindexCdrAccession:"";
    aaindexLoadedSource=result;
    view.aaindexCdrSourceHash=result.source_sha256;view.aaindexCdrFileName=result.file_name;
    if(!result.entries.some(row=>row.accession===restore))view.aaindexCdrAccession="";
    by("aaindexAccession").replaceChildren(opt("Select an AAindex1 entry", ""),
      ...result.entries.map(row=>{const option=opt(`${row.accession} · ${row.description}`,row.accession);option.title=row.description;return option;}));
    by("aaindexAccession").value=view.aaindexCdrAccession||"";
    by("aaindexIssuesPanel").hidden=!result.issues.length;
    by("aaindexIssues").replaceChildren(...result.issues.map(issue=>node("li",
      `Record ${issue.record}${issue.accession?` (${issue.accession})`:""}: ${issue.reason}`)));
    const skipped=result.issues.length?` · ${result.issues.length} records skipped`:"";
    status.textContent=`${result.entries.length} entries loaded · ${result.file_name} · SHA-256 ${result.source_sha256.slice(0,12)}${skipped}.`;
    renderAaindexEntryDetails();await save();event.target.value="";
  }catch(error){
    aaindexLoadedSource=null;by("aaindexAccession").replaceChildren(opt("Load a local AAindex1 file",""));
    status.textContent=error?.message||String(error);event.target.value="";updateAaindexControls();
  }
}
async function calculateAaindexFeature(){
  if(!project)return;
  const session=project.session,button=by("calculateAaindexFeature"),status=by("aaindexSourceStatus");
  const accession=by("aaindexAccession").value,sourceHash=aaindexLoadedSource?.source_sha256;
  if(!accession||!sourceHash){status.textContent="Load a local AAindex1 file and choose one entry.";return;}
  const aggregation=by("aaindexAggregation").value;
  button.disabled=true;status.textContent=`Calculating ${accession} for numbered CDRs…`;
  try{
    await pendingSave;
    const result=await api().calculate_cdr_feature(session,by("aaindexCdrScheme").value,
      by("aaindexCdrChain").value,by("aaindexCdrRegion").value,"aaindex",null,"A",
      sourceHash,accession,aggregation);
    if(project?.session!==session)return;
    await setProject(result.project);
    if(project?.session!==session)return;
    status.textContent=`${result.calculated_analyses} calculated · ${result.reused_analyses} reused · `+
      `${result.usable_candidates} candidates with one usable ${result.metric} value · ${result.missing_candidates.length} missing or ambiguous. `+
      "Select the saved series above to use it in PCA.";
  }catch(error){status.textContent=error?.message||String(error);}
  finally{if(project?.session===session)updateAaindexControls();}
}
async function calculateCdrFeature(){
  if(!project)return;
  const session=project.session,button=by("calculateCdrFeature"),status=by("cdrFeatureStatus");
  const feature=by("cdrFeatureMetric").value,pHText=by("cdrFeaturePH").value;
  const residue=by("cdrFeatureResidue").value;
  const pH=pHText===""?NaN:Number(pHText);
  const label=by("cdrFeatureMetric").selectedOptions[0]?.textContent||feature;
  button.disabled=true;status.textContent=`Calculating ${label} for numbered protein and verified CDS sequences…`;
  try{
    await pendingSave;
    const result=await api().calculate_cdr_feature(session,by("cdrFeatureScheme").value,
      by("cdrFeatureChain").value,by("cdrFeatureRegion").value,feature,pH,residue);
    if(project?.session!==session)return;
    await setProject(result.project);
    if(project?.session!==session)return;
    status.textContent=`${result.calculated_analyses} calculated · ${result.reused_analyses} reused · `+
      `${result.usable_candidates} candidates with one usable ${result.metric} value · ${result.missing_candidates.length} missing or ambiguous. `+
      "Select the saved series above to use it in PCA.";
  }catch(error){
    status.textContent=error?.message||String(error);
    throw error;
  }finally{
    if(project?.session===session)button.disabled=false;
  }
}
function clusterColor(index){
  const hue=(((Math.max(1,index)-1)*137.508)%360)/360,saturation=.64,lightness=.48;
  const amplitude=saturation*Math.min(lightness,1-lightness);
  const channel=n=>{
    const k=(n+hue*12)%12;
    const value=lightness-amplitude*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));
    return Math.round(value*255).toString(16).padStart(2,"0");
  };
  return "#"+channel(0)+channel(8)+channel(4);
}
function showFeatureSpaceLegend(groupCount=null){
  const entries=[
    ["measured","Measured value recorded",themeColor("--accent"),"circle"],
    ["unmeasured","No measurement record",themeColor("--text-muted"),"diamond"],
    ["value_missing","Record has no numeric value",themeColor("--strong-line"),"square"],
  ];
  const grouped=Number.isInteger(groupCount)&&groupCount>=2;
  const keys=entries.map(([state,label,color,symbol])=>{
    const key=node("span");key.className="feature-space-key";key.dataset.state=state;key.style.color=color;
    if(grouped)key.style.color=themeColor("--text-muted");
    const icon=node("i");icon.setAttribute("aria-hidden","true");icon.dataset.symbol=symbol;
    key.append(icon,node("span",label));return key;
  });
  if(grouped){
    for(let group=1;group<=groupCount;group++){
      const key=node("span");key.className="feature-space-key";key.dataset.kind="cluster";key.style.color=clusterColor(group);
      const icon=node("i");icon.setAttribute("aria-hidden","true");
      key.append(icon,node("span","Group "+group));keys.push(key);
    }
  }
  by("featureSpaceLegend").replaceChildren(...keys);
}
function featureSpaceTable(host,headers,rows){
  if(!rows.length){host.replaceChildren();return;}
  const table=node("table"),head=node("tr");
  for(const value of headers)head.append(node("th",value));
  table.append(head);
  for(const values of rows){
    const tr=node("tr");
    for(const value of values){
      const td=node("td");
      if(value&&typeof value==="object"&&"text" in value){td.textContent=value.text;td.title=value.title||"";}
      else td.textContent=value==null?"—":String(value);
      tr.append(td);
    }
    table.append(tr);
  }
  host.replaceChildren(table);
}
async function drawFeatureSpacePlot(){
  const version=++plotTicket,session=project?.session,box=by("plot");
  renderedPlot=null;by("exportPlot").disabled=true;by("exportComparison").disabled=true;
  by("exportComparison").hidden=true;by("featureSpaceControls").hidden=false;by("plotAxes").hidden=true;
  by("measurementControls").hidden=true;by("referenceControls").hidden=true;
  by("plotStyles").hidden=true;by("profileScope").hidden=true;clearReferenceVerdict();by("plotBars").hidden=true;
  by("featureSpaceToggle").setAttribute("aria-pressed","true");
  featureSpaceInputs();showFeatureSpaceLegend(view.featureSpaceClusterCount);
  by("featureSpaceLoadingsPanel").hidden=true;by("featureSpaceExcludedPanel").hidden=true;
  const axes=(view.featureSpaceAxes||[]).map(key=>JSON.parse(key));
  const clear=async()=>{
    const grid=themeColor("--line");
    const layout={autosize:true,margin:{l:55,r:12,t:8,b:42},hovermode:'closest',
      xaxis:{title:{text:"PC1"},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      yaxis:{title:{text:"PC2"},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      showlegend:false,dragmode:false,font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},
      paper_bgcolor:'transparent',plot_bgcolor:'transparent',
      hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}};
    plotDraw=plotDraw.catch(report).then(async()=>{
      if(project?.session!==session||version!==plotTicket)return;
      await Plotly.react(box,[],layout,{displayModeBar:false,responsive:true,scrollZoom:false});
    });
    await plotDraw;
  };
  if(!project){by("plotInfo").textContent="Open a project.";return;}
  if(axes.length<2){
    by("featureSpaceStatus").textContent="Select two calculated features; experimental results label points only.";
    by("plotInfo").textContent="Experimental results label points; PCA uses calculated features.";
    await clear();return;
  }
  by("featureSpaceStatus").textContent="Calculating from saved computed values…";
  by("plotInfo").textContent="PCA coordinates use calculated features only.";
  try{
    const statusAxis=view.featureSpaceStatus==="__any_measured__"?null:JSON.parse(view.featureSpaceStatus);
    const clusterCount=Number.isInteger(view.featureSpaceClusterCount)?view.featureSpaceClusterCount:null;
    const result=await api().calculate_feature_space(session,axes,statusAxis,clusterCount);
    if(project?.session!==session||version!==plotTicket)return;
    const scores=result.scores;
    const partsByCandidate=new Map();
    for(const part of project.components){
      if(!partsByCandidate.has(part.candidate))partsByCandidate.set(part.candidate,[]);
      partsByCandidate.get(part.candidate).push(part);
    }
    showFeatureSpaceLegend(result.clustering?.group_count);
    const colors={measured:themeColor("--accent"),unmeasured:themeColor("--text-muted"),
      value_missing:themeColor("--strong-line")};
    const symbols={measured:"circle",unmeasured:"diamond-open",value_missing:"square-open"};
    const unit=result.measurement_series?.unit||"";
    const trace={type:"scatter",mode:"markers",name:"Candidates",x:scores.map(row=>row.pc1),y:scores.map(row=>row.pc2),
      customdata:scores.map(row=>{
        const outcome=row.measurement==="measured"
          ?row.measured_value==null?"Measured values recorded · multiple values":"Measured value · "+row.measured_value+(unit?" "+unit:"")
          :row.measurement==="value_missing"?"Measurement record has no numeric value":"No measurement record in this Project";
        const featureValues=result.features.map((feature,index)=>[
          safeLabel(feature.metric),Number(row.feature_values[index]).toPrecision(5),
          safeLabel(feature.unit),safeLabel(feature.region),
        ].filter(Boolean).join(" · ")).join("<br>");
        const target=row.feature_targets?.find(item=>item?.component);
        const parts=partsByCandidate.get(row.candidate)||[];
        const destination=candidateTarget({candidate:row.candidate,component:target?.component},parts);
        const next=destination ? "Open · "+safeLabel(destination.label)+
          (Number.isInteger(target?.position)?" · position "+target.position:"")
          : parts.length?"Choose a component":"No component registered";
        return [row.candidate,safeLabel(row.label),row.measurement,safeLabel(outcome),featureValues,
          target?.component||"",Number.isInteger(target?.feature_index)?target.feature_index:null,
          Number.isInteger(target?.start)?target.start:null,Number.isInteger(target?.end)?target.end:null,
          Number.isInteger(target?.position)?target.position:null,
          Number.isInteger(row.cluster)?"Exploratory Ward group "+row.cluster:"No cluster selected",next];
      }),
      marker:{size:scores.map(row=>row.candidate===selectedComponent()?.candidate?12:9),
        symbol:scores.map(row=>symbols[row.measurement]||symbols.unmeasured),
        color:scores.map(row=>result.clustering?clusterColor(row.cluster):colors[row.measurement]||colors.unmeasured),
        line:{width:scores.map(row=>row.candidate===selectedComponent()?.candidate?2:1),color:themeColor("--text-main")}},
      hovertemplate:"%{customdata[1]} · %{customdata[11]}<br>PC1 %{x:.3f} · PC2 %{y:.3f}<br>%{customdata[3]}<br>%{customdata[10]}<br>%{customdata[4]}<extra></extra>"};
    const grid=themeColor("--line"),pc1=100*result.explained_variance[0],pc2=100*result.explained_variance[1];
    const layout={autosize:true,margin:{l:58,r:12,t:8,b:44},hovermode:'closest',
      xaxis:{title:{text:"PC1 · "+pc1.toFixed(1)+"% variance"},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      yaxis:{title:{text:"PC2 · "+pc2.toFixed(1)+"% variance"},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      showlegend:false,dragmode:false,font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},
      paper_bgcolor:'transparent',plot_bgcolor:'transparent',
      hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}};
    const description=["PCA · calculated features only",
      "PC1 "+pc1.toFixed(1)+"% · PC2 "+pc2.toFixed(1)+"% of standardized feature variance",
      result.features.map(feature=>featureSpaceAxisLabel(feature)).join("; "),
      result.scaling,result.missing,"Experimental results label points only; PCA uses selected features.",
      result.clustering
        ?`Exploratory Ward minimum-variance groups (k=${result.clustering.group_count}) use Euclidean distance on all selected calculated features after sample-SD z-scoring; measurements do not affect group membership.`
        :"PCA only; no clustering, prediction, or activity ranking.",
      result.excluded_candidates.length+" candidates excluded for missing or ambiguous feature values."];
    plotDraw=plotDraw.catch(report).then(async()=>{
      if(project?.session!==session||version!==plotTicket)return;
      await Plotly.react(box,[trace],layout,{displayModeBar:false,responsive:true,scrollZoom:false});
      if(project?.session!==session||version!==plotTicket)return;
      const counts={measured:0,unmeasured:0,value_missing:0};
      for(const row of scores)counts[row.measurement]=(counts[row.measurement]||0)+1;
      by("featureSpaceStatus").textContent=result.included_count+" of "+result.candidate_count+
        " candidates plotted · "+counts.measured+" with measured values · "+counts.unmeasured+
        " without a measurement record · "+counts.value_missing+" records without numeric values · PC1 "+
        pc1.toFixed(1)+"% · PC2 "+pc2.toFixed(1)+"%"+
        (result.excluded_features.length?" · "+result.excluded_features.length+" constant feature(s) excluded":"")+
        (result.clustering?" · "+result.clustering.group_count+" exploratory Ward groups":"")+
        (result.clustering_error?" · "+result.clustering_error:"");
      by("featureSpaceLoadingsTitle").textContent="Loadings · PC1 "+pc1.toFixed(1)+"% · PC2 "+pc2.toFixed(1)+"%";
      featureSpaceTable(by("featureSpaceLoadings"),["Calculated feature","PC1 loading","PC2 loading"],
        result.loadings.map(row=>[
          {text:featureSpaceAxisLabel(row),title:fullMetricLabel(row)},row.pc1.toFixed(4),row.pc2.toFixed(4)]));
      by("featureSpaceLoadingsPanel").hidden=false;
      by("featureSpaceExcludedTitle").textContent="Candidates not plotted · "+result.excluded_candidates.length;
      featureSpaceTable(by("featureSpaceExcluded"),["Candidate","Measurement","Reason"],
        result.excluded_candidates.map(row=>[row.label,row.measurement,row.reason]));
      by("featureSpaceExcludedPanel").hidden=!result.excluded_candidates.length;
      by("plotInfo").textContent=description[1]+" · "+result.included_count+" candidates"+
        (result.clustering?" · Ward k="+result.clustering.group_count+" (exploratory; color=group, shape=measurement)":" · status does not affect PCA");
      displayAxes("PC2 · "+pc2.toFixed(1)+"%","PC1 · "+pc1.toFixed(1)+"%",scores.length);
      renderedPlot={traces:[trace],layout,session,version,description,clustering:result.clustering,
        pcaFeatures:result.features,excludedFeatures:result.excluded_features,
        reference:false,scatter:true,featureSpace:true,
        candidates:scores.map(row=>({name:row.label,x:row.pc1,y:row.pc2,group:row.cluster}))};
      by("exportPlot").disabled=false;
      box.removeAllListeners("plotly_click");
      box.on("plotly_click",event=>{
        if(project?.session!==session||version!==plotTicket)return;
        const data=event.points?.[0]?.customdata,candidate=data?.[0];
        if(!candidate)return;
        // A candidate-level score does not identify a chain or a residue.
        const component=data[5];
        const target=candidateTarget({candidate,component});
        if(!target)return requestComponent(candidate);
        const id=target.id;
        if(!component){
          if(id!==view.component)select(id).catch(report);
          return;
        }
        const feature=data[6];
        const position=Number.isInteger(data[9])?data[9]:1;
        select(id,false,position,Number.isInteger(feature)&&feature>=0?feature:null).then(()=>{
          if(project?.session===session&&view.component===id&&detail?.id===id){
            if(Number.isInteger(data?.[7])&&Number.isInteger(data?.[8])&&data[8]>=data[7])
              setSequenceRange(data[7],data[8],position);
            else at(position);
          }
        }).catch(report);
      });
    });
    await plotDraw;
  }catch(error){
    if(project?.session!==session||version!==plotTicket)return;
    by("featureSpaceStatus").textContent=error?.message||String(error);
    by("plotInfo").textContent="No PCA coordinates were generated.";
    await clear();
  }
}
const isTap2Reference=item=>/tap\s*-?2/i.test(
  [item.label,item.dataset?.title,item.dataset?.version].filter(Boolean).join(" "));
const profileReferenceLabel=item=>[item.dataset?.title||item.label,item.dataset?.version].filter(Boolean).join(" · ");
function showProfileReferenceStatus(messages){
  by("referenceStatus").textContent=messages.join(" · ");
  by("referenceStatus").hidden=!messages.length;
}
function prepareProfileReferenceOptions(){
  const references=project.reference_distributions||[];
  const saved=typeof view.profileReferenceKey==="string";
  const prior=view.referenceDistribution||"";
  const priorReference=references.find(item=>item.key===prior);
  // Older Projects saved only the shared Dist picker. If that exact key is missing,
  // do not infer which package it meant from the remaining local references.
  const inherited=prior&&(!priorReference||isTap2Reference(priorReference))?prior:"";
  const preferred=saved?view.profileReferenceKey:inherited;
  const packages=new Map();
  for(const item of references.filter(isTap2Reference)){
    if(!packages.has(item.hash)||item.key===preferred)packages.set(item.hash,item);
  }
  const options=[...packages.values()];
  const key=preferred||(!saved&&options.length===1?options[0].key:"");
  if(!saved&&key){view.profileReferenceKey=key;save().catch(report);}
  const choice=options.find(item=>item.key===key);
  const picker=by("referenceDistribution");
  picker.replaceChildren(opt("None",""),...options.map(item=>{
    const label=profileReferenceLabel(item);
    return opt(options.some(other=>other!==item&&profileReferenceLabel(other)===label)
      ?label+" · "+item.hash.slice(0,12):label,item.key);
  }));
  if(key&&!choice)picker.append(opt("Unavailable reference version · "+key.slice(0,12),key));
  picker.value=key;
  by("referenceMismatchWrap").hidden=true;
  for(const id of ["referenceDetails","exportReference"])by(id).disabled=true;
  const messages=[];
  if(key&&!choice)messages.push("Import the original reference file to restore this Profile.");
  else if(choice)messages.push(profileReferenceLabel(choice));
  else if(!saved&&options.length>1)messages.push("Choose a TAP-2 reference version.");
  if(project.reference_issues?.length)messages.push("Some local reference files are unavailable · "+project.reference_issues.join(" · "));
  showProfileReferenceStatus(messages);
  return {choice,messages};
}
async function loadProfileReference(choice){
  const session=project?.session;
  if(!choice||!session)return null;
  if(profileReferenceCache?.session===session&&profileReferenceCache.key===choice.key)return profileReferenceCache.value;
  if(profileReferenceRequest?.session===session&&profileReferenceRequest.key===choice.key)return profileReferenceRequest.promise;
  const promise=api().reference_profile(session,choice.key);
  profileReferenceRequest={session,key:choice.key,promise};
  try{
    const value=await promise;
    if(project?.session===session)profileReferenceCache={session,key:choice.key,value};
    return value;
  }finally{if(profileReferenceRequest?.promise===promise)profileReferenceRequest=null;}
}
// seriesKey already fixes metric, unit, kind, conditions, source and region.
// A sample ID identifies a reading, not a new assay. Mirror comparison.series_values:
// only a numeric summary OR a single ungrouped reading may stand for a candidate.
function plotCandidates(){
  const ids=view.plotSelection?.candidateIds;
  if(!Array.isArray(ids))return project.candidates;
  const selected=new Set(ids);
  return project.candidates.filter(candidate=>selected.has(candidate.id));
}
function plotReadings(rows,summaries,candidates){
  const groups=new Map(candidates.map(candidate=>[candidate.id,{candidate,individual:[],summaries:[],blanks:0}]));
  for(const row of rows){
    const group=groups.get(row.candidate);
    if(!group||row.statistic!=="Individual")continue;
    if(Number.isFinite(row.value))group.individual.push(row);
    else group.blanks++;
  }
  for(const row of summaries){
    if(row.origin&&Number.isFinite(row.value))groups.get(row.candidate)?.summaries.push(row);
  }
  return [...groups.values()];
}
function readingLabel(row,display){
  if(!row.origin)return [row.kind.includes("computed")||row.kind==="Computed"?"Single record":"Individual",
    row.sample,row.replicate_set].filter(Boolean).join(" · ");
  const label=[row.statistic==="Reported"?"Reported value":row.origin+" mean",row.replicate_set,
    row.n==null?"n=unknown":"n="+row.n];
  for(const type of display?[display]:["SD","SEM"]){
    const error=row[type.toLowerCase()];
    if(error!=null)label.push(type+" "+formatPlotValue(error));
    else if(display&&row.statistic!=="Reported")label.push(type+" unknown");
  }
  return label.filter(Boolean).join(" · ");
}
function plotOmissions(groups,individual){
  let missing=0,hidden=0,ambiguous=0,blanks=0;
  for(const group of groups){
    blanks+=group.blanks;
    if(!group.summaries.length&&!group.individual.length)missing++;
    else if(!(individual?group.individual:group.summaries).length)hidden++;
    else if(!individual&&group.summaries.length>1)ambiguous++;
  }
  if(!hidden&&!ambiguous&&!blanks)return missing?missing+(missing===1?" candidate":" candidates")+" without a plotted value":"";
  return [hidden&&hidden+(individual?" summary only":" individual only"),ambiguous&&ambiguous+" ambiguous",
    missing&&missing+" missing",blanks&&blanks+(blanks===1?" blank reading":" blank readings")].filter(Boolean).join(" · ");
}
function boxReadings(groups){
  const boxes=[];
  for(const {candidate,individual} of groups){
    const sets=new Map();
    for(const row of individual){
      const key=row.replicate_set;
      if(!sets.has(key))sets.set(key,[]);
      sets.get(key).push(row);
    }
    for(const [set,rows] of sets){
      const name=candidate.label+(sets.size>1?" · "+(set||"Ungrouped"):"");
      boxes.push({id:candidate.id,name,rows,box:Boolean(set)&&rows.length>1});
    }
  }
  return boxes;
}
// Candidate-level values do not identify a chain. Resolve all entry points the
// same way, independently of row order, and never substitute for an explicit ID.
function candidateTarget({candidate,component,coordinateComponent},
                         parts=project.components.filter(part=>part.candidate===candidate)){
  if(component)return parts.find(part=>part.id===component);
  if(coordinateComponent){
    const matches=parts.filter(part=>part.label===coordinateComponent);
    return matches.length===1?matches[0]:null;
  }
  const current=selectedComponent();
  if(current?.candidate===candidate)return current;
  if(parts.length===1)return parts[0];
  if(!current)return null;
  const matches=parts.filter(part=>part.kind===current.kind&&part.label===current.label);
  return matches.length===1?matches[0]:null;
}
function requestComponent(candidate){
  if(!project.components.some(c=>c.candidate===candidate))
    return msg("No component registered for "+owner(candidate)+".");
  const group=[...by("tree").querySelectorAll(".candidate")].find(row=>row.dataset.key===candidate);
  if(!group && by("filter").value.trim())
    return msg("Clear the table filter to choose a component for "+owner(candidate)+".");
  if(group){group.open=true;group.scrollIntoView({block:"nearest"});}
  msg("Choose a component for "+owner(candidate)+".");
}
function bindCandidateMarkers(box,session,version,decode=data=>data){
  box.removeAllListeners("plotly_click");
  box.on("plotly_click",event=>{
    if(project?.session!==session||version!==plotTicket)return;
    const data=decode(event.points?.[0]?.customdata);
    if(!data?.candidate)return; // Histogram bins and uncertainty traces have no candidate.
    const target=candidateTarget(data);
    if(!target)return requestComponent(data.candidate);
    const feature=target.kind==="DNA"&&Number.isInteger(data.feature)?data.feature:null;
    if(target.id===view.component&&feature===null)return;
    if(feature!==null)view.codonFeature=feature;
    if(feature===null && target.id===view.reference && reference?.id===target.id && alignment){
      const pair=alignment.unique && alignment.columns.find(([q])=>q===view.position);
      if(!pair?.[1]){
        msg("No unique aligned residue. Select a position on the other chain.");
        return;
      }
      const previous=view.component, saved=view.overlays?.[view.model];
      const reverse=movingModel && saved?.shown!==false && saved?.target && JSON.parse(saved.target);
      if(reverse && reverse[0]===target.id && saved.bounds){
        msg("The fit range belongs to this chain. Clear it before reversing the overlay.");
        return;
      }
      if(reverse && reverse[0]===target.id){
        view.overlays[reverse[1]]={target:JSON.stringify([previous,view.model]),shown:true,layout:saved.layout};
      }
      select(target.id,false,pair[1],null,previous,null,
        reverse && reverse[0]===target.id ? reverse[1] : "").catch(report);
      return;
    }
    select(target.id,false,1,feature).catch(report);
  });
}
function candidateMarker(row){
  return {candidate:row.candidate,component:row.component,coordinateComponent:row.coordinate_component,feature:row.feature_index};
}
function profileSeries(key,rows,candidates){
  const first=rows[0];
  const summaries=(project.summaries||[]).filter(row=>seriesKey(row)===key);
  const points=new Map();
  let ambiguous=0,missing=0;
  for(const group of plotReadings(rows,summaries,candidates)){
    const values=[...group.summaries,...group.individual.filter(row=>!row.replicate_set)];
    if(values.length===1)points.set(group.candidate.id,values[0]);
    else if(values.length)ambiguous++;
    else missing++;
  }
  return {key,metric:first.metric,unit:first.unit,kind:first.kind,conditions:first.conditions||"",
    source:first.source||"",region:first.region||"",points,ambiguous,missing};
}
function profileTapDistribution(reference,series){
  if(!reference||series?.kind!=="Computed")return null;
  return (reference.distributions||[]).find(item=>referenceFitsAxis(item,series)&&item.conditions===series.conditions);
}
function plotQuantile(sorted,p){
  if(!sorted.length)return 0;
  const index=(sorted.length-1)*p,low=Math.floor(index),high=Math.ceil(index);
  return low===high?sorted[low]:sorted[low]+(sorted[high]-sorted[low])*(index-low);
}
function formatPlotValue(value){
  if(value===0)return "0";
  return Number.isFinite(value)?new Intl.NumberFormat("en",{maximumSignificantDigits:4}).format(value):"—";
}
function profileClassify(sorted,value){
  if(!sorted.length||!Number.isFinite(value))return null;
  const percentile=Math.max(1,Math.min(99,Math.round(sorted.filter(item=>item<=value).length/sorted.length*100)));
  const q05=plotQuantile(sorted,.05),q95=plotQuantile(sorted,.95);
  return {percentile,zone:value<sorted[0]||value>sorted[sorted.length-1]?"Flag":value<q05||value>q95?"Borderline":"Normal"};
}
let temporaryMarker = null;
async function updateTemporaryMarker() {
  const result = referenceComparison, value = by("tempCompareValue").valueAsNumber;
  temporaryMarker = null;
  drawPlot();
  if (!Number.isFinite(value) || !result?.conditions_match) return;
  const rank = await api().temporary_percentile(project.session, result.token, value);
  if (result !== referenceComparison || value !== by("tempCompareValue").valueAsNumber || rank == null) return;
  temporaryMarker = {result, value, rank};
  drawPlot();
}
let temporaryAxis = null;
async function drawProfilePlot(){
  const version=++plotTicket,session=project?.session,box=by("plot");
  renderedPlot=null;by("exportPlot").disabled=true;by("exportComparison").disabled=true;
  by("exportComparison").hidden=true;by("featureSpaceControls").hidden=true;by("plotAxes").hidden=true;
  by("measurementControls").hidden=true;by("referenceControls").hidden=false;
  by("plotStyles").hidden=Boolean(view.xMetric)||!metricGroups.length;
  by("profileScope").hidden=true;by("featureSpaceToggle").setAttribute("aria-pressed","false");
  clearReferenceVerdict();
  for(const [id,style] of [["plotStyleBar","bar"],["plotStyleBox","box"],["plotStyleDist","dist"],["plotStyleProfile","profile"]])
    by(id).setAttribute("aria-pressed",String(view.plotStyle===style));
  if(!project){by("plotInfo").textContent="Open a project.";return;}
  const {choice,messages}=prepareProfileReferenceOptions();
  let reference=null;
  try{reference=await loadProfileReference(choice);}catch(error){
    if(version!==plotTicket||project?.session!==session)return;
    showProfileReferenceStatus([...messages,"Could not load the selected reference version; re-import the original file."]);
  }
  if(version!==plotTicket||project?.session!==session)return;
  const candidates=plotCandidates(),selected=selectedComponent()?.candidate;
  const allSeries=metricGroups.map(([key,rows])=>profileSeries(key,rows,candidates))
    .map(series=>({...series,distribution:profileTapDistribution(reference,series)}));
  const tapSeries=allSeries.filter(series=>series.distribution&&series.points.size);
  const effectiveAll=!tapSeries.length||view.profileScope==="all";
  const metrics=effectiveAll?allSeries:tapSeries;
  by("profileScope").hidden=!(tapSeries.length>0&&allSeries.length>tapSeries.length&&!view.xMetric);
  by("profileScopeTap").setAttribute("aria-pressed",String(!effectiveAll));
  by("profileScopeAll").setAttribute("aria-pressed",String(effectiveAll));
  const missing=metrics.reduce((n,series)=>n+series.missing,0);
  const ambiguous=metrics.reduce((n,series)=>n+series.ambiguous,0);
  const cells=(count,reason)=>count&&count+" "+reason+(count===1?" cell":" cells");
  const coverage=[cells(missing,"missing"),cells(ambiguous,"ambiguous")].filter(Boolean).join(" · ");
  if(!metrics.some(series=>series.points.size)){
    by("plotInfo").textContent=["No candidate values to plot",coverage].filter(Boolean).join(" · ");
    displayAxes("Percentile / Project range","Metric",0);
    plotDraw=plotDraw.catch(report).then(async()=>{
      if(project?.session!==session||version!==plotTicket)return;
      await Plotly.react(box,[],{autosize:true,margin:{l:120,r:18,t:12,b:34},
        xaxis:{range:[0,100],gridcolor:themeColor("--line"),gridwidth:.5},yaxis:{visible:false},
        font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},paper_bgcolor:'transparent',plot_bgcolor:'transparent',
        hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}},
      {displayModeBar:false,responsive:true,scrollZoom:false});
    });
    await plotDraw;return;
  }
  const shapes=[],annotations=[],traces=[];
  if(!effectiveAll&&metrics.length){
    shapes.push(
      {type:"rect",xref:"x",yref:"paper",x0:0,x1:5,y0:0,y1:1,fillcolor:"rgba(220,87,87,.08)",line:{width:0},layer:"below"},
      {type:"rect",xref:"x",yref:"paper",x0:5,x1:95,y0:0,y1:1,fillcolor:"rgba(16,185,129,.10)",line:{color:themeColor("--accent"),width:.7,dash:"dot"},layer:"below"},
      {type:"rect",xref:"x",yref:"paper",x0:95,x1:100,y0:0,y1:1,fillcolor:"rgba(220,87,87,.08)",line:{width:0},layer:"below"},
      {type:"line",xref:"x",yref:"paper",x0:50,x1:50,y0:0,y1:1,line:{color:themeColor("--accent"),width:1,dash:"dash"},layer:"below"});
  }
  const prepared=metrics.map(series=>{
    const values=Array.from(series.points.values(),row=>row.value);
    const sorted=(series.distribution?.values||[]).filter(Number.isFinite).sort((a,b)=>a-b);
    return {...series,sorted,min:values.length?Math.min(...values):0,max:values.length?Math.max(...values):0};
  });
  const laneSpan=Math.min(.6,.24*Math.max(0,candidates.length-1));
  candidates.forEach((candidate,candidateIndex)=>{
    const color=candidateColor(candidate.id),xs=[],ys=[],hovers=[],customdata=[];
    prepared.forEach((series,metricIndex)=>{
      const row=series.points.get(candidate.id);
      if(!row){
        xs.push(null);ys.push(null);hovers.push(null);customdata.push(null);
        return;
      }
      const value=row.value;
      customdata.push(candidateMarker(row));
      let score,tag,zone="";
      if(series.distribution&&series.sorted.length){
        const verdict=profileClassify(series.sorted,value);if(!verdict)return;
        score=verdict.percentile;tag="P"+verdict.percentile;zone=verdict.zone;
      }else{
        score=series.max>series.min?((value-series.min)/(series.max-series.min))*100:50;
        tag=series.max>series.min?Math.round(score)+"%":"no spread";
      }
      const y=metricIndex+(candidates.length>1?(candidateIndex/(candidates.length-1)-.5)*laneSpan:0);
      xs.push(score);ys.push(y);
      hovers.push([candidate.label,series.metric+" · "+value+(series.unit?" "+series.unit:""),readingLabel(row),
        series.distribution?zone+" · "+tag:"Project range · "+tag,series.conditions||"Conditions unknown",series.source,
        series.distribution?profileReferenceLabel(choice):""].filter(Boolean).map(safeLabel).join("<br>"));
      if(candidate.id===selected){
        const placeLeft=score>74;
        annotations.push({x:score,y,xref:"x",yref:"y",text:formatPlotValue(value)+(series.distribution?" · "+tag:""),
          showarrow:false,xanchor:placeLeft?"right":"left",xshift:placeLeft?-7:7,font:{size:9,color:themeColor("--text-main")},
          bgcolor:themeColor("--surface"),borderpad:1});
      }
    });
    if(xs.some(Number.isFinite))traces.push({type:"scatter",mode:"lines+markers",connectgaps:false,name:candidate.label,showlegend:candidates.length<=6,
      opacity:(candidates.length>4&&candidate.id!==selected)?0.28:1,x:xs,y:ys,text:hovers,customdata,
      line:{color,width:candidate.id===selected?2.5:candidates.length>4?1:1.4},
      marker:{color,size:candidate.id===selected?10:candidates.length>4?7:8,symbol:"diamond",
        line:{color:themeColor("--text-main"),width:candidate.id===selected?1.5:.6}},hovertemplate:"%{text}<extra></extra>"});
  });
  const grid=themeColor("--line");
  const layout={autosize:true,margin:{l:120,r:18,t:12,b:34},hovermode:'closest',showlegend:candidates.length<=6,dragmode:false,
    xaxis:{title:{text:effectiveAll?(tapSeries.length?"TAP-2 percentile / Project range (%)":"Project range (%)"):"TAP-2 percentile"},
      range:effectiveAll?[-3,103]:[0,100],automargin:true,gridcolor:grid,gridwidth:.5},
    yaxis:{title:{text:""},tickmode:"array",tickvals:prepared.map((_,i)=>i),
      ticktext:prepared.map((series,index)=>{
        const duplicate=prepared.some(other=>other!==series&&other.metric===series.metric&&other.unit===series.unit);
        const basis=effectiveAll&&tapSeries.length?(series.distribution?"TAP-2":"Project"):"";
        return safeLabel([series.metric,series.unit,duplicate?"#"+(index+1):"",basis].filter(Boolean).join(" · "));
      }),range:[prepared.length-.45,-.55],automargin:true,gridcolor:grid,gridwidth:.5},
    shapes,annotations,font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},paper_bgcolor:'transparent',plot_bgcolor:'transparent',
    hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}};
  const description=[
    ...(tapSeries.length?[profileReferenceLabel(choice),
      "Matched percentiles describe cohort position, not clinical risk."]:[]),
    ...(effectiveAll?["Project range uses the plotted candidates; constant series are centered."]:[]),
    ...prepared.map((series,index)=>["#"+(index+1),series.metric,series.unit,series.kind,series.conditions,series.source,
      series.points.size+" shown",series.missing+" missing",series.ambiguous+" ambiguous",
      series.distribution?"Reference · "+series.distribution.label+" · n="+series.distribution.n:"Project range"].filter(Boolean).join(" · "))
  ];
  plotDraw=plotDraw.catch(report).then(async()=>{
    if(project?.session!==session||version!==plotTicket)return;
    await Plotly.react(box,traces,layout,{displayModeBar:false,responsive:true,scrollZoom:false});
    if(version!==plotTicket)return;
    bindCandidateMarkers(box,session,version);
    by("exportPlot").disabled=!traces.length;
    by("plotInfo").textContent=[prepared.length+" series",traces.length+"/"+candidates.length+" candidates",coverage]
      .filter(Boolean).join(" · ");
    displayAxes("Metric",layout.xaxis.title.text,0);
    renderedPlot=traces.length?{traces,layout,session,version,description,usesReference:tapSeries.length>0,candidates:null}:null;
  });
  await plotDraw;
}
function histogramBins(values,count=22){
  if(!values.length)return [];
  const min=Math.min(...values),max=Math.max(...values),span=max-min;
  if(!span){
    const radius=Math.max(Math.abs(min)*.01,.5);
    return [{left:min-radius,right:min+radius,count:values.length}];
  }
  const width=span/count;
  const bins=Array.from({length:count},(_,i)=>({left:min+i*width,right:min+(i+1)*width,count:0}));
  for(const value of values){const index=Math.min(count-1,Math.floor((value-min)/width));bins[index].count++;}
  return bins;
}
async function drawLocalDistributionPlot(){
  const version=++plotTicket,session=project?.session,box=by("plot"),series=metricGroups.find(([key])=>key===view.metric);
  renderedPlot=null;by("exportPlot").disabled=true;by("exportComparison").hidden=true;by("exportComparison").disabled=true;
  by("featureSpaceControls").hidden=true;by("plotAxes").hidden=false;by("measurementControls").hidden=!series;
  by("metricAxisLabel").textContent="Metric";by("xlabel").hidden=true;by("measureView").hidden=true;
  by("referenceControls").hidden=false;by("profileScope").hidden=true;by("plotStyles").hidden=!series||Boolean(view.xMetric);
  by("featureSpaceToggle").setAttribute("aria-pressed","false");clearReferenceVerdict();
  for(const [id,style] of [["plotStyleBar","bar"],["plotStyleBox","box"],["plotStyleDist","dist"],["plotStyleProfile","profile"]])
    by(id).setAttribute("aria-pressed",String(view.plotStyle===style));
  if(!series){by("plotInfo").textContent="Choose a metric to show its distribution.";return;}
  const [key,rows]=series;
  const candidates=plotCandidates();
  const {points:eligible,missing,ambiguous}=profileSeries(key,rows,candidates);
  const points=[];
  for(const candidate of candidates){
    const row=eligible.get(candidate.id);
    if(row)points.push({candidate,value:row.value,marker:candidateMarker(row),basis:readingLabel(row)});
  }
  const bins=histogramBins(points.map(point=>point.value));
  const color=themeColor("--accent"),grid=themeColor("--line"),label=metricLabel(rows[0]);
  const traces=[];
  if(bins.length)traces.push({type:"bar",name:"Project candidates",x:bins.map(bin=>(bin.left+bin.right)/2),
    y:bins.map(bin=>bin.count),width:bins.map(bin=>(bin.right-bin.left)*.88),marker:{color,opacity:.7},
    customdata:bins.map(bin=>[bin.left,bin.right,bin.count]),hovertemplate:"%{customdata[0]:.5g}–%{customdata[1]:.5g} · n=%{customdata[2]}<extra>Project</extra>"});
  if(points.length)traces.push({type:"scatter",mode:"markers",name:"Candidates",x:points.map(point=>point.value),
    y:points.map((_,index)=>.035+.09*(index%5)),yaxis:"y2",customdata:points.map(point=>point.marker),
    text:points.map(point=>safeLabel(point.candidate.label+" · "+point.basis)),
    marker:{size:points.map(point=>point.candidate.id===selectedComponent()?.candidate?11:9),
      color:points.map(point=>candidateColor(point.candidate.id)),line:{width:1,color:themeColor("--text-main")}},
    hovertemplate:"%{text} · %{x}<extra>Candidate</extra>"});
  const layout={autosize:true,margin:{l:48,r:10,t:8,b:38},hovermode:'closest',xaxis:{title:{text:label},automargin:true,gridcolor:grid,gridwidth:.5},
    yaxis:{title:{text:"Candidates per bin"},rangemode:"tozero",automargin:true,gridcolor:grid,gridwidth:.5},
    yaxis2:{overlaying:"y",side:"right",range:[0,1],visible:false,fixedrange:true,showgrid:false,zeroline:false},
    bargap:.06,showlegend:false,dragmode:false,font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},
    paper_bgcolor:'transparent',plot_bgcolor:'transparent',
    hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}};
  plotDraw=plotDraw.catch(report).then(async()=>{
    if(project?.session!==session||version!==plotTicket)return;
    const screenLayout={...layout,margin:{l:42,r:10,t:8,b:28},
      xaxis:{...layout.xaxis,title:undefined},yaxis:{...layout.yaxis,title:undefined}};
    await Plotly.react(box,traces,screenLayout,{displayModeBar:false,responsive:true,scrollZoom:false});
    if(version!==plotTicket)return;
    bindCandidateMarkers(box,session,version);
    const context=rows[0];
    const coverage=[points.length+(points.length===1?" candidate value":" candidate values"),
      missing&&missing+" missing",ambiguous&&ambiguous+" ambiguous"].filter(Boolean).join(" · ");
    by("plotInfo").textContent=[coverage,context.conditions||"conditions unknown",context.source||"source unknown"].join(" · ");
    displayAxes("Candidates per bin",[label,seriesDetails(rows[0])].filter(Boolean).join(" · "),points.length);
    by("exportPlot").disabled=!traces.length;
    renderedPlot=traces.length?{traces,layout,session,version,
      description:[label,context.kind,context.conditions||"Conditions unknown",context.source||"Source unknown",
        coverage,"One candidate value per bin entry. No external cohort comparison."],
      candidates:points.map(point=>({name:point.candidate.label,value:point.value}))}:null;
  });
  await plotDraw;
}
function clearReferenceVerdict(){
  const verdict=by("tapVerdict");
  verdict.textContent="";verdict.removeAttribute("data-zone");verdict.removeAttribute("title");verdict.hidden=true;
}
function drawPlot(){
  const missingLane=by("plotMissing");
  if(missingLane){missingLane.replaceChildren();missingLane.hidden=true;}
  if(by("studioLogControl"))by("studioLogControl").hidden=true;
  const tempInput = by("tempCompareValue"), tempLabel = by("tempCompareLabel");
  const axisKey = view?.plotStyle === "dist" && !view.featureSpace && view.referenceDistribution
    ? JSON.stringify([project?.session, view.metric, view.referenceDistribution]) : null;
  if (temporaryAxis !== axisKey) { tempInput.value = ""; temporaryMarker = null; }
  temporaryAxis = axisKey;
  tempInput.hidden = !axisKey || !referenceComparison?.conditions_match ||
    referenceComparison.reference?.key !== view.referenceDistribution;
  tempLabel.hidden = true;
  tempLabel.textContent = "";
  if(view?.featureSpace){drawFeatureSpacePlot().catch(report);return;}
  if(view?.plotStyle==="profile"){drawProfilePlot().catch(report);return;}
  const metric=metricGroups.find(([key])=>key===view?.metric);
  const selectedReference=(project?.reference_distributions||[]).find(r=>r.key===view?.referenceDistribution);
  const paused=selectedReference&&!referenceFitsAxis(selectedReference,metric?.[1][0]);
  if(view?.plotStyle==="dist"&&metric&&(!view.referenceDistribution||paused)){
    drawLocalDistributionPlot().catch(report);return;
  }
  by("featureSpaceControls").hidden=true;by("plotAxes").hidden=false;
  by("plotStyles").hidden=!project||!metricGroups.some(([key])=>key===view.metric)||Boolean(view.xMetric);
  by("profileScope").hidden=true;
  by("featureSpaceToggle").setAttribute("aria-pressed","false");
  for(const [id,style] of [["plotStyleBar","bar"],["plotStyleBox","box"],["plotStyleDist","dist"],["plotStyleProfile","profile"]])
    by(id).setAttribute("aria-pressed",String(view.plotStyle===style));
  const version=++plotTicket;
  renderedPlot=null;
  by("exportPlot").disabled=true;
  by("exportComparison").disabled=true;
  const item=selectedComponent(), selected=item?.candidate;
  const referenceMode=view.plotStyle==="dist"&&Boolean(view.referenceDistribution)&&!paused;
  const boxMode=Boolean(metric)&&view.plotStyle==="box"&&!view.xMetric;
  let points=[],axis="",traces=[],boxGroups=null;
  const groups=metric&&!referenceMode&&!view.xMetric?plotReadings(metric[1],selectedSummaries(),plotCandidates()):[];
  const hasSummaries=groups.some(group=>group.summaries.length);
  const display=hasSummaries ? (view.measureView||"SD") : "individual";
  by("measurementControls").hidden=!metric;
  by("referenceControls").hidden=!project;
  by("metricAxisLabel").textContent=referenceMode?"Metric":"Y";
  by("xlabel").hidden=referenceMode||!metricGroups.some(([key])=>key===view.metric)||!by("xMetric").options.length;
  by("xMetric").disabled=referenceMode;
  by("measureView").hidden=Boolean(referenceMode||view.xMetric||view.plotStyle==="box"||["Structure computed","Sequence computed"].includes(metric?.[1][0].kind));
  by("exportComparison").hidden=referenceMode||!comparison;
  by("measureView").value=display;
  by("measureView").disabled=!hasSummaries;
  const box=by("plot"), session=project?.session, grid=themeColor("--line");
  let xTitle="Candidate";
  let layout={autosize:true,margin:{l:52,r:12,t:8,b:40},hovermode:'closest',
    xaxis:{type:"category",automargin:true,gridcolor:grid,gridwidth:.5},
    yaxis:{title:{text:safeLabel(axis)},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},showlegend:false,dragmode:false,
    font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main")},paper_bgcolor:'transparent',plot_bgcolor:'transparent',
    hoverlabel:{bgcolor:themeColor("--surface"),bordercolor:themeColor("--line"),font:{family:'"IBM Plex Sans",system-ui,sans-serif',color:themeColor("--text-main"),size:11}}};
  let chartHasData=false;
  if(referenceMode){
    const result=referenceComparison?.reference?.key===view.referenceDistribution?referenceComparison:null;
    const data=result?.reference;
    axis=data?metricLabel(data):metric?metricLabel(metric[1][0]):"";
    xTitle=axis;
    const bins=result?.bins||[];
    const histogram={type:"bar",name:"Reference members",x:bins.map(b=>(b.left+b.right)/2),
      y:bins.map(b=>b.count),width:bins.map(b=>b.right-b.left),
      customdata:bins.map(b=>[b.left,b.right,b.count]),marker:{color:themeColor("--accent"),opacity:.68},
      hovertemplate:"%{customdata[0]:.5g}–%{customdata[1]:.5g} · n=%{customdata[2]}<extra>Reference</extra>"};
    const scope=new Set(plotCandidates().map(candidate=>candidate.id));
    const pairs=(result?.pairs||[]).filter(pair=>scope.has(pair.id));
    const candidatePairs=pairs.filter(pair=>pair.included);
    points=candidatePairs.map((pair,index)=>({key:pair.id,name:pair.label,x:pair.value,
      y:.035+(.095*(index%5)),label:pair.basis+(result.conditions_match?"":" · conditions differ · value only"),
      component:pair.component||""}));
    const candidateTrace={type:"scatter",mode:"markers",name:"Candidates",x:points.map(p=>p.x),y:points.map(p=>p.y),yaxis:"y2",
      customdata:points.map(p=>["candidate",p.key,p.component,safeLabel(p.name),safeLabel(p.label)]),
      marker:{size:points.map(p=>p.key===selected?12:9),color:points.map(p=>candidateColor(p.key)),
        line:{width:points.map(p=>p.key===selected?2:1),color:themeColor("--text-main")}},
      hovertemplate:"%{customdata[3]} · %{x} %{customdata[4]}<extra>Candidate</extra>"};
    layout={...layout,margin:{l:50,r:10,t:8,b:40},
      xaxis:{title:{text:safeLabel(xTitle)},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      yaxis:{title:{text:"Reference members per bin"},rangemode:"tozero",automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5},
      yaxis2:{overlaying:"y",side:"right",range:[0,1],visible:false,fixedrange:true,showgrid:false,zeroline:false},bargap:.06};
    if(bins.length)traces.push(histogram);
    if(points.length)traces.push(candidateTrace);
    chartHasData=Boolean(bins.length);
    const included=candidatePairs.length,excluded=pairs.length-included;
    by("plotInfo").textContent=data?
      "n="+data.n+" numeric / "+data.members_total+" reference members · "+data.missing+" missing · "+included+" candidate values shown · "+excluded+" excluded"+
        (result.conditions_match?" · conditions match":view.includeConditionMismatch?" · differing conditions included":" · differing conditions excluded"):
      selectedReference?"Loading reference distribution…":"Select a compatible reference distribution.";
    if(data){
      const source=data.dataset;
      const description=[data.label,"n="+data.n+" numeric / "+data.members_total+" members · "+data.missing+" missing · "+data.unit,
        "Version · "+source.version+" · "+selectedReference.hash.slice(0,12),
        "Population · "+data.population,"Method · "+data.conditions,
        "Source · "+source.citation+" DOI "+(source.doi||"not supplied"),
        "License · "+source.license+" · "+source.license_url,
        "Candidate conditions · "+(result.conditions_match?"match":view.includeConditionMismatch?"differing conditions explicitly included · values only":"differing conditions excluded"),
        "Candidate values shown "+included+" · excluded "+excluded];
      renderedPlot={traces,layout,session,version,description,reference:true,
        candidates:points.map(point=>({name:point.name,value:point.x}))};
    }
    // Temporary comparison point — dashed gray vertical line and percentile label
    tempInput.hidden = !result?.conditions_match || !bins.length;
    if (!tempInput.hidden) {
      const value = tempInput.valueAsNumber;
      const rank = temporaryMarker?.result === result && temporaryMarker.value === value ? temporaryMarker.rank : null;
      if (rank !== null) {
        (layout.shapes ??= []).push({type:"line",xref:"x",yref:"paper",x0:value,x1:value,y0:0,y1:1,
          line:{color:themeColor("--secondary"),width:1.5,dash:"dash"},layer:"above"});
        tempLabel.textContent = "P" + rank;
        tempLabel.hidden = false;
      }
    }
  }else if(metric && view.xMetric){
    points=(comparison?.pairs||[]).filter(p=>p.included).map(p=>{
      const target=p.component?project.components.find(component=>component.id===p.component):null;
      const targetLabel=target?target.label+(Number.isInteger(p.feature_index)?" · CDS "+(p.feature_index+1):""):"";
      const uncertainty=(axis)=>{
        const type=p[axis+"_error_type"],value=p[axis+"_error"],n=p[axis+"_n"];
        return type&&value!=null?axis.toUpperCase()+" "+type+" "+value+" · "+(n==null?"n not reported":"n="+n):null;
      };
      const errors=[uncertainty("x"),uncertainty("y")].filter(Boolean);
      return {key:p.candidate,name:p.label,x:p.x,y:p.y,
        label:p.x_basis+" / "+p.y_basis+(targetLabel?" · "+targetLabel:"")+
          (errors.length?" · "+errors.join(" · "):""),
        xErrorType:p.x_error_type,xError:p.x_error,yErrorType:p.y_error_type,yError:p.y_error,
        component:p.component||"",feature:p.feature_index};
    });
    axis=metricLabel(metric[1][0]);
    xTitle="";
  }else if(boxMode&&metric){
    axis=metricLabel(metric[1][0]);
    boxGroups=boxReadings(groups);
    points=boxGroups.flatMap(group=>group.rows.map(row=>({key:group.id,name:group.name,y:row.value})));
    const summary=referenceComparison?.reference?.key===view.referenceDistribution&&referenceComparison.conditions_match
      ?referenceComparison.reference_summary:null;
    if(summary?.n&&points.length){
      const fill=themeColor("--accent");
      layout.shapes=[
        {type:"rect",xref:"paper",yref:"y",x0:0,x1:1,y0:summary.q05,y1:summary.q95,fillcolor:"rgba(16,185,129,.10)",line:{color:fill,width:.8,dash:"dot"},layer:"below"},
        {type:"rect",xref:"paper",yref:"y",x0:0,x1:1,y0:summary.q25,y1:summary.q75,fillcolor:"rgba(16,185,129,.12)",line:{width:0},layer:"below"},
        {type:"line",xref:"paper",yref:"y",x0:0,x1:1,y0:summary.median,y1:summary.median,line:{color:fill,width:1.2,dash:"dash"},layer:"below"},
      ];
    }
  }else if(metric){
    axis=metricLabel(metric[1][0]);
    for(const {candidate,individual,summaries} of groups){
      if(display==="individual"){
        for(const row of individual)points.push({key:candidate.id,component:row.component||"",feature:row.feature_index,
          coordinateComponent:row.coordinate_component,name:candidate.label,y:row.value,label:readingLabel(row)});
      }else if(summaries.length===1){
        const row=summaries[0];
        points.push({key:candidate.id,name:candidate.label,y:row.value,error:row[display.toLowerCase()],label:readingLabel(row,display)});
      }
    }
  }else{
    const kind=view.metric;
    points=(project?.components||[]).filter(c=>c.kind===kind).map(c=>({key:c.candidate,component:c.id,name:owner(c.candidate),y:c.size,label:c.label}));
    axis=kind==="DNA"?"Length (nt)":"Length (aa)";
  }
  if(!metric&&Array.isArray(view.plotSelection?.candidateIds)){
    const selectedCandidates=new Set(view.plotSelection.candidateIds);
    points=points.filter(point=>selectedCandidates.has(point.key));
  }
  const logY=updateStudioLogY(metric,points,referenceMode,boxMode);
  if(logY)layout.yaxis={...layout.yaxis,type:"log"};
  if(!referenceMode&&!boxMode){
    const plotted=new Set(points.map(p=>p.key));
    const labels=(project?.candidates||[]).filter(c=>plotted.has(c.id)).map(c=>c.id);
    const trace={type:"scatter",mode:"markers",x:points.map(p=>p.key),y:points.map(p=>p.y),
      customdata:points.map(p=>[p.key,p.component||"",safeLabel(p.name),safeLabel(p.label),Number.isInteger(p.feature)?p.feature:null,p.coordinateComponent]),
      marker:{size:points.map(p=>(p.component?p.component===item?.id:p.key===selected)?12:8),
        color:points.map(p=>candidateColor(p.key)),
        line:{width:points.map(p=>(p.component?p.component===item?.id:p.key===selected)?2:0),color:themeColor("--text-main")}},
      hovertemplate:"%{customdata[2]} · %{customdata[3]}<br>%{y}<extra></extra>"};
    by("plotBars").hidden=true;
    by("plotBars").setAttribute("aria-pressed","false");
    let smallTrace=null,hasBarTrace=true;
    // Overlapping bars on a repeated candidate obscure individual readings.
    if(view.plotStyle==="bar"&&metric&&!view.xMetric&&!logY&&points.length&&plotted.size===points.length){
      const max=points.reduce((n,p)=>Math.max(n,Math.abs(p.y)),0);
      // A tiny bar can be shorter than one pixel. Give these values and
      // measured zero a selectable marker at their exact numeric position.
      const markers=[],bars=[];
      points.forEach((point,i)=>(Math.abs(point.y)<=max*.05?markers:bars).push(i));
      if(markers.length){
        const subset=(array,indices)=>indices.map(index=>array[index]);
        smallTrace={...trace,mode:"markers+text",x:subset(trace.x,markers),y:subset(trace.y,markers),
          customdata:subset(trace.customdata,markers),marker:{
            ...trace.marker,size:subset(trace.marker.size,markers),color:subset(trace.marker.color,markers),
            line:{...trace.marker.line,width:subset(trace.marker.line.width,markers)}},
          text:markers.map(i=>formatPlotValue(points[i].y)),textposition:"top center"};
        trace.x=subset(trace.x,bars);trace.y=subset(trace.y,bars);
        trace.customdata=subset(trace.customdata,bars);
        trace.marker.color=subset(trace.marker.color,bars);
        trace.marker.line.width=subset(trace.marker.line.width,bars);
        hasBarTrace=bars.length>0;
      }
      trace.type="bar";delete trace.mode;delete trace.marker.size;
    }
    if(logY){trace.mode="markers+text";trace.text=points.map(point=>formatPlotValue(point.y));trace.textposition="top center";}
    layout={...layout,xaxis:{...layout.xaxis,type:"category",categoryorder:"array",categoryarray:labels,
      tickmode:"array",tickvals:labels,ticktext:labels.map(k=>safeLabel(owner(k)))}};
    const valueLabel=metric?.[1][0].kind==="Structure computed"?" structure values":
      metric?.[1][0].kind==="Sequence computed"?" sequence values":display==="individual"?" observations":" summary values";
    by("plotInfo").textContent=metric?[points.length+(points.length===1?valueLabel.slice(0,-1):valueLabel),
      plotOmissions(groups,display==="individual")].filter(Boolean).join(" · "):"";
    if(metric&&view.xMetric){
      const [name,unit]=JSON.parse(view.xMetric);
      const xSeries=metricGroups.find(([key])=>key===view.xMetric)?.[1]?.[0];
      xTitle=xSeries?metricLabel(xSeries):name+" ("+unit+")";
      trace.x=points.map(p=>p.x);
      trace.hovertemplate="%{customdata[2]}<br>X %{x} · Y %{y}<br>%{customdata[3]}<extra></extra>";
      layout.xaxis={title:{text:safeLabel(xTitle)},automargin:true,gridcolor:grid,gridwidth:.5,zerolinecolor:grid,zerolinewidth:.5};
      const correlationLabel=!comparison?"Comparing candidates…":comparison.r==null?
        (comparison.n<3?"not reported (<3 paired candidates)":"undefined"):comparison.r.toFixed(3);
      by("plotInfo").textContent=comparison?"Pearson r (descriptive) "+correlationLabel+
        " · "+comparison.n+" paired candidates · "+(comparison.pairs.length-comparison.n)+" excluded":"Comparing candidates…";
      const errorSummary=axis=>{
        const available=points.filter(point=>point[axis+"Error"]!=null);
        if(!available.length)return null;
        const types=[...new Set(available.map(point=>point[axis+"ErrorType"]))].join("/");
        return axis.toUpperCase()+" "+types+" ("+available.length+")";
      };
      const errorLabels=["x","y"].map(errorSummary).filter(Boolean);
      if(errorLabels.length)by("plotInfo").textContent+=" · error bars "+errorLabels.join(", ");
    }
    traces=points.length?[...(hasBarTrace?[trace]:[]),...(smallTrace?[smallTrace]:[])]:[];
    if(metric&&!view.xMetric&&display!=="individual"){
      const errorPoints=points.filter(point=>point.error!=null);
      if(errorPoints.length){
        traces.push({type:"scatter",mode:"none",name:"Reported uncertainty",
          x:errorPoints.map(point=>point.key),y:errorPoints.map(point=>point.y),
          error_y:{type:"data",array:errorPoints.map(point=>point.error),visible:true,
            color:themeColor("--text-muted"),thickness:1.2,width:4},
          hoverinfo:"skip",showlegend:false});
      }
    }
    if(metric&&view.xMetric){
      for(const axis of ["x","y"]){
        const errorPoints=points.filter(point=>point[axis+"Error"]!=null);
        if(!errorPoints.length)continue;
        const axisTrace={type:"scatter",mode:"none",name:axis.toUpperCase()+" uncertainty",
          x:errorPoints.map(point=>point.x),y:errorPoints.map(point=>point.y),
          hoverinfo:"skip",showlegend:false};
        axisTrace.error_x=axis==="x"?{type:"data",array:errorPoints.map(point=>point.xError),
          visible:true,color:themeColor("--text-muted"),thickness:1.2,width:4}:{visible:false};
        axisTrace.error_y=axis==="y"?{type:"data",array:errorPoints.map(point=>point.yError),
          visible:true,color:themeColor("--text-muted"),thickness:1.2,width:4}:{visible:false};
        traces.push(axisTrace);
      }
    }
  }else if(boxMode){
    by("plotBars").hidden=true;by("plotBars").setAttribute("aria-pressed","false");
    by("exportReference").disabled=!referenceComparison||referenceComparison.reference.key!==view.referenceDistribution;
    by("referenceDetails").disabled=!referenceComparison||referenceComparison.reference.key!==view.referenceDistribution;
    // The bundled Plotly Basic build has no box trace. Draw the same linear
    // quartiles and min–max whiskers as Web, leaving each reading clickable.
    const shapes=layout.shapes??=[];
    for(const [index,group] of boxGroups.entries()){
      const color=candidateColor(group.id),selectedNow=group.id===selected;
      const values=group.rows.map(row=>row.value);
      let summary="";
      if(group.box){
        const sorted=[...values].sort((a,b)=>a-b);
        const q1=plotQuantile(sorted,.25),median=plotQuantile(sorted,.5),q3=plotQuantile(sorted,.75);
        const style={xref:"x",yref:"y",layer:"below",line:{color,width:selectedNow?2:1.2}};
        shapes.push(
          {...style,name:"Reading range",type:"line",x0:index,x1:index,y0:sorted[0],y1:sorted.at(-1)},
          {...style,name:"Reading quartiles",type:"rect",x0:index-.2,x1:index+.2,y0:q1,y1:q3,fillcolor:color+"33"},
          {...style,name:"Reading median",type:"line",x0:index-.2,x1:index+.2,y0:median,y1:median}
        );
        summary="<br>n="+sorted.length+" · Min / Q1 / Median / Q3 / Max<br>"+
          [sorted[0],q1,median,q3,sorted.at(-1)].map(formatPlotValue).join(" / ");
      }
      traces.push({name:safeLabel(group.name),type:"scatter",mode:"markers",x:values.map(()=>index),y:values,
        customdata:group.rows.map(row=>[group.id,row.component||"",safeLabel(group.name),safeLabel(readingLabel(row)),
          row.feature_index,row.coordinate_component]),
        marker:{color,size:selectedNow?10:8,symbol:group.box?"circle":"diamond",
          line:{color:themeColor("--text-main"),width:selectedNow?1.5:.8}},
        hovertemplate:"%{customdata[2]} · %{y}<br>%{customdata[3]}"+summary+"<extra></extra>"});
    }
    layout.xaxis={...layout.xaxis,type:"linear",range:[-.5,Math.max(1,boxGroups.length)-.5],zeroline:false,showgrid:false,
      tickmode:"array",tickvals:boxGroups.map((_,i)=>i),ticktext:boxGroups.map(group=>safeLabel(group.name))};
    const summary=referenceComparison?.reference?.key===view.referenceDistribution&&referenceComparison.conditions_match
      ?referenceComparison.reference_summary:null;
    const referenceLabel=selectedReference?.dataset?.title||selectedReference?.label||"Reference";
    const readings=points.length===1?"1 individual observation":points.length+" individual observations";
    by("plotInfo").textContent=[points.length?readings:"No individual readings",
      plotOmissions(groups,true),summary&&points.length?referenceLabel+" 5th–95th corridor · n="+summary.n:
        selectedReference&&!paused&&selectedReference.conditions!==metric[1][0].conditions?"Reference conditions do not match":""].filter(Boolean).join(" · ");
    chartHasData=traces.length>0;
  }else{
    by("plotBars").hidden=true;
    by("plotBars").setAttribute("aria-pressed","false");
    by("exportReference").disabled=!referenceComparison||referenceComparison.reference.key!==view.referenceDistribution;
    by("referenceDetails").disabled=!referenceComparison||referenceComparison.reference.key!==view.referenceDistribution;
  }
  by("exportComparison").hidden=referenceMode||!comparison;
  by("exportComparison").disabled=referenceMode||!comparison;
  const verdict=by("tapVerdict");
  const compared=referenceComparison?.reference?.key===view.referenceDistribution?referenceComparison:null;
  const selectedPair=compared?.pairs?.find(pair=>pair.id===selected);
  const tapSummary=compared?.reference_summary;
  // The comparison may rank a mean. Do not attach that rank to its constituent readings.
  const selectedPoints=points.filter(point=>point.key===selected);
  const shown=selectedPoints.length===1?(referenceMode?selectedPoints[0].x:selectedPoints[0].y):null;
  if(compared?.conditions_match&&selectedPair?.included&&shown===selectedPair.value&&
    selectedPair.zone&&selectedPair.percentile!=null&&tapSummary?.n){
    const referenceName=compared.reference.dataset?.title||compared.reference.label||"Reference";
    verdict.textContent=owner(selectedPair.id)+" · "+referenceName+" "+selectedPair.zone+" · P"+selectedPair.percentile+
      " · n="+tapSummary.n+" · conditions match";
    verdict.dataset.zone=selectedPair.zone.toLowerCase();
    verdict.title="Reference distribution · "+tapSummary.minimum+" to "+tapSummary.maximum+" "+
      (compared.reference.unit||"")+" · 5th–95th percentile "+tapSummary.q05+" to "+tapSummary.q95+
      " · "+compared.reference.label;
    verdict.hidden=false;
  }else{
    clearReferenceVerdict();
  }
  if(compared&&!compared.conditions_match&&compared.condition_mismatch_included&&!view.xMetric){
    by("plotInfo").textContent+=referenceMode||boxMode?" · values only":" · conditions differ · values only";
  }
  if(!referenceMode)layout.yaxis={...layout.yaxis,title:{text:safeLabel(axis)}};
  if(logY)by("plotInfo").textContent+=" · Log Y · points";
  chartHasData=chartHasData||(!referenceMode&&points.length>0);
  const describeAxis=(text,key)=>[text,seriesDetails(metricGroups.find(([k])=>k===key)?.[1][0])]
    .filter(Boolean).join(" · ");
  const yLabel=describeAxis(axis,view.metric);
  displayAxes(referenceMode?"Reference members per bin":yLabel,
    referenceMode?yLabel:describeAxis(xTitle,view.xMetric),referenceMode?(selectedReference?.n||points.length):boxMode?(boxGroups||[]).length:points.length);
  // Missing values occupy a labelled lane in paper coordinates. They never
  // acquire a numeric value on either scientific axis.
  if(metric&&!referenceMode&&!boxMode&&!view.xMetric&&view.plotStyle==="bar"){
    const missing=groups.filter(group=>!group.individual.length&&!group.summaries.length);
    if(missing.length){
      const labels=plotCandidates().map(candidate=>candidate.id);
      layout.xaxis={...layout.xaxis,type:"category",categoryorder:"array",categoryarray:labels,
        tickmode:"array",tickvals:labels,ticktext:labels.map(id=>safeLabel(owner(id)))};
      const shapes=layout.shapes??=[],annotations=layout.annotations??=[];
      for(const group of missing){
        const index=labels.indexOf(group.candidate.id);if(index<0)continue;
        const color=themeColor("--secondary");
        shapes.push({type:"rect",xref:"x",yref:"paper",x0:index-.22,x1:index+.22,y0:0,y1:.07,
          fillcolor:"rgba(128,128,128,.08)",line:{color,width:.6,dash:"dot"},layer:"below"});
        for(let j=0;j<4;j++){
          const x0=index-.2+j*.1;
          shapes.push({type:"line",xref:"x",yref:"paper",x0,y0:0,x1:x0+.07,y1:.07,
            line:{color,width:.6},layer:"below",opacity:.55});
        }
        annotations.push({xref:"x",yref:"paper",x:group.candidate.id,y:.085,text:"Missing",
          hovertext:"No data available for "+safeLabel(metric[1][0].metric),
          showarrow:false,font:{size:9,color}});
      }
    }
  }
  if(metric&&view.xMetric&&comparison){
    const absent=(comparison.pairs||[]).filter(pair=>!pair.included&&
      (pair.x_basis==="Missing"||pair.y_basis==="Missing")&&
      plotCandidates().some(candidate=>candidate.id===pair.candidate));
    if(absent.length){
      missingLane.hidden=false;
      for(const pair of absent){
        const axes=[pair.x_basis==="Missing"?"X":"",pair.y_basis==="Missing"?"Y":""].filter(Boolean).join(" / ");
        const button=node("button","◇ "+pair.label+" · "+axes);
        button.title="No data available for "+axes+" axis";
        button.onclick=()=>{
          const target=candidateTarget(pair);
          if(!target)return requestComponent(pair.candidate);
          if(target.id!==view.component)select(target.id).catch(report);
        };
        missingLane.append(button);
      }
    }
  }
  const screenLayout={...layout,margin:{l:42,r:10,t:8,b:28},
    xaxis:{...layout.xaxis,title:undefined},yaxis:{...layout.yaxis,title:undefined}};
  plotDraw=plotDraw.catch(report).then(async()=>{
    if(project?.session!==session || version!==plotTicket)return;
    await Plotly.react(box,traces,screenLayout,{displayModeBar:false,responsive:true,scrollZoom:false});
    if(version!==plotTicket)return;
    if(chartHasData){
      if(!referenceMode){
        const yRow=metric?.[1]?.[0];
        const yKind=yRow?kindBadge(yRow)[1]:"";
        const candidates=view.xMetric?points.map(point=>({name:point.name,x:point.x,y:point.y})):null;
        let description;
        if(view.xMetric){
          const xRow=metricGroups.find(([key])=>key===view.xMetric)?.[1]?.[0];
          const metricName=row=>String(row?.metric||"Metric").split(" · ")[0];
          const sections=points.map(point=>point.name.split(" · "));
          const sharedName=sections.length&&sections.every(parts=>parts[0]===sections[0][0])?sections[0][0]:"";
          const candidateScope=sharedName?sharedName+" · ":"";
          description=[
            metricName(yRow)+" vs. "+metricName(xRow),
            candidateScope+"Y "+yKind+" · X "+(xRow?kindBadge(xRow)[1]:"metric"),
            by("plotInfo").textContent,
            "Full source records and conditions · Records / Results CSV",
          ];
        }else{
          const selectedMetric=metric?metricLabel(yRow)+" · "+yKind:by("metric").selectedOptions[0]?.text;
          description=[selectedMetric,boxMode?"Individual readings by replicate set · linear quartiles · min–max whiskers":by("measureView").selectedOptions[0]?.text,
            by("plotInfo").textContent,yRow?.conditions,yRow?.source,"Full source records · Results CSV"];
        }
        renderedPlot={traces,layout,session,version,description:description.filter(Boolean),reference:false,
          scatter:Boolean(view.xMetric),candidates};
      }
      by("exportPlot").disabled=false;
    }
    by("exportComparison").disabled=referenceMode||!comparison;
    bindCandidateMarkers(box,session,version,data=>{
      if(!Array.isArray(data))return null;
      if(referenceMode)return data[0]==="candidate"?{candidate:data[1],component:data[2]}:null;
      return {candidate:data[0],component:data[1],feature:data[4],coordinateComponent:data[5]};
    });
  });
}
async function savePlot(){
  const snapshot=renderedPlot;
  if(!snapshot)return;
  const featureLabelPositions=candidates=>{
    const width=890,height=400,gap=6,labelHeight=12;
    const xs=candidates.map(candidate=>candidate.x),ys=candidates.map(candidate=>candidate.y);
    const xMin=Math.min(...xs),xMax=Math.max(...xs),yMin=Math.min(...ys),yMax=Math.max(...ys);
    const xPad=(xMax-xMin||1)*.08,yPad=(yMax-yMin||1)*.08;
    const points=candidates.map(candidate=>({
      x:(candidate.x-xMin+xPad)/(xMax-xMin+2*xPad)*width,
      y:(yMax-candidate.y+yPad)/(yMax-yMin+2*yPad)*height,
    }));
    const choices=[
      ["top center",(x,y,w)=>({x0:x-w/2,x1:x+w/2,y0:y-labelHeight-gap,y1:y-gap})],
      ["bottom center",(x,y,w)=>({x0:x-w/2,x1:x+w/2,y0:y+gap,y1:y+gap+labelHeight})],
      ["middle left",(x,y,w)=>({x0:x-w-gap,x1:x-gap,y0:y-labelHeight/2,y1:y+labelHeight/2})],
      ["middle right",(x,y,w)=>({x0:x+gap,x1:x+gap+w,y0:y-labelHeight/2,y1:y+labelHeight/2})],
      ["top left",(x,y,w)=>({x0:x-w-gap,x1:x-gap,y0:y-labelHeight-gap,y1:y-gap})],
      ["top right",(x,y,w)=>({x0:x+gap,x1:x+gap+w,y0:y-labelHeight-gap,y1:y-gap})],
      ["bottom left",(x,y,w)=>({x0:x-w-gap,x1:x-gap,y0:y+gap,y1:y+gap+labelHeight})],
      ["bottom right",(x,y,w)=>({x0:x+gap,x1:x+gap+w,y0:y+gap,y1:y+gap+labelHeight})],
    ];
    const neighbours=points.map((point,index)=>points.reduce((count,other,otherIndex)=>
      count+(index!==otherIndex&&Math.hypot(point.x-other.x,point.y-other.y)<34?1:0),0));
    const order=points.map((_,index)=>index).sort((a,b)=>neighbours[b]-neighbours[a]||a-b);
    const boxes=[],positions=Array(candidates.length);
    for(const index of order){
      const point=points[index],textWidth=String(index+1).length*7+2;
      let best=null;
      for(const [position,rectangle] of choices){
        const box=rectangle(point.x,point.y,textWidth);
        let score=0;
        for(const placed of boxes){
          const overlapX=Math.max(0,Math.min(box.x1,placed.x1)-Math.max(box.x0,placed.x0));
          const overlapY=Math.max(0,Math.min(box.y1,placed.y1)-Math.max(box.y0,placed.y0));
          score+=overlapX*overlapY*4;
        }
        score+=Math.max(0,-box.x0,box.x1-width, -box.y0,box.y1-height)*1000;
        for(let otherIndex=0;otherIndex<points.length;otherIndex++){
          if(otherIndex===index)continue;
          const other=points[otherIndex];
          if(other.x>=box.x0-3&&other.x<=box.x1+3&&other.y>=box.y0-3&&other.y<=box.y1+3)score+=24;
        }
        if(!best||score<best.score)best={position,box,score};
      }
      positions[index]=best.position;boxes.push(best.box);
    }
    return positions;
  };
  const wrap=(value,width=90)=>{
    const words=String(value).split(/\s+/), lines=[];let line="";
    for(const word of words){
      if(line&&line.length+1+word.length>width){lines.push(line);line=word;}
      else line+=(line?" ":"")+word;
    }
    if(line)lines.push(line);
    return lines;
  };
  const candidateSummary=snapshot.scatter
    ?snapshot.featureSpace
      ?snapshot.candidates?.length>12?"Candidate labels hidden above 12 markers; see Project.":
        "Candidate key · "+snapshot.candidates.map((candidate,index)=>(index+1)+" = "+candidate.name).join(" · ")
      :snapshot.candidates?.length>12?"Candidate labels hidden above 12 markers; use Results CSV.":""
    :snapshot.candidates?.length<=24&&snapshot.candidates.length?
      "Candidates · "+snapshot.candidates.map(candidate=>candidate.name+" ("+candidate.value+")").join(" · "):
      snapshot.candidates?.length>24?"Candidate labels hidden above 24 markers; export the comparison workbook.":"";
  const groupMembership=[];
  if(snapshot.featureSpace&&snapshot.clustering&&snapshot.candidates?.length<=12){
    const groups=new Map();
    for(const [index,candidate] of snapshot.candidates.entries()){
      if(!groups.has(candidate.group))groups.set(candidate.group,[]);
      groups.get(candidate.group).push(String(index+1));
    }
    for(const [group,candidates] of [...groups.entries()].sort((a,b)=>a[0]-b[0]))
      groupMembership.push(`Group ${group} = candidates ${candidates.join(", ")}`);
  }
  const exportDescription=snapshot.featureSpace?[
    snapshot.description[0],snapshot.description[1],"Features · "+snapshot.description[2],
    "Mean-centered sample-SD z-scores; listwise complete; no imputation; marker shape=candidate measurement status.",
    snapshot.description[5],snapshot.description[6],
    ...(groupMembership.length?["Ward group membership · "+groupMembership.join("; ")]:[]),
    snapshot.description[7].replace(" candidates excluded for missing or ambiguous feature values.",
      " excluded for missing/ambiguous feature values")+"; PC signs are arbitrary.",
  ]:snapshot.description;
  const lines=[...exportDescription,...(candidateSummary?[candidateSummary]:[])]
    .flatMap(line=>wrap(line,snapshot.featureSpace?160:90)).map(safeLabel);
  const top=24+16*lines.length, bottom=snapshot.layout.margin?.b||40;
  const plotHeight=600-top-bottom;
  const annotations=lines.map((text,index)=>({xref:"paper",yref:"paper",x:0.01,
    y:1+(top-(20+16*index))/plotHeight,
    yanchor:"top",showarrow:false,align:"left",text,
    font:{size:index===0?13:9,color:snapshot.layout.font?.color||themeColor("--ink")}}));
  const layout={...snapshot.layout,margin:{...snapshot.layout.margin,t:top},
    annotations:[...(snapshot.layout.annotations||[]),...annotations]};
  const traces=structuredClone(snapshot.traces);
  const candidateTrace=snapshot.scatter
    ?traces.find(trace=>trace.type==="scatter"&&trace.mode==="markers"&&trace.x?.length===snapshot.candidates?.length)
    :snapshot.reference?traces.find(trace=>trace.name==="Candidates"):null;
  if(candidateTrace&&snapshot.scatter&&snapshot.candidates.length<=12){
    candidateTrace.mode="markers+text";
    if(snapshot.featureSpace){
      candidateTrace.text=snapshot.candidates.map((_,index)=>String(index+1));
      candidateTrace.textposition=featureLabelPositions(snapshot.candidates);
      candidateTrace.textfont={size:8,color:snapshot.layout.font?.color||themeColor("--ink")};
    }else{
      const parts=snapshot.candidates.map(candidate=>candidate.name.split(" · "));
      const shared=parts.length&&parts.every(item=>item[0]===parts[0][0]);
      candidateTrace.text=parts.map(item=>shared&&item.length>1?item.slice(1).join(" · "):item.join(" · "));
      candidateTrace.textposition=snapshot.candidates.map((_,index)=>index%2?"bottom center":"top center");
      candidateTrace.textfont={size:10};
    }
    candidateTrace.cliponaxis=false;
  }else if(candidateTrace&&snapshot.reference&&snapshot.candidates.length<=24){
    candidateTrace.mode="markers+text";
    candidateTrace.text=snapshot.candidates.map(candidate=>candidate.name);
    candidateTrace.textposition="top center";
    candidateTrace.textfont={size:10};
    candidateTrace.cliponaxis=false;
  }
  const png=await Plotly.toImage({data:traces,layout},{format:"png",width:960,height:600,scale:2});
  if(snapshot.version!==plotTicket)throw new Error("The plot changed. Save the current view again.");
  if(await api().export_plot(snapshot.session,png))msg("Plot image saved.");
}
function resetPreview(){
  packet=null;by("preview").replaceChildren();by("confirm").hidden=true;by("importError").textContent="";
}
function clearAiWorkbook(){
  const token=aiWorkbook?.token;
  aiWorkbook=null;
  const panel=by("aiWorkbookMapping");
  if(panel){panel.replaceChildren();panel.hidden=true;}
  if(token&&window.pywebview?.api)api().ai_cancel_workbook(token).catch(()=>{});
}
async function openAiWorkbook(){
  resetPreview();clearAiWorkbook();
  const selected=await api().ai_open_workbook(project.session);
  if(!selected)return;
  aiWorkbook={...selected,proposal:null,sheet:selected.sheets[0],mode:null,headerRow:null,columns:{}};
  const panel=by("aiWorkbookMapping");panel.hidden=false;panel.replaceChildren();
  panel.append(node("h3","Map a local Excel worksheet"),node("p",selected.filename+
    " · Up to 12 non-empty rows from the first 20 worksheet rows are sent to your connected local model. No records are saved until you review and confirm."));
  const label=node("label","Worksheet "),sheet=node("select");sheet.id="aiWorkbookSheet";
  for(const name of selected.sheets)sheet.add(opt(name,name));
  label.append(sheet);panel.append(label);
  const suggest=node("button","Suggest column mapping");suggest.type="button";suggest.id="aiWorkbookSuggest";
  panel.append(suggest,node("output",""));
  suggest.addEventListener("click",()=>suggestAiWorkbook().catch(report));
}
async function suggestAiWorkbook(){
  if(!aiWorkbook)return;
  const button=by("aiWorkbookSuggest"),output=by("aiWorkbookMapping").querySelector("output");
  button.disabled=true;output.textContent="Reading a small worksheet sample with the local model…";
  try{
    aiWorkbook.sheet=by("aiWorkbookSheet").value;
    const result=await api().ai_suggest_workbook(project.session,aiWorkbook.token,aiWorkbook.sheet);
    aiWorkbook.proposal=result;aiWorkbook.mode=result.mode;aiWorkbook.headerRow=result.header_row;
    aiWorkbook.columns={...result.columns};renderAiWorkbookMapping();
  }finally{button.disabled=false;}
}
function renderAiWorkbookMapping(){
  if(!aiWorkbook)return;
  const proposal=aiWorkbook.proposal,panel=by("aiWorkbookMapping");
  panel.replaceChildren(node("h3",proposal?"Review the proposed mapping":"Map a local Excel worksheet"),node("p",
    "Select one worksheet. Up to 12 non-empty rows from its first 20 rows are sent to the connected local model. No records are saved until you review and confirm."));
  const sheetLabel=node("label","Worksheet "),sheet=node("select");sheet.id="aiWorkbookSheet";
  for(const name of aiWorkbook.sheets)sheet.add(opt(name,name));sheet.value=aiWorkbook.sheet;
  sheet.addEventListener("change",()=>{aiWorkbook.sheet=sheet.value;aiWorkbook.proposal=null;renderAiWorkbookMapping();});
  const suggest=node("button",proposal?"Suggest mapping again":"Suggest column mapping");suggest.type="button";suggest.id="aiWorkbookSuggest";
  suggest.addEventListener("click",()=>suggestAiWorkbook().catch(report));
  sheetLabel.append(sheet);const suggestionStatus=node("output","");
  panel.append(sheetLabel,suggest,suggestionStatus);
  if(!proposal)return;
  panel.append(node("p","AI proposes source headings only. Review the mapping and sample, then inspect every normalized record before saving."));
  const typeLabel=node("label","Import type "),type=node("select");type.id="aiWorkbookMode";
  type.append(opt("Sequences","sequence"),opt("Measurements","observation"));type.value=aiWorkbook.mode;
  type.addEventListener("change",()=>{aiWorkbook.mode=type.value;aiWorkbook.columns={};renderAiWorkbookMapping();});typeLabel.append(type);panel.append(typeLabel);
  const headerLabel=node("label","Header row "),header=node("select");header.id="aiWorkbookHeaderRow";
  for(const row of proposal.sample)header.add(opt("Row "+row.row+" · "+row.cells.filter(Boolean).slice(0,5).join(" | "),String(row.row)));
  header.value=String(aiWorkbook.headerRow??proposal.header_row);headerLabel.append(header);panel.append(headerLabel);
  const mode=aiWorkbook.mode,fields=mode==="sequence"
    ? [["candidate","Candidate",true],["component","Component",true],["kind","Molecule type",false],["sequence","Sequence",true]]
    : [["candidate","Candidate",true],["metric","Metric",true],["value","Value",true],["unit","Unit",true],
      ["kind","Measurement kind",false],["sample","Sample",false],["conditions","Conditions",false],
      ["source","Source",true],["event_time","Event time",false],["replicate_set","Replicate set",false],
      ["statistic","Record statistic",false],["error_type","Error type",false],["error","Error",false],["n","Count (n)",false]];
  const grid=node("div");grid.className="ai-workbook-fields";
  const headers=proposal.sample.find(row=>row.row===Number(header.value))?.cells||[];
  const names=headers.map((value,index)=>String(value||"").trim()||"Column "+(index+1));
  for(const [key,title,required] of fields){
    const label=node("label",title+(required?" *":"")),select=node("select");select.dataset.aiField=key;
    select.append(opt("Not mapped", ""));
    for(const name of names)select.add(opt(name,name));
    const suggested=aiWorkbook.columns[key]||"";
    if(suggested&&names.includes(suggested))select.value=suggested;
    select.addEventListener("change",()=>{if(select.value)aiWorkbook.columns[key]=select.value;else delete aiWorkbook.columns[key];});
    label.append(select);grid.append(label);
  }
  panel.append(grid);
  const kindSelect=node("select");kindSelect.id="aiWorkbookKindDefault";
  kindSelect.append(opt("Choose only if no type column is mapped", ""));
  const kindOptions=mode==="sequence"?[["Protein (AA)","AA"],["DNA","DNA"]]:[
    ["Measured","Measured"],["Computed","Computed"],["Reference measured","Reference measured"],
    ["Reference computed","Reference computed"]];
  for(const [label,value] of kindOptions)kindSelect.add(opt(label,value));
  const kindLabel=node("label",mode==="sequence"?"Explicit type for every row without a type column ":
    "Explicit measurement kind for every row without a kind column ");kindLabel.append(kindSelect);panel.append(kindLabel);
  const statisticSelect=node("select");statisticSelect.id="aiWorkbookStatisticDefault";
  statisticSelect.append(opt("Choose only if detail columns are mapped without a statistic column", ""),
    opt("Individual", "Individual"),opt("Mean", "Mean"),opt("Reported (statistic not stated)", "Reported"));
  const statisticLabel=node("label","Explicit record statistic fallback ");statisticLabel.append(statisticSelect);
  if(mode==="observation")panel.append(statisticLabel);
  const sampleTable=node("table"),thead=node("tr");thead.append(node("th","Excel row"));
  for(const name of names)thead.append(node("th",name));sampleTable.append(thead);
  for(const row of proposal.sample){const tr=node("tr");tr.append(node("th",String(row.row)));
    for(let i=0;i<names.length;i++)tr.append(node("td",row.cells[i]||""));sampleTable.append(tr);}
  const sampleDetails=node("details"),summary=node("summary","Local sample for mapping · "+aiWorkbook.sheet);
  sampleDetails.append(summary,sampleTable);panel.append(sampleDetails);
  panel.append(node("small","* Required source fields. Blank values stay blank; invalid rows stop the import. The original workbook is kept as the source."));
  const review=node("button","Review mapped records");review.type="button";review.id="aiWorkbookReview";
  review.addEventListener("click",()=>reviewAiWorkbook().catch(report));panel.append(review);
  header.addEventListener("change",()=>{
    aiWorkbook.headerRow=Number(header.value);aiWorkbook.columns={};renderAiWorkbookMapping();
  });
}
async function reviewAiWorkbook(){
  if(!aiWorkbook?.proposal)return;
  const result=await api().ai_preview_workbook(project.session,aiWorkbook.token,
    aiWorkbook.sheet,Number(by("aiWorkbookHeaderRow").value),by("aiWorkbookMode").value,aiWorkbook.columns,
    by("aiWorkbookKindDefault").value,by("aiWorkbookStatisticDefault")?.value||"");
  aiWorkbook=null;by("aiWorkbookMapping").replaceChildren();by("aiWorkbookMapping").hidden=true;
  renderPreview(result);
}
function featureSpans(feature){
  return feature.parts.map(([start,end,strand])=>{
    const direction=strand===1?" (+)":strand===-1?" (−)":
      feature.snapgene_direction==="both"?" (both directions)":
      feature.snapgene_direction==="unspecified"?" (direction unspecified)":"";
    return start+"–"+end+direction;
  });
}
function featureCaption(feature){
  const type=String(feature.type||"Feature").trim();
  const label=String(feature.label||type).trim();
  const raw=feature.notes??feature.qualifiers?.note??[];
  const notes=(Array.isArray(raw)?raw:[raw]).map(value=>String(value).trim()).filter(Boolean);
  if(label===type&&notes.length)return label+" · "+notes.join("; ");
  return label===type?label:label+" · "+type;
}
function entryFields(){
  const fields=by("measurementFields");
  fields.replaceChildren();
  const selected=selectedComponent()?.candidate;
  for(const [key,title,choices] of [
    ["candidate","Candidate",project.candidates.map(c=>c.label)],["metric","Metric"],["value","Value"],
    ["unit","Unit"],["kind","Kind",["Measured","Reference measured"]],["sample","Sample"],["conditions","Conditions"],
    ["source","Source"],["event_time","Event time with UTC offset"],["replicate_set","Replicate set"],
    ["statistic","Record",["Individual","Mean","Reported"]],["error_type","Error definition",["","SD","SEM"]],["error","Error"],["n","Count (n)"]]){
    const label=node("label",title), control=node(choices?"select":"input");
    if(choices)for(const x of choices){
      const caption=key==="statistic"&&x==="Reported"?"Reported value (statistic not stated)":x||"Unknown";
      control.append(opt(caption,x));
    }
    if(key==="candidate"&&selected)control.value=owner(selected);
    control.name=key;label.append(control);fields.append(label);
  }
}
async function chooseFile(){
  resetPreview();clearAiWorkbook();
  const result=await api().preview(project.session,by("inputKind").value,view.component,view.model);
  renderPreview(result);
}
function openImport(kind=by("inputKind").value){
  resetPreview();clearAiWorkbook();by("inputKind").value=kind;entryFields();by("manualEntry").open=false;
  syncImportEntry(kind);
  by("measurementText").value="";by("importDialog").showModal();
}
function syncImportEntry(kind=by("inputKind").value){
  const positionMetrics=kind==="Position metrics"||kind==="Structure position metrics";
  const structurePositionMetrics=kind==="Structure position metrics";
  by("manualEntry").hidden=["Structure","Reference"].includes(kind);
  by("measurementFields").hidden=positionMetrics;
  by("reviewEntry").hidden=positionMetrics;
  by("measurementPasteLabel").textContent=positionMetrics
    ? structurePositionMetrics
      ? "Paste author coordinates: chain, residue_number, insertion_code, symbol, metric, value, unit, conditions, source. Use '.' for a blank chain or insertion code."
      : "Paste tab-separated columns: position, symbol, metric, value, unit, conditions, source. Positions start at 1."
    : "Paste a tab-separated table with column headings";
  by("reviewPaste").textContent=positionMetrics?"Review position track":"Review table";
  by("measurementText").placeholder=positionMetrics
    ? structurePositionMetrics
      ? "chain\tresidue_number\tinsertion_code\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\nH\t52\tA\tN\tpLDDT\t88\tconfidence\tmodel v1\tExternal predictor v1"
      : "position\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n1\tA\tSAP\t0.25\tscore\tchain H; pH 7.4\tExternal tool 1.2"
    : "";
}
async function reviewMeasurement(paste){
  resetPreview();
  const content=paste?by("measurementText").value:Object.fromEntries(
    [...by("measurementFields").querySelectorAll("[name]")].map(el=>[el.name,el.value]));
  const kind=by("inputKind").value;
  const result=kind==="Position metrics"
    ? await api().preview_position_metrics(project.session,view.component,content)
    : kind==="Structure position metrics"
      ? await api().preview_structure_position_metrics(project.session,view.component,view.model,content)
      : await api().preview_measurements(project.session,content);
  by("manualEntry").open=false;
  renderPreview(result);
}
function renderPreview(result){
  if(!result)return;
  packet=result;const box=by("preview");box.append(node("h3",result.filename));
  if(result.ai_mapping){
    const mapping=result.ai_mapping;
    box.append(node("h4","AI-assisted mapping · review before saving"),node("p",mapping.sheet+
      " · Header row "+mapping.header_row+" · "+(mapping.mode==="sequence"?"sequence records":"measurement records")+
      " · Original source SHA-256 "+mapping.source_sha256));
    const table=node("table"),head=node("tr");head.append(node("th","Project field"),node("th","Excel heading"));table.append(head);
    for(const [key,value] of Object.entries(mapping.columns)){
      const row=node("tr");row.append(node("td",key.replaceAll("_"," ")),node("td",value));table.append(row);
    }
    if(mapping.kind_default)box.append(node("p","Explicit fallback type: "+mapping.kind_default));
    if(mapping.statistic_default)box.append(node("p","Explicit fallback statistic: "+mapping.statistic_default));
    box.append(table);
  }
  if(result.mode==="reference"){
    const source=result.dataset;
    for(const [label,value] of [["Dataset",source.title],["Version",source.version],["Citation",source.citation],
      ["Population",source.population],["Source",source.source_url],["License",source.license+" · "+source.license_url],
      ["Source SHA-256",source.source_sha256||"Not supplied"],["Imported package SHA-256",result.sha]])
      box.append(node("p",label+" · "+value));
    const table=node("table"),head=node("tr");
    for(const label of ["Distribution","Metric","Unit","Kind","Region","Conditions","Numeric / total","Missing"])head.append(node("th",label));
    table.append(head);
    for(const d of result.distributions){const row=node("tr");
      for(const value of [d.label,d.metric,d.unit,d.kind,d.region,d.conditions,d.n+" / "+d.members,d.missing])row.append(node("td",value??"—"));
      table.append(row);
    }
    box.append(table);by("confirm").hidden=false;return;
  }
  if(result.mode==="structure"){
    const chains=node("select");chains.id="assignChain";chains.append(opt("Unmapped coordinates",""),...result.chains.map(c=>opt("Confirm exact sequence · chain "+c,c)));
    const origin=node("select");origin.id="origin";for(const s of ["Unknown","Experimental","Predicted","Reference"])origin.append(opt(s,s));
    box.append(node("label","Sequence mapping "),chains,node("label"," Origin "),origin);
  }else if(result.mode==="position_metrics"||result.mode==="structure_position_metrics"){
    const target=result.target;
    box.append(node("p",target.candidate+" / "+target.component+" · "+target.kind+" · "+target.length+" positions"));
    if(result.mode==="structure_position_metrics")box.append(node("p","Selected structure · "+target.structure+
      " · chain "+target.chain+" · "+target.origin+" · coordinate SHA-256 "+target.coordinate_hash));
    const tracks=node("table"),trackHead=node("tr");
    for(const label of ["Metric","Unit","Conditions","Source","Positions","Missing","Range"])trackHead.append(node("th",label));
    tracks.append(trackHead);
    for(const item of result.tracks){
      const tr=node("tr");
      for(const value of [item.metric,item.unit,item.conditions,item.source,item.rows,item.missing,item.first+"–"+item.last])tr.append(node("td",String(value)));
      tracks.append(tr);
    }
    box.append(tracks);
    const preview=node("table"),head=node("tr");
    const columns=result.mode==="structure_position_metrics"
      ? ["Row","Chain","Author residue","Insertion code","Sequence position","Symbol","Metric","Value","Unit"]
      : ["Row","Position","Symbol","Metric","Value","Unit"];
    for(const label of columns)head.append(node("th",label));
    preview.append(head);
    for(const row of result.records){
      const tr=node("tr");
      const values=result.mode==="structure_position_metrics"
        ? [row.row_no,row.chain.trim()||"(blank)",row.residue_number,row.insertion_code||"(blank)",row.position,row.symbol,row.metric,row.value??"Missing",row.unit]
        : [row.row_no,row.position,row.symbol,row.metric,row.value??"Missing",row.unit];
      for(const value of values)tr.append(node("td",String(value)));
      preview.append(tr);
    }
    box.append(preview);
    if(result.record_count>result.records.length)box.append(node("p","Showing "+result.records.length+" of "+result.record_count+" rows. The source file is retained in the project."));
    by("confirm").hidden=false;return;
  }else{
    const table=node("table"),head=node("tr");table.dataset.recordPreview="true";
    const seq=result.mode==="sequence";
    const obsKeys=result.mode==="structure_metrics"?["metric","value","unit","region","conditions","source"]:
      ["candidate","metric","value","unit","kind","sample","conditions","source","event_time"];
    if(result.target)box.append(node("p",owner(selectedComponent().candidate)+" / "+selectedComponent().label+
      " · "+result.target.filename+" · "+result.target.origin+" · "+(result.target.chain?"Chain "+result.target.chain:"Unmapped")));
    if(!seq&&result.records.some(r=>"statistic" in r))obsKeys.push("replicate_set","statistic","error_type","error","n");
    const sequenceKeys=seq?(result.ai_mapping?["Excel row","Candidate key","Component label","Type","Length","Sequence / annotations"]:
      ["Candidate key","Component label","Type","Length","Sequence / annotations"]):null;
    if(!seq&&result.ai_mapping)obsKeys.unshift("row_no");
    for(const label of seq?sequenceKeys:obsKeys.map(k=>k==="row_no"?"Excel row":k[0].toUpperCase()+k.slice(1).replaceAll("_"," ")))head.append(node("th",label));
    table.append(head);
    for(const r of result.records){
      const tr=node("tr");
      if(seq){
        if(result.ai_mapping)tr.append(node("td",r.row_no));
        for(const k of ["candidate","component"]){const td=node("td"),input=node("input");input.value=r[k];input.dataset.field=k;input.setAttribute("aria-label",k);td.append(input);tr.append(td);}
        tr.append(node("td",r.kind),node("td",r.size));const td=node("td"),details=node("details");
        details.append(node("summary","Sequence · "+r.features+" features"),node("pre",r.sequence));
        for(const f of r.annotations){
          const spans=featureSpans(f);
          details.append(node("p",featureCaption(f)+" · "+(spans.join(", ")||"coordinates unavailable")));
          if(f.type==="CDS")details.append(node("p",f.issue||(f.translation?
            "Translation · "+f.translation.length+" aa · "+f.translation:"Codon correspondence unavailable.")));
        }
        td.append(details);tr.append(td);
      }else for(const k of obsKeys)tr.append(node("td",r[k]??"Missing"));
      table.append(tr);
    }
    box.append(table);
  }
  by("confirm").hidden=false;
}
action("exploreWorkspace", () => api().explore());
action("exploreSelection", () => {
  if (!project || view.model == null || !coordinates) throw Error("Select a structure and a mapped residue first.");
  return api().explore(project.session, view.component, view.model, view.position);
});
action("openExampleAsProject", async () => {
  const select = by("atlasEntry");
  select.replaceChildren();
  const groups = new Map();
  for (const entry of await api().structure_examples()) {
    if (!groups.has(entry.group)) {
      const group = document.createElement("optgroup");
      group.label = entry.group;
      groups.set(entry.group, group);
      select.append(group);
    }
    groups.get(entry.group).append(new Option(entry.id + " · " + entry.title, entry.id));
  }
  by("atlasDialog").showModal();
});
action("atlasCreate", async () => {
  const button = by("atlasCreate");
  button.disabled = true;
  try {
    await pendingSave;
    const data = await api().open_example_as_project(by("atlasEntry").value);
    if (data) {
      by("atlasDialog").close();
      await setProject(data);
    }
  } finally {
    button.disabled = false;
  }
});
action("projectTitle",()=>openProject("example"));action("newProject",()=>openProject("new"));action("openProject",()=>openProject("open"));action("example",()=>openProject("example"));
action("filter",drawTree,"input");action("metric",()=>{view.metric=by("metric").value;view.includeConditionMismatch=false;const axes=prepareAxes();drawTree();drawPlot();return Promise.all([axes,save()]);},"change");
action("xMetric",()=>{view.xMetric=by("xMetric").value;if(view.xMetric)view.plotStyle="bar";const result=refreshComparison();drawTree();drawPlot();return Promise.all([result,save()]);},"change");
action("exportComparison",async()=>{if(comparison && await api().export_comparison(project.session,comparison.token))msg("Comparison workbook exported.");});
action("exportPlot",savePlot);
action("exportSequence",saveSequenceDiagram);
action("measureView",()=>{view.measureView=by("measureView").value;drawPlot();return save();},"change");
action("plotBars",()=>{view.plotBars=!view.plotBars;drawPlot();return save();});
for(const [id,style] of [["plotStyleBar","bar"],["plotStyleBox","box"],["plotStyleDist","dist"],["plotStyleProfile","profile"]])
  action(id,()=>{
    const leavingProfile=view.plotStyle==="profile"&&style!=="profile";
    view.plotStyle=style;view.featureSpace=false;
    if(style!=="bar"&&view.xMetric){view.xMetric="";by("xMetric").value="";comparison=null;}
    if(leavingProfile){const restored=refreshReference();return Promise.all([restored,save()]);}
    drawPlot();return save();
  });
action("profileScopeTap",()=>{view.profileScope="tap";drawPlot();return save();});
action("profileScopeAll",()=>{view.profileScope="all";drawPlot();return save();});
action("featureSpaceToggle",()=>{view.featureSpace=!view.featureSpace;drawPlot();return save();});
action("cdrFeatureScheme",()=>{view.featureSpaceCdrScheme=by("cdrFeatureScheme").value;return save();},"change");
action("cdrFeatureChain",()=>{view.featureSpaceCdrChain=by("cdrFeatureChain").value;return save();},"change");
action("cdrFeatureRegion",()=>{view.featureSpaceCdrRegion=by("cdrFeatureRegion").value;return save();},"change");
action("cdrFeatureMetric",()=>{
  view.featureSpaceCdrMetric=by("cdrFeatureMetric").value;
  by("cdrFeaturePHWrap").hidden=view.featureSpaceCdrMetric!=="charge";
  by("cdrFeatureResidueWrap").hidden=view.featureSpaceCdrMetric!=="composition";
  return save();
},"change");
action("cdrFeatureResidue",()=>{view.featureSpaceCdrResidue=by("cdrFeatureResidue").value;return save();},"change");
action("cdrFeaturePH",()=>{
  const value=by("cdrFeaturePH").value;
  view.featureSpaceCdrPH=value===""?null:Number(value);
  return save();
},"change");
action("calculateCdrFeature",calculateCdrFeature);
by("aaindexSourceFile").addEventListener("change",loadAaindexSource);
action("aaindexAccession",()=>{
  view.aaindexCdrAccession=by("aaindexAccession").value;renderAaindexEntryDetails();return save();
},"change");
action("aaindexAggregation",()=>{view.aaindexCdrAggregation=by("aaindexAggregation").value;return save();},"change");
action("aaindexCdrScheme",()=>{view.aaindexCdrScheme=by("aaindexCdrScheme").value;return save();},"change");
action("aaindexCdrChain",()=>{view.aaindexCdrChain=by("aaindexCdrChain").value;return save();},"change");
action("aaindexCdrRegion",()=>{view.aaindexCdrRegion=by("aaindexCdrRegion").value;return save();},"change");
action("calculateAaindexFeature",calculateAaindexFeature);
by("featureSpaceMeasurement").addEventListener("change",()=>{
  view.featureSpaceStatus=by("featureSpaceMeasurement").value;drawPlot();save().catch(report);
});
by("featureSpaceClusterCount").addEventListener("change",()=>{
  const value=by("featureSpaceClusterCount").value;
  view.featureSpaceClusterCount=value===""?null:Number(value);
  if(!Number.isInteger(view.featureSpaceClusterCount))view.featureSpaceClusterCount=null;
  drawPlot();save().catch(report);
});
by("featureSpaceFeatures").addEventListener("change",event=>{
  if(!event.target.matches('input[type="checkbox"]'))return;
  view.featureSpaceAxes=[...by("featureSpaceFeatures").querySelectorAll('input[type="checkbox"]:checked')]
    .map(input=>input.value);
  drawPlot();save().catch(report);
});
action("measurementDetails",showMeasurementRecords);
action("pos",()=>at(Number(by("pos").value)),"change");action("prev",()=>at(Math.max(1,view.position-sequenceWindow().width)));action("next",()=>at(Math.min(detail.seq.length,view.position+sequenceWindow().width)));
action("wholeRecord",()=>setWindow(detail.seq.length));
action("sequenceZoom",()=>setWindow(Math.round(detail.seq.length**(1-Number(by("sequenceZoom").value)/1000))),"input");
action("reference",async()=>{view.reference=by("reference").value;view.alignRecords=false;view.alignmentWindow=null;await Promise.all([readReference(),save()]);},"change");
action("model",async()=>{view.model=by("model").value;updateProperties();await Promise.all([readModel(),save()]);},"change");
action("movingModel",async()=>{
  view.overlays??={};
  view.overlays[view.model]={target:by("movingModel").value,shown:true};
  by("fitFirst").value=by("fitLast").value="";
  await Promise.all([readOverlay(),save()]);
},"change");
by("overlayRange").addEventListener("submit",event=>{
  event.preventDefault();
  const low=by("fitFirst").value,high=by("fitLast").value;
  if(Boolean(low)!==Boolean(high)){
    by("fitSummary").textContent="Enter both endpoints, or clear both to fit all paired positions.";
    return;
  }
  view.overlays[view.model].bounds=low?[Number(low),Number(high)]:null;
  Promise.all([readOverlay(),save()]).catch(report);
});
action("toggleOverlay",()=>{
  const state=view.overlays[view.model];
  state.shown=!state.shown;mountOverlay();return save();
});
action("structureLayout",()=>{
  view.overlays[view.model].layout=by("structureLayout").value;
  mountOverlay();return save();
},"change");
action("focusResidue",()=>{
  const selection=atomSelection(coordinates,view.position);
  if(selection){viewer.zoomTo({...selection,model:fixedModel});viewer.render();}
});
action("structureMetrics",showStructureValues);
action("sapContext",async()=>{
  const key=view?.model;
  if(!key)return;
  if(!view.sapContexts||typeof view.sapContexts!=="object")view.sapContexts={};
  if(!view.interfaceContexts||typeof view.interfaceContexts!=="object")view.interfaceContexts={};
  const context=by("sapContext").value;
  if(context)view.sapContexts[key]=context;else delete view.sapContexts[key];
  if(Object.hasOwn(view.interfaceContexts,key)){
    if(context)view.interfaceContexts[key]=context;else delete view.interfaceContexts[key];
  }
  const selector=by("sapContext"),calculate=by("calculateSAP"),findInterface=by("findInterfaceResidues");
  selector.disabled=true;calculate.disabled=true;findInterface.disabled=true;
  try{
    await save();
    await readModel();
  }catch(error){
    by("sapStatus").textContent=error?.message||String(error);
    report(error);
    if(view?.model===key&&coordinates?.mapping?.some(Boolean)){
      selector.disabled=false;
      calculate.disabled=detail?.kind!=="AA";
      findInterface.disabled=detail?.kind!=="AA"||!selector.value;
    }
  }
},"change");
action("calculateSAP",async()=>{
  const button=by("calculateSAP"),status=by("sapStatus"),session=project?.session;
  const component=view?.component,structureId=view?.model,token=modelTicket;
  if(!session||!component||!structureId||!coordinates?.mapping?.some(Boolean))return;
  const contextChain=by("sapContext").value||null;
  button.disabled=true;status.textContent="Calculating static SAP…";
  try{
    const result=await api().calculate_sap(session,component,structureId,contextChain);
    if(project?.session!==session||view?.component!==component||view?.model!==structureId||token!==modelTicket)return;
    activeStructureSAP={...result,component,structureId,structureHash:coordinates.hash};
    view.structureColor="sap";
    project=await api().current();
    if(project?.session!==session)return;
    prepareMetric();drawTree();drawPlot();highlight();await save();
    status.textContent=sapStatusText(result.reused?"Reused saved":"Calculated and saved",result);
  }catch(error){
    status.textContent=error?.message||String(error);
    report(error);
  }finally{
    if(token===modelTicket)button.disabled=detail?.kind!=="AA"||!coordinates?.mapping?.some(Boolean);
  }
});
action("findInterfaceResidues",async()=>{
  const button=by("findInterfaceResidues"),status=by("interfaceStatus"),session=project?.session;
  const component=view?.component,structureId=view?.model,token=modelTicket;
  const partnerChain=by("sapContext").value||null;
  if(!session||!component||!structureId||!partnerChain||!coordinates?.mapping?.some(Boolean))return;
  button.disabled=true;status.textContent="Checking observed heavy-atom distances ≤5.0 Å…";
  try{
    const result=await api().interface_contacts(session,component,structureId,partnerChain);
    if(project?.session!==session||view?.component!==component||view?.model!==structureId||token!==modelTicket)return;
    activeInterfaceContacts=result;
    view.interfaceContexts??={};view.interfaceContexts[structureId]=partnerChain;
    drawSequence();highlight();await save();
    status.textContent=interfaceStatusText(result);
  }catch(error){
    status.textContent=error?.message||String(error);
    report(error);
  }finally{
    if(token===modelTicket)button.disabled=detail?.kind!=="AA"||!coordinates?.mapping?.some(Boolean)||!by("sapContext").value;
  }
});
action("exportStructure",saveStructureImage);
action("setRepresentative",async()=>{
  const session=project.session;
  const change=await api().select_representative(session,view.component,view.model);
  if(project.session!==session)return;
  project=change;
  prepareMetric();drawTree();drawPlot();updateStructureContext(coordinates);
  await showStructureValues();
});
action("style",()=>{view.style=by("style").value;highlight();return save();},"change");action("fit",()=>{viewer.zoomTo();viewer.render();});
action("note",()=>{by("noteText").value=view.note;by("noteDialog").showModal();});
action("saveCandidateDetails",async()=>{
  const session=project?.session,candidate=by("candidateDetailsDialog").dataset.candidate;
  const metadata=Object.fromEntries(candidateMetadataInputs.map(([key,id])=>[key,by(id).value]));
  by("candidateDetailsError").textContent="";
  try{
    const updated=await api().save_candidate_metadata(session,candidate,metadata);
    if(project?.session!==session)return;
    project=updated;drawTree();by("candidateDetailsDialog").close();msg("Candidate details saved.");
  }catch(error){by("candidateDetailsError").textContent=error.message||String(error);}
});
action("bookmarks",async()=>{
  bookmarkList(await api().bookmarks(project.session));
  by("bookmarkName").value=by("bookmarkStatus").textContent="";
  by("bookmarkDialog").showModal();
});
action("addBookmark",async()=>{
  try{
    const state=structuredClone(view);
    if(viewer && coordinates)state.cameras[view.model]=viewer.getView().slice();
    bookmarkList(await api().add_bookmark(project.session,by("bookmarkName").value,state));
    by("bookmarkStatus").textContent="Observation saved.";
  }catch(error){by("bookmarkStatus").textContent=error.message||String(error);}
});
action("openBookmark",async()=>{
  await pendingSave;
  const state=await api().open_bookmark(project.session,by("bookmarkList").value);
  by("bookmarkDialog").close();
  await setProject(state);
});
action("saveNote",async()=>{view.note=by("noteText").value;await save();by("noteDialog").close();msg("Project note saved.");});
action("import",()=>openImport());action("addReference",()=>openImport("Reference"));
action("reviewEntry",()=>reviewMeasurement(false));action("reviewPaste",()=>reviewMeasurement(true));
action("inputKind",()=>{resetPreview();syncImportEntry();},"change");
action("manualEntry",resetPreview,"input");
action("chooseFile",chooseFile);
action("aiMapWorkbook",openAiWorkbook);
by("importDialog").addEventListener("close",clearAiWorkbook);
window.addEventListener("ai-local-model-state",event=>{
  const connected=event.detail?.connected===true,button=by("aiMapWorkbook");
  button.disabled=!connected;
  button.title=connected?"Use the connected loopback-only local model":"Connect a local model in Research assistant first";
});
action("saveSequenceTemplate",async()=>{if(await api().save_import_template(project.session,"sequence"))msg("Sequence import template saved.");});
action("saveMeasurementTemplate",async()=>{if(await api().save_import_template(project.session,"measurement"))msg("Measurement import template saved.");});
action("referenceDistribution",async()=>{
  if(view.plotStyle==="profile"){
    view.profileReferenceKey=by("referenceDistribution").value;
    drawPlot();
    return save();
  }
  view.referenceDistribution=by("referenceDistribution").value;view.includeConditionMismatch=false;
  by("includeConditionMismatch").checked=false;
  const result=refreshReference();await Promise.all([result,save()]);
},"change");
action("includeConditionMismatch",async()=>{
  view.includeConditionMismatch=by("includeConditionMismatch").checked;
  const result=refreshReference();await Promise.all([result,save()]);
},"change");
action("tempCompareValue",updateTemporaryMarker,"input");
action("referenceDetails",showReferenceDetails);
action("saveReferencePackage",async()=>{
  const status=by("referenceSaveStatus");
  status.textContent="";
  try{
    const token=by("saveReferencePackage").dataset.token;
    if(await api().export_reference_package(project.session,token))status.textContent="Reference file saved.";
  }catch(error){status.textContent=error?.message||String(error);}
});
action("exportReference",async()=>{
  if(referenceComparison&&await api().export_reference_comparison(project.session,referenceComparison.token))msg("Reference comparison workbook exported.");
});
action("confirm",async()=>{
  if(!packet)return;
  const importedMode=packet.mode;
  const options={};
  if(packet.mode==="sequence"){
    const previewTable=by("preview").querySelector('table[data-record-preview]');
    options.bindings=[...(previewTable?.querySelectorAll("tr")||[])].slice(1).map(tr=>
      Object.fromEntries([...tr.querySelectorAll("input")].map(el=>[el.dataset.field,el.value])));
  }
  if(packet.mode==="structure"){options.chain=by("assignChain").value||null;options.origin=by("origin").value;}
  await pendingSave;
  const data=await api().accept(project.session,packet.token,options);
  by("importDialog").close();packet=null;await setProject(data);
  msg(importedMode==="reference"?"Reference distributions registered on this device.":"Reviewed records saved.");
});
let cardSession = null;
function pcaCardCaption(){
  if(!renderedPlot?.featureSpace)throw new Error("Wait for a valid PCA plot before saving a card.");
  const series=new Map(metricGroups.map(([key,rows])=>[key,fullMetricLabel(rows[0])]));
  const labels=renderedPlot.pcaFeatures.map(fullMetricLabel);
  const excluded=renderedPlot.excludedFeatures.map(row=>"Constant · excluded · "+fullMetricLabel(row));
  const status=view.featureSpaceStatus==="__any_measured__"?"Any measured value":series.get(view.featureSpaceStatus);
  const groups=renderedPlot.clustering?.group_count;
  return ["PCA",...labels,...excluded,"Point status · "+status,groups && "Ward k="+groups].filter(Boolean).join(" / ");
}

function cardReferenceCaption(){
  if(view.featureSpace)return "";
  const picker=by("referenceDistribution"), key=picker.value;
  if(!key)return "";
  const selected=project.reference_distributions?.find(item=>item.key===key);
  const label=picker.selectedOptions[0]?.textContent;
  if(!selected)return label;
  const id=selected.hash.slice(0,12);
  const source=label.includes(id)?label:label+" · "+id;
  if(view.plotStyle==="profile")return renderedPlot?.usesReference?source:"Project range only";
  const verdict=by("tapVerdict");
  const pair=!verdict.hidden&&referenceComparison?.reference?.key===key&&
    referenceComparison.pairs?.find(row=>row.id===detail?.candidate&&row.included);
  const rank=pair&&pair.percentile!=null&&referenceComparison.conditions_match?
    "Active · "+pair.value+" "+selected.unit+" · P"+pair.percentile:"";
  if(view.plotStyle!=="dist")return rank?source+" · "+rank:"";
  if(!renderedPlot?.reference||referenceComparison?.reference?.key!==key)return "Reference paused · "+source;
  const match=referenceComparison.conditions_match;
  const condition=match?"conditions match":view.includeConditionMismatch?
    "conditions differ · values only, no percentile":"differing conditions excluded";
  const temporary=!by("tempCompareLabel").hidden?"Temporary comparison · "+by("tempCompareValue").value:"";
  return [source,condition,rank,temporary].filter(Boolean).join(" · ");
}

function cardContent() {
  const panes = ["antibodies","sequences","plots","structures"].map(id=>by(id).getBoundingClientRect());
  if (panes.some(r=>!r.width || !r.height || r.left<0 || r.top<0 ||
      r.right>innerWidth+1 || r.bottom>innerHeight+1) || document.querySelector("dialog[open]"))
    throw new Error("Show all four project panes in the main window first.");
  if (/Loading/.test(by("coordinate").textContent) || [...surfaceJobs.values()].some(job=>!job.ready))
    throw new Error("Wait for the structure to finish loading.");
  const caption = [
    project.title,
    detail && owner(detail.candidate)+" / "+detail.label,
    detail && (by("activeContext").querySelector(".studio-context-position")?.textContent || "Position "+view.position),
    activeSequenceRange() && !by("coordinate").textContent.includes("Range ") &&
      ("Sequence range "+view.sequenceRange.start+"–"+view.sequenceRange.end),
    detail?.observed_ca_only && "Sequence · observed Cα only",
    coordinates && coordinates.filename+" · "+coordinates.origin,
    reference && view.reference && project.components.some(c=>c.id===view.reference) &&
      ("Compare · "+owner(reference.candidate)+" / "+reference.label),
    movingModel && view.overlays?.[view.model]?.shown!==false &&
      ((view.overlays[view.model].layout==="parallel"?"Side by side":"Overlay")+" · "+
        by("movingModel").selectedOptions[0]?.textContent+" · "+by("fitSummary").textContent+" · Disordered Cα excluded"+
        (view.overlays[view.model].bounds?" · Sequence fit "+view.overlays[view.model].bounds.join("–"):"")),
    by("coordinate").textContent,
    view.featureSpace ? pcaCardCaption() : view.plotStyle==="profile" ? "Profile" :
      [by("metric").selectedOptions[0],view.xMetric && by("xMetric").selectedOptions[0]]
        .filter(Boolean).map((option,i)=>(view.xMetric ? (i ? "X · " : "Y · ") : "")+
          (option.title||option.textContent)).join(" / "),
    !view.featureSpace && view.plotSelection?.candidateIds?.length &&
      ("Plot selection · "+view.plotSelection.candidateIds.length+" of "+project.candidates.length),
    !view.featureSpace && by("referenceScope").textContent,
    cardReferenceCaption(),
  ].filter(Boolean).join("   |   ");
  return {session:project.session, ticket, modelTicket, plotTicket, panes, caption,
    width:innerWidth, height:innerHeight};
}
action("observationCard", async()=>{
  if (!project || cardSession) return;
  const button = by("observationCard");
  button.disabled = true;
  try {
    await pendingSave;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const state=cardContent();
    const image = new Image();
    image.src = await api().capture_workspace(state.session);
    await image.decode();
    if(JSON.stringify(state)!==JSON.stringify(cardContent()))
      throw new Error("The view changed. Open the card again.");
    const sx=image.naturalWidth/state.width, sy=image.naturalHeight/state.height;
    const left=Math.min(...state.panes.map(r=>r.left)), top=Math.min(...state.panes.map(r=>r.top));
    const width=Math.max(...state.panes.map(r=>r.right))-left;
    const height=Math.max(...state.panes.map(r=>r.bottom))-top;
    const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d");
    const font='13px "Segoe UI", sans-serif';
    ctx.font=font;
    const lines=[""];
    if (state.caption.length > 4096) throw new Error("Observation labels are too long to fit the card.");
    for(const word of state.caption.split(/(\s+)/)){
      if(ctx.measureText(lines.at(-1)+word).width>width-32){
        if(lines.at(-1))lines.push("");
        if(!word.trim())continue;
      }
      for(const char of word){
        if(ctx.measureText(lines.at(-1)+char).width>width-32)lines.push("");
        lines[lines.length-1]+=char;
      }
    }
    canvas.width=Math.ceil(width*sx);
    canvas.height=Math.ceil((height+44+lines.length*19)*sy);
    ctx.scale(sx,sy);
    ctx.fillStyle="#102635";ctx.fillRect(0,0,width,canvas.height/sy);
    for(const r of state.panes)
      ctx.drawImage(image,r.left*sx,r.top*sy,r.width*sx,r.height*sy,r.left-left,r.top-top,r.width,r.height);
    ctx.fillStyle="#7be4d3";ctx.font='bold '+font;
    ctx.fillText("Antibody Insight    /    "+new Date().toISOString().slice(0,16).replace("T"," ")+" UTC",16,height+23);
    ctx.fillStyle="#ffffff";ctx.font=font;
    lines.forEach((line,i)=>ctx.fillText(line,16,height+44+19*i));
    by("cardPreview").alt=state.caption;
    by("cardPreview").src=canvas.toDataURL("image/png");
    by("cardDialog").showModal();
    cardSession=state.session;
  } finally {button.disabled=!project;}
});
by("cardDialog").addEventListener("close",()=>{
  cardSession=null;
  by("cardPreview").removeAttribute("src");
  by("cardPreview").alt="Observation card preview";
});
action("saveCard",async()=>{
  if(!cardSession || project?.session!==cardSession)return;
  by("saveCard").disabled=true;
  try{
    if(await api().export_observation_card(cardSession,by("cardPreview").src)){
      by("cardDialog").close();
      msg("Observation card saved.");
    }
  }finally{by("saveCard").disabled=false;}
});
const pcaSnapshotFields=["featureSpace","featureSpaceAxes","featureSpaceStatus","featureSpaceClusterCount"];
const snapshotViewFields=["component","reference","alignRecords","model","position","sequenceRange","numberingScheme","style","structureColor",
  "plotStyle","measureView","metric","xMetric","referenceDistribution","profileReferenceKey",
  "profileScope","plotBars","plotSelection","includeConditionMismatch"];
action("exportSnapshot",async()=>{
  if(!project)return;
  if(view.featureSpace && !renderedPlot?.featureSpace)
    throw new Error("Wait for a valid PCA plot before sharing.");
  const state=Object.fromEntries(snapshotViewFields.filter(key=>Object.hasOwn(view,key)).map(key=>[key,view[key]]));
  state.numberingScheme=view.numberingScheme||"imgt";
  const overlay=view.overlays?.[view.model];
  if(overlay?.target && overlay.shown!==false){
    if(!movingModel||!overlayFit||by("movingModel").value!==overlay.target)
      throw new Error("Wait for the structure fit or clear the overlay before sharing.");
    const [component,model]=JSON.parse(overlay.target);
    state.overlay={component,model,layout:overlay.layout||"overlay",bounds:overlay.bounds??null};
  }
  if(view.featureSpace){
    for(const key of pcaSnapshotFields)state[key]=view[key];
    // Hidden reference overlays and matrix filters are not part of a PCA plot.
    for(const key of ["referenceDistribution","profileReferenceKey","includeConditionMismatch","plotSelection"])
      delete state[key];
  }
  const dest=await api().export_snapshot(project.session,JSON.stringify(state));
  if(dest)msg("View snapshot saved.");
});
action("importSnapshot",async()=>{
  if(!project)return;
  const session=project.session;
  const result=await api().import_snapshot(session);
  if(!result||project?.session!==session)return;
  await pendingSave;
  if(project?.session!==session)return;
  const state=result.state||{};
  for(const key of [state.referenceDistribution,state.profileReferenceKey]){
    if(key&&!project.reference_distributions.some(item=>item.key===key))
      throw new Error("Refresh the local reference catalogue before restoring this view.");
  }
  // A single-position snapshot must not inherit a local range or linked selection.
  Object.assign(view,{sequenceRange:null,alignmentWindow:null,featureSelection:null,codingLink:null});
  // A legacy snapshot has no reference selection. Never inherit a recipient's cohort.
  Object.assign(view,{referenceDistribution:"",profileReferenceKey:"",profileScope:"tap",
    includeConditionMismatch:false,plotSelection:null,matrixSelection:null,featureSpace:false,
    plotBars:true,measureView:"SD",xMetric:""});
  Object.assign(view,{alignRecords:false,reference:"",referenceSource:null,stackSequences:false});
  for(const key of snapshotViewFields)if(Object.hasOwn(state,key))view[key]=state[key];
  if(state.model){
    view.overlays??={};
    const o=state.overlay;
    if(o)view.overlays[state.model]={target:JSON.stringify([o.component,o.model]),layout:o.layout,bounds:o.bounds,shown:true};
    else delete view.overlays[state.model];
  }
  if(state.featureSpace)for(const key of pcaSnapshotFields)view[key]=state[key];
  by("tempCompareValue").value="";
  temporaryMarker=null;
  const axes=prepareMetric();
  drawTree();drawSequence();clearModel();
  await axes;
  if(project?.session!==session)return;
  if(state.component){
    await select(state.component,true,state.position);
    if(project?.session!==session||detail?.id!==state.component)return;
    if(state.sequenceRange)setSequenceRange(state.sequenceRange.start,state.sequenceRange.end,state.position);
  }
  else await drawPlot();
  await save();
  const active=by("tree").querySelector('.component-row[data-selected="true"]');
  if(active)active.scrollIntoView({block:"nearest",inline:"nearest"});
  msg(state.overlay&&!movingModel?"View restored without overlay. Check the fit and structure files.":
    "View restored from snapshot.");
});
action("export",async()=>{if(detail && await api().export_fasta(project.session,[detail.id]))msg("Selected component exported as FASTA.");});
action("exportDataCsv",async()=>{if(await api().export_data_csv(project.session))msg("Project results saved as CSV.");});
new ResizeObserver(()=>{if(viewer)viewer.resize();}).observe(by("molecule"));
new ResizeObserver(()=>{if(parallelViewer&&!by("overlayMolecule").hidden)parallelViewer.resize();}).observe(by("overlayMolecule"));
window.addEventListener("pywebviewready",async()=>{
  try{
    if (await api().explorer_available?.()) {
      by("exploreWorkspace").hidden=false;
      by("exploreSelection").hidden=false;
    }
    const data=await api().attach_window();
    detachedPaneId=data?.window_pane||null;
    nativeWindowId=data?.window_id||"main";
    await setProject(data);
  }catch(error){report(error);}
});
