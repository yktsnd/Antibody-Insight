import {readLocalCif} from './pdbArchive';
import {atlasProject} from './atlas';
import {AA3_TO_1,parsePdbText} from './structuralAlignment';

// A session-only reference preserves the original file for validated model calculations.
export const originalModel=new WeakMap<object,File>();

// Require the full SEQRES record to match observed + explicitly missing
// residues in author order. A numbering gap alone never supplies a residue.
export function localPolymer(lines:string[],chain:string,ca:{resiKey:string;aa1:string}[]){
  const rows=lines.filter(l=>l.startsWith('SEQRES')&&l[11]===chain);
  const length=Number(rows[0]?.slice(13,17));
  if(!length||length>4096||rows.some((l,i)=>Number(l.slice(7,10))!==i+1||Number(l.slice(13,17))!==length))return;
  const seq=rows.flatMap(l=>l.slice(19,70).trim().split(/\s+/).map(x=>AA3_TO_1[x]??'?')).join('');
  if(seq.length!==length||/[?X]/.test(seq))return;
  const all=ca.map(r=>({key:r.resiKey,aa:r.aa1,seen:true}));
  for(const l of lines){
    if(!l.startsWith('REMARK 465')||l[19]!==chain)continue;
    const aa=AA3_TO_1[l.slice(15,18)];
    const key=l.slice(21,27).trim();
    if(!aa||!/^[-]?\d+[A-Za-z]?$/.test(key)||l.slice(11,14).trim())return;
    all.push({key,aa,seen:false});
  }
  if(all.length!==length||new Set(all.map(r=>r.key)).size!==length)return;
  all.sort((a,b)=>parseInt(a.key)-parseInt(b.key)||a.key.localeCompare(b.key));
  if(all.map(r=>r.aa).join('')!==seq)return;
  const pairs=all.flatMap((r,i)=>r.seen?[r.key+'='+(i+1)]:[]);
  if(pairs.some((v,i)=>!v.startsWith(ca[i].resiKey+'=')))return;
  return 'REMARK 953 '+chain+' '+seq+' '+pairs.join(',');
}

export async function openCoordinates(file:File){
  if(!/\.(pdb|ent|cif|mmcif)$/i.test(file.name)||file.size>20*1024*1024)throw Error('Choose one PDB or mmCIF file up to 20 MiB.');
  if(/\.(cif|mmcif)$/i.test(file.name))return readLocalCif(file.name,await file.text());
  const atoms:string[]=[],records:string[]=[];
  const lines=(await file.text()).split(/\r?\n/);
  for(const line of lines){
    if(line.startsWith('ENDMDL'))break;
    if(/^(SSBOND|LINK  |MODRES|HETNAM|CONECT)/.test(line)){records.push(line.slice(0,80));continue}
    if(!line.startsWith('ATOM  ')&&!line.startsWith('HETATM') )continue;
    if(line.startsWith('HETATM')&&['HOH','DOD','WAT'].includes(line.slice(17,20).trim()))continue;
    if(!/^[a-zA-Z0-9]$/.test(line[21]??'')||!/^ *-?\d+$/.test(line.slice(22,26))||
       ![30,38,46].every(i=>line.slice(i,i+8).trim()&&Number.isFinite(Number(line.slice(i,i+8)))))
      throw Error('Check the chain ID, residue numbers and PDB coordinate columns.');
    if(atoms.length>=99999)throw Error('Too many atoms for preview.');
    atoms.push(line.slice(0,80));
  }
  const parsed=parsePdbText(atoms.join('\n'));
  if(!parsed.chains.length||parsed.chains.length>32)throw Error('Expected 1–32 protein chains with Cα coordinates.');
  const id='local-'+crypto.randomUUID();
  const chains=Object.fromEntries(parsed.chains.map(c=>[c,'Protein']));
  const compound=lines.filter(l=>l.startsWith('COMPND')).map(l=>l.slice(10,80).trim()).join(' ');
  for(const molecule of compound.split(/MOL_ID:/)){
    const name=molecule.match(/MOLECULE:\s*([^;]+)/)?.[1]?.trim();
    const ids=molecule.match(/CHAIN:\s*([^;]+)/)?.[1]?.split(',')??[];
    if(name)for(const id of ids.map(x=>x.trim()))if(Object.hasOwn(chains,id))chains[id]=name.slice(0,120);
  }
  const method=lines.find(l=>l.startsWith('EXPDTA'))?.slice(10,80).trim();
  for(const chain of parsed.chains){
    const record=localPolymer(lines,chain,parsed.residuesByChain[chain]);
    if(record)records.push(record);
  }
  const pdb=records.concat(atoms.filter(line=>line.startsWith('HETATM')||Object.hasOwn(chains,line[21]))).join('\n')+'\nEND\n';
  const entry={id,topic:-2,title:file.name,chains,resolution:'',note:'Local file · first model · observed coordinates · '+(method?'file reports '+method:'source unknown')};
  const result=atlasProject(entry,pdb);
  result.project.subtitle=file.name;
  for(const s of result.project.structures){
    s.origin='Unknown';s.sourceNote=entry.note;s.label=file.name;s.pdbUrl='';
  }
  if(typeof File!=='undefined' && file instanceof File)originalModel.set(result.project,file);
  return {entry,...result};
}
