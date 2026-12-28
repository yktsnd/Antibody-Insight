export function gcReading(sequence:string){
  const bases=sequence.toUpperCase();
  const known=bases.replace(/[^ACGT]/g,'').length;
  const gc=bases.replace(/[^GC]/g,'').length;
  return {gc,known,excluded:bases.length-known,percent:known?100*gc/known:null};
}
export function gcWindow(sequence:string,position:number,circular=false,windowSize=21){
  if(!Number.isInteger(position)||position<1||position>sequence.length)return '';
  const half=Math.floor(windowSize/2);
  if(!circular)return sequence.slice(Math.max(0,position-1-half),position+half);
  const width=Math.min(sequence.length,windowSize);
  const first=position-1-Math.floor(width/2);
  return Array.from({length:width},(_,i)=>sequence[(first+i+sequence.length)%sequence.length]).join('');
}
