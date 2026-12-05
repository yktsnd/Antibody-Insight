"use strict";

let activePropertyRequest;
let kdScale, kdRequest;
const surfaceJobs=new Map();
const dnaSampleAmounts=new Map();
const dnaPrimerTmResults=new Map();

function updateProperties(){
  const open=Boolean(detail&&view.propertiesOpen);
  by("propertiesToggle").hidden=!detail;
  by("propertiesToggle").setAttribute("aria-expanded",String(open));
  by("propertiesPanel").hidden=!open;
  if(!open){activePropertyRequest=null;return;}
  const window=sequenceWindow(), range=activeSequenceRange();
  if(view.propertiesScope==="selection"&&!range)view.propertiesScope="visible";
  const scope=view.propertiesScope||"whole", selectedRange=scope==="selection"?range:null, visible=scope==="visible";
  const start=selectedRange?selectedRange.start:visible?window.start+1:1;
  const end=selectedRange?selectedRange.end:visible?window.end:detail.seq.length;
  const requestedChargePH=detail.kind==="AA"?Number(view.propertyPH??7):7;
  const chargePH=Number.isFinite(requestedChargePH)&&requestedChargePH>=0&&requestedChargePH<=14?requestedChargePH:7;
  if(detail.kind==="AA"&&chargePH!==requestedChargePH)view.propertyPH=chargePH;
  const position=view.position, result=by("propertiesResult");
  by("propertiesScope").value=scope;
  by("propertiesScope").querySelector('option[value="selection"]').disabled=!range;
  by("propertiesRange").textContent=start+"–"+end+(detail.kind==="DNA"?" nt":" aa");
  by("proteinChargeControls").hidden=detail.kind!=="AA";
  by("proteinChargePH").value=String(chargePH);
  const key=[project.session,detail.id,view.model||"",start,end,position,range?.start??"",range?.end??"",view.positionMetric||"",
    view.codonHost||"human",view.codonFeature??"",view.rnaScope||"whole",chargePH].join("|");
  if(activePropertyRequest?.key===key)return;
  const rangeKey=[project.session,detail.id,start,end,chargePH].join("|");
  const previous=activePropertyRequest;
  const codonKey=detail.kind==="DNA"?[detail.id,view.codonHost||"human",view.codonFeature??""].join("|"):"";
  const request={key,rangeKey,codonKey};
  activePropertyRequest=request;
  if(detail.kind==="DNA"&&previous?.codonKey!==codonKey){
    const panel=by("codonMetricResult"),loading=node("p","Loading codon metrics…");
    loading.setAttribute("role","status");
    panel.replaceChildren(loading);panel.setAttribute("aria-busy","true");
  }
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
    api().sequence_properties(project.session,detail.id,start,end,position,chargePH),
    api().position_metrics(project.session,detail.id,metricStart,metricEnd,view.positionMetric||"",view.model||""),
    detail.kind==="DNA"?api().codon_metric_options(project.session,detail.id):Promise.resolve(null),
    detail.kind==="DNA"?api().rna_metric_options(project.session,detail.id,view.rnaAnalysisId||""):Promise.resolve(null)
  ]).then(([data,external,codon,rna])=>{
    if(activePropertyRequest!==request)return;
    const methodOpen=result.querySelector(".property-method")?.open;
    drawPositionMetricControls(external.tracks||[]);
    globalThis.setStructurePositionMetric(detail.id,external,{first:metricStart,last:metricEnd,length:detail.seq.length});
    drawCodonMetricControls(codon);
    drawRnaMetricControls(rna,{visible:{start:window.start+1,end:window.end},selection:range});
    result.replaceChildren();
    drawProperties(result,data,position,methodOpen,range,external);
  }).catch(error=>{
    if(activePropertyRequest===request){
      result.textContent=error.message||String(error);
      const panel=by("codonMetricResult");
      if(panel.getAttribute("aria-busy")==="true"){
        panel.replaceChildren(node("p","Unable to refresh sequence metrics."));
        panel.removeAttribute("aria-busy");
      }
    }
  }).finally(()=>{
    if(activePropertyRequest===request){
      result.removeAttribute("aria-busy");
      by("codonMetricResult").removeAttribute("aria-busy");
    }
  });
}

function drawCodonMetricControls(data){
  const controls=by("codonMetricControls"),host=by("codonMetricHost"),feature=by("codonMetricFeature");
  const status=by("codonMetricStatus"),panel=by("codonMetricResult");
  panel.removeAttribute("aria-busy");
  if(detail?.kind!=="DNA"||!view.propertiesOpen){controls.hidden=true;panel.replaceChildren();return;}
  const options=data?.features||[];
  controls.hidden=false;
  host.value=view.codonHost||"human";
  feature.replaceChildren();
  for(const item of options){
    const anyAvailable=item.available||item.rna_available;
    const label=item.label+" · "+item.length+" aa"+(!anyAvailable?" · unavailable":item.available?"":" · RNA folding only");
    const option=node("option",label);option.value=String(item.index);option.disabled=!anyAvailable;
    if(!anyAvailable)option.title=item.reason||item.rna_reason;
    feature.append(option);
  }
  if(!options.length){
    controls.hidden=true;status.textContent="";panel.replaceChildren(node("p","No annotated CDS is available for codon analysis."));return;
  }
  let selected=options.find(item=>item.index===Number(view.codonFeature));
  if(!selected||(!selected.available&&!selected.rna_available))
    selected=options.find(item=>item.available||item.rna_available)||options[0];
  view.codonFeature=selected.index;feature.value=String(selected.index);
  by("calculateCodonMetrics").disabled=!selected.available;
  status.textContent=selected.available?"":selected.reason;
  const analysis=(data?.analyses||[]).filter(item=>item.feature_index===selected.index&&item.host===host.value).at(-1);
  panel.replaceChildren();
  if(!analysis){
    if(selected.available)panel.append(node("p","Whole-CDS metrics are calculated on request and saved with their reference conditions."));
    return;
  }
  const summary=node("dl");summary.className="property-values codon-values";
  for(const [name,value] of [["CAI",analysis.cai],["tAI",analysis.tai],["GC",analysis.gc_percent]]){
    const cell=node("div");cell.append(node("dt",name),node("dd",value==null?"—":Number(value).toFixed(4)+(name==="GC"?"%":"")));
    summary.append(cell);
  }
  const description=node("p",analysis.host_label+" · "+analysis.feature+" · "+analysis.codon_count+" codons · "+analysis.assembly);
  const limitation=node("p",analysis.interpretation);limitation.className="property-note";
  const method=node("details"),methodTitle=node("summary","Method and provenance");
  method.append(methodTitle,node("p",analysis.method),node("p",analysis.conditions),
    node("p","Input · "+analysis.input.filename+" · DNA SHA-256 "+analysis.input.source_sha256+" · sequence SHA-256 "+analysis.input.sequence_sha256),
    node("p","Reference profile SHA-256 "+analysis.reference.profile_sha256),
    node("p","CAI source · "+analysis.reference.cai_source_url+" · "+analysis.reference.cai_cds_count+" RefSeq CDS"),
    node("p","tAI source · "+analysis.reference.tai_source_url+" · "+analysis.reference.tai_gene_count+" standard amino-acid tRNA genes"),
    node("p",analysis.software_version+" · "+analysis.created+(analysis.reused?" · reused saved result":" · saved result")));
  const usage=node("details"),usageTitle=node("summary","Codon usage · per 1,000 sense codons"),table=node("table");
  const head=node("tr");for(const label of ["Codon","AA","Count","Per 1,000"])head.append(node("th",label));table.append(head);
  for(const item of analysis.codon_usage){
    const row=node("tr");for(const value of [item.codon,item.amino_acid,item.count,item.per_1000.toFixed(2)])row.append(node("td",String(value)));
    table.append(row);
  }
  usage.append(usageTitle,table);
  panel.append(description,summary,limitation,method,usage);
}

function drawRnaMetricControls(data,ranges={}){
  const controls=by("rnaMetricControls"),scope=by("rnaMetricScope"),button=by("calculateRnaMetrics");
  const status=by("rnaMetricStatus"),panel=by("rnaMetricResult");
  if(detail?.kind!=="DNA"||!view.propertiesOpen){controls.hidden=true;panel.replaceChildren();return;}
  const options=data?.features||[];
  const selected=options.find(item=>item.index===Number(view.codonFeature));
  if(!selected){controls.hidden=true;panel.replaceChildren();return;}
  controls.hidden=false;
  const rnaAvailable=selected.rna_available??selected.available;
  scope.value=view.rnaScope||"whole";
  const region=scope.value==="visible"?ranges.visible:scope.value==="selection"?ranges.selection:null;
  const rangeAvailable=scope.value==="whole"||Boolean(region&&region.start<=region.end);
  button.disabled=!rnaAvailable||!rangeAvailable;
  status.textContent=!rnaAvailable?(selected.rna_reason||selected.reason):!rangeAvailable
    ?(scope.value==="selection"?"Select a DNA range first.":"The visible DNA range is unavailable."):"";
  const start=region?.start,end=region?.end;
  const regionKey=scope.value==="whole"?"whole":scope.value+":"+start+":"+end;
  const saved=data?.analysis;
  const analysis=saved?.feature_index===selected.index&&saved.region_key===regionKey?saved:null;
  panel.replaceChildren();
  if(!analysis){
    if(rnaAvailable)panel.append(node("p","RNA folding runs on request and is saved with its input range and conditions."));
    else panel.append(node("p",selected.rna_reason||selected.reason||"RNA folding is unavailable for this CDS."));
    return;
  }
  const heading=node("p",analysis.feature+" · "+analysis.region+" · "+Number(analysis.mfe_kcal_mol).toFixed(2)+" kcal/mol");
  heading.className="rna-metric-summary";
  const trackNote=node("p","Local unpaired probability is aligned to DNA positions. Select its position track to inspect bases and color the corresponding sequence.");
  trackNote.className="property-note";
  const folded=node("details"),label=node("summary","RNA structure · "+analysis.rna_sequence.length+" nt");
  const pre=node("pre");pre.className="rna-structure";
  const lines=[];
  for(let offset=0;offset<analysis.rna_sequence.length;offset+=80){
    const end=offset+80;
    lines.push((offset+1)+"–"+Math.min(end,analysis.rna_sequence.length)+"  "+analysis.rna_sequence.slice(offset,end));
    lines.push("          "+analysis.structure.slice(offset,end));
  }
  pre.textContent=lines.join("\n");folded.append(label,pre);
  const method=node("details"),title=node("summary","Method and provenance");
  method.append(title,node("p",analysis.method),node("p",analysis.conditions),node("p",analysis.interpretation),
    node("p","DNA source · "+analysis.source_filename+" · SHA-256 "+analysis.source_sha256),
    node("p","RNA sequence SHA-256 "+analysis.rna_sequence_sha256),
    node("p",analysis.software_version+" · "+analysis.created+(analysis.reused?" · reused saved result":" · saved result")));
  panel.append(heading,trackNote,folded,method);
}

function drawPositionMetricControls(tracks){
  const controls=by("positionMetricControls"),wrap=by("positionMetricSelectWrap"),select=by("positionMetric");
  controls.hidden=!project||!detail||!view.propertiesOpen;
  const structureImport=by("importStructurePositionMetrics");
  structureImport.hidden=detail?.kind!=="AA";
  structureImport.disabled=!view?.model;
  structureImport.title=view?.model?"Import values for the selected registered structure":"Select a registered structure first";
  const available=tracks.some(track=>track.key===view.positionMetric);
  if(view.positionMetric&&!available){
    view.positionMetric="";
    view.positionMetricByComponent ??={};
    view.positionMetricByComponent[detail.id]="";
  }
  wrap.hidden=!tracks.length;
  select.replaceChildren(node("option","Built-in property track"));select.lastChild.value="";
  for(const track of tracks){
    const scope=track.structure_id?"Structure · "+track.structure_file+" · chain "+(track.chain.trim()||"(blank)"):"";
    const option=node("option",[track.metric,track.unit,scope].filter(Boolean).join(" · "));
    option.value=track.key;option.title=[track.conditions,track.source].filter(Boolean).join(" · ");select.append(option);
  }
  select.value=view.positionMetric||"";
}

function drawProperties(panel,data,position,methodOpen,range,external){
  const dna=data.kind==="DNA", stats=data.summary;
  const list=node("dl");list.className="property-values";
  const quantity=(value,precision,unit="")=>value==null?"—":value.toFixed(precision)+unit;
  const fraction=stats.known?100*stats.gc/stats.known:null;
  const baseComposition=["A","C","G","T"].map(base=>base+" "+quantity(stats.known?100*(stats.counts[base]||0)/stats.known:null,1,"%")).join(" · ");
  const entries=dna?[
    ["GC",quantity(fraction,1,"%")],["Known bases",stats.known+"/"+stats.length],["A/C/G/T · % known",baseComposition],
    ["Average ssDNA mass",quantity(stats.mass,2," Da")],
    ["Average dsDNA mass",quantity(stats.ds_mass,2," Da")]
  ]:[
    ["Average mass",quantity(stats.mass,2," Da")],["pI",quantity(stats.pi,2)],
    ["Charge at pH "+stats.charge_pH,quantity(stats.charge_at_pH,2," e")],
    ["ε₂₈₀ (reduced)",quantity(stats.extinction,0," M⁻¹ cm⁻¹")],
    ["Mean hydropathy",quantity(stats.mean_hydropathy,2)],
    ["Known residues",stats.known+"/"+stats.length]
  ];
  for(const [label,value] of entries){
    const cell=node("div");cell.append(node("dt",label),node("dd",value));list.append(cell);
  }
  const focus=data.track.find(item=>item.position===position);
  const selected=external?.selected, externalRows=new Map((external?.values||[]).map(item=>[item.position,item]));
  const title=selected?selected.metric+(selected.kind==="RNA computed"?" · RNA position track":
    selected.kind==="External structure"?" · Structure position track":" · Imported position track"):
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
      ? "GC uses A, C, G and T as its denominator; ambiguous symbols remain in base counts. ssDNA mass models one "+(stats.circular?"circular strand.":"linear 5′-phosphorylated strand.")+
        " dsDNA mass models both strands and uses circular topology only for the complete circular record. The GC window "+(data.track_circular?"wraps at the origin with each base counted once.":"is shortened at the ends.")
      : "Average mass, pI and charge model one unmodified chain with free termini. ε₂₈₀ assumes reduced cysteines. Hydropathy uses the Kyte–Doolittle scale.")),
    node("p","A dash marks an unavailable value. The position track follows the registered record."));
  if(selected)method.append(node("p",(selected.kind==="RNA computed"?"Calculated track · ":selected.kind==="External structure"?"External structure track · ":"External sequence track · ")+selected.metric+" · "+selected.unit+
    (selected.structure_id?" · "+selected.structure_file+" · chain "+(selected.chain.trim()||"(blank)"):"")+" · "+selected.conditions+" · "+selected.source+
    " · "+selected.measured+" numeric values across "+selected.positions+" recorded positions · range "+
    (minimum==null||maximum==null?"unavailable":formatTrackValue(minimum)+"–"+formatTrackValue(maximum))));
  panel.append(list,...(dna?[drawDnaSampleAmount(data),drawDnaPrimerTm(data)]:[]),readout,track,method);
}

function drawDnaSampleAmount(data){
  const key=[project.session,detail.id,data.start,data.end].join("|");
  const state=dnaSampleAmounts.get(key)||{mass:"",volume:"",result:null,open:false};
  dnaSampleAmounts.set(key,state);
  const box=node("details");box.className="dna-sample-calculator";box.open=state.open;
  box.addEventListener("toggle",()=>{state.open=box.open;});
  box.append(node("summary","DNA sample amount"));
  const fields=node("div");fields.className="strip";
  const massLabel=node("label","Sample mass (ng)"),mass=node("input");
  mass.type="number";mass.min="0";mass.step="any";mass.value=state.mass;mass.setAttribute("aria-label","DNA sample mass in nanograms");massLabel.append(mass);
  const volumeLabel=node("label","Sample volume (µL)"),volume=node("input");
  volume.type="number";volume.min="0";volume.step="any";volume.value=state.volume;volume.setAttribute("aria-label","DNA sample volume in microliters");volumeLabel.append(volume);
  const calculate=node("button","Calculate");calculate.type="button";
  fields.append(massLabel,volumeLabel,calculate);
  const output=node("output");output.setAttribute("aria-live","polite");
  const note=node("p","Assumes the displayed range is a purified double-stranded DNA molecule. The full record's circular topology is used when applicable; copies are estimates from sequence-derived average molecular mass.");
  box.append(fields,note,output);
  const show=result=>{output.textContent="Estimated concentration "+result.concentration_ng_ul.toPrecision(3)+" ng/µL · "+
    result.copies.toExponential(2)+" copies · "+result.copies_per_ul.toExponential(2)+" copies/µL";};
  if(state.result&&state.mass===mass.value&&state.volume===volume.value)show(state.result);
  else output.textContent="Enter mass and volume to estimate concentration and copy number.";
  const changed=()=>{state.mass=mass.value;state.volume=volume.value;state.result=null;
    output.textContent="Recalculate for the entered mass and volume.";};
  mass.addEventListener("input",changed);volume.addEventListener("input",changed);
  calculate.addEventListener("click",async()=>{
    const massValue=Number(mass.value),volumeValue=Number(volume.value);
    if(!mass.value||!volume.value||!Number.isFinite(massValue)||!Number.isFinite(volumeValue)||massValue<=0||volumeValue<=0){
      output.textContent="Enter positive finite mass and volume values.";return;
    }
    state.mass=mass.value;state.volume=volume.value;state.result=null;output.textContent="Calculating…";
    try{
      const result=await api().dna_sample_amount(project.session,detail.id,data.start,data.end,massValue,volumeValue);
      if(state.mass!==mass.value||state.volume!==volume.value)return;
      state.result=result;show(result);
    }catch(error){output.textContent=error.message;}
  });
  return box;
}

function drawDnaPrimerTm(data){
  const key=[project.session,detail.id,data.start,data.end].join("|");
  const state=dnaPrimerTmResults.get(key)||{sodium:"50",primer:"250",result:null,open:false};
  dnaPrimerTmResults.set(key,state);
  const box=node("details");box.className="dna-primer-tm";box.hidden=view.propertiesScope!=="selection";box.open=state.open;
  box.addEventListener("toggle",()=>{state.open=box.open;});
  box.append(node("summary","Primer Tm estimate"));
  const fields=node("div");fields.className="strip";
  const sodiumLabel=node("label","Na+ (mM)"),sodium=node("input");
  sodium.type="number";sodium.min="0";sodium.step="any";sodium.value=state.sodium;sodium.setAttribute("aria-label","Sodium concentration in millimolar");sodiumLabel.append(sodium);
  const primerLabel=node("label","Primer (nM)"),primer=node("input");
  primer.type="number";primer.min="0";primer.step="any";primer.value=state.primer;primer.setAttribute("aria-label","Primer concentration in nanomolar");primerLabel.append(primer);
  const calculate=node("button","Calculate Tm");calculate.type="button";
  const validLength=data.summary.length>=2&&data.summary.length<=200;
  calculate.disabled=!validLength;
  fields.append(sodiumLabel,primerLabel,calculate);
  const output=node("output");output.setAttribute("aria-live","polite");
  const note=node("p","Biopython DNA_NN4 nearest-neighbor parameters (SantaLucia & Hicks 2004) with salt correction 5. Selected bases are treated as fully paired; mismatches, dangling ends, loops and binding-site search are not modeled. Defaults: 50 mM Na+ and 250 nM primer.");
  box.append(fields,note,output);
  const show=result=>{output.textContent=result.tm_c.toFixed(2)+" °C · "+result.length+" nt · "+
    result.sodium_mM+" mM Na+ · "+result.primer_nM+" nM primer";};
  if(!validLength)output.textContent="Select 2–200 DNA bases to estimate Tm.";
  else if(state.result&&state.sodium===sodium.value&&state.primer===primer.value)show(state.result);
  else output.textContent="Select DNA scope and calculate the annealed-range Tm.";
  const changed=()=>{state.sodium=sodium.value;state.primer=primer.value;state.result=null;
    output.textContent="Recalculate for the entered conditions.";};
  sodium.addEventListener("input",changed);primer.addEventListener("input",changed);
  calculate.addEventListener("click",async()=>{
    const sodiumValue=Number(sodium.value),primerValue=Number(primer.value);
    if(!sodium.value||!primer.value||!Number.isFinite(sodiumValue)||!Number.isFinite(primerValue)||sodiumValue<=0||primerValue<=0){
      output.textContent="Enter positive finite sodium and primer concentrations.";return;
    }
    state.sodium=sodium.value;state.primer=primer.value;state.result=null;output.textContent="Calculating…";
    try{
      const result=await api().calculate_primer_tm(project.session,detail.id,data.start,data.end,sodiumValue,primerValue);
      if(state.sodium!==sodium.value||state.primer!==primer.value)return;
      state.result=result;show(result);
    }catch(error){output.textContent=error.message;}
  });
  return box;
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
  const sapOption=option.querySelector('option[value="sap"]');
  const active=Boolean(activeStructurePositionMetric&&detail&&view?.positionMetric&&
    activeStructurePositionMetric.component===detail.id&&activeStructurePositionMetric.key===view.positionMetric&&
    (!activeStructurePositionMetric.structureId||activeStructurePositionMetric.structureId===view?.model)&&
    activeStructurePositionMetric.complete);
  const sapActive=Boolean(activeStructureSAP&&detail?.kind==="AA"&&coordinates&&
    activeStructureSAP.component===detail.id&&activeStructureSAP.structureId===view?.model&&
    activeStructureSAP.structureHash===coordinates.hash);
  const canLoad=detail?.kind==="AA"&&Boolean(view?.positionMetric)&&detail.seq.length<=10001;
  positionOption.hidden=!active&&view?.structureColor!=="positionMetric";
  positionOption.disabled=!active||!coordinates;
  sapOption.hidden=!sapActive&&view?.structureColor!=="sap";
  sapOption.disabled=!sapActive||!coordinates;
  option.disabled=!coordinates;
  if(view?.structureColor==="positionMetric"&&!detail){
    option.value="default";legend.hidden=true;
    return "default";
  }
  if(view?.structureColor==="sap"&&!sapActive){
    option.value="default";legend.hidden=!coordinates;
    legend.textContent=coordinates?"SAP is not available for this structure":"";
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
  option.value=view?.structureColor==="sap"&&sapActive?"sap":
    view?.structureColor==="hydropathy"?"hydropathy":
    view?.structureColor==="positionMetric"&&active?"positionMetric":"default";
  legend.hidden=!coordinates||option.value==="default";
  if(legend.hidden)return "default";
  if(option.value==="sap"){
    const track=activeStructureSAP;
    const values=track.residues.filter(row=>Number.isFinite(row.value)).map(row=>row.value);
    const range=values.length?formatTrackValue(Math.min(...values))+"–"+formatTrackValue(Math.max(...values))+" SAP score":"No scored residues";
    legend.dataset.colorMode="sap";
    legend.title=[track.region,track.conditions,track.source].filter(Boolean).join(" · ");
    const context=track.context_chain?" · context chain "+track.context_chain:" · isolated chain";
    legend.textContent="SAP · static selected chain"+context+" · "+range+" · Gray incomplete/unmapped"+
      (movingModel?" · Overlay uses candidate colors":"");
    return "sap";
  }
  if(option.value==="positionMetric"){
    const track=activeStructurePositionMetric.selected;
    const range=track.minimum==null||track.maximum==null?"No numeric values":
      formatTrackValue(track.minimum)+"–"+formatTrackValue(track.maximum)+" "+track.unit;
    legend.dataset.colorMode="positionMetric";
    const scope=track.structure_id?" · "+track.structure_file+" · chain "+(track.chain.trim()||"(blank)"):"";
    legend.title=[track.structure_id?"Structure-specific":null,track.conditions,track.source].filter(Boolean).join(" · ");
    legend.textContent=track.metric+scope+" · "+range+" · Gray missing/unmapped"+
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
action("proteinChargePH",()=>{
  const value=by("proteinChargePH").value,ph=Number(value);
  if(!value||!Number.isFinite(ph)||ph<0||ph>14){
    by("proteinChargePHStatus").textContent="Enter a finite pH from 0 to 14.";
    by("proteinChargePH").value=String(view.propertyPH??7);return;
  }
  view.propertyPH=ph;by("proteinChargePHStatus").textContent="";
  updateProperties();return save();
},"change");
action("positionMetric",()=>{
  view.positionMetric=by("positionMetric").value;
  view.positionMetricByComponent ??={};
  view.positionMetricByComponent[view.component]=view.positionMetric;
  view.positionMetricComponent=view.component;
  updateProperties();return save();
},"change");
action("codonMetricHost",()=>{
  view.codonHost=by("codonMetricHost").value;activePropertyRequest=null;updateProperties();return save();
},"change");
action("codonMetricFeature",()=>{
  view.codonFeature=Number(by("codonMetricFeature").value);activePropertyRequest=null;updateProperties();return save();
},"change");
action("rnaMetricScope",()=>{
  view.rnaScope=by("rnaMetricScope").value;activePropertyRequest=null;updateProperties();return save();
},"change");
action("calculateCodonMetrics",async()=>{
  if(!project||detail?.kind!=="DNA")return;
  const session=project.session,component=detail.id,button=by("calculateCodonMetrics"),status=by("codonMetricStatus");
  button.disabled=true;status.textContent="Calculating…";
  try{
    await api().calculate_codon_metrics(session,component,Number(by("codonMetricFeature").value),by("codonMetricHost").value);
    if(project?.session!==session)return;
    const updated=await api().current();
    if(project?.session!==session)return;
    project=updated;prepareMetric();drawTree();drawPlot();
    activePropertyRequest=null;updateProperties();
  }finally{
    button.disabled=false;
  }
});
action("calculateRnaMetrics",async()=>{
  if(!project||detail?.kind!=="DNA")return;
  const session=project.session,component=detail.id,scope=by("rnaMetricScope").value;
  let start=null,end=null;
  if(scope==="visible"){
    const window=sequenceWindow();start=window.start+1;end=window.end;
  }else if(scope==="selection"){
    const range=activeSequenceRange();
    if(!range){by("rnaMetricStatus").textContent="Select a DNA range first.";return;}
    ({start,end}=range);
  }
  const button=by("calculateRnaMetrics"),status=by("rnaMetricStatus");
  button.disabled=true;status.textContent="Calculating…";
  try{
    const analysis=await api().calculate_rna_metrics(
      session,component,Number(by("codonMetricFeature").value),scope,start,end);
    if(project?.session!==session)return;
    view.rnaAnalysisId=analysis.id;
    view.rnaAnalysisIdByComponent ??={};
    view.rnaAnalysisIdByComponent[component]=analysis.id;
    view.positionMetric=analysis.position_track_key;
    view.positionMetricByComponent ??={};
    view.positionMetricByComponent[component]=view.positionMetric;
    view.positionMetricComponent=component;
    await save();
    const updated=await api().current();
    if(project?.session!==session)return;
    project=updated;prepareMetric();drawTree();drawPlot();
    activePropertyRequest=null;updateProperties();
  }catch(error){
    status.textContent=error.message||String(error);
  }finally{
    button.disabled=false;
  }
});
action("importPositionMetrics",()=>openImport("Position metrics"));
action("importStructurePositionMetrics",()=>openImport("Structure position metrics"));
action("structureColor",()=>{
  view.structureColor=by("structureColor").value;
  highlight();return save();
},"change");
