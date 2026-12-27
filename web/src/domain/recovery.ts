import type {ProjectDataset, MeasurementObservation as Row} from './webviewTypes';
import {parseMeasurementDelimitedTextDetailed as parse} from './sequenceTools';
import {isProjectDataset} from './webviewData';

export const legacyRows=(p:ProjectDataset)=>p.measurements.filter(m=>/^csv-\d+-\d+$/.test(m.id));
export const previews=(p:ProjectDataset)=>p.components.filter(c=>c.id.startsWith('lib-cmp-')&&c.label.startsWith('Library: '));
export function protectedPart(p:ProjectDataset,id:string){
  return p.structures.some(s=>s.componentId===id)||p.sceneLayers?.includes(id)||
    p.components.some(c=>c.linkedCodingComponentId===id||c.linkedProteinComponentId===id)||
    p.candidates.some(c=>p.components.filter(x=>x.candidateId===c.id).every(x=>x.id===id)&&p.components.some(x=>x.candidateId===c.id));
}
function key(row:Omit<Row,'id'>){
  return JSON.stringify(Object.entries(row).filter(([k,v])=>k!=='id'&&v!=null&&v!=='').sort(([a],[b])=>a.localeCompare(b)));
}
export function reconcile(p:ProjectDataset,text:string){
  const before=parse(text,p.candidates,'previous'),after=parse(text,p.candidates,'canonical');
  const sources=new Map(after.rows.map((r,i)=>[after.recordNumbers![i],r]));
  const old=new Map<string,number[]>();
  before.rows.forEach((r,i)=>{
    const k=key(r);
    old.set(k,[...(old.get(k)??[]),before.recordNumbers![i]]);
  });
  const rows=legacyRows(p);
  const counts=new Map<string,number>();
  for(const r of rows)counts.set(key(r),(counts.get(key(r))??0)+1);
  const matches=rows.map(row=>{
    const indices=old.get(key(row))??[];
    const record=indices[0];
    const proposed=sources.get(record);
    if(!indices.length||!proposed)return {row,reason:'No verified source match'};
    if(indices.length!==1||counts.get(key(row))!==1)return {row,reason:'Ambiguous match · check duplicates'};
    if(key(row)===key(proposed))return {row,reason:'Matches record '+record};
    if(p.measurements.some(r=>r.id!==row.id&&key(r)===key(proposed)))return {row,reason:'Would duplicate another reading'};
    return {row,record,proposed,reason:'Source record '+record};
  });
  return {matches,error:before.error||after.error,ignored:after.ignored};
}

export function repairedCopy(p:ProjectDataset,text:string,ids:Set<string>){
  const updates=new Map(reconcile(p,text).matches.flatMap(m=>m.proposed&&ids.has(m.row.id)?[[m.row.id,m.proposed] as const]:[]));
  const remove=new Set(previews(p).filter(c=>ids.has(c.id)&&!protectedPart(p,c.id)).map(c=>c.id));
  if(!ids.size||ids.size!==updates.size+remove.size)throw Error('Review changed selections.');
  const components=p.components.filter(c=>!remove.has(c.id));
  const measurements=p.measurements.map(row=>{
    const replacement=updates.get(row.id);
    return replacement?{...replacement,id:'reviewed-'+row.id}:row;
  });
  const reset=remove.has(p.defaultComponentId);
  const copy:ProjectDataset={...p,title:p.title+' · Reviewed copy',components,measurements,
    defaultComponentId:reset?components[0].id:p.defaultComponentId,defaultPosition:reset?1:p.defaultPosition,
    defaultCompareComponentId:reset||remove.has(p.defaultCompareComponentId??'')?undefined:p.defaultCompareComponentId,
    defaultMetric:measurements.some(r=>r.metric===p.defaultMetric)?p.defaultMetric:measurements[0]?.metric??'',
    note:[p.note,'Review · original '+p.id,...Array.from(ids,id=>{
      const old=p.measurements.find(r=>r.id===id),next=updates.get(id);
      return old&&next?id+' · '+old.candidateId+' / '+old.metric+' → '+next.candidateId+' / '+next.metric:'Excluded preview · '+id;
    })].filter(Boolean).join('\n')};
  if(!isProjectDataset(copy))throw Error('Copy failed validation. Original unchanged.');
  return copy;
}
