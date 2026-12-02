"use strict";

let activePropertyRequest;
let kdScale, kdRequest;
const surfaceJobs=new Map();

function updateProperties(){
  const open=Boolean(detail&&view.propertiesOpen);
  by("propertiesToggle").hidden=!detail;
  by("propertiesToggle").setAttribute("aria-expanded",String(open));
  by("propertiesPanel").hidden=!open;
  if(!open){activePropertyRequest=null;return;}
  const window=sequenceWindow(), visible=view.propertiesScope==="visible";
  const start=visible?window.start+1:1, end=visible?window.end:detail.seq.length;
  const position=view.position, range=activeSequenceRange(), result=by("propertiesResult");
  by("propertiesScope").value=visible?"visible":"whole";
  by("propertiesRange").textContent=start+"–"+end+(detail.kind==="DNA"?" nt":" aa");
  const key=[project.session,detail.id,start,end,position,range?.start??"",range?.end??"",view.positionMetric||""].join("|");
  if(activePropertyRequest?.key===key)return;
  const rangeKey=[project.session,detail.id,start,end].join("|");
  const previous=activePropertyRequest;
  const request={key,rangeKey};
  activePropertyRequest=request;
  if(previous?.rangeKey!==rangeKey || !result.querySelector(".property-values")){
    result.textContent="Calculating properties…";
  }else{
    result.querySelector("#propertyReadout").textContent="Position "+position+"…";
    result.querySelectorAll("[data-source-position]").forEach(cell=>{
      cell.setAttribute("aria-pressed",String(Number(cell.dataset.sourcePosition)===position));
    });
  }
  result.setAttribute("aria-busy","true");
  const completeMetricTrack=detail.kind==="AA"&&detail.seq.length<=10001;
  const metricStart=completeMetricTrack?1:Math.max(1,position-12);
  const metricEnd=completeMetricTrack?detail.seq.length:Math.min(detail.seq.length,position+12);
  Promise.all([
    api().sequence_properties(project.session,detail.id,start,end,position),
    api().position_metrics(project.session,detail.id,metricStart,metricEnd,view.positionMetric||"")
  ]).then(([data,external])=>{
    if(activePropertyRequest!==request)return;
    const methodOpen=result.querySelector(".property-method")?.open;
    drawPositionMetricControls(external.tracks||[]);
    globalThis.setStructurePositionMetric(detail.id,external,{first:metricStart,last:metricEnd,length:detail.seq.length});
    result.replaceChildren();
    drawProperties(result,data,position,methodOpen,range,external);
  }).catch(error=>{
    if(activePropertyRequest===request)result.textContent=error.message||String(error);
  }).finally(()=>{
    if(activePropertyRequest===request)result.removeAttribute("aria-busy");
  });
}

function drawPositionMetricControls(tracks){
  const controls=by("positionMetricControls"),wrap=by("positionMetricSelectWrap"),select=by("positionMetric");
  controls.hidden=!project||!detail||!view.propertiesOpen;
  const available=tracks.some(track=>track.key===view.positionMetric);
  if(view.positionMetric&&!available)view.positionMetric="";
  wrap.hidden=!tracks.length;
  select.replaceChildren(node("option","Built-in property track"));select.lastChild.value="";
  for(const track of tracks){
    const option=node("option",[track.metric,track.unit].filter(Boolean).join(" · "));
    option.value=track.key;option.title=[track.conditions,track.source].filter(Boolean).join(" · ");select.append(option);
  }
  select.value=view.positionMetric||"";
}

function drawProperties(panel,data,position,methodOpen,range,external){
  const dna=data.kind==="DNA", stats=data.summary;
  const list=node("dl");list.className="property-values";
  const quantity=(value,precision,unit="")=>value==null?"—":value.toFixed(precision)+unit;
  const fraction=stats.known?100*stats.gc/stats.known:null;
  const entries=dna?[
    ["GC",quantity(fraction,1,"%")],["Known bases",stats.known+"/"+stats.length],
    ["Average ssDNA mass",quantity(stats.mass,2," Da")]
  ]:[
    ["Average mass",quantity(stats.mass,2," Da")],["pI",quantity(stats.pi,2)],
    ["Charge at pH 7",quantity(stats.charge7,2," e")],
    ["ε₂₈₀ (reduced)",quantity(stats.extinction,0," M⁻¹ cm⁻¹")],
    ["Mean hydropathy",quantity(stats.mean_hydropathy,2)],
    ["Known residues",stats.known+"/"+stats.length]
  ];
  for(const [label,value] of entries){
    const cell=node("div");cell.append(node("dt",label),node("dd",value));list.append(cell);
  }
  const focus=data.track.find(item=>item.position===position);
  const selected=external?.selected, externalRows=new Map((external?.values||[]).map(item=>[item.position,item]));
  const title=selected?selected.metric+" · Imported position track":
    dna?"Local GC (21 nt)":"Residue hydropathy · Kyte–Doolittle";
  const externalValue=externalRows.get(position)?.value;
  const focusValue=selected?(externalValue==null?"No value recorded":formatTrackValue(externalValue)+" "+selected.unit):
    dna?quantity(focus.value,1,"%")+" · "+focus.gc+"/"+focus.known+" known bases":quantity(focus.value,1);
  const readout=node("output",title+" · "+position+" "+focus.letter+" · "+focusValue);
  readout.id="propertyReadout";
  const track=node("div");track.className="property-track";track.setAttribute("aria-label",title);
  const minimum=selected?.minimum,maximum=selected?.maximum;
  for(const item of data.track){
    const cell=node("button",item.letter);cell.type="button";
    cell.dataset.sourcePosition=item.position;
    const inRange=Boolean(range&&item.position>=range.start&&item.position<=range.end);
    cell.dataset.rangeSelected=String(inRange);
    cell.setAttribute("aria-pressed",String(item.position===position));
    const externalItem=selected?externalRows.get(item.position):null;
    const value=selected?(externalItem?.value==null?"No value recorded":formatTrackValue(externalItem.value)+" "+selected.unit):
      quantity(item.value,1,dna?"%":"");
    cell.title=item.position+" "+item.letter+" · "+value+
      (dna?" · "+item.gc+"/"+item.known+" known bases ("+item.count+" nt)":"")+
      (selected?" · "+selected.conditions+" · "+selected.source:"")+
      (inRange?" · selected range":"");
    cell.setAttribute("aria-label",cell.title);
    const shownValue=selected?externalItem?.value:item.value;
    if(shownValue==null)cell.classList.add("missing-property");
    else if(selected)cell.style.backgroundColor=positionMetricColor(shownValue,minimum,maximum);
    else if(dna)cell.style.backgroundColor="rgba(0,115,100,"+(.08+.46*item.value/100)+")";
    else cell.style.backgroundColor=hydropathyColor(item.value);
    cell.onclick=()=>at(item.position);
    track.append(cell);
  }
  if(selected){
    const legend=node("div");legend.className="position-track-legend";
    if(minimum==null||maximum==null){
      legend.append(node("span","No numeric values recorded"));
    }else{
      const scale=node("span");scale.className="position-track-scale";
      scale.setAttribute("aria-label",formatTrackValue(minimum)+" to "+formatTrackValue(maximum)+" "+selected.unit);
      legend.append(node("span",formatTrackValue(minimum)+" "+selected.unit),scale,
        node("span",formatTrackValue(maximum)+" "+selected.unit));
    }
    legend.append(node("span","Gray · missing"));panel.append(legend);
  }
  const method=node("details");method.className="property-method";method.open=Boolean(methodOpen);
  method.append(node("summary","Composition and method"),
    node("p",Object.entries(stats.counts).map(([letter,n])=>letter+" "+n).join(" · ")),
    node("p",data.method+" · "+(dna
      ? "GC uses A, C, G and T as its denominator. Average mass models one "+(stats.circular?"circular strand.":"linear 5′-phosphorylated strand.")+
        " The GC window "+(data.track_circular?"wraps at the origin with each base counted once.":"is shortened at the ends.")
      : "Average mass, pI and charge model one unmodified chain with free termini. ε₂₈₀ assumes reduced cysteines. Hydropathy uses the Kyte–Doolittle scale.")),
    node("p","A dash marks an unavailable value. The position track follows the registered record."));
  if(selected)method.append(node("p","External track · "+selected.metric+" · "+selected.unit+" · "+selected.conditions+" · "+selected.source+
    " · "+selected.measured+" numeric values across "+selected.positions+" recorded positions · range "+
    (minimum==null||maximum==null?"unavailable":formatTrackValue(minimum)+"–"+formatTrackValue(maximum))));
  panel.append(list,readout,track,method);
}

function formatTrackValue(value){return Number(value).toPrecision(8).replace(/(?:\.0+|(?:(\.\d*?)0+))$/,"$1");}

function positionMetricColor(value,minimum,maximum){
  if(value==null||minimum==null||maximum==null)return "#aebbbb";
  const low=[118,174,195],high=[216,143,78],fraction=maximum===minimum?0.5:Math.max(0,Math.min(1,(value-minimum)/(maximum-minimum)));
  return "#"+low.map((channel,i)=>Math.round(channel+(high[i]-channel)*fraction).toString(16).padStart(2,"0")).join("");
}

function hydropathyColor(value){
  const neutral=[224,230,231];
  if(value==null)return "#aebbbb";
  const endpoint=value>0?[220,158,98]:[92,165,208];
  const fraction=Math.abs(value)/4.5;
  return "#"+neutral.map((channel,i)=>Math.round(channel+(endpoint[i]-channel)*fraction).toString(16).padStart(2,"0")).join("");
}

function structureHydropathy(data){
  const mapped=new Set(data.mapping.filter(Boolean).map(([number,insertion])=>number+"|"+insertion));
  return atom=>hydropathyColor(atom.chain===data.chain && !atom.hetflag &&
    mapped.has(atom.resi+"|"+(atom.icode||"").trim()) ? kdScale[atom.resn?.trim().toUpperCase()] : null);
}

function syncStructureColor(){
  const option=by("structureColor"), legend=by("structurePalette");
  const positionOption=option.querySelector('option[value="positionMetric"]');
  const active=Boolean(activeStructurePositionMetric&&detail&&view?.positionMetric&&
    activeStructurePositionMetric.component===detail.id&&activeStructurePositionMetric.key===view.positionMetric&&
    activeStructurePositionMetric.complete);
  const canLoad=detail?.kind==="AA"&&Boolean(view?.positionMetric)&&detail.seq.length<=10001;
  positionOption.hidden=!active&&view?.structureColor!=="positionMetric";
  positionOption.disabled=!active||!coordinates;
  option.disabled=!coordinates;
  if(view?.structureColor==="positionMetric"&&!detail){
    option.value="default";legend.hidden=true;
    return "default";
  }
  if(view?.structureColor==="positionMetric"&&!active&&canLoad){
    loadStructurePositionMetric();
    option.value="positionMetric";
    legend.hidden=!coordinates;legend.dataset.colorMode="positionMetric";
    legend.textContent="Loading imported position track…";
    return "default";
  }
  if(view?.structureColor==="positionMetric"&&!active){
    view.structureColor="default";
    positionOption.hidden=true;
    save().catch(report);
  }
  option.value=view?.structureColor==="hydropathy"?"hydropathy":
    view?.structureColor==="positionMetric"&&active?"positionMetric":"default";
  legend.hidden=!coordinates||option.value==="default";
  if(legend.hidden)return "default";
  if(option.value==="positionMetric"){
    const track=activeStructurePositionMetric.selected;
    const range=track.minimum==null||track.maximum==null?"No numeric values":
      formatTrackValue(track.minimum)+"–"+formatTrackValue(track.maximum)+" "+track.unit;
    legend.dataset.colorMode="positionMetric";
    legend.title=[track.conditions,track.source].filter(Boolean).join(" · ");
    legend.textContent=track.metric+" · "+range+" · Gray missing/unmapped"+
      (movingModel?" · Overlay uses candidate colors":"");
    return "positionMetric";
  }
  legend.dataset.colorMode="hydropathy";legend.title="Kyte–Doolittle scale";
  if(!kdScale && !kdRequest){
    kdRequest=api().hydropathy_scale(project.session).then(scale=>{
      kdScale=scale;
      highlight();
    }).catch(error=>{
      if(view?.structureColor==="hydropathy"){legend.textContent="Hydropathy unavailable";report(error);}
    }).finally(()=>{kdRequest=null;});
  }
  legend.textContent=kdScale?"Kyte–Doolittle   −4.5 Hydrophilic · +4.5 Hydrophobic · Gray unassigned":"Loading hydropathy…";
  return kdScale?"hydropathy":"default";
}

function clearStructureSurfaces(){
  for(const [model,job] of surfaceJobs){
    surfaceJobs.delete(model);
    job.holder.removeSurface(job.id);
  }
  by("surfaceScope").hidden=true;
}

function updateStructureSurfaces(enabled,specs,colorMode){
  const status=by("surfaceScope");
  for(const [model,job] of surfaceJobs){
    if(enabled && job.colorMode===colorMode && job.comparing===(specs.length>1) && specs.some(spec=>spec.model===model))continue;
    surfaceJobs.delete(model);
    job.holder.removeSurface(job.id);
  }
  status.hidden=!enabled;
  if(!enabled)return;
  const describe=()=>specs.map(({data})=>data.mapping.length?"chain "+(data.chain.trim()||"(blank)"):"all displayed atoms").join(" / ");
  const refresh=()=>{
    const jobs=[...surfaceJobs.values()];
    status.textContent=jobs.some(job=>job.failed)?"Surface could not be generated":jobs.some(job=>!job.ready)?"Calculating van der Waals surface…":
      "Van der Waals surface · "+describe();
  };
  for(const {holder,model,data,style} of specs){
    if(surfaceJobs.has(model))continue;
    const select=data.mapping.length?{model,chain:data.chain,hetflag:false}:{model};
    const pending=holder.addSurface($3Dmol.SurfaceType.VDW,{...style,opacity:.76},select,select);
    const job={holder,id:pending.surfid,colorMode,comparing:specs.length>1,ready:false};
    surfaceJobs.set(model,job);
    pending.then(()=>{
      if(surfaceJobs.get(model)!==job)return;
      job.ready=true;refresh();
    }).catch(error=>{
      if(surfaceJobs.get(model)!==job)return;
      job.failed=true;refresh();report(error);
    });
  }
  refresh();
}

action("propertiesToggle",()=>{
  view.propertiesOpen=!view.propertiesOpen;
  if(view.propertiesOpen)view.numberingOpen=view.regionsOpen=view.mapOpen=false;
  drawSequence();return save();
});
action("propertiesScope",()=>{
  view.propertiesScope=by("propertiesScope").value;
  updateProperties();return save();
},"change");
action("positionMetric",()=>{
  view.positionMetric=by("positionMetric").value;
  updateProperties();return save();
},"change");
action("importPositionMetrics",()=>openImport("Position metrics"));
action("structureColor",()=>{
  view.structureColor=by("structureColor").value;
  highlight();return save();
},"change");
