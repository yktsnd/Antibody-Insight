// Derived statistics only. Nakamura, Gojobori & Ikemura (2000), NAR 28:292.
// See tools/derive_plot_coefficients.py and docs/plot-methods.md.
import weights from './plotWeights.json';
export type Host=keyof typeof weights;
export const hosts=Object.keys(weights) as Host[];
export function codingTriplets(dna:string){
  const s=dna.toUpperCase();
  if(!s||s.length%3||/[^ACGT]/.test(s))return [];
  const triplets=s.match(/.../g)!;
  const stop=/^T(AA|AG|GA)$/;
  if(stop.test(triplets.at(-1)!))triplets.pop();
  return triplets.some(t=>stop.test(t))?[]:triplets;
}
export function cai(dna:string,host:Host){
  const table:Record<string,number[]>=weights[host];
  let sum=0,n=0;
  for(const t of codingTriplets(dna)){
    if(!table[t])continue;
    sum+=Math.log(table[t][0]);n++;
  }
  return n?Math.exp(sum/n):null;
}
export function minMax(dna:string,host:Host,width:number){
  const table:Record<string,number[]>=weights[host];
  const triplets=codingTriplets(dna);
  const result=Array<number|null>(triplets.length).fill(null);
  if(!Number.isInteger(width)||width<1)return result;
  const totals=[0,0,0,0];
  for(let i=0;i<triplets.length;i++){
    const add=table[triplets[i]],drop=table[triplets[i-width]];
    for(let k=1;k<=3;k++)totals[k]+=(add?.[k]??0)-(drop?.[k]??0);
    if(i+1<width)continue;
    const delta=totals[1],base=totals[delta>=0?2:3];
    if(base>1e-10)result[i-Math.floor((width-1)/2)]=Math.max(-100,Math.min(100,100*delta/base));
  }
  return result;
}
