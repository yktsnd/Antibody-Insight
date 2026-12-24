import type {MeasurementObservation} from './webviewTypes';

export interface USProduct {
  brand:string; proper:string; bla:string; applicant:string; pathway:string;
  names:string[]; dates:string[]; routes:string[];
}
export interface MarketMetric {
  metric:string; unit:string; conditions:string; source:string;
  members:{id:string;value:number}[];
}
interface Listing {
  brand:string; proper:string; names:string[]; code:string; org:string; detail:string; url?:string;
}
export interface Catalog {
  europe:Listing[]; japan:Listing[];
  month:string; products:USProduct[]; metrics:MarketMetric[];
  links:Record<string,{pdbs:string[];format:string;target:string}>;
  sources:{url:string;sha256:string}[];
}

let pending:Promise<Catalog>|undefined;
export function marketCatalog():Promise<Catalog> {
  if(!pending) pending=fetch(import.meta.env.BASE_URL+'atlas/us-products.json')
    .then(async r=>{
      if(!r.ok) throw Error();
      const data:Catalog=await r.json();
      if(!data.products?.length||!data.metrics?.length||data.metrics.some(m=>!m.members.length||
        m.members.some(item=>!Number.isFinite(item.value))||new Set(m.members.map(item=>item.id)).size!==m.members.length)) throw Error();
      return data;
    }).catch(()=>{pending=undefined;throw Error('US reference unavailable. Reload to retry.')});
  return pending;
}

export function matchedMetric(data:Catalog,rows:MeasurementObservation[]){
  if(!rows.length)return undefined;
  return data.metrics.find(metric=>rows.every(row=>row.kind==='CALC'&&row.metric===metric.metric&&
    metric.conditions===row.conditions&&metric.source===row.source&&metric.unit===row.unit&&Number.isFinite(row.value)));
}

export function marketBins(metric:MarketMetric,marks:number[]){
  const values=metric.members.map(m=>m.value);
  const lo=Math.min(...values,...marks), hi=Math.max(...values,...marks);
  const ratio=(v:number)=>lo===hi?0.5:(v-lo)/(hi-lo);
  const bins=Array<number>(32).fill(0);
  for(const v of values)bins[Math.min(bins.length-1,Math.floor(ratio(v)*bins.length))]++;
  return {lo,hi,ratio,bins};
}
