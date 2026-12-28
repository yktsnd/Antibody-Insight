import {csvCell,parseReceiptTable} from './receiptReview';
import type {ProjectDataset} from './webviewTypes';
import {workspaceIdentity,serializeSelection,restoreWorkspaceSelection,type WorkspaceSelection} from './workspaceSelection';

export interface Decision {
  date:string;
  subject:string;
  state:'Hold'|'Reviewed'|'Exclude';
  reason:string;
  view:string;
  evidence:Record<string,string>;
}

export function validHistory(p:Partial<ProjectDataset>){
  if(p.receipts!==undefined && (!Array.isArray(p.receipts)||p.receipts.some(s=>typeof s!=='string')))return false;
  return p.decisions===undefined || (Array.isArray(p.decisions)&&p.decisions.every(d=>
    d && ['Hold','Reviewed','Exclude'].includes(d.state) &&
    [d.date,d.subject,d.reason,d.view].every(s=>typeof s==='string') &&
    d.evidence && typeof d.evidence==='object' && !Array.isArray(d.evidence) &&
    Object.values(d.evidence).every(s=>typeof s==='string')));
}

// Exclude annotations and presentation defaults. Keep the complete underlying
// records in the identity check, even for changes outside the two selected rows.
export function evidenceProject(p:ProjectDataset):ProjectDataset{
  const {decisions,inspection,sceneLayers,...rest}=p;
  return {...rest,title:'',subtitle:'',note:'',defaultPosition:1,defaultComponentId:'',
    defaultCompareComponentId:undefined,defaultMetric:''};
}

async function digest(data:unknown){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}

export async function evidenceFor(p:ProjectDataset,v:WorkspaceSelection){
  const chains=p.components.filter(c=>c.id===v.componentId||c.id===v.compareId);
  const ids=new Set(chains.map(c=>c.candidateId));
  const metric=p.measurements[v.plot?.yRow??-1]?.metric;
  const other=p.measurements[v.plot?.xRow??-1]?.metric;
  const scope:Record<string,unknown>={
    Candidates:p.candidates.filter(c=>ids.has(c.id)),
    Sequences:p.components.filter(c=>ids.has(c.candidateId)),
    Structures:p.structures.filter(c=>ids.has(c.candidateId)),
    Axes:[p.measurements[v.plot?.yRow??-1]?.id,p.measurements[v.plot?.xRow??-1]?.id],
    Measurements:p.measurements.filter(m=>ids.has(m.candidateId)||m.metric===metric||m.metric===other),
    Receipts:(p.receipts??[]).flatMap(text=>{
      const {records,error}=parseReceiptTable(text);
      const col=records[0]?.lastIndexOf('candidate_id')??-1;
      if(error||col<0)return [[text]];
      return records.slice(1).filter(r=>!r[col]||ids.has(r[col]));
    })
  };
  return Object.fromEntries(await Promise.all(Object.entries(scope).map(async ([name,data])=>[name,await digest(data)])));
}

export async function recordDecision(p:ProjectDataset,v:WorkspaceSelection,state:Decision['state'],reason:string):Promise<Decision>{
  const labels=[v.componentId,v.compareId].filter(Boolean).map(id=>{
    const c=p.components.find(x=>x.id===id)!;
    return p.candidates.find(x=>x.id===c.candidateId)?.label+' · '+c.label+' ['+c.id+']';
  });
  const m=p.measurements[v.plot?.yRow??-1];
  const subject=[labels.join(' ↔ '),'position '+v.position,v.scheme.toUpperCase(),
    m && [m.metric,m.unit,m.conditions,m.source].filter(Boolean).join(' · ')].filter(Boolean).join(' / ');
  return {date:new Date().toISOString(),subject,state,reason:reason.trim(),
    view:await serializeSelection(evidenceProject(p),v),evidence:await evidenceFor(p,v)};
}

export async function inspectDecision(p:ProjectDataset,d:Decision,base=evidenceProject(p)){
  const saved=JSON.parse(d.view) as WorkspaceSelection;
  const current=await evidenceFor(p,saved);
  const changes=Object.keys(current).filter(k=>current[k]!==d.evidence[k]);

  // Only allow the same selected IDs, exact evidence, axis rows and coordinate
  // fingerprints. Unrelated additions do not invalidate a checked selection.
  const raw=changes.length ? d.view : JSON.stringify({...saved,digest:await workspaceIdentity(base)});
  const view=await restoreWorkspaceSelection(base,{getItem:()=>raw});
  return {changes,view};
}

export function additionalDecisions(existing:Decision[],incoming:Decision[]){
  const key=(d:Decision)=>JSON.stringify([d.date,d.subject,d.state,d.reason,d.view,Object.entries(d.evidence).sort(([a],[b])=>a.localeCompare(b))]);
  const seen=new Set(existing.map(key));
  return incoming.filter(d=>{
    const k=key(d);
    if(seen.has(k))return false;
    seen.add(k);
    return true;
  });
}

export async function decisionHistory(project:ProjectDataset){
  const rows=[];
  const items=[...project.decisions??[]].reverse().sort((a,b)=>b.date.localeCompare(a.date));
  const base=evidenceProject(project);
  for(const item of items){
    try{
      const result=await inspectDecision(project,item,base);
      rows.push({item,...result,check:result.changes.length?result.changes.join(', '):result.view?'':'Selection unavailable'});
    }catch{
      rows.push({item,view:undefined,changes:[],check:'Cannot verify evidence'});
    }
  }
  return rows;
}

export type HistoryRow=Awaited<ReturnType<typeof decisionHistory>>[number];

export function historyCsv(rows:HistoryRow[]){
  return [['date_utc','decision','reason','original_subject','recheck_reason'],
    ...rows.map(({item,check})=>[item.date,item.state,item.reason,item.subject,check])]
    .map(row=>row.map(csvCell).join(',')).join('\r\n');
}
