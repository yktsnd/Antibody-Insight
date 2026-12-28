import { AA3_TO_1 } from './structuralAlignment';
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
// Keep deposited same-copy connectivity alongside the fixed-width coordinates.
function links(lines:string[]){
  const records:string[]=[];
  let i=lines.findIndex(l=>l.startsWith('_struct_conn.'));
  if(i<0)return records;
  const keys:string[]=[],tokens:string[]=[];
  while(lines[i]?.startsWith('_struct_conn.')){
    const [key,...rest]=fields(lines[i++]);keys.push(key.slice(13));tokens.push(...rest);
  }
  while(lines[i]&&!/^(#|_|loop_)/.test(lines[i])){
    if(lines[i].startsWith(';'))return records;
    tokens.push(...fields(lines[i++]));
  }
  if(tokens.length%keys.length)return records;
  for(let j=0;j<tokens.length;j+=keys.length){
    const get=(k:string)=>keys.includes(k)?tokens[j+keys.indexOf(k)]:'';
    const type=get('conn_type_id');
    if(!/^(disulf|covale)/.test(type))continue;
    const ends=[1,2].map(n=>{
      const p='ptnr'+n+'_';
      const sym=get(p+'symmetry');
      if(sym&&sym!=='1_555')return '';
      const ins=get('pdbx_'+p+'PDB_ins_code').replace(/^[.?]$/,'');
      const ref=get(p+'auth_asym_id')+':'+get(p+'auth_seq_id')+ins;
      return /^[a-zA-Z0-9]:-?\d+[a-zA-Z]?$/.test(ref)?ref:'';
    });
    const atoms=[get('ptnr1_label_atom_id'),get('ptnr2_label_atom_id')];
    if(ends.every(Boolean))records.push('REMARK 950 '+(type==='disulf'?'SS':'LINK')+' '+[...ends,...atoms].join(' '));
  }
  return records;
}
// Preserve the deposited polymer and the explicit observed-to-polymer index.
function polymers(lines:string[],observed:Map<string,Map<string,number>>){
  let i=lines.findIndex(l=>l.startsWith('_pdbx_poly_seq_scheme.'));
  if(i<0)return [];
  const keys:string[]=[];
  while(lines[i]?.startsWith('_pdbx_poly_seq_scheme.'))keys.push(lines[i++].trim().split('.')[1]);
  const chains=new Map<string,{seq:string;asym:string;invalid:boolean}>();
  for(;i<lines.length&&!/^(#|loop_|_)/.test(lines[i]);i++){
    const values=fields(lines[i]);
    if(values.length!==keys.length)return [];
    const get=(k:string)=>values[keys.indexOf(k)];
    const chain=get('pdb_strand_id'),asym=get('asym_id');
    if(!observed.has(chain))continue;
    const row=chains.get(chain)??{seq:'',asym,invalid:false};
    const aa=AA3_TO_1[get('mon_id')];
    if(!aa||row.asym!==asym||Number(get('seq_id'))!==row.seq.length+1)row.invalid=true;
    row.seq+=aa??'X';
    chains.set(chain,row);
  }
  return [...chains].flatMap(([id,row])=>{
    const map=observed.get(id)!;
    if(row.invalid||row.seq.length>4096||[...map.keys()].some(k=>!k.startsWith(row.asym+':')))return [];
    return ['REMARK 953 '+id+' '+row.seq+' '+[...map].map(([k,n])=>k.split(':')[1]+'='+n).join(',')];
  });
}
export function readArchiveCif(id:string,text:string){
  return decodeCif(id,text);
}

export function readLocalCif(name:string,text:string){
  if((text.match(/^data_\S+/gmi)??[]).length>1)throw Error('Choose a single mmCIF data block.');
  return decodeCif('local-'+crypto.randomUUID(),text,name);
}

function decodeCif(id:string,text:string,localName?:string){
  const lines=text.split(/\r?\n/);
  const first=lines.findIndex(x=>x.trimStart().startsWith('_atom_site.'));
  const field=(key:string)=>fields(lines.find(x=>x.startsWith(key+' ')||x.startsWith(key+'\t'))??'')[1];
  if(localName===undefined&&(!pdbCode(id)||pdbCode(field('_entry.id')??'')!==pdbCode(id)))throw Error('PDB identifier mismatch.');
  if(first<0)throw Error('No atomic coordinates in this entry.');
  const columns:string[]=[];
  let i=first;
  while(lines[i]?.trimStart().startsWith('_atom_site.'))columns.push(lines[i++].trim().slice(11));
  const index=(name:string)=>columns.indexOf(name);
  const names=moleculeNames(lines);
  const observed=new Map<string,Map<string,number>>();
  const longCodes=new Set<string>();
  const hetNames=new Map<string,string>();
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
    const extra=record==='HETATM'&&res!=='MSE';
    if(record!=='ATOM'&&record!=='HETATM'||['HOH','DOD','WAT'].includes(res))continue;
    if(extra&&!/^[A-Za-z0-9]{1,5}$/.test(res)){modified=true;continue}
    if(!model)model=val('pdbx_PDB_model_num');
    if(model!==val('pdbx_PDB_model_num')){ensemble=true;break}
    if(!extra&&!/^(ALA|ARG|ASN|ASP|CYS|GLN|GLU|GLY|HIS|ILE|LEU|LYS|MET|PHE|PRO|SER|THR|TRP|TYR|VAL|MSE)$/.test(res)){
      modified=true;continue;
    }
    const chain=val('auth_asym_id'),pos=val('auth_seq_id'),atom=val('label_atom_id'),element=val('type_symbol');
    const alt=val('label_alt_id').replace(/^[.?]$/,' '),ins=val('pdbx_PDB_ins_code').replace(/^[.?]$/,' ');
    if(extra&&(!/^[A-Za-z0-9]$/.test(chain)||pos.length>4||!/^[A-Za-z0-9'*+-]{1,4}$/.test(atom))){modified=true;continue}
    if(!/^[A-Za-z0-9]$/.test(chain))throw Error('Multi-character author chain IDs cannot be displayed safely. Open the original at RCSB.');
    if(!/^-?\d+$/.test(pos)||pos.length>4||!/^[A-Za-z0-9'*+-]{1,4}$/.test(atom)||!/^[A-Za-z]{1,2}$/.test(element)||
       !/^[ A-Za-z0-9]$/.test(ins)||!/^[ A-Za-z0-9]$/.test(alt))throw Error(unsupported);
    const key=chain+':'+pos+ins;
    if(extra&&res.length>3)longCodes.add('REMARK 951 '+key.trim()+' '+res);
    const source=val('label_asym_id')+':'+val('label_seq_id')+':'+res;
    if(seen.has(key)&&seen.get(key)!==source)throw Error('Ambiguous author residue IDs. Open the original at RCSB.');
    seen.set(key,source);
    if(extra&&names.has(val('label_entity_id')))hetNames.set(res,names.get(val('label_entity_id'))!);
    if(!extra&&atom==='CA'){
      chains[chain]=names.get(val('label_entity_id'))??'Protein';
      if(!observed.has(chain))observed.set(chain,new Map());
      observed.get(chain)!.set(val('label_asym_id')+':'+pos+ins.trim(),Number(val('label_seq_id')));
    }
    if(output.length>=99999)throw Error(large);
    const xyz=['Cartn_x','Cartn_y','Cartn_z'].map(k=>numberField(val(k),8,3)).join('');
    const name=atom.length===4||element.length===2?atom.padEnd(4):' '+atom.padEnd(3);
    output.push(record.padEnd(6)+String(output.length+1).padStart(5)+' '+name+alt+(res.length>3?'UNL':res.padStart(3))+' '+chain+pos.padStart(4)+ins+'   '+xyz+
      numberField(val('occupancy'),6,2)+numberField(val('B_iso_or_equiv'),6,2)+'          '+element.padStart(2));
  }
  if(!Object.keys(chains).length)throw Error('No supported protein chains with Cα coordinates. DNA, RNA and ligands alone cannot be shown.');
  if(Object.keys(chains).length>32)throw Error(large);
  const res=Number(field('_refine.ls_d_res_high')||field('_em_3d_reconstruction.resolution'));
  const method=field('_exptl.method')||'See PDB entry';
  const entry:AtlasEntry={id,topic:-1,title:id,chains,resolution:res>0&&Number.isFinite(res)?String(res):'',
    note:[method,ensemble?'First model only':'',modified?'Some unsupported records omitted':'','Observed coordinates'].filter(Boolean).join(' · ')};
  const pdb=[...polymers(lines,observed),...links(lines),...longCodes,...Array.from(hetNames,([id,name])=>'REMARK 952 '+id+' '+name.slice(0,512)),
    ...output.filter(l=>l.startsWith('HETATM')||Object.hasOwn(chains,l[21]))].join('\n')+'\nEND\n';
  if(localName!==undefined){
    entry.topic=-2;
    entry.title=localName;
    entry.note='Local mmCIF · '+entry.note.replace('See PDB entry','Method unknown');
  }
  const result=atlasProject(entry,pdb);
  if(localName!==undefined){
    result.project.subtitle=localName;
    for(const binding of result.project.structures){
      binding.origin='Unknown';binding.pdbUrl='';binding.label=localName;
    }
  }
  return {entry,...result};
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
