import {useState} from 'react';
import {numberAntibodySequence} from './domain/sequenceTools';
import {parsePdbText} from './domain/structuralAlignment';
import {originalModel} from './domain/localCoordinates';
import type {ProjectDataset} from './domain/webviewTypes';
import {PUBLIC_DEMO} from './domain/demoMode';

type Result = {
  status:'calculated'; method:string; version:string; model_method:string; model_version:string;
  pdb_sha256:string; conditions:string; source:string;
  metrics:{metric:string;unit:string;value:number}[];
};
const names=['Total CDR Length','CDR-vicinity PSH','CDR-vicinity PPC','CDR-vicinity PNC','SFvCSP'];
const results=new WeakMap<File,Result>();
const token=!PUBLIC_DEMO && typeof document!=='undefined' && location.hostname==='127.0.0.1'
  ? document.querySelector<HTMLMetaElement>('meta[name="tap-model-token"]')?.content : undefined;

export function tapInput(project:ProjectDataset,component:string){
  if(!token)return;
  const file=originalModel.get(project);
  if(!file)return;
  const rows=project.structures;
  if(rows.length!==2||!rows.some(s=>s.componentId===component))return;
  const sequence=(chain:string)=>project.components.find(c=>c.id===rows.find(s=>s.chain===chain)?.componentId)?.sequence;
  const heavy=sequence('H'),light=sequence('L');
  if(heavy&&light)return {file,heavy,light,result:results.get(file)};
}

export function TapModel({input,onChange}:{input:NonNullable<ReturnType<typeof tapInput>>;onChange:()=>void}){
  const [version,setVersion]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const {file,heavy,light,result}=input;
  async function run(){
    if(!token||busy||!version.trim())return;
    setBusy(true);setError('');
    try{
      if(file.size>2*1024*1024)throw Error('Choose a single Fv model under 2 MiB.');
      const text=await file.text();
      if(/^EXPDTA(?!.*THEORETICAL MODEL)/mi.test(text))
        throw Error('This file declares an experimental method. Select an ABodyBuilder2 model.');
      const chains=parsePdbText(text).residuesByChain;
      for(const chain of ['H','L']){
        const seq=chain==='H'?heavy:light;
        const numbered=numberAntibodySequence(seq,undefined,'imgt');
        const residues=chains[chain];
        if(!residues||residues.length!==seq.length||numbered.some((row,i)=>
          row.domainIndex!==0||!(chain==='H'?row.chain==='H':row.chain==='L'||row.chain==='K')||
          row.schemePos!==residues[i]?.resiKey||row.aa!==residues[i]?.aa1))
          throw Error('Chain '+chain+' does not match the full IMGT numbering. Check the Fv model.');
      }
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
      const response=await fetch('/tap-model',{method:'POST',redirect:'error',credentials:'omit',
        headers:{'Content-Type':'application/json','X-Model-Token':token},body:JSON.stringify({
          model_method:'ABodyBuilder2',model_version:version.trim(),pdb_text:text,
          heavy_sequence:heavy,light_sequence:light,
        })});
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'TAP calculation unavailable.');
      const value=data as Result;
      if(value.status!=='calculated'||value.version!=='2.0.1'||value.model_method!=='ABodyBuilder2'||
         value.model_version!==version.trim()||value.pdb_sha256!==hex||value.metrics?.length!==5||
         !names.every((name,i)=>value.metrics.some(v=>v.metric===name&&v.unit===(i?'score':'aa')&&Number.isFinite(v.value))))
        throw Error('The result does not match this model or the five TAP metrics.');
      results.set(file,value);onChange();
    }catch(e){setError(e instanceof Error?e.message:'Local calculation failed.')}
    finally{setBusy(false)}
  }
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download=file.name+'.tap2.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(result)return <details><summary>TAP {result.version} · H + L · Model results</summary>
    <small>ABodyBuilder2 · {result.model_version} · {result.conditions}</small>
    <small>Session only · Save results separately from project JSON.</small>
    <button className="btn-ghost" onClick={download}>Download TAP results</button>
    <button className="btn-ghost" onClick={()=>{results.delete(file);onChange()}}>Clear model results</button>
  </details>;
  return <details><summary>Calculate TAP-2 from this model</summary>
    <small>Confirm an ABodyBuilder2 Fv model by entering its version or source ID. IMGT chains H and L · no hydrogens · local calculation.</small>
    <div className="strip"><input aria-label="ABodyBuilder2 version" placeholder="Version or source ID" value={version}
      onChange={e=>setVersion(e.target.value)} disabled={busy} maxLength={80}/>
    <button className="btn-primary" disabled={!version.trim()||busy} onClick={run}>{busy?'Calculating…':'Calculate TAP-2'}</button></div>
    {error&&<small role="alert">{error}</small>}
  </details>;
}
