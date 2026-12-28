import {useEffect,useState} from 'react';
import {coordinateSource} from './domain/coordinateSource';
import {observedTap} from './domain/observedTap';
import type {ProjectDataset} from './domain/webviewTypes';

type Domain=Parameters<typeof observedTap>[1];
type Pair={primary?:Domain;partner?:Domain};
async function score(project:ProjectDataset,{primary,partner}:Pair){
  if(!primary||!partner)return;
  try{
    const bindings=[primary,partner].map(d=>project.structures.filter(s=>s.componentId===d.id));
    if(bindings.some(list=>list.length!==1))throw Error('One coordinate source per chain required.');
    const [[a],[b]]=bindings;
    if(a.candidateId!==b.candidateId||a.pdbUrl!==b.pdbUrl||a.embeddedPdb!==b.embeddedPdb)
      throw Error('Select chains from one structure.');
    const src=await coordinateSource(a);
    const result=observedTap(src.text,{...primary,chain:a.chain},{...partner,chain:b.chain});
    return {result:{...result,method:'TAP 2.0.1 adaptation · input coordinates · IMGT · pH 7.4',
      referenceRank:false,source:a.label,coordinate_snapshot_sha256:await src.digest}};
  }catch(e){return {error:e instanceof Error?e.message:'Check Fv coordinates.'}}
}

type Entry=Awaited<ReturnType<typeof score>>;
export function useCoordinateTap(project:ProjectDataset,pairs:Pair[],skip:boolean){
  const [state,setState]=useState<{pairs:Pair[];entries:Entry[]}>();
  useEffect(()=>{
    if(skip)return;
    let live=true;
    void Promise.all(pairs.map(pair=>score(project,pair))).then(entries=>{
      if(live)setState({pairs,entries});
    });
    return ()=>{live=false};
  },[project,pairs,skip]);
  return !skip&&state?.pairs===pairs?state.entries:[];
}

export function CoordinateDetails({result}:{result:NonNullable<Entry>['result']}){
  if(!result)return null;
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='TAP-coordinates-'+result?.pair+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <details className="reference-method">
    <summary>{result.pair} · Coordinate results{result.missing.length?' · incomplete coordinates':''}</summary>
    <small>{result.method} · First model, blank/A conformers. Structural scores depend on input geometry. The reference uses ABodyBuilder2.</small>
    {!!result.missing.length&&<small>Missing (IMGT) · {result.missing.join(', ')}. No atoms added.</small>}
    <button onClick={download}>Download scores &amp; Fv coordinates</button>
  </details>;
}
