import {atlasProject} from './atlas';
import {parsePdbText} from './structuralAlignment';

export async function openCoordinates(file:File){
  if(!/\.pdb$/i.test(file.name)||file.size>20*1024*1024)throw Error('Choose one .pdb file up to 20 MiB.');
  const atoms:string[]=[],records:string[]=[];
  for(const line of (await file.text()).split(/\r?\n/)){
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
  const pdb=records.concat(atoms.filter(line=>line.startsWith('HETATM')||Object.hasOwn(chains,line[21]))).join('\n')+'\nEND\n';
  const entry={id,topic:-2,title:file.name,chains,resolution:'',note:'Local file · first model · observed coordinates · source unknown'};
  const result=atlasProject(entry,pdb);
  result.project.subtitle=file.name;
  for(const s of result.project.structures){
    s.origin='Unknown';s.label=file.name;s.pdbUrl='';
  }
  return {entry,...result};
}
