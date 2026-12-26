import {useState} from 'react';
import {openCoordinates} from './domain/localCoordinates';
import {PUBLIC_DEMO} from './domain/demoMode';

type Selection = {pdb:string; name:string; chain:string; residue:string};
type Host = {pywebview?:{api?:{
  open_desktop():Promise<void>;
  take_selection():Promise<Selection|null>;
}}};

const bundled = !PUBLIC_DEMO && typeof location !== "undefined" && location.origin==='https://antibody-insight.invalid';
async function api(){
  const host=window as Host;
  if(!host.pywebview?.api)await new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Windows workspace unavailable.')),8000);
    window.addEventListener('pywebviewready',()=>{clearTimeout(timer);resolve()},{once:true});
  });
  if(!host.pywebview?.api)throw Error('Windows workspace unavailable.');
  return host.pywebview.api;
}

export function DesktopProjects(){
  const [busy,setBusy]=useState(false);
  if(!bundled)return null;
  return <button disabled={busy} title="Open desktop projects, SnapGene or Excel" onClick={async()=>{
    setBusy(true);
    try{await (await api()).open_desktop()}
    catch{window.alert('Could not open desktop projects.')}
    finally{setBusy(false)}
  }}>Desktop projects · .ais</button>;
}

export async function takeSelection(){
  if(!bundled)return;
  const selection=await (await api()).take_selection();
  if(!selection)throw Error('Reopen the selected structure from the desktop project.');
  const {name,pdb,chain,residue}=selection;
  const {project,parsed}=await openCoordinates(new File([pdb],name));
  const binding=project.structures.find(s=>s.chain===chain);
  const matches=parsed.residuesByChain[chain]?.filter(r=>r.resiKey===residue);
  if(!binding||matches?.length!==1)throw Error('This author chain and residue could not be mapped uniquely.');
  project.defaultComponentId=binding.componentId;
  project.defaultPosition=parsed.residuesByChain[chain].indexOf(matches[0])+1;
  return project;
}
