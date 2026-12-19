"use strict";

let mapKey;
const twoPi=2*Math.PI, origin=-Math.PI/2;
let mapRestrictionKey=null, mapRestrictionQuery=null, mapRestrictionResult=null;
let mapRestrictionError="", mapRestrictionLoading=false, mapRestrictionTicket=0, mapRestrictionRevision=0;

function updatePlasmidMap(){
  const available=detail?.kind==="DNA", opened=Boolean(available&&view.mapOpen);
  const toggle=by("mapToggle"), panel=by("mapPanel");
  toggle.hidden=!available;toggle.setAttribute("aria-expanded",String(opened));panel.hidden=!opened;
  if(!opened){mapKey=null;return;}
  const key=project.session+"|"+detail.id;
  if(mapKey!==key){mapKey=key;mountPlasmidMap(panel);}
  syncMapRestrictionSearch(key);
  const selected=view.mapFeatures?.[detail.id];
  by("mapFeature").value=selected??"";
  const feature=detail.features[selected];
  const length=detail.seq.length;
  by("mapPosition").textContent=view.position+" / "+length+" nt";
  const intervals=node("div");
  if(feature){
    intervals.className="map-intervals";
    for(const [first,last,strand] of feature.parts){
      const jump=node("button",first+"–"+last+(strand===1?" →":strand===-1?" ←":""));
      jump.title=strand===1?"Forward":strand===-1?"Reverse":"Strand unspecified";
      jump.onclick=()=>at(strand===-1?last:first);
      intervals.append(jump);
    }
  }
  by("mapIntervals").replaceChildren(intervals);
  const circular=detail.topology==="circular";
  if(circular)drawCircularMap(by("plasmidCircle"),feature);
  else{
    const linear=by("linearMap");
    linear.replaceChildren();drawFeatureScale(linear,0,length);
    drawLinearRestrictionTrack(linear);
  }
  renderRestrictionControls(key);
}

function mountPlasmidMap(panel){
  panel.replaceChildren();
  if(detail.topology==="circular"){
    const canvas=node("canvas");canvas.id="plasmidCircle";
    canvas.width=320;canvas.height=320;
    canvas.setAttribute("aria-label","Circular sequence map. Use Position or the annotation controls for keyboard navigation.");
    canvas.onclick=event=>{
      const rect=canvas.getBoundingClientRect(), dx=(event.clientX-rect.left)/rect.width-.5, dy=(event.clientY-rect.top)/rect.height-.5;
      const radius=Math.hypot(dx,dy);
      if(radius<.24||radius>.47)return;
      const fraction=((Math.atan2(dy,dx)-origin+twoPi)%twoPi)/twoPi;
      at(Math.min(detail.seq.length,1+Math.floor(fraction*detail.seq.length)));
    };
    panel.append(canvas);
  }
  const side=node("div");side.className="map-info";
  const position=node("output");position.id="mapPosition";
  const source=node("select");source.id="mapFeature";source.setAttribute("aria-label","Map annotation");
  source.append(opt("Choose annotation",""),...detail.features.flatMap((feature,i)=>feature.parts.length?[opt(featureCaption(feature),i)]:[]));
  source.disabled=source.options.length===1;
  source.onchange=()=>{
    view.mapFeatures??={};
    const id=source.value===""?null:Number(source.value);
    view.mapFeatures[detail.id]=id;
    if(id===null){updatePlasmidMap();save().catch(report);return;}
    const [first,last,strand]=detail.features[id].parts[0];
    if(detail.features[id].type==="CDS")view.cdsFeature=id;
    at(strand===-1?last:first);
  };
  const intervals=node("div");intervals.id="mapIntervals";
  const search=node("form");search.id="restrictionSearch";search.className="restriction-search";
  const enzyme=node("input");enzyme.id="restrictionEnzyme";enzyme.type="search";
  enzyme.placeholder="EcoRI";enzyme.autocomplete="off";enzyme.maxLength=64;
  enzyme.setAttribute("aria-label","Restriction enzyme name");
  const find=node("button","Find sites");find.type="submit";
  search.append(enzyme,find);
  search.onsubmit=event=>{event.preventDefault();searchRestrictionSites(enzyme.value);};
  const status=node("output");status.id="restrictionStatus";status.setAttribute("role","status");
  status.setAttribute("aria-live","polite");
  const sites=node("select");sites.id="restrictionSites";sites.setAttribute("aria-label","Restriction sites");
  sites.disabled=true;sites.onchange=()=>{if(sites.value!=="")selectRestrictionSite(Number(sites.value));};
  side.append(position,source,intervals,search,status,sites);
  if(detail.topology!=="circular"){
    const linear=node("div");linear.id="linearMap";side.append(linear);
  }
  panel.append(side);
}

function syncMapRestrictionSearch(key){
  view.restrictionEnzymeByComponent??={};
  const enzyme=view.restrictionEnzymeByComponent[detail.id]||"";
  if(mapRestrictionKey===key&&mapRestrictionQuery===enzyme)return;
  mapRestrictionKey=key;mapRestrictionQuery=enzyme;mapRestrictionResult=null;
  mapRestrictionError="";mapRestrictionLoading=false;mapRestrictionTicket++;mapRestrictionRevision++;
  if(enzyme)queueMicrotask(()=>searchRestrictionSites(enzyme,key));
}

async function searchRestrictionSites(value,key=project.session+"|"+detail.id){
  const session=project?.session,component=detail?.id;
  if(!session||!component)return;
  const enzyme=String(value||"").trim();
  view.restrictionEnzymeByComponent??={};
  if(enzyme)view.restrictionEnzymeByComponent[detail.id]=enzyme;
  else delete view.restrictionEnzymeByComponent[detail.id];
  mapRestrictionKey=key;mapRestrictionQuery=enzyme;mapRestrictionResult=null;
  mapRestrictionError="";mapRestrictionLoading=Boolean(enzyme);
  const ticket=++mapRestrictionTicket;mapRestrictionRevision++;
  updatePlasmidMap();
  await save();
  if(!enzyme)return;
  if(ticket!==mapRestrictionTicket||project?.session!==session||detail?.id!==component)return;
  try{
    const result=await api().find_restriction_sites(session,component,enzyme);
    if(ticket!==mapRestrictionTicket||project?.session!==session||detail?.id!==component)return;
    mapRestrictionResult=result;mapRestrictionRevision++;
  }catch(error){
    if(ticket!==mapRestrictionTicket||project?.session!==session||detail?.id!==component)return;
    mapRestrictionError=error?.message||String(error);mapRestrictionRevision++;
  }finally{
    if(ticket===mapRestrictionTicket&&project?.session===session&&detail?.id===component){
      mapRestrictionLoading=false;updatePlasmidMap();
    }
  }
}

function renderRestrictionControls(key){
  const enzyme=view.restrictionEnzymeByComponent?.[detail.id]||"";
  const input=by("restrictionEnzyme");
  if(document.activeElement!==input)input.value=enzyme;
  const status=by("restrictionStatus"),select=by("restrictionSites");
  const result=mapRestrictionResult?.component===detail.id&&mapRestrictionResult.enzyme===enzyme
    ?mapRestrictionResult:null;
  const resultKey=key+"|"+mapRestrictionRevision;
  if(select.dataset.resultKey!==resultKey){
    select.replaceChildren(opt(result?.sites.length?"Choose a recognition site":"No sites", ""));
    for(const [index,site] of (result?.sites||[]).entries()){
      const interval=site.wraps_origin?site.start+"↻"+site.end:
        site.start===site.end?String(site.start):site.start+"–"+site.end;
      const cuts=site.cuts.length?site.cuts.map(cut=>cut.cut_after===null?
        "cut outside record":"cut after "+cut.cut_after+" nt").join(", "):"cut not defined";
      const choice=opt(interval+" · "+site.orientation+" · "+cuts,String(index));
      choice.title="Cut coordinates use Biopython's first base of the 3′ fragment convention.";
      select.append(choice);
    }
    select.dataset.resultKey=resultKey;
  }
  status.title="Cut coordinates use Biopython's first base of the 3′ fragment convention; no digest is simulated.";
  select.disabled=!result?.sites.length;
  if(mapRestrictionLoading)status.textContent="Searching…";
  else if(mapRestrictionError)status.textContent=mapRestrictionError;
  else if(!enzyme)status.textContent="";
  else if(result){
    const count=result.sites.length;
    const pieces=[result.enzyme+" · "+count+" site"+(count===1?"":"s")];
    if(!result.complete)pieces.push(result.ambiguous_symbols+" ambiguous base"+
      (result.ambiguous_symbols===1?"":"s")+"; additional sites may be missed");
    if(result.topology==="unknown")pieces.push("topology unknown; boundary-spanning sites not searched");
    status.textContent=pieces.join(" · ");
  }else status.textContent=enzyme+" · no results";
}

function selectRestrictionSite(index){
  const site=mapRestrictionResult?.sites[index];
  if(!site)return;
  if(site.wraps_origin){
    view.sequenceRange=null;view.position=site.start;drawSequence();save().catch(report);
  }else setSequenceRange(site.start,site.end,site.start);
}

function drawLinearRestrictionTrack(container){
  const sites=mapRestrictionResult?.component===detail.id?mapRestrictionResult.sites:[];
  if(!sites.length)return;
  const canvas=node("canvas");canvas.className="restriction-track";
  canvas.width=640;canvas.height=28;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",mapRestrictionResult.enzyme+" recognition and cut positions");
  const ctx=canvas.getContext("2d"),width=canvas.width,length=detail.seq.length;
  ctx.strokeStyle=themeColor("--accent");ctx.lineWidth=1.5;
  for(const site of sites){
    const x=(site.start-.5)*width/length;
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,13);ctx.stroke();
    ctx.strokeStyle=themeColor("--diff-mark");
    for(const cut of site.cuts){
      if(cut.first_3prime_base===null)continue;
      const cutX=(cut.first_3prime_base-.5)*width/length;
      ctx.beginPath();ctx.moveTo(cutX,14);ctx.lineTo(cutX,27);ctx.stroke();
    }
    ctx.strokeStyle=themeColor("--accent");
  }
  canvas.title=mapRestrictionResult.enzyme+" recognition sites (top) and cut positions (bottom)";
  canvas.onclick=event=>{
    const rect=canvas.getBoundingClientRect();
    const position=Math.max(1,Math.min(length,Math.floor((event.clientX-rect.left)*length/rect.width)+1));
    let closest=0,distance=Infinity;
    sites.forEach((site,index)=>{
      const next=Math.abs(site.start-position);
      if(next<distance){distance=next;closest=index;}
    });
    selectRestrictionSite(closest);
  };
  container.append(canvas);
}

function drawCircularMap(canvas,selected){
  const ctx=canvas.getContext("2d"), size=canvas.width;
  const from=position=>origin+twoPi*position/detail.seq.length;
  ctx.clearRect(0,0,size,size);ctx.save();ctx.translate(size/2,size/2);
  function arc(radius,a,b,color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.arc(0,0,radius,a,b);ctx.stroke();
  }
  const line=themeColor("--strong-line"), accent=themeColor("--accent");
  arc(112,0,twoPi,line,2);
  const features=detail.features.filter(f=>f!==selected);
  if(selected)features.push(selected);
  for(const feature of features){
    const color=feature===selected?accent:feature.type==="CDS"?themeColor("--exp-fg"):themeColor("--secondary");
    for(const [first,last,strand] of feature.parts){
      const radius=strand===1?125:strand===-1?99:112;
      arc(radius,from(first-1),from(last),color,feature===selected?11:5);
    }
  }
  function tick(angle,inner,outer,color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    ctx.moveTo(Math.cos(angle)*inner,Math.sin(angle)*inner);
    ctx.lineTo(Math.cos(angle)*outer,Math.sin(angle)*outer);ctx.stroke();
  }
  tick(origin,131,140,line,3);
  const sites=mapRestrictionResult?.component===detail.id?mapRestrictionResult.sites:[];
  for(const site of sites){
    tick(from(site.start-1),140,149,accent,2);
    for(const cut of site.cuts){
      if(cut.first_3prime_base!==null)tick(from(cut.first_3prime_base-.5),88,99,themeColor("--diff-mark"),1.5);
    }
  }
  tick(from(view.position-.5),85,140,themeColor("--diff-mark"),4);
  ctx.fillStyle=themeColor("--text-main");ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font='600 22px "IBM Plex Sans",system-ui,sans-serif';
  ctx.fillText(detail.seq.length.toLocaleString()+" nt",0,0);
  ctx.restore();
}

action("mapToggle",()=>{
  view.mapOpen=!view.mapOpen;
  if(view.mapOpen)view.numberingOpen=view.regionsOpen=view.propertiesOpen=false;
  drawSequence();return save();
});
