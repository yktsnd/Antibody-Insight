import { atlasProject, entries } from './atlas';
import type { AtlasEntry } from './atlasCatalog';

export function pdbCode(input:string) {
  const id=input.trim().toUpperCase();
  if (/^[1-9][A-Z0-9]{3}$/.test(id)) return id;
  if (!/^PDB_[A-Z0-9]{8}$/.test(id)) return '';
  return /^PDB_0000[1-9]/.test(id) ? id.slice(-4) : id.toLowerCase();
}

const limit=20*1024*1024;
const large='This entry exceeds the viewer limit (20 MiB, 99,999 atoms or 32 protein chains). Open it at RCSB.';
async function readBounded(r:Response) {
  if(Number(r.headers.get('content-length'))>limit){await r.body?.cancel();throw Error(large)}
  const reader=r.body?.getReader();
  if(!reader) throw Error('No coordinate data returned.');
  let text='',size=0;
  const decoder=new TextDecoder();
  for(;;){
    const part=await reader.read();
    if(part.done)break;
    size+=part.value.length;
    if(size>limit){await reader.cancel();throw Error(large)}
    text+=decoder.decode(part.value,{stream:true});
  }
  return text+decoder.decode();
}

// RCSB/PDBe coordinate downloads use one atom_site record per line.
// Fail closed on unsupported CIF syntax or on fields that cannot round-trip
// through the fixed-width coordinate reader used by the rest of the app.
const unsupported='Unsupported mmCIF coordinate fields. View the original entry at RCSB.';
function fields(line:string) {
  return (line.match(/'(?:[^']|'(?!\s|$))*'(?=\s|$)|"(?:[^"]|"(?!\s|$))*"(?=\s|$)|\S+/g)??[])
    .map(t=>t.startsWith("'")||t.startsWith('"')?t.slice(1,-1):t);
}
function numberField(value:string,width:number,places:number) {
  const n=Number(value);
  if(!value || !Number.isFinite(n))throw Error(unsupported);
  const s=n.toFixed(places);
  if(s.length>width)throw Error(unsupported);
  return s.padStart(width);
}
// Display the depositor's molecule names without inferring H/L roles from IDs.
function moleculeNames(lines:string[]){
  const names=new Map<string,string>();
  let i=lines.findIndex(line=>line.startsWith('_entity.'));
  if(i<0)return names;
  const columns:string[]=[],values:string[]=[];
  while(lines[i]?.startsWith('_entity.')){
    const [key,...rest]=fields(lines[i++]);columns.push(key);values.push(...rest);
  }
  const index=columns.indexOf('_entity.id'),name=columns.indexOf('_entity.pdbx_description');
  if(index<0||name<0)return names;
  for(;i<lines.length;i++){
    if(lines[i].startsWith('#')||lines[i].startsWith('loop_')||lines[i].startsWith('_'))break;
    if(lines[i].startsWith(';')){
      const start=i++;
      while(i<lines.length&&!lines[i].startsWith(';'))i++;
      values.push(lines.slice(start,i).join(' ').slice(1).trim());
    }else values.push(...fields(lines[i]));
  }
  if(values.length%columns.length)return names;
  for(let j=0;j<values.length;j+=columns.length){
    const label=values[j+name];
    if(label&&label!=='.'&&label!=='?')names.set(values[j+index],[...new Set(label.split(',').map(part=>part.trim()))].join(', '));
  }
  return names;
}
export function readArchiveCif(id:string,text:string){
  const lines=text.split(/\r?\n/);
  const first=lines.findIndex(x=>x.trimStart().startsWith('_atom_site.'));
  const field=(key:string)=>fields(lines.find(x=>x.startsWith(key+' ')||x.startsWith(key+'\t'))??'')[1];
  if(!pdbCode(id)||pdbCode(field('_entry.id')??'')!==pdbCode(id))throw Error('PDB identifier mismatch.');
  if(first<0)throw Error('No atomic coordinates in this entry.');
  const columns:string[]=[];
  let i=first;
  while(lines[i]?.trimStart().startsWith('_atom_site.'))columns.push(lines[i++].trim().slice(11));
  const index=(name:string)=>columns.indexOf(name);
  const names=moleculeNames(lines);
  const output:string[]=[], chains:Record<string,string>={};
  const seen=new Map<string,string>();
  let model='',ensemble=false,modified=false;
  for(;i<lines.length;i++){
    const line=lines[i].trim();
    if(!line)continue;
    if(line.startsWith('#')||line==='loop_'||line.startsWith('_'))break;
    const tokens=fields(line);
    if(tokens.length!==columns.length)throw Error(unsupported);
    const val=(key:string)=>tokens[index(key)]??'';
    const record=val('group_PDB'), res=val('label_comp_id');
    if(record!=='ATOM' && !(record==='HETATM' && res==='MSE'))continue;
    if(!model)model=val('pdbx_PDB_model_num');
    if(model!==val('pdbx_PDB_model_num')){ensemble=true;break}
    if(!/^(ALA|ARG|ASN|ASP|CYS|GLN|GLU|GLY|HIS|ILE|LEU|LYS|MET|PHE|PRO|SER|THR|TRP|TYR|VAL|MSE)$/.test(res)){
      modified=true;continue;
    }
    const chain=val('auth_asym_id'),pos=val('auth_seq_id'),atom=val('label_atom_id'),element=val('type_symbol');
    const alt=val('label_alt_id').replace(/^[.?]$/,' '),ins=val('pdbx_PDB_ins_code').replace(/^[.?]$/,' ');
    if(!/^[A-Za-z0-9]$/.test(chain))throw Error('Multi-character author chain IDs cannot be displayed safely. Open the original at RCSB.');
    if(!/^-?\d+$/.test(pos)||pos.length>4||!/^[A-Za-z0-9]{1,4}$/.test(atom)||!/^[A-Za-z]{1,2}$/.test(element)||
       !/^[ A-Za-z0-9]$/.test(ins)||!/^[ A-Za-z0-9]$/.test(alt))throw Error(unsupported);
    const key=chain+':'+pos+ins;
    const source=val('label_asym_id')+':'+val('label_seq_id')+':'+res;
    if(seen.has(key)&&seen.get(key)!==source)throw Error('Ambiguous author residue IDs. Open the original at RCSB.');
    seen.set(key,source);
    if(atom==='CA')chains[chain]=names.get(val('label_entity_id'))??'Protein';
    if(output.length>=99999)throw Error(large);
    const xyz=['Cartn_x','Cartn_y','Cartn_z'].map(k=>numberField(val(k),8,3)).join('');
    const name=atom.length===4||element.length===2?atom.padEnd(4):' '+atom.padEnd(3);
    output.push(record.padEnd(6)+String(output.length+1).padStart(5)+' '+name+alt+res+' '+chain+pos.padStart(4)+ins+'   '+xyz+
      numberField(val('occupancy'),6,2)+numberField(val('B_iso_or_equiv'),6,2)+'          '+element.padStart(2));
  }
  if(!Object.keys(chains).length)throw Error('No supported protein chains with Cα coordinates. DNA, RNA and ligands alone cannot be shown.');
  if(Object.keys(chains).length>32)throw Error(large);
  const res=Number(field('_refine.ls_d_res_high')||field('_em_3d_reconstruction.resolution'));
  const method=field('_exptl.method')||'See PDB entry';
  const entry:AtlasEntry={id,topic:-1,title:id,chains,resolution:res>0&&Number.isFinite(res)?String(res):'',
    note:[method,ensemble?'First model only':'',modified?'Nonstandard residues or non-protein chains omitted':'','Observed protein coordinates only'].filter(Boolean).join(' · ')};
  const pdb=output.filter(l=>Object.hasOwn(chains,l[21])).join('\n')+'\nEND\n';
  return {entry,...atlasProject(entry,pdb)};
}

export async function getStructure(raw:string,signal:AbortSignal) {
  const id=pdbCode(raw);
  if(!id)throw Error('Enter a PDB ID such as 1MLC or pdb_00001mlc.');
  const entry=entries.find(e=>e.id===id);
  if(entry){
    const r=await fetch(import.meta.env.BASE_URL+'structures/atlas/'+id+'.pdb',{signal});
    if(!r.ok)throw Error('Cannot load the bundled example.');
    return {entry,...atlasProject(entry,await r.text())};
  }
  const timer=AbortSignal.timeout(25000);
  const combined=AbortSignal.any([signal,timer]);
  const urls=['https://files.rcsb.org/download/'+id+'.cif','https://www.ebi.ac.uk/pdbe/entry-files/download/'+id.toLowerCase()+'.cif'];
  for(const url of urls){
    let r:Response;
    try{r=await fetch(url,{signal:combined,referrerPolicy:'no-referrer',credentials:'omit'})}
    catch{
      if(combined.aborted)throw Error('Download cancelled or timed out.');
      continue;
    }
    if(r.status===404 && url===urls[0])throw Error('No released entry found for '+id+'. Check the ID or its replacement at RCSB.');
    if(!r.ok)continue;
    return readArchiveCif(id,await readBounded(r));
  }
  throw Error('PDB archive unavailable. Check the network and retry.');
}
