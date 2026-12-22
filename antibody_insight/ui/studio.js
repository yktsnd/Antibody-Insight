"use strict";

// Shared presentation controls. Scientific identities and values remain owned by the workbench.
const studioStrings=Object.freeze(JSON.parse(by("studioLocale").textContent));
function studioT(key){return studioStrings[key]||key;}

const studioIcons = {
  external:"M9 5H5v10h10v-4 M10 5h5v5 M15 5l-7 7",
  expand:"M6 3H3v3 M10 3h3v3 M3 10v3h3 M13 10v3h-3",
  restore:"M3 6h3V3 M13 6h-3V3 M6 13v-3H3 M10 13v-3h3",
  export:"M8 2v8 M5 7l3 3 3-3 M3 11v3h10v-3",
  sun:"M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M8 1v2 M8 13v2 M1 8h2 M13 8h2 M3 3l2 2 M11 11l2 2 M13 3l-2 2 M5 11l-2 2",
  moon:"M12.5 10.5A5.5 5.5 0 0 1 5.5 3a5.5 5.5 0 1 0 7 7.5",
  chevron:"M4 6l4 4 4-4", sort:"M5 3v10 M3 5l2-2 2 2 M11 13V3 M9 11l2 2 2-2",
  search:"M7 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M10 10l4 4",
  close:"M4 4l8 8 M12 4l-8 8", check:"M3 8l3 3 7-7",
  menu:"M3 4h10 M3 8h10 M3 12h10", file:"M4 2h6l3 3v9H4z M10 2v4h3",
  copy:"M5 5h8v9H5z M3 11H2V2h8v1", info:"M8 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12 M8 7v4 M8 5h.01",
  plus:"M8 3v10 M3 8h10", minus:"M3 8h10", left:"M10 3L5 8l5 5",
  right:"M6 3l5 5-5 5", up:"M3 10l5-5 5 5", down:"M3 6l5 5 5-5",
  grid:"M2 2h5v5H2z M9 2h5v5H9z M2 9h5v5H2z M9 9h5v5H9z",
  sequence:"M3 3h10 M3 6h7 M3 9h10 M3 12h7",
  plot:"M2 2v12h12 M4 10l3-4 3 2 4-5",
  structure:"M8 2l6 3v6l-6 3-6-3V5z M2 5l6 3 6-3 M8 8v6",
  filter:"M2 3h12L9 9v4l-2-1V9z", settings:"M3 4h10 M3 8h10 M3 12h10 M6 2v4 M10 6v4 M7 10v4",
  link:"M6 10l4-4 M6 5l2-2a3 3 0 0 1 4 4l-2 2 M6 7L4 9a3 3 0 0 0 4 4l2-2",
  drag:"M5 3h.1 M10 3h.1 M5 8h.1 M10 8h.1 M5 13h.1 M10 13h.1"
};
function studioIcon(name){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  for(const [k,v] of Object.entries({viewBox:"0 0 16 16",width:"16",height:"16",
    fill:"none",stroke:"currentColor","stroke-width":"1.5","stroke-linecap":"round",
    "stroke-linejoin":"round","aria-hidden":"true"}))svg.setAttribute(k,v);
  const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",studioIcons[name]||studioIcons.info);
  svg.append(path);return svg;
}
function studioButton(button,icon,label){
  button.replaceChildren(studioIcon(icon));button.title=label;button.setAttribute("aria-label",label);
}
for(const [id,icon,label] of [
  ["projectMenuToggle","chevron","Menu"],["prev","left","Previous sequence window"],
  ["next","right","Next sequence window"]
]){
  const button=by(id);studioButton(button,icon,label);
  if(id==="projectMenuToggle")button.prepend(document.createTextNode("Menu "));
}
for(const [id,icon] of [
  ["newProject","plus"],["openProject","file"],["example","file"],["export","export"],
  ["exportDataCsv","grid"],["bookmarks","file"],["note","sequence"],["layoutMenu","grid"],
  ["columnsMenu","settings"],["fit","expand"],["focusResidue","search"],["calculateSAP","structure"],
  ["structureMetrics","plot"],["featureSpaceToggle","plot"],["measurementDetails","info"],
  ["exportSequence","export"],["plotStyleBar","plot"],["plotStyleBox","grid"],
  ["plotStyleDist","plot"],["plotStyleProfile","sequence"],["import","external"]
]){
  const button=by(id);if(!button)continue;
  button.classList.add("studio-text-icon");button.prepend(studioIcon(icon));
}
const originalPaneButton=paneButton, originalPaneWindowButton=paneWindowButton, originalApplyTheme=applyTheme;
paneButton=function(id){
  originalPaneButton(id);
  const button=by(id).querySelector(".pane-focus");
  studioButton(button,focusedPane===id?"restore":"expand",(focusedPane===id?studioT("restore"):studioT("maximize"))+" "+paneNames[id]);
};
paneWindowButton=function(id){
  originalPaneWindowButton(id);
  const button=by(id).querySelector(".pane-window"),label=button.title;
  studioButton(button,button.getAttribute("aria-pressed")==="true"?"restore":"external",label);
};
applyTheme=function(){
  originalApplyTheme();
  studioButton(by("themeToggle"),document.documentElement.dataset.theme==="dark"?"sun":"moon",by("themeToggle").title);
};

const studioPresetRules={
  developability:[/^agg(?:regation)?\b/i,/^kd\b/i,/^ic50\b/i,/^sap\b/i,/^tap\b/i,
    /\bcharge\b/i,/\bhydropathy\b/i],
  expression:[/^yield\b/i,/^titer\b/i,/^purity\b/i,/^monomer\b/i,/^endotoxin\b/i],
  seqQC:[/^cai\b/i,/^(?:local )?gc\b/i,/^restriction(?: sites?)?\b/i,/^identity\b/i,
    /\bcdr[- ]?[hkl]?\d?\b.*\blength\b|\blength\b.*\bcdr\b/i]
};
function studioPresetColumns(key){
  const matches=studioPresetRules[key]||[];
  return [...new Set(matches.flatMap(rule=>metricGroups.filter(([,rows])=>
    rule.test(String(rows[0]?.metric||"").split(" · ")[0])).map(([id])=>id)))];
}
const presetBar=node("div");presetBar.className="studio-presets";presetBar.setAttribute("role","group");
presetBar.setAttribute("aria-label","Antibody metric columns");
by("antibodies").querySelector(".pane-heading").after(presetBar);
function updateStudioPresets(){
  const columns=new Set(metricColumns());
  const matches=Object.keys(studioPresetRules).filter(key=>{
    const keys=studioPresetColumns(key);
    return keys.length&&keys.length===columns.size&&keys.every(k=>columns.has(k));
  });
  const current=matches.includes(view?.tablePreset)?view.tablePreset:matches.length===1?matches[0]:null;
  for(const button of presetBar.querySelectorAll("button")){
    button.setAttribute("aria-pressed",String(button.dataset.preset===current));
    const count=studioPresetColumns(button.dataset.preset).length;
    button.disabled=!project||!count;
    button.title=count?count+" registered metrics":"No matching metrics in this project";
  }
  presetBar.hidden=!project;
}
for(const [key,rules] of Object.entries(studioPresetRules)){
  const button=node("button",studioT(key));button.type="button";button.dataset.preset=key;
  button.onclick=()=>{
    if(!project)return;
    // Match registered metrics only. Distinct conditions remain distinct columns.
    const columns=studioPresetColumns(key);if(!columns.length)return;
    view.tableColumns=columns;
    view.tablePreset=key;updateStudioPresets();drawTree();save().catch(report);
  };
  presetBar.append(button);
}
const originalDrawTree=drawTree;
drawTree=function(){
  originalDrawTree();updateStudioPresets();updateStudioProject();
  for(const row of by("tree").querySelectorAll(".candidate")){
    row.draggable=true;
    row.addEventListener("dragstart",event=>{
      if(event.target.closest(".candidate-value,.metric-sort")){event.preventDefault();return;}
      event.dataTransfer.setData("application/x-antibody-insight",JSON.stringify({candidate:row.dataset.key}));
      event.dataTransfer.effectAllowed="copy";
    });
  }
};
const projectCount=node("span");projectCount.className="project-count";by("projectTitle").append(projectCount);
function updateStudioProject(){
  const count=project?.candidates?.length;
  projectCount.textContent=Number.isInteger(count)?count+" "+studioT("candidateCount")+" · "+studioT("local"):"";
  projectCount.hidden=!project;
  by("projectTitle").classList.toggle("has-project",Boolean(project));
}

// Each pane uses the same window, maximize and export controls.
const exportProxies={sequences:"export",plots:"exportPlot",structures:"exportStructure"};
function copyStudioText(text){
  if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text).catch(()=>copyStudioFallback(text));
  return copyStudioFallback(text);
}
function copyStudioFallback(text){
  const field=node("textarea");field.value=text;field.style.position="fixed";field.style.opacity="0";
  document.body.append(field);field.select();const ok=document.execCommand("copy");field.remove();
  if(!ok)throw new Error("Clipboard is unavailable.");
  return Promise.resolve();
}
const copyPlotSvg=node("button","Copy plot SVG");copyPlotSvg.type="button";copyPlotSvg.disabled=true;
copyPlotSvg.className="studio-copy-svg";by("plotInfo").before(copyPlotSvg);
copyPlotSvg.onclick=async()=>{
  const snapshot=renderedPlot;if(!snapshot)return;
  const host=node("div");host.style.cssText="position:fixed;left:-10000px;top:0;width:890px;height:400px";
  document.body.append(host);
  try{
    await Plotly.newPlot(host,structuredClone(snapshot.traces),structuredClone(snapshot.layout),{displayModeBar:false});
    const uri=await Plotly.toImage(host,{format:"svg",width:890,height:400});
    const comma=uri.indexOf(","),raw=uri.slice(comma+1);
    const svg=uri.slice(0,comma).includes(";base64")?atob(raw):decodeURIComponent(raw);
    const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
    if(doc.querySelector("parsererror"))throw new Error("The plot SVG could not be generated.");
    const desc=doc.createElementNS("http://www.w3.org/2000/svg","desc");
    desc.textContent=(snapshot.description||[]).join(" · ");doc.documentElement.prepend(desc);
    await copyStudioText(new XMLSerializer().serializeToString(doc));msg("Plot SVG copied.");
  }catch(error){report(error);}
  finally{Plotly.purge(host);host.remove();}
};
function tableTsv(){
  const keys=metricColumns(),values=matrixValues(keys),parts=componentMatrixValues(keys);
  const clean=value=>{
    if(typeof value==="number"&&Number.isFinite(value))return String(value);
    const text=String(value??"—").replace(/[\t\r\n]/g," ");
    return /^\s*[=+\-@]/.test(text)?"'"+text:text;
  };
  const header=["Candidate","Component",...keys.map(key=>{
    const row=metricGroups.find(([k])=>k===key)?.[1]?.[0];
    return row?[row.metric,row.unit,row.kind,row.conditions].filter(Boolean).join(" · "):key;
  })];
  const cells=(columns,id)=>keys.map(key=>{
    const rows=(columns.get(key)?.get(id)||[]).filter(row=>row.value!=null);
    return rows.length===1?rows[0].value:rows.length?rows.map(row=>row.value).join(" | "):null;
  });
  const rows=(project?.candidates||[]).flatMap(c=>[
    [c.label,"",...cells(values,c.id)],
    ...project.components.filter(p=>p.candidate===c.id).map(p=>[c.label,p.label+" · "+p.kind,...cells(parts,p.id)])
  ]);
  return [header,...rows].map(row=>row.map(clean).join("\t")).join("\n");
}
for(const id of Object.keys(paneNames)){
  const pane=by(id),heading=pane.querySelector(".pane-heading");
  const source=id==="plots"||id==="structures"?by(exportProxies[id]):null;
  const button=source||node("button");button.type="button";button.classList.add("pane-export");
  studioButton(button,"export",id==="antibodies"?studioT("copyTable"):studioT("export")+" "+paneNames[id]);
  if(!source)button.onclick=async()=>{
    try{
      if(id==="antibodies"){if(!project)return;await copyStudioText(tableTsv());msg("Antibody table copied as TSV.");}
      else by(exportProxies[id]).click();
    }catch(error){report(error);}
  };
  if(id==="sequences"){
    by("exportSequence").title="Save sequence diagram as SVG";
    by("sequenceModes").append(by("exportSequence"));
  }
  heading.append(button);
    button.dataset.source=exportProxies[id]||"";
}
function syncStudioExports(){
  if(copyPlotSvg.disabled!==by("exportPlot").disabled)copyPlotSvg.disabled=by("exportPlot").disabled;
  for(const [id,source] of Object.entries(exportProxies)){
    if(id==="plots"||id==="structures")continue;
    const button=by(id).querySelector(".pane-export");
    if(button.disabled!==by(source).disabled)button.disabled=by(source).disabled;
  }
  const button=by("antibodies").querySelector(".pane-export");
  if(button.disabled!==!project)button.disabled=!project;
}
new MutationObserver(syncStudioExports).observe(by("workspace"),{subtree:true,attributes:true,attributeFilter:["disabled"]});
syncStudioExports();

let studioStructureFocus=false;
const studioCodonCache=new Map();
function studioLinkedCodon(){
  const link=view?.codingLink,position=view?.position,session=project?.session;
  if(!session||!detail||link?.protein!==detail.id)return "";
  const key=JSON.stringify([session,link.dna,link.feature,link.region,detail.id,position]);
  if(studioCodonCache.has(key))return studioCodonCache.get(key)||"";
  studioCodonCache.set(key,null);
  if(studioCodonCache.size>256)studioCodonCache.delete(studioCodonCache.keys().next().value);
  api().protein_targets(session,link.dna,link.feature).then(async targets=>{
    const target=targets.find(t=>t.id===link.protein&&t.region===(link.region??null));
    if(!target)return "";
    const index=target.start+position-1;
    const packet=await api().codons(session,link.dna,link.feature,null,index);
    const row=packet.rows.find(r=>r.index===index);
    if(!row)return "";
    const bases=row.bases,contiguous=bases.every((base,i)=>i===0||Math.abs(base-bases[i-1])===1);
    const coordinates=contiguous&&bases.length>1?Math.min(...bases)+"–"+Math.max(...bases):bases.join(",");
    return "DNA nt "+coordinates+" ("+row.codon+")";
  }).then(label=>{
    studioCodonCache.set(key,label);
    if(project?.session===session&&view?.component===link.protein&&view?.position===position)updateActiveContext();
  }).catch(()=>{studioCodonCache.set(key,"");});
  return "";
}
by("structures").addEventListener("focusin",()=>{studioStructureFocus=true;updateActiveContext();});
by("structures").addEventListener("pointerdown",()=>{studioStructureFocus=true;updateActiveContext();});
for(const id of ["antibodies","sequences","plots"])by(id).addEventListener("focusin",()=>{
  studioStructureFocus=false;updateActiveContext();
});
const originalActiveContext=updateActiveContext;
updateActiveContext=function(){
  originalActiveContext();
  const context=by("activeContext"),item=selectedComponent();
  if(!detail||!item)return;
  const active=node("span");active.className="studio-context-name";
  active.title="Active candidate and component";
  active.append(candidateSwatch(item.candidate),node("span",studioT("active")+" · "+owner(item.candidate)+" / "+item.label));
  let overlayComponent=null;
  if(studioStructureFocus&&movingModel){
    try{
      const [id]=JSON.parse(view.overlays?.[view.model]?.target||"[]");
      overlayComponent=project?.components.find(c=>c.id===id)||null;
    }catch{}
  }
  const compare=overlayComponent||(reference&&reference.dataset!=="Library"?reference:
    project?.components.find(c=>c.id===view.reference));
  const comparison=node("span");comparison.className="studio-context-name";
  comparison.title="Comparison candidate and component";
  if(compare?.candidate)comparison.append(candidateSwatch(compare.candidate),node("span",studioT("compare")+" · "+owner(compare.candidate)+" / "+compare.label));
  const labels=[detail.seq[view.position-1]+" "+view.position+(detail.kind==="DNA"?" nt":" aa")];
  const codon=studioLinkedCodon();if(codon)labels.push(codon);
  const scheme=view.numberingScheme||"imgt",numbered=numberedCache.get(scheme+"|"+detail.id);
  const residue=numbered?.domains?.flatMap(d=>d.residues).find(r=>r.position===view.position);
  if(residue)labels.push((detail.observed_ca_only?"Computed ":"")+scheme.toUpperCase()+" "+residue.label+" · "+residue.region);
  if(studioStructureFocus&&coordinates)labels.push(coordinates.filename+" · "+coordinates.origin);
  const author=coordinates?.mapping?.[view.position-1];
  if(studioStructureFocus&&author)labels.push("Chain "+coordinates.chain+":"+author[0]+(author[1]||""));
  const location=node("span",labels.join(" · "));location.className="studio-context-position";
  location.title=["Selected sequence position, numbering and available source coordinates",
    residue && numbered.method].filter(Boolean).join(" · ");
  const extra=[...context.querySelectorAll(".active-feature")];
  context.replaceChildren(active,...(compare?.candidate?[comparison]:[]),location,...extra);
  context.title=[active.textContent,comparison.textContent,location.textContent].filter(Boolean).join(" | ");
};
const originalSyncStructureColor=syncStructureColor;
syncStructureColor=function(){
  const mode=originalSyncStructureColor(),legend=by("structurePalette");
  if(legend.hidden||mode==="default")return mode;
  let low,high;
  if(mode==="hydropathy"){low=-4.5;high=4.5;}
  else if(mode==="positionMetric"){
    low=activeStructurePositionMetric?.selected.minimum;high=activeStructurePositionMetric?.selected.maximum;
  }else if(mode==="sap"){
    const values=(activeStructureSAP?.residues||[]).map(row=>row.value).filter(Number.isFinite);
    if(values.length){low=Math.min(...values);high=Math.max(...values);}
  }
  if(!Number.isFinite(low)||!Number.isFinite(high))return mode;
  const caption=legend.textContent;
  const scale=node("span");scale.className="studio-color-scale";scale.setAttribute("aria-hidden","true");
  const ends=node("span");ends.className="studio-scale-ends";
  ends.append(node("span",formatTrackValue(low)),node("span",formatTrackValue(high)));
  const gradient=node("span");gradient.className="studio-scale-gradient";
  scale.append(gradient,ends);
  legend.replaceChildren(scale,node("span",caption));
  return mode;
};
const privacy=node("span",studioT("local"));privacy.className="studio-privacy";
privacy.title="Project data is stored locally on this device";
const numberingLabel=node("span");numberingLabel.className="studio-numbering";
by("status").after(numberingLabel,privacy);
function updateStudioNumbering(){
  numberingLabel.textContent=detail?.kind==="AA"?"Numbering: "+((view.numberingScheme||"imgt").toUpperCase()==="IMGT"?"IMGT":"Kabat"):"";
  numberingLabel.hidden=!numberingLabel.textContent;
}
const originalUpdateNumbering=updateNumbering;
updateNumbering=function(){
  originalUpdateNumbering();updateStudioNumbering();
  if(detail?.kind==="AA"){
    const scheme=view.numberingScheme||"imgt",key=scheme+"|"+detail.id;
    if(!numberedCache.has(key))loadNumbering(detail.id,scheme);
    if(numberedCache.get(key)?.domains){
      updateActiveContext();queueMicrotask(drawStudioBands);
    }
  }
};
function drawStudioBands(){
  const body=by("sequenceBody");
  body.querySelectorAll(".studio-band-row").forEach(row=>row.remove());
  if(detail?.kind!=="AA"||alignment||stackAlignment)return;
  const domains=numberedCache.get((view.numberingScheme||"imgt")+"|"+detail.id)?.domains||[];
  const residues=new Map(domains.flatMap(d=>d.residues.map(r=>[r.position,r.region])));
  for(const line of body.querySelectorAll(".sequence-line")){
    const cells=[...line.querySelectorAll(".base[data-base]")];if(!cells.length)continue;
    const row=node("div");row.className="studio-band-row";
    let group=null;
    for(const cell of cells){
      const position=Number(cell.dataset.base),region=residues.get(position)||"";
      if(group?.region===region)group.positions.push(position);
      else{group={region,positions:[position]};row._groups??=[];row._groups.push(group);}
    }
    line.before(row);
    const lineRect=line.getBoundingClientRect(),firstRect=cells[0].getBoundingClientRect();
    if(!firstRect.width){row.remove();continue;}
    row.style.marginLeft=Math.max(0,firstRect.left-lineRect.left)+"px";
    let offset=0;
    for(const group of row._groups||[]){
      const band=node("span"),first=cells[offset].getBoundingClientRect();
      const last=cells[offset+group.positions.length-1].getBoundingClientRect();
      band.style.flex="0 0 "+Math.max(0,last.right-first.left+1)+"px";offset+=group.positions.length;
      if(group.region){
        band.className="studio-band"+(group.region.startsWith("CDR")?" cdr":"");
        const domain=domains.find(d=>d.residues.some(r=>r.position===group.positions[0]));
        const length=domain?.residues.filter(r=>r.region===group.region).length||group.positions.length;
        band.textContent=group.region+" ("+length+" aa)";
        band.title=group.region+" · visible sequence "+group.positions[0]+"–"+group.positions.at(-1);
      }
      row.append(band);
    }
  }
}
const originalDrawSequence=drawSequence;
drawSequence=function(){originalDrawSequence();queueMicrotask(drawStudioBands);};
let studioSequenceWidth=0;
new ResizeObserver(entries=>{
  const width=entries[0]?.contentRect.width||0;
  if(width&&width!==studioSequenceWidth){studioSequenceWidth=width;queueMicrotask(drawStudioBands);}
}).observe(by("sequenceBody"));

// Keyboard focus and navigation share the same selection functions as pointer actions.
let studioRangeAnchor=null;
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!document.querySelector("dialog[open]")&&!projectMenu.hidden){
    setProjectMenu(false);projectMenuToggle.focus();event.preventDefault();event.stopImmediatePropagation();
  }
},true);
document.addEventListener("keydown",event=>{
  const target=event.target,editable=target instanceof Element&&Boolean(target.closest("input,textarea,select,[contenteditable=true]"));
  if(event.key==="Escape"){
    if(document.querySelector("dialog[open]"))return;
    if(!projectMenu.hidden){setProjectMenu(false);projectMenuToggle.focus();event.preventDefault();return;}
    if(focusedPane){by(focusedPane).querySelector(".pane-focus").click();event.preventDefault();}return;
  }
  if(event.ctrlKey&&!event.altKey&&!event.metaKey){
    const paneIds=["antibodies","sequences","plots","structures"];
    if(/^[1-4]$/.test(event.key)){
      const id=paneIds[Number(event.key)-1];if(!by("workspace").hidden){
        if(by(id).hidden&&focusedPane)by(focusedPane).querySelector(".pane-focus").click();
        if(by(id).hidden){presentation().hidden=(presentation().hidden||[]).filter(k=>k!==id);applyLayout();}
        const heading=by(id).querySelector("h1");heading.tabIndex=-1;heading.focus();event.preventDefault();
      }return;
    }
    if(event.key.toLowerCase()==="d"){by("themeToggle").click();event.preventDefault();return;}
    if(event.key.toLowerCase()==="i"&&project){by("import").click();event.preventDefault();return;}
    if(event.key.toLowerCase()==="e"&&project){by(event.shiftKey?"exportDataCsv":"export").click();event.preventDefault();return;}
  }
  if(editable||event.ctrlKey||event.metaKey||event.altKey)return;
  const pane=target instanceof Element?target.closest("#sequences,#antibodies"):null;
  if(pane?.id==="sequences"&&detail&&["ArrowLeft","ArrowRight"].includes(event.key)){
    const next=Math.max(1,Math.min(detail.seq.length,view.position+(event.key==="ArrowRight"?1:-1)));
    if(event.shiftKey){studioRangeAnchor??=view.position;setSequenceRange(studioRangeAnchor,next,next);}
    else{studioRangeAnchor=null;at(next);}
    event.preventDefault();
  }else if(pane?.id==="antibodies"&&["Enter"," "].includes(event.key)&&target.matches("h1,section")){
    const button=by("tree").querySelector('.candidate[data-selected="true"] .candidate-identity button');
    if(button){button.click();event.preventDefault();}
  }
});
const workspaceTabs=by("projectTab").parentElement;
workspaceTabs.setAttribute("role","tablist");
const tabs=[...workspaceTabs.querySelectorAll("button")];
const tabPanels=["workspace","libraryWorkspace","designWorkspace"];
function syncStudioTabs(){
  tabs.forEach((tab,index)=>{
    const selected=tab.getAttribute("aria-pressed")==="true";
    tab.setAttribute("role","tab");tab.setAttribute("aria-selected",String(selected));
    tab.setAttribute("aria-controls",tabPanels[index]);tab.tabIndex=selected?0:-1;
    by(tabPanels[index]).setAttribute("aria-labelledby",tab.id);
  });
}
syncStudioTabs();
new MutationObserver(syncStudioTabs).observe(workspaceTabs,{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
workspaceTabs.addEventListener("keydown",event=>{
  const index=tabs.indexOf(event.target);if(index<0||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
  const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
  tabs[next].focus();tabs[next].click();event.preventDefault();
});

async function acceptStudioDrop(event,id){
  const raw=event.dataTransfer.getData("application/x-antibody-insight");if(!raw)return;
  event.preventDefault();
  try{
    const payload=JSON.parse(raw);
    if(!project?.candidates.some(c=>c.id===payload.candidate))return;
    const target=candidateTarget(payload);
    if(!target){requestComponent(payload.candidate);return;}
    const position=Number.isInteger(payload.position)?payload.position:target.id===view.component?view.position:1;
    if(target.id!==view.component)await select(target.id,false,position);
    else if(id==="sequences"&&Number.isInteger(payload.position))at(position);
    if(id==="sequences"&&Number.isInteger(payload.feature)&&detail?.id===target.id){
      const feature=detail.features?.[payload.feature];
      if(feature?.parts?.length===1){
        const [first,last]=feature.parts[0];
        view.featureSelection={component:detail.id,feature:payload.feature,part:[first,last]};
        setSequenceRange(first,last,first);
      }
    }
  }catch(error){report(error);}
}
for(const id of ["structures","sequences"]){
  by(id).addEventListener("dragover",event=>{
    if(event.dataTransfer.types.includes("application/x-antibody-insight")){event.preventDefault();event.dataTransfer.dropEffect="copy";}
  });
  by(id).addEventListener("drop",event=>acceptStudioDrop(event,id));
}
const plotDrag=node("button");plotDrag.className="studio-plot-drag";plotDrag.draggable=true;
plotDrag.title="Drag this candidate to a pane";by("plotInfo").before(plotDrag);
let studioPlotTarget=null;
plotDrag.addEventListener("dragstart",event=>{
  if(!studioPlotTarget){event.preventDefault();return;}
  event.dataTransfer.setData("application/x-antibody-insight",JSON.stringify(studioPlotTarget));
  event.dataTransfer.effectAllowed="copy";
});
const originalBindCandidateMarkers=bindCandidateMarkers;
bindCandidateMarkers=function(box,session,version,decode=data=>data){
  originalBindCandidateMarkers(box,session,version,decode);
  box.removeAllListeners("plotly_hover");
  plotDrag.classList.remove("is-available");studioPlotTarget=null;
  box.on("plotly_hover",event=>{
    const target=decode?.(event.points?.[0]?.customdata);
    if(!target?.candidate){plotDrag.classList.remove("is-available");return;}
    studioPlotTarget=target;
    plotDrag.textContent="Drag · "+owner(target.candidate);plotDrag.classList.add("is-available");
  });
};

// Compact help keeps shortcuts and scientific context available on demand.
const helpButton=node("button");helpButton.type="button";helpButton.className="studio-help";
helpButton.textContent="?";helpButton.title="Workspace help and shortcuts";
helpButton.setAttribute("aria-label",helpButton.title);
by("themeToggle").before(helpButton);
const helpDialog=node("dialog");helpDialog.className="compact-dialog studio-help-dialog";
helpDialog.setAttribute("aria-labelledby","studioHelpTitle");
const helpTitle=node("h2","Workspace help");helpTitle.id="studioHelpTitle";
const helpClose=node("button","Close");helpClose.type="button";helpClose.onclick=()=>helpDialog.close();
helpDialog.append(helpTitle,node("p","Select a candidate to synchronize the four panes. Shift-click another candidate to compare its matching component with the active sequence."));
const helpList=node("dl");
for(const [keys,description] of [
  ["Ctrl+1–4","Focus Antibodies, Sequences, Plots or Structures"],
  ["Shift+click","Compare a matching component; choose a component explicitly if ambiguous"],
  ["← / →","Move one residue in Sequences or move between workspace tabs"],
  ["Shift+← / →","Extend the selected sequence range"],
  ["Ctrl+D","Toggle theme"],["Ctrl+I","Open import"],
  ["Ctrl+E / Ctrl+Shift+E","Export selected FASTA / project results CSV"],
  ["Escape","Close the dialog or menu, then restore a maximized pane"]
]){
  helpList.append(node("dt",keys),node("dd",description));
}
helpDialog.append(helpList,helpClose);document.body.append(helpDialog);
helpButton.onclick=()=>helpDialog.showModal();
document.addEventListener("keydown",event=>{
  if(event.key==="?"&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
    !(event.target instanceof Element&&event.target.closest("input,textarea,select,[contenteditable=true]"))&&
    !document.querySelector("dialog[open]")){
    event.preventDefault();helpDialog.showModal();
  }
});
const emptyStructure=by("structureEmpty");
emptyStructure.replaceChildren();
const emptyIcon=studioIcon("structure");emptyIcon.setAttribute("width","32");emptyIcon.setAttribute("height","32");
const emptyText=node("span","No structure selected");
const importStructure=node("button","Import structure…");importStructure.type="button";
importStructure.onclick=()=>{if(project&&selectedComponent()?.kind==="AA")openImport("Structure");};
emptyStructure.append(emptyIcon,emptyText,importStructure);
function updateStudioEmptyStructure(){
  const enabled=Boolean(project&&selectedComponent()?.kind==="AA");
  importStructure.disabled=!enabled;
  emptyText.textContent=enabled?"Import PDB or mmCIF coordinates for this component":
    project?"Select a protein component to import coordinates":"Open a project to import coordinates";
}
const originalStructureContext=updateStructureContext;
updateStructureContext=function(data){originalStructureContext(data);updateStudioEmptyStructure();};
by("sequenceModes").parentElement.querySelector(".pane-tools").append(by("sequenceModes"));
const sequenceKey=node("details");sequenceKey.className="studio-sequence-key";
sequenceKey.append(node("summary","Key"));
const keyBody=node("div");keyBody.className="sequence-key-body";
for(const [style,label] of [
  ["key-active","Selected residue"],["key-compare","Corresponding comparison position"],
  ["key-diff","Different letter or gap"],["key-range","Selected range"]
]){
  const line=node("div"),mark=node("i");mark.className=style;mark.setAttribute("aria-hidden","true");
  line.append(mark,node("span",label));keyBody.append(line);
}
keyBody.append(node("small","Active → Compare. Region bands identify numbered regions. Raw positions use record indices."));
sequenceKey.append(keyBody);by("sequenceModes").append(sequenceKey);
updateStudioEmptyStructure();
const barStyleButton=by("plotStyleBar"),barStyleLabel=node("span","Bar");
barStyleButton.replaceChildren(studioIcon("plot"),barStyleLabel);
const logControl=node("div");logControl.className="studio-log-control";logControl.id="studioLogControl";logControl.hidden=true;
const logButton=node("button","Log Y");logButton.type="button";logButton.setAttribute("aria-pressed","false");
const logHint=node("span");logControl.append(logButton,logHint);by("plotStyles").after(logControl);
logButton.onclick=()=>{
  if(!view||logButton.disabled)return;
  view.logYMetric=view.logYMetric===view.metric?"":view.metric;
  drawPlot();save().catch(report);
};
function updateStudioLogY(metric,points,referenceMode,boxMode){
  const eligible=Boolean(metric&&!referenceMode&&!boxMode&&!view.xMetric&&view.plotStyle==="bar"&&points.length);
  logControl.hidden=!eligible;
  barStyleLabel.textContent="Bar";barStyleButton.title="Bar display";
  if(!eligible)return false;
  const values=points.map(point=>point.y);
  const positive=points.every(p=>Number.isFinite(p.y)&&p.y>(p.error??0)&&p.y>0);
  const enabled=positive&&view.logYMetric===view.metric;
  if(enabled){barStyleLabel.textContent="Points";barStyleButton.title="Point display on logarithmic Y";}
  logButton.disabled=!positive;
  logButton.setAttribute("aria-pressed",String(enabled));
  logButton.title=positive?"Use a logarithmic Y axis with point markers":"Log Y requires positive values and lower error bounds";
  const wide=positive&&Math.max(...values)/Math.min(...values)>=20;
  logHint.textContent=wide&&!enabled?"Wide range · Log Y available":!positive?"Positive values and bounds required":"";
  return enabled;
}
