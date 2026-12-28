// Presentation only. Never feed these strings into statistics, storage or export data.
export function metricText(metric:string,unit:string,value:number|null|undefined,peers:readonly number[]=[]):string {
  if(value==null||!Number.isFinite(value))return '—';
  const decimals=unit==='Da'||unit==='aa'||unit==='nt'?0:
    metric==='CAI'?3:unit==='%'?1:unit==='pI'||unit==='e'||/\bpI$/.test(metric)?2:
    /GRAVY|\b(PPC|PNC)\b/.test(metric)?3:/\b(PSH|SFvCSP)\b/i.test(metric)?2:undefined;
  function label(n:number,extra:number){
    if(Number.isSafeInteger(n))return String(n);
    const rounded=decimals==null?Number(n.toPrecision(4+extra)):Number(n.toFixed(decimals+extra));
    if(!rounded||!Number.isFinite(rounded)||Math.abs(n)<1e-4||Math.abs(n)>=1e9)
      return Number(n.toPrecision(4+extra)).toExponential().replace('e+','e');
    return String(rounded);
  }
  for(let extra=0;extra<=12;extra++){
    const text=label(value,extra);
    if(!peers.some(n=>Number.isFinite(n)&&n!==value&&label(n,extra)===text))return text;
  }
  return String(value);
}
