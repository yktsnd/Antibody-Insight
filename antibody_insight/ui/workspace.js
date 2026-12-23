"use strict";

const paneNames={antibodies:"Antibodies",sequences:"Sequences",plots:"Plots",structures:"Structures"};
const paneColumns=[["antibodies","plots"],["sequences","structures"]];
const palette=["#137b73","#bd630b","#3769d4","#be4855","#8656bc","#326b98","#72713b","#b65284"];
let paletteProject, candidateColors, focusedPane, localPresentation={};
let matrixDrag=null,matrixPreview=null,suppressMatrixClick=false;
const projectMenuToggle=by("projectMenuToggle"),projectMenu=by("projectMenu"),projectMenuWrap=projectMenuToggle.parentElement;
function setProjectMenu(open){
  projectMenu.hidden=!open;
  projectMenuToggle.setAttribute("aria-expanded",String(open));
  if(open)projectMenu.querySelector("button:not(:disabled)")?.focus();
}
projectMenuToggle.addEventListener("click",()=>setProjectMenu(projectMenu.hidden));
projectMenu.addEventListener("click",event=>{
  if(event.target.closest("button"))setProjectMenu(false);
});
document.addEventListener("pointerdown",event=>{
  if(!projectMenuWrap.contains(event.target))setProjectMenu(false);
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!projectMenu.hidden){setProjectMenu(false);projectMenuToggle.focus();}
});

function candidateColor(id){
  if(paletteProject!==project || !candidateColors){
    paletteProject=project;
    candidateColors=new Map((project?.candidates||[]).map((c,i)=>[c.id,palette[i%palette.length]]));
  }
  return candidateColors.get(id)||palette[0];
}
function candidateSwatch(id){
  const swatch=node("span");swatch.className="candidate-swatch";
  swatch.style.backgroundColor=candidateColor(id);
  swatch.setAttribute("aria-hidden","true");
  return swatch;
}
function candidateLabelParts(label){
  const text=String(label??""),separator=text.indexOf(" · ");
  if(separator<=0||separator+3>=text.length)return {lead:text,variant:""};
  return {lead:text.slice(0,separator),variant:text.slice(separator+3)};
}
function candidateLabelView(label){
  const parts=candidateLabelParts(label);
  if(!parts.variant){
    const single=node("span",parts.lead);single.className="candidate-label-single";return single;
  }
  const labelView=node("span"),lead=node("span",parts.lead),variant=node("span",parts.variant);
  labelView.className="candidate-label";lead.className="candidate-target";variant.className="candidate-variant";
  labelView.append(lead,variant);
  return labelView;
}
function presentation(){
  return project?(view.presentation??={}):localPresentation;
}
function prepareWorkspace(){
  document.body.classList.toggle("detached-window",Boolean(detachedPaneId));
  const savedPane=presentation().maximizedPane;
  focusedPane=!detachedPaneId&&Object.hasOwn(paneNames,savedPane)&&
    !(presentation().hidden||[]).includes(savedPane)?savedPane:null;
  if(!detachedPaneId&&savedPane&&!focusedPane)delete presentation().maximizedPane;
  applyLayout();
  applyTheme();
  by("columnsMenu").disabled=!project;
  by("layoutMenu").disabled=!project||Boolean(detachedPaneId);
}
function clearFocusedPane(){
  focusedPane=null;
  if(!detachedPaneId)delete presentation().maximizedPane;
}
function applyTheme(){
  const saved=presentation().theme;
  const dark=saved?saved==="dark":matchMedia("(prefers-color-scheme:dark)").matches;
  document.documentElement.dataset.theme=dark?"dark":"light";
  const toggle=by("themeToggle");
  toggle.setAttribute("aria-pressed",String(dark));
  toggle.textContent=dark?"☀":"☾";
  toggle.title=dark?"Light theme":"Dark theme";
  for(const scene of [viewer,parallelViewer]){
    if(scene){scene.setBackgroundColor(themeColor("--molecule-bg"));scene.render();}
  }
}
function themeColor(token){
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}
function paneButton(id){
  const button=by(id).querySelector(".pane-focus");
  const active=focusedPane===id;
  button.textContent=active?"↙":"⛶";
  button.title=(active?"Restore ":"Maximize ")+paneNames[id];
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-pressed",String(active));
}
function paneWindowButton(id){
  const button=by(id).querySelector(".pane-window");
  const opened=(presentation().poppedPanes||[]).includes(id);
  const isWindow=detachedPaneId===id;
  button.textContent=isWindow?"↙":opened?"↙":"↗";
  button.title=isWindow?"Return to workspace":opened?"Close separate "+paneNames[id]+" window":"Open "+paneNames[id]+" in a window";
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-pressed",String(opened||isWindow));
  button.disabled=!project;
}
function clampSplit(value){return Math.max(22,Math.min(78,Math.round(value)));}
function applyLayout(){
  const prefs=presentation(), grid=by("workspace");
  const sequencePaneWasHidden=by("sequences").hidden;
  const hidden=new Set(prefs.hidden||[]);
  const columns=paneColumns.map(col=>col.filter(id=>!hidden.has(id))).filter(col=>col.length);
  if(focusedPane && hidden.has(focusedPane))clearFocusedPane();
  for(const id of Object.keys(paneNames)){
    by(id).hidden=detachedPaneId?id!==detachedPaneId:hidden.has(id)||Boolean(focusedPane&&id!==focusedPane);
    paneButton(id);
    paneWindowButton(id);
  }
  const widths=clampSplit(prefs.width??39), heights=clampSplit(prefs.height??44);
  const rowSplit=!detachedPaneId&&!focusedPane&&columns.some(col=>col.length===2);
  const columnSplit=!detachedPaneId&&!focusedPane&&columns.length===2;
  grid.style.gridTemplateColumns=columnSplit?`minmax(0,${widths}fr) 7px minmax(0,${100-widths}fr)`:"minmax(0,1fr)";
  grid.style.gridTemplateRows=rowSplit?`minmax(0,${heights}fr) 7px minmax(0,${100-heights}fr)`:"minmax(0,1fr)";
  if(detachedPaneId){
    by(detachedPaneId).style.gridArea="1 / 1";
  }else if(focusedPane){
    by(focusedPane).style.gridArea="1 / 1";
  }else{
    columns.forEach((items,c)=>items.forEach((id,r)=>{
      by(id).style.gridArea=`${r===0?1:3} / ${c===0?1:3} / ${items.length===1?-1:r===0?2:4}`;
    }));
  }
  by("splitColumns").hidden=!columnSplit;
  by("splitLeft").hidden=!rowSplit||columns[0]?.length!==2;
  by("splitRight").hidden=!rowSplit||columns[1]?.length!==2;
  for(const [id,value] of [["splitColumns",widths],["splitLeft",heights],["splitRight",heights]]){
    by(id).setAttribute("aria-valuemin","22");
    by(id).setAttribute("aria-valuemax","78");
    by(id).setAttribute("aria-valuenow",value);
  }
  if(sequencePaneWasHidden&&!by("sequences").hidden)
    requestAnimationFrame(()=>revealSequenceSelection());
}
function drawPaneVisibility(){
  const hidden=presentation().hidden||[], parent=by("paneVisibility");
  parent.replaceChildren();
  for(const [id,label] of Object.entries(paneNames)){
    const row=node("label"), check=node("input");check.type="checkbox";
    check.checked=!hidden.includes(id);
    check.disabled=check.checked&&hidden.length===Object.keys(paneNames).length-1;
    check.onchange=()=>{
      presentation().hidden=check.checked?hidden.filter(k=>k!==id):[...hidden,id];
      if(!check.checked&&focusedPane===id)clearFocusedPane();
      applyLayout();drawPaneVisibility();
      parent.querySelectorAll("input")[[...Object.keys(paneNames)].indexOf(id)].focus();
      save().catch(report);
    };
    row.append(check,label);parent.append(row);
  }
}
function bindSplitter(id,field){
  const control=by(id), horizontal=field==="width";
  control.onpointerdown=event=>{
    if(event.button!==0)return;
    control.setPointerCapture(event.pointerId);
  };
  control.onpointermove=event=>{
    if(!control.hasPointerCapture(event.pointerId))return;
    const rect=by("workspace").getBoundingClientRect();
    presentation()[field]=clampSplit(100*(horizontal?(event.clientX-rect.left)/rect.width:(event.clientY-rect.top)/rect.height));
    applyLayout();
  };
  control.onlostpointercapture=()=>save().catch(report);
  control.onkeydown=event=>{
    const change=horizontal?{"ArrowLeft":-3,"ArrowRight":3}:{"ArrowUp":-3,"ArrowDown":3};
    if(!change[event.key])return;
    event.preventDefault();
    presentation()[field]=clampSplit(Number(control.getAttribute("aria-valuenow"))+change[event.key]);
    applyLayout();save().catch(report);
  };
}
for(const id of Object.keys(paneNames)){
  const button=node("button");button.className="pane-focus";
  by(id).querySelector(".pane-heading").append(button);
  button.onclick=()=>{
    focusedPane=focusedPane===id?null:id;
    if(focusedPane)presentation().maximizedPane=focusedPane;
    else delete presentation().maximizedPane;
    applyLayout();save().catch(report);
  };
  const windowButton=node("button");windowButton.className="pane-window";
  by(id).querySelector(".pane-heading").append(windowButton);
  windowButton.onclick=()=>{
    if(detachedPaneId){
      api().close_pane_window(project.session,id).catch(report);
    }else if((presentation().poppedPanes||[]).includes(id)){
      api().close_pane_window(project.session,id).catch(report);
    }else{
      api().open_pane_window(project.session,id).catch(report);
    }
  };
}
bindSplitter("splitColumns","width");
bindSplitter("splitLeft","height");
bindSplitter("splitRight","height");
action("layoutMenu",()=>{drawPaneVisibility();by("layoutDialog").showModal();});
action("resetLayout",()=>{
  if(detachedPaneId)return;
  for(const key of ["width","height","hidden","maximizedPane"])delete presentation()[key];
  clearFocusedPane();applyLayout();drawPaneVisibility();return save();
});
by("plotMatrixSelection").addEventListener("click",()=>plotMatrixSelection().catch(report));
by("clearPlotMatrixSelection").addEventListener("click",()=>clearPlotMatrixSelection().catch(report));
action("themeToggle",()=>{
  presentation().theme=presentation().theme==="dark"?"light":"dark";
  applyTheme();drawPlot();if(detail)drawSequence();return save();
});

function metricColumns(){
  const known=metricGroups.map(([key])=>key);
  if(Array.isArray(view.tableColumns))return view.tableColumns.filter(key=>known.includes(key));
  return [...new Set([view.metric,view.xMetric,...known])].filter(key=>known.includes(key)).slice(0,2);
}
function matrixRange(anchor,focus){
  const rows=[...by("tree").querySelectorAll(".candidate")];
  const candidates=rows.map(row=>row.dataset.key);
  const metrics=[...by("tree").querySelectorAll(".metric-column")].map(column=>column.dataset.metric);
  const aRow=candidates.indexOf(anchor?.candidate),bRow=candidates.indexOf(focus?.candidate);
  const aColumn=metrics.indexOf(anchor?.metric),bColumn=metrics.indexOf(focus?.metric);
  if(aRow<0||bRow<0||aColumn<0||bColumn<0)return null;
  return {candidateIds:candidates.slice(Math.min(aRow,bRow),Math.max(aRow,bRow)+1),
    metricKeys:metrics.slice(Math.min(aColumn,bColumn),Math.max(aColumn,bColumn)+1),
    anchor:{...anchor},focus:{...focus}};
}
function matrixRangeAt(event){
  const target=document.elementFromPoint(event.clientX,event.clientY)?.closest(".candidate-value");
  return target&&by("tree").contains(target)?target:null;
}
function matrixContains(selection,candidate,key){
  return Boolean(selection?.candidateIds?.includes(candidate)&&selection?.metricKeys?.includes(key));
}
function paintMatrixSelection(selection=matrixPreview||view?.matrixSelection){
  for(const cell of by("tree").querySelectorAll(".candidate-value")){
    cell.setAttribute("aria-pressed",String(matrixContains(selection,cell.dataset.candidate,cell.dataset.metric)));
  }
  updateMatrixSelectionTools(selection);
}
function updateMatrixSelectionTools(selection=matrixPreview||view?.matrixSelection){
  // Keep the candidate rows stationary while pointer capture is in progress.
  if(matrixDrag)return;
  const tools=by("matrixSelectionTools"),active=view?.plotSelection;
  const hasRange=Boolean(selection?.candidateIds?.length&&selection?.metricKeys?.length);
  const hasFilter=Boolean(active?.candidateIds?.length);
  tools.hidden=!hasRange&&!hasFilter;
  by("plotMatrixSelection").hidden=!hasRange;
  by("plotMatrixSelection").disabled=!hasRange||selection.metricKeys.length>2;
  by("clearPlotMatrixSelection").hidden=!hasFilter;
  const label=hasRange?`${selection.candidateIds.length} ${selection.candidateIds.length===1?"candidate":"candidates"} · `+
    `${selection.metricKeys.length} ${selection.metricKeys.length===1?"metric":"metrics"} selected`:
    hasFilter?`${active.candidateIds.length} ${active.candidateIds.length===1?"candidate":"candidates"} in plot`:
    "Select one or two metric columns.";
  by("matrixSelectionStatus").textContent=hasRange&&selection.metricKeys.length>2?
    `${label} · Select one or two metric columns.`:label;
}
function setMatrixSelection(anchor,focus,persist=true){
  const selection=matrixRange(anchor,focus);
  if(!selection)return;
  view.matrixSelection=selection;
  matrixPreview=null;
  paintMatrixSelection(selection);
  if(persist)save().catch(report);
}
function matrixCellPointerDown(event,cell){
  if(event.button!==0)return;
  event.preventDefault();event.stopPropagation();cell.focus({preventScroll:true});
  const focus={candidate:cell.dataset.candidate,metric:cell.dataset.metric};
  const anchor=event.shiftKey&&view.matrixSelection?.anchor?view.matrixSelection.anchor:focus;
  matrixDrag={pointerId:event.pointerId,anchor,focus,cell};
  cell.setPointerCapture(event.pointerId);
  matrixPreview=matrixRange(anchor,focus);paintMatrixSelection(matrixPreview);
}
function matrixCellPointerMove(event){
  if(!matrixDrag||event.pointerId!==matrixDrag.pointerId)return;
  const target=matrixRangeAt(event);if(!target)return;
  const focus={candidate:target.dataset.candidate,metric:target.dataset.metric};
  if(focus.candidate===matrixDrag.focus.candidate&&focus.metric===matrixDrag.focus.metric)return;
  matrixDrag.focus=focus;matrixPreview=matrixRange(matrixDrag.anchor,focus);paintMatrixSelection(matrixPreview);
}
function matrixCellPointerUp(event){
  if(!matrixDrag||event.pointerId!==matrixDrag.pointerId)return;
  const target=matrixRangeAt(event);
  if(target)matrixDrag.focus={candidate:target.dataset.candidate,metric:target.dataset.metric};
  const selection=matrixRange(matrixDrag.anchor,matrixDrag.focus),cell=matrixDrag.cell;
  if(cell.hasPointerCapture(event.pointerId))cell.releasePointerCapture(event.pointerId);
  matrixDrag=null;matrixPreview=null;
  if(selection){view.matrixSelection=selection;paintMatrixSelection(selection);save().catch(report);}
  suppressMatrixClick=true;setTimeout(()=>{suppressMatrixClick=false;},0);
}
function matrixCellKeydown(event,cell){
  const move={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[event.key];
  if(!move)return;
  event.preventDefault();event.stopPropagation();
  const rows=[...by("tree").querySelectorAll(".candidate")],rowIndex=rows.findIndex(row=>row.dataset.key===cell.dataset.candidate);
  const cells=[...(rows[rowIndex]?.querySelectorAll(".candidate-value")||[])],columnIndex=cells.indexOf(cell);
  const next=rows[Math.max(0,Math.min(rows.length-1,rowIndex+move[0]))]?.querySelectorAll(".candidate-value")[Math.max(0,Math.min(cells.length-1,columnIndex+move[1]))];
  if(!next)return;
  const focus={candidate:next.dataset.candidate,metric:next.dataset.metric};
  const anchor=event.shiftKey&&view.matrixSelection?.anchor?view.matrixSelection.anchor:
    {candidate:cell.dataset.candidate,metric:cell.dataset.metric};
  setMatrixSelection(anchor,focus);next.focus({preventScroll:true});
}
async function plotMatrixSelection(){
  const selection=view?.matrixSelection;
  if(!selection?.candidateIds?.length||!selection.metricKeys?.length||selection.metricKeys.length>2)return;
  const available=new Set(metricGroups.map(([key])=>key));
  const ids=selection.candidateIds.filter(id=>project.candidates.some(candidate=>candidate.id===id));
  const keys=selection.metricKeys.filter(key=>available.has(key));
  if(!ids.length||!keys.length)return;
  view.plotSelection={candidateIds:ids,metricKeys:keys};
  view.xMetric=keys.length===2?keys[0]:"";view.metric=keys[keys.length-1];
  if(view.xMetric)view.plotStyle="bar";
  by("metric").value=view.metric;
  view.referenceDistribution="";view.includeConditionMismatch=false;
  const hidden=presentation().hidden||[];
  presentation().hidden=hidden.filter(id=>id!=="plots");clearFocusedPane();applyLayout();
  const refresh=prepareAxes();
  const current=selectedComponent();
  const target=current&&ids.includes(current.candidate)?current:candidateTarget({candidate:ids[0]});
  if(target&&target.id!==view.component)await select(target.id);
  drawTree();drawPlot();await refresh;await save();
  if(!target)return requestComponent(ids[0]);
  msg(`Plots updated for ${ids.length} selected candidates.`);
}
async function clearPlotMatrixSelection(){
  if(!view)return;
  view.plotSelection=null;view.matrixSelection=null;
  const comparison=view.xMetric?refreshComparison():Promise.resolve();
  drawTree();drawPlot();await comparison;drawPlot();await save();
  msg("Plots show all candidates.");
}
function kindBadge(row){
  if(row.kind.startsWith("Reference"))return ["REF",row.kind];
  if(row.kind==="Measured")return ["EXP","Experimental"];
  if(row.kind==="Structure computed")return ["EXT","External calculation · assigned representative structure"];
  if(row.kind==="Sequence computed"||row.kind==="RNA computed")return ["CALC","Calculated in Antibody Insight"];
  return ["CALC","Imported calculation"];
}
function columnLabel(row){
  const [badge]=kindBadge(row);
  return [row.metric,row.unit,badge,row.conditions||"Conditions unknown",row.source,row.region].filter(Boolean).join(" · ");
}
function drawColumnOptions(){
  const box=by("metricColumns");
  box.replaceChildren();
  for(const [key,[row]] of metricGroups){
    const label=node("label"), check=node("input");check.type="checkbox";check.checked=metricColumns().includes(key);
    check.onchange=()=>{
      const selected=metricColumns();
      view.tableColumns=check.checked?[...selected,key]:selected.filter(k=>k!==key);
      delete view.tablePreset;
      drawTree();drawColumnOptions();
      box.querySelectorAll("input")[metricGroups.findIndex(([k])=>key===k)].focus();
      save().catch(report);
    };
    label.append(check,columnLabel(row));box.append(label);
  }
  if(!metricGroups.length)box.append(node("p","No registered metrics"));
}
action("columnsMenu",()=>{drawColumnOptions();by("columnsDialog").showModal();});
action("resetColumns",()=>{delete view.tableColumns;delete view.tablePreset;drawColumnOptions();drawTree();return save();});

// Put the distinguishing field first when a compact label hides the difference.
function seriesDetails(row){
  if(!row)return "";
  const same=metricGroups.map(([,rows])=>rows[0]).filter(r=>r.metric===row.metric&&r.unit===row.unit);
  const fields=[["source","Source"],["conditions","Conditions"],["region","Region"],["kind","Kind"]];
  return fields.filter(([key])=>same.some(r=>(r[key]||"")!==(row[key]||"")))
    .map(([key,label])=>label+": "+(row[key]||"unknown")).join(" · ");
}
function matrixColumn(key){
  const row=metricGroups.find(([k])=>key===k)[1][0];
  const [name,...contextParts]=String(row.metric).split(" · ");
  const host=String(row.conditions||"").match(/(?:^|[;·]\s*)Host:\s*([^;·]+)/i)?.[1].trim()
    ||contextParts.find(part=>/^Host:/i.test(part))?.replace(/^Host:\s*/i,"");
  const details=contextParts.filter(part=>!/^Host:/i.test(part)&&!/^Sequence computed$/i.test(part));
  const context=[seriesDetails(row),...details,host,row.unit].filter(Boolean).join(" · ");
  const header=node("div"), plot=node("button");
  header.className="metric-column";
  header.dataset.metric=key;
  const badge=node("small",kindBadge(row)[0]);badge.className="provenance";
  badge.dataset.kind=badge.textContent;badge.title=kindBadge(row)[1];
  const title=node("span",name);title.className="metric-title";
  const titleLine=node("span");titleLine.className="metric-title-line";titleLine.append(title,badge);
  const contextLine=node("span"), contextLabel=node("span",context);
  contextLine.className="metric-context-line";contextLabel.className="metric-context";
  if(context)contextLine.append(contextLabel);
  plot.append(titleLine,contextLine);
  plot.title=columnLabel(row);
  plot.setAttribute("aria-label","Plot "+columnLabel(row));
  plot.onclick=()=>{
    if(by("plots").hidden){
      presentation().hidden=(presentation().hidden||[]).filter(id=>id!=="plots");
      clearFocusedPane();applyLayout();
    }
    by("metric").value=key;by("metric").dispatchEvent(new Event("change"));
  };
  const sort=node("button",view.tableSort?.key===key?(view.tableSort.desc?"↓":"↑"):"↕");
  sort.className="metric-sort";sort.title="Sort by "+columnLabel(row);
  sort.setAttribute("aria-label",sort.title);
  sort.onclick=()=>{
    view.tableSort={key,desc:view.tableSort?.key===key?!view.tableSort.desc:true};
    drawTree();by("tree").querySelectorAll(".metric-sort")[metricColumns().indexOf(key)]?.focus();
    save().catch(report);
  };
  header.append(plot,sort);
  return header;
}

function matrixValues(keys){
  const columns=new Map(keys.map(key=>[key,new Map()]));
  for(const row of [...project.summaries,...project.observations.filter(r=>r.statistic==="Individual"&&!r.replicate_set)]){
    if(row.component)continue;
    const column=columns.get(seriesKey(row));
    if(!column)continue;
    const list=column.get(row.candidate)||[];
    list.push(row);column.set(row.candidate,list);
  }
  return columns;
}
function componentMatrixValues(keys){
  const columns=new Map(keys.map(key=>[key,new Map()]));
  for(const row of [...project.summaries,...project.observations.filter(r=>r.statistic==="Individual"&&!r.replicate_set)]){
    if(!row.component)continue;
    const column=columns.get(seriesKey(row));
    if(!column)continue;
    const list=column.get(row.component)||[];
    list.push(row);column.set(row.component,list);
  }
  return columns;
}
function matrixValueLabel(value){
  const numeric=Number(value);
  if(numeric===0)return "0";
  return Number.isFinite(numeric)?new Intl.NumberFormat("en-US",{
    maximumSignificantDigits:12,useGrouping:false,
  }).format(numeric):String(value);
}
function matrixValueView(value,unit){
  const label=node("span",matrixValueLabel(value)+" "+unit);
  label.className="matrix-number";
  const rounded=Number(Number(value).toPrecision(3));
  label.title=String(value)+" "+unit;
  label.dataset.compact=Number.isInteger(Number(value))||rounded===Number(value)
    ?label.textContent:"≈"+rounded+" "+unit;
  return label;
}
function componentMatrixCell(rows,part,key){
  const cell=node("span");cell.className="component-value";
  cell.dataset.component=part.id;cell.dataset.metric=key;
  const valid=(rows||[]).filter(row=>row.value!=null);
  if(!valid.length){
    cell.textContent="—";
    cell.title=rows?.length?"Missing component value":"No value for this component";
  }else if(valid.length>1){
    cell.textContent=valid.length+" values";
    cell.title=valid.map(row=>[matrixValueLabel(row.value)+" "+row.unit,row.feature,row.region,
      row.conditions||"Conditions unknown",row.source,row.sample].filter(Boolean).join(" · ")).join("\n");
  }else{
    const row=valid[0];
    cell.replaceChildren(matrixValueView(row.value,row.unit));
    cell.title=[columnLabel(row),part.label,row.feature,row.region,row.conditions||"Conditions unknown",
      row.source,row.sample].filter(Boolean).join(" · ");
  }
  const name=metricGroups.find(([series])=>series===key)?.[1]?.[0]?.metric||"Metric";
  cell.setAttribute("aria-label",`${part.label}; ${name}; ${cell.textContent}`);
  return cell;
}
function matrixCell(rows,candidate,key,label){
  const cell=node("button");cell.type="button";cell.className="candidate-value";
  cell.dataset.candidate=candidate;cell.dataset.metric=key;cell.setAttribute("aria-pressed","false");
  if(!rows?.length){cell.textContent="—";cell.title="No registered value";}
  else {
    const valid=rows.filter(row=>row.value!=null);
    if(!valid.length){cell.textContent="—";cell.title="Missing value";}
    else if(valid.length>1){
      cell.textContent=String(valid.length)+" values";cell.title="Multiple records or replicate sets. Inspect Source records in Plots.";
    }else{
      const row=valid[0], basis=row.statistic==="Reported"?"Reported value":row.origin?row.origin+" mean":row.sample;
      const exactValue=String(row.value),displayValue=matrixValueLabel(row.value);
      cell.replaceChildren(matrixValueView(row.value,row.unit));
      const error=row.sd??row.sem;
      if(error!=null)cell.append(node("small"," ±"+error+" "+(row.sd!=null?"SD":"SEM")));
      const exactDetail=displayValue===exactValue?"":"Stored value: "+exactValue+" "+row.unit;
      cell.title=[columnLabel(row),basis,row.replicate_set,row.n!=null?"n="+row.n:"",exactDetail]
        .filter(Boolean).join(" · ");
      cell.dataset.exactValue=exactValue;
      cell.dataset.exactUnit=row.unit;
    }
  }
  const metric=metricGroups.find(([series])=>series===key)?.[1]?.[0]?.metric||"Metric";
  const exactDetail=cell.dataset.exactValue&&cell.title.includes("Stored value:")?
    `; stored value ${cell.dataset.exactValue} ${cell.dataset.exactUnit}`:"";
  cell.setAttribute("aria-label",`${label}; ${metric}; ${cell.textContent||"No value"}${exactDetail}`);
  cell.onpointerdown=event=>matrixCellPointerDown(event,cell);
  cell.onpointermove=matrixCellPointerMove;
  cell.onpointerup=matrixCellPointerUp;
  cell.onpointercancel=()=>{matrixDrag=null;matrixPreview=null;paintMatrixSelection();};
  cell.onclick=event=>{
    event.preventDefault();event.stopPropagation();
    if(event.detail!==0||suppressMatrixClick)return;
    const focus={candidate,metric:key};
    const anchor=event.shiftKey&&view.matrixSelection?.anchor?view.matrixSelection.anchor:focus;
    setMatrixSelection(anchor,focus);
  };
  cell.onkeydown=event=>matrixCellKeydown(event,cell);
  return cell;
}
function matrixSort(candidates,columns){
  const column=columns.get(view.tableSort?.key);
  if(!column)return candidates;
  const values=new Map([...column].flatMap(([id,rows])=>{
    const valid=rows.filter(row=>row.value!=null);
    return valid.length===1?[[id,valid[0].value]]:[];
  }));
  return [...candidates].sort((a,b)=>{
    const one=values.get(a.id), two=values.get(b.id);
    if(one==null || two==null)return Number(one==null)-Number(two==null);
    return (one-two)*(view.tableSort.desc?-1:1);
  });
}
function componentMatrixSort(parts,columns,key,desc){
  const column=columns.get(key);
  if(!column||![...column.values()].some(rows=>rows.some(row=>row.value!=null)))return parts;
  const value=part=>{
    const rows=(column.get(part.id)||[]).filter(row=>row.value!=null);
    return rows.length===1&&Number.isFinite(Number(rows[0].value))?Number(rows[0].value):null;
  };
  return [...parts].sort((a,b)=>{
    const one=value(a),two=value(b);
    if(one==null||two==null)return Number(one==null)-Number(two==null);
    return (one-two)*(desc?-1:1);
  });
}
function updateActiveContext(){
  const context=by("activeContext"), item=selectedComponent();
  context.hidden=!detail||!item;
  if(context.hidden)return;
  const position=node("span",detail.seq[view.position-1]+" "+view.position);
  position.className="sequence-position";
  const range=activeSequenceRange()||{start:view.position,end:view.position};
  const focused=view.featureSelection?.component===detail.id
    ?detail.features?.[view.featureSelection.feature]:null;
  const annotations=focused?[focused]:featuresAtRange(range);
  const badges=annotations.slice(0,2).map(feature=>{
    const evidence=featureEvidenceStatus(feature);
    const badge=node("span",(feature.label===feature.type?feature.type:feature.label+" · "+feature.type)+
      " · "+evidence.label);
    badge.className="active-feature status-"+evidence.code;badge.title=featureTooltip(feature);return badge;
  });
  if(annotations.length>2){
    const more=node("span","+"+(annotations.length-2));
    more.className="active-feature";more.title=annotations.slice(2).map(feature=>featureTooltip(feature)).join("\n\n");
    badges.push(more);
  }
  context.replaceChildren(candidateSwatch(item.candidate),node("span",owner(item.candidate)+" / "+item.label),
    position,...badges);
}
function updateStructureContext(data){
  const box=by("structureContext");
  by("structureEmpty").hidden=Boolean(data);
  box.hidden=!data;
  if(!data)return;
  const candidate=selectedComponent().candidate;
  const representative=project.representatives?.[candidate]===view.model;
  box.replaceChildren();
  const label=data.filename+" · "+data.origin+(data.resolution?" · "+data.resolution:"");
  const line=node("div");line.className="structure-role-line";
  line.append(candidateSwatch(candidate),node("span","Active · "+label));
  if(representative){
    const badge=node("strong","Rep");badge.title="Representative structure";line.append(badge);
  }
  box.append(line);
  if(movingModel&&overlayFit&&view.overlays?.[view.model]?.shown!==false){
    let target;
    try{target=project.components.find(c=>c.id===JSON.parse(view.overlays?.[view.model]?.target||"[]")[0]);}catch{}
    const compare=node("div");compare.className="structure-role-line compare-role";
    if(target)compare.append(candidateSwatch(target.candidate));
    compare.append(node("span","Compare · "+overlayFit.moving.filename+" · "+overlayFit.moving.origin));
    box.append(compare);
  }
}
function displayAxes(y,x,count){
  const box=by("axisContext");
  box.hidden=!count;
  if(!count){box.replaceChildren();return;}
  const labels=[["Y",y],...(x==="Candidate"?[]:[["X",x]])];
  box.replaceChildren(...labels.map(([role,text])=>{
    const line=node("span");line.append(node("b",role)," ",text);
    return line;
  }));
}
new ResizeObserver(()=>{
  const plot=by("plot");
  if(plot._fullLayout && plot.clientWidth && plot.clientHeight)Plotly.Plots.resize(plot).catch(report);
}).observe(by("plot"));

let motifKey, motifResult;
function updateSequenceSearch(){
  by("sequenceSearch").hidden=!detail;
  const key=project?.session+"|"+view?.component;
  if(motifKey!==key){
    motifKey=key;by("motif").value="";
    by("motifScope").value="whole";
    motifResult=null;by("matchCount").textContent="";
  }
  if(motifResult?.scope==="selection"){
    const range=activeSequenceRange(), previous=motifResult.range;
    if(!range||range.start!==previous?.start||range.end!==previous?.end){
      motifResult=null;by("matchCount").textContent="";
    }
  }
  by("previousMatch").disabled=!motifResult?.positions.length;
}
function motifIncludes(position){
  if(!motifResult?.positions.length)return false;
  const first=motifResult.positions[motifResult.index];
  const offset=(position-first+detail.seq.length)%detail.seq.length;
  return offset<motifResult.length;
}
function moveMotif(step){
  if(!detail)return;
  const field=by("motif"), query=field.value.trim().toUpperCase();
  if(!query||!/^[A-Z]+$/.test(query)){
    field.setCustomValidity("Enter the exact letters to find.");
    field.reportValidity();return;
  }
  const scope=by("motifScope").value, range=scope==="selection"?activeSequenceRange():null;
  if(scope==="selection"&&!range){
    motifResult=null;by("matchCount").textContent="Select a sequence range first.";
    by("previousMatch").disabled=true;drawSequence();return;
  }
  const scopeKey=JSON.stringify([query,scope,range?.start??null,range?.end??null]);
  if(motifResult?.key!==scopeKey){
    const sequence=detail.seq, positions=[];
    if(scope==="selection"){
      const selected=sequence.slice(range.start-1,range.end);
      for(let i=selected.indexOf(query);i>=0;i=selected.indexOf(query,i+1))positions.push(range.start+i);
    }else if(query.length<=sequence.length){
      const search=detail.topology==="circular"?sequence+sequence.slice(0,query.length-1):sequence;
      for(let i=search.indexOf(query);i>=0&&i<sequence.length;i=search.indexOf(query,i+1))positions.push(i+1);
    }
    const after=positions.findIndex(position=>position>=view.position);
    motifResult={key:scopeKey,query,positions,index:after<0?0:after,length:query.length,
      scope,range:range?{...range}:null};
  }else if(motifResult.positions.length){
    motifResult.index=(motifResult.index+step+motifResult.positions.length)%motifResult.positions.length;
  }
  const {index,positions}=motifResult;
  by("matchCount").textContent=positions.length?(index+1)+"/"+positions.length:"0 matches";
  if(!positions.length){drawSequence();return;}
  if(sequenceWindow().width>96){
    view.windowSpans??={};view.windowSpans[detail.id]=Math.min(96,detail.seq.length);
  }
  const position=positions[index];
  if(motifResult.scope==="selection"){
    clearFeatureSelectionOutside({start:position,end:position});
    view.position=position;view.alignmentWindow=null;
    if(view.codingLink)view.codingLink.sourceRange=null;
    view.sequenceRange={component:detail.id,...motifResult.range};
    drawSequence();highlight();save(residueViewFields).catch(report);
  }else at(position);
}
by("sequenceSearch").onsubmit=event=>{event.preventDefault();moveMotif(1);};
by("motif").oninput=()=>{
  by("motif").setCustomValidity("");motifResult=null;by("matchCount").textContent="";
  by("previousMatch").disabled=true;
  by("sequenceBody").querySelectorAll(".motif-hit").forEach(cell=>cell.classList.remove("motif-hit"));
};
by("motifScope").onchange=()=>{
  motifResult=null;by("matchCount").textContent="";by("previousMatch").disabled=true;
  by("sequenceBody").querySelectorAll(".motif-hit").forEach(cell=>cell.classList.remove("motif-hit"));
};
action("previousMatch",()=>moveMotif(-1));

// Search the current project and available workspace actions.
(function initCommandPalette(){
  const dialog=document.getElementById("commandPalette");
  const input=document.getElementById("commandInput");
  const results=document.getElementById("commandResults");
  if(!dialog||!input||!results)return;

  function openCommandPalette(){
    if(dialog.open)return;
    dialog.showModal();
    input.value="";
    populateResults("");
    input.focus();
  }
  function closeCommandPalette(){
    if(dialog.open)dialog.close();
  }

  // Ctrl+K / Cmd+K opens the palette
  document.addEventListener("keydown",event=>{
    if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==="k"&&!event.repeat){
      if(!dialog.open&&document.querySelector("dialog[open]"))return;
      event.preventDefault();
      if(dialog.open)closeCommandPalette();
      else openCommandPalette();
    }
  });

  // Escape closes; handled automatically by <dialog>, but also clear state
  dialog.addEventListener("close",()=>{
    input.value="";
    results.replaceChildren();
  });

  // Clicking backdrop closes
  dialog.addEventListener("click",event=>{
    if(event.target===dialog)closeCommandPalette();
  });

  // Keyboard navigation in results
  dialog.addEventListener("keydown",event=>{
    if(event.key==="Escape"){
      event.preventDefault();
      event.stopPropagation();
      closeCommandPalette();
      return;
    }
    const items=[...results.querySelectorAll(".command-item:not(:disabled)")];
    if(!items.length)return;
    if(event.key==="Enter"&&event.target===input&&!event.isComposing){
      event.preventDefault();
      if(items.length===1)items[0].click();
      else items[0].focus();
      return;
    }
    const focused=results.querySelector(".command-item:focus");
    const idx=items.indexOf(focused);
    if(event.key==="ArrowDown"){event.preventDefault();(items[idx+1]||items[0]).focus();}
    else if(event.key==="ArrowUp"){event.preventDefault();(items[idx-1]||items[items.length-1]).focus();}
  });

  function buildSearchIndex(){
    const entries=[];
    const ctx=window.projectUI?.getSearchIndex?.();
    const proj=ctx?.project;
    const groups=ctx?.metricGroups||[];
    const selectFn=ctx?.select;
    for(const [id,label] of [["import","Import data"],["projectTab","Project view"],["libraryTab","Library view"],["designTab","Design view"]]){
      const button=by(id);
      if(button)entries.push({label,hint:"Command",disabled:button.disabled||button.hidden,action:()=>button.click()});
    }
    if(!proj)return entries;
    const names=new Map(proj.candidates.map(c=>[c.id,c.label]));
    const parts=new Map();
    const projectAction=action=>()=>{
      if(window.projectUI.getSearchIndex().project!==proj)throw new Error("Project changed. Search again.");
      if(by("workspace").hidden)by("projectTab").click();
      return action();
    };
    const componentEntry=co=>({
      label:co.label+" · "+names.get(co.candidate),
      hint:co.kind==="AA"?"Protein":co.kind,
      action:projectAction(()=>selectFn(co.id))
    });
    for(const co of proj.components){
      if(!parts.has(co.candidate))parts.set(co.candidate,[]);
      parts.get(co.candidate).push(co);
    }
    for(const c of proj.candidates){
      const list=parts.get(c.id)||[];
      const target=ctx.candidateTarget({candidate:c.id},list);
      if(!list.length)entries.push({label:c.label,hint:"No component",disabled:true});
      else if(!target)entries.push({label:c.label,hint:"Choose component",choices:list.map(componentEntry)});
      else entries.push({label:c.label,hint:"Candidate · "+target.label,
        action:projectAction(()=>selectFn(target.id))});
    }
    for(const co of proj.components)entries.push(componentEntry(co));
    for(const [key,rows] of groups){
      const row=rows[0];
      if(!row)continue;
      const hint=[row.kind,"Conditions: "+(row.conditions||"unknown"),"Source: "+(row.source||"unknown"),
        row.region].filter(Boolean).join(" · ");
      entries.push({label:row.metric+(row.unit?" ("+row.unit+")":""),hint,metric:true,action:projectAction(()=>{
        const sel=by("metric");
        if(![...sel.options].some(option=>option.value===key))throw new Error("Metric unavailable. Search again.");
        sel.value=key;
        sel.dispatchEvent(new Event("change"));
      })});
    }
    return entries;
  }

  function populateResults(query){
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=buildSearchIndex().filter(entry=>{
      if(!terms.length)return entry.hint==="Command";
      const text=(entry.label+" "+entry.hint).toLowerCase();
      return terms.every(term=>text.includes(term));
    });
    renderResults(matches);
  }

  function renderResults(matches){
    results.replaceChildren();
    results.scrollTop=0;
    for(const entry of matches.slice(0,50)){
      const btn=document.createElement("button");
      btn.className="command-item";
      btn.type="button";
      btn.disabled=Boolean(entry.disabled);
      const main=document.createElement("span");
      main.textContent=entry.label;
      const hint=document.createElement("span");
      hint.className="command-hint"+(entry.metric?" command-context":"");
      hint.textContent=entry.hint;
      btn.append(main,hint);
      btn.addEventListener("click",()=>{
        if(entry.choices){
          renderResults(entry.choices);
          input.focus();
          input.select();
          return;
        }
        closeCommandPalette();
        Promise.resolve().then(entry.action).catch(report);
      });
      results.appendChild(btn);
    }
    if(matches.length>50){
      const more=document.createElement("button");
      more.type="button";
      more.className="command-item";
      more.textContent="More results ("+(matches.length-50)+")";
      more.onclick=()=>{renderResults(matches.slice(50));results.querySelector("button:enabled")?.focus();};
      results.append(more);
    }
  }

  input.addEventListener("input",()=>populateResults(input.value));
  console.log("Command palette registered (Ctrl+K / Cmd+K).");
})();

// ── Drop zones ──────────────────────────────────────────────────────────────
// Each pane accepts drag-and-drop of data files, triggering the import flow.
(function initDropZones(){
  const SEQUENCE_EXTS=new Set([".fa",".faa",".fna",".fasta",".gb",".gbk",".genbank",".dna"]);
  const TABLE_EXTS=new Set([".csv",".tsv",".xlsx"]);
  const REFERENCE_EXTS=new Set([".json"]);
  const STRUCTURE_EXTS=new Set([".pdb",".ent",".cif",".mmcif"]);
  const ALL_IMPORT_EXTS=new Set([...SEQUENCE_EXTS,...TABLE_EXTS,...STRUCTURE_EXTS,...REFERENCE_EXTS]);

  const paneConfig={
    antibodies:{accept:TABLE_EXTS,hint:"Drop CSV to add values"},
    sequences:{accept:new Set([...SEQUENCE_EXTS,...TABLE_EXTS]),hint:"Drop FASTA to add sequences"},
    plots:{accept:new Set([...TABLE_EXTS,...REFERENCE_EXTS]),hint:"Drop a table or reference JSON"},
    structures:{accept:STRUCTURE_EXTS,hint:"Drop PDB/mmCIF to add structure"},
  };

  function fileExtension(name){
    const dot=name.lastIndexOf(".");
    return dot>=0?name.slice(dot).toLowerCase():"";
  }

  function hasImportableFile(dataTransfer){
    if(!dataTransfer?.types?.includes("Files"))return false;
    const items=dataTransfer.items;
    if(!items||!items.length)return true; // Can't inspect types during dragover in some browsers
    for(let i=0;i<items.length;i++){
      if(items[i].kind==="file")return true;
    }
    return false;
  }

  function showOverlay(pane,text){
    let overlay=pane.querySelector(".drop-overlay");
    if(!overlay){
      overlay=document.createElement("div");
      overlay.className="drop-overlay";
      pane.appendChild(overlay);
    }
    overlay.textContent=text;
    overlay.hidden=false;
    pane.classList.add("drop-active");
  }

  function hideOverlay(pane){
    pane.classList.remove("drop-active");
    pane.querySelector(".drop-overlay")?.remove();
  }

  // Track nested drag enter/leave per pane.
  const enterCounts=new Map();
  let dropping=false;

  // Prevent a file dropped outside a pane from navigating the application away.
  // Non-file drags retain their normal behavior.
  document.addEventListener("dragover",event=>{
    if(hasImportableFile(event.dataTransfer)){
      event.preventDefault();
      if(!event.target.closest?.("section#antibodies,section#sequences,section#plots,section#structures"))
        event.dataTransfer.dropEffect="none";
    }
  });
  function clearDropOverlays(){
    for(const id of enterCounts.keys()){
      enterCounts.set(id,0);
      hideOverlay(by(id));
    }
  }
  document.addEventListener("drop",event=>{
    if(hasImportableFile(event.dataTransfer))event.preventDefault();
    clearDropOverlays();
  });
  document.addEventListener("dragend",clearDropOverlays);

  for(const [id,config] of Object.entries(paneConfig)){
    const pane=by(id);
    if(!pane)continue;
    enterCounts.set(id,0);

    pane.addEventListener("dragenter",event=>{
      if(!hasImportableFile(event.dataTransfer))return;
      event.preventDefault();
      enterCounts.set(id,(enterCounts.get(id)||0)+1);
      showOverlay(pane,config.hint);
    });

    pane.addEventListener("dragover",event=>{
      if(!hasImportableFile(event.dataTransfer))return;
      event.preventDefault();
      event.dataTransfer.dropEffect="copy";
    });

    pane.addEventListener("dragleave",event=>{
      const count=(enterCounts.get(id)||1)-1;
      enterCounts.set(id,count);
      if(count<=0){
        enterCounts.set(id,0);
        hideOverlay(pane);
      }
    });

    pane.addEventListener("drop",event=>{
      clearDropOverlays();

      const files=event.dataTransfer?.files;
      if(!files||!files.length)return;
      if(!hasImportableFile(event.dataTransfer))return;
      event.preventDefault();
      event.stopPropagation();
      if(files.length!==1){msg("Drop one file at a time.");return;}
      const file=files[0];
      const ext=fileExtension(file.name);
      if(!ALL_IMPORT_EXTS.has(ext)){msg("Unsupported file type.");return;}

      if(!project){msg("Open a project before importing files.");return;}
      if(dropping||document.querySelector("dialog[open]")){msg("Finish the current import first.");return;}
      if(file.size>24*1024*1024){msg("The dropped file exceeds the 24 MiB import limit.");return;}
      if(!config.accept.has(ext)){
        msg("Use the Import dialog for this file type, or drop onto the matching pane.");
        return;
      }

      dropping=true;
      handleDrop(file).catch(report).finally(()=>{dropping=false;});
    });
  }

  async function handleDrop(file){
    const session=project.session, component=view.component||null, structure=view.model||null;
    msg("Reading dropped file…");
    const data=await readFileAsBase64(file);
    if(project?.session!==session)throw new Error("The project changed. Drop the file again.");
    msg("Previewing "+file.name+"…");

    const result=await api().preview_drop(
      session,
      file.name,
      data,
      component,
      structure
    );

    if(!result)return;
    if(project?.session!==session||document.querySelector("dialog[open]"))
      throw new Error("The workspace changed. Drop the file again.");

    // Map the detected mode to the import dialog's kind selector value.
    const kindMap={structure:"Structure",sequence:"auto",observation:"auto",reference:"Reference",
      position_metrics:"Position metrics",structure_position_metrics:"Structure position metrics"};
    const kind=kindMap[result.mode]||"auto";

    // Initialize the import dialog with the correct type, then show the preview.
    resetPreview();
    if(typeof clearAiWorkbook==="function")clearAiWorkbook();
    by("inputKind").value=kind;
    if(typeof entryFields==="function")entryFields();
    by("manualEntry").open=false;
    if(typeof syncImportEntry==="function")syncImportEntry(kind);
    renderPreview(result);
    by("importDialog").showModal();
    msg("Review the dropped file before confirming.");
  }

  function readFileAsBase64(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>{
        // result is a data URL like "data:...;base64,XXXX"
        const base64=reader.result.split(",")[1]||"";
        resolve(base64);
      };
      reader.onerror=()=>reject(new Error("Could not read the dropped file."));
      reader.readAsDataURL(file);
    });
  }
})();
