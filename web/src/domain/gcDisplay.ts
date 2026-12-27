export function gcReading(sequence:string){
  const bases=sequence.toUpperCase();
  const known=bases.replace(/[^ACGT]/g,'').length;
  const gc=bases.replace(/[^GC]/g,'').length;
  return {gc,known,excluded:bases.length-known,percent:known?100*gc/known:null};
}
export function gcWindow(sequence:string,position:number,circular=false){
  if(!Number.isInteger(position)||position<1||position>sequence.length)return '';
  if(!circular)return sequence.slice(Math.max(0,position-11),position+10);
  const width=Math.min(sequence.length,21);
  const first=position-1-Math.floor(width/2);
  return Array.from({length:width},(_,i)=>sequence[(first+i+sequence.length)%sequence.length]).join('');
}
