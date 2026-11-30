"use strict";

let mapKey;
const twoPi=2*Math.PI, origin=-Math.PI/2;

function updatePlasmidMap(){
  const available=detail?.kind==="DNA", opened=Boolean(available&&view.mapOpen);
  const toggle=by("mapToggle"), panel=by("mapPanel");
  toggle.hidden=!available;toggle.setAttribute("aria-expanded",String(opened));panel.hidden=!opened;
  if(!opened){mapKey=null;return;}
  const key=project.session+"|"+detail.id;
  if(mapKey!==key){mapKey=key;mountPlasmidMap(panel);}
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
  }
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
  source.append(opt("Choose annotation",""),...detail.features.flatMap((feature,i)=>feature.parts.length?[opt(feature.label+" · "+feature.type,i)]:[]));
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
  side.append(position,source,intervals);
  if(detail.topology!=="circular"){
    const linear=node("div");linear.id="linearMap";side.append(linear);
  }
  panel.append(side);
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
  tick(from(view.position-.5),85,140,themeColor("--diff-mark"),4);
  ctx.fillStyle=themeColor("--text-main");ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font="600 22px Segoe UI";
  ctx.fillText(detail.seq.length.toLocaleString()+" nt",0,0);
  ctx.restore();
}

action("mapToggle",()=>{
  view.mapOpen=!view.mapOpen;
  if(view.mapOpen)view.numberingOpen=view.regionsOpen=view.propertiesOpen=false;
  drawSequence();return save();
});
