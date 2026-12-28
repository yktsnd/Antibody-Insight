import {calculateProteinProperties,extractCdsMappingBases} from './sequenceTools';
import {minMax,type Host} from './codonReadout';
import {computeStaticSap,parsePdbText,mapSequenceToPdb} from './structuralAlignment';
import {contactArea} from './contactArea';
import type {SequenceComponent} from './webviewTypes';

export type Series=(number|null)[];
export const fraction:Record<string,number>={A:0,C:1,G:1,T:0,R:.5,Y:.5,S:1,W:0,K:.5,M:.5,B:2/3,D:1/3,H:1/3,V:2/3,N:.5};
export function windows(input:Series,width:number,circular=false){
  const n=input.length;
  if(!n||width<1||width%2!==1)return [];
  const w=Math.min(width,n),half=Math.floor((width-1)/2);
  const sum=[0],count=[0];
  for(const v of input){
    sum.push(sum.at(-1)!+(v??0));
    count.push(count.at(-1)!+(v==null?0:1));
  }
  return input.map((_,i)=>{
    const start=circular?(i-Math.floor(w/2)+n)%n:Math.max(0,i-half);
    const end=circular?start+w:Math.min(n,i+half+1);
    const diff=(arr:number[])=>arr[Math.min(end,n)]-arr[start]+arr[Math.max(0,end-n)];
    return diff(count)===end-start?diff(sum)/(end-start):null;
  });
}
export function series(c:SequenceComponent,metric:string,width:number,host:Host):Series{
  const s=c.sequence.toUpperCase();
  if(metric==='GC%')return windows([...s].map(b=>fraction[b]==null?null:100*fraction[b]),width,c.circular);
  if(metric==='%MinMax'){
    const bases=extractCdsMappingBases(c);
    const values=minMax(bases.map(b=>b.base).join(''),host,width);
    const out=Array<number|null>(s.length).fill(null);
    for(let i=0;i<3*values.length;i++)out[bases[i].dnaPos-1]=values[Math.floor(i/3)];
    return out;
  }
  if(metric==='Ambiguity')return [...s].map(b=>Number(!'ACGT'.includes(b)));
  if(metric==='Run length'){
    const runs:number[]=[];
    for(let i=0;i<s.length;){
      let j=i+1;while(j<s.length&&s[i]===s[j])j++;
      for(let k=i;k<j;k++)runs.push('ATCG'.includes(s[i])?j-i:0);
      i=j;
    }
    if(c.circular&&s[0]===s.at(-1)&&runs[0]<s.length){
      const left=runs[0],right=runs.at(-1)!;
      runs.fill(left+right,0,left);runs.fill(left+right,s.length-right);
    }
    return runs;
  }
  const props=calculateProteinProperties(s);
  return props.valid?windows(metric==='Charge'?props.perResidueCharge:props.perResidueHydropathy,width):[];
}

export function structureSeries(text:string,c:SequenceComponent,chain:string,metric:string):Series{
  const parsed=parsePdbText(text),residues=parsed.residuesByChain[chain];
  if(!residues?.length)return [];
  if(parsed.modelCount!==1)throw Error('Multiple models');
  const map=mapSequenceToPdb(c.sequence,residues,true);
  const values=new Map<string,number>();
  if(metric==='Static SAP'){
    const sap=computeStaticSap(parsed,chain,c.sequence,map);
    for(const [key,v] of Object.entries(sap.scoresByResiKey))values.set(key,v);
  }else if(metric==='SASA'){
    const areas=contactArea(text,true);
    for(const r of residues){
      const area=areas.get(chain+':'+r.resiKey);
      if(area!=null)values.set(r.resiKey,area);
    }
  }else{
    const present=new Set(text.split(/\r?\nENDMDL/)[0].split(/\r?\n/).filter(l=>l.startsWith('ATOM  ')&&l[21]===chain&&l.slice(12,16).trim()==='CA'&&l.slice(60,66).trim()&&Number.isFinite(Number(l.slice(60,66)))).map(l=>Number(l.slice(6,11))));
    for(const r of residues)if(present.has(r.ca.serial))values.set(r.resiKey,r.bfactor);
  }
  const identities=new Map(residues.map(r=>[r.resiKey,r.aa1]));
  return [...c.sequence].map((aa,i)=>{
    const key=map.seqPosToResiKey.get(i+1);
    return key&&identities.get(key)===aa?values.get(key)??null:null;
  });
}
