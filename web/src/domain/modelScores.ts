// Browser adaptation of Oxford TAP 2.0.1 (BSD-3-Clause, public/tap-licence.txt).
import {contactArea} from './contactArea';

const definitions:Record<string,[string,string,number]>={"ALA": ["A", "CB", 1.8],
"ARG": ["R", "CB CG CD NE CZ NH1 NH2", -4.5],
"ASN": ["N", "CB CG OD1 ND2", -3.5],
"ASP": ["D", "CB CG OD1 OD2", -3.5],
"CYS": ["C", "CB SG", 2.5],
"GLN": ["Q", "CB CG CD OE1 NE2", -3.5],
"GLU": ["E", "CB CG CD OE1 OE2", -3.5],
"GLY": ["G", "", -0.4],
"HIS": ["H", "CB CG ND1 CD2 CE1 NE2", -3.2],
"ILE": ["I", "CB CG1 CG2 CD1", 4.5],
"LEU": ["L", "CB CG CD1 CD2", 3.8],
"LYS": ["K", "CB CG CD CE NZ", -3.9],
"MET": ["M", "CB CG SD CE", 1.9],
"PHE": ["F", "CB CG CD1 CD2 CE1 CE2 CZ", 2.8],
"PRO": ["P", "CB CG CD", -1.6],
"SER": ["S", "CB OG", -0.8],
"THR": ["T", "CB OG1 CG2", -0.7],
"TRP": ["W", "CB CG CD1 CD2 NE1 CE2 CE3 CZ2 CZ3 CH2", -0.9],
"TYR": ["Y", "CB CG CD1 CD2 CE1 CE2 CZ OH", -1.3],
"VAL": ["V", "CB CG1 CG2", 4.2]};

type Atom={name:string;x:number;y:number;z:number};
type Residue={chain:string;key:string;num:number;aa:string;atoms:Atom[];hydro:number;charge:number;required:string[]};
const ranges=[[27,38],[56,65],[105,117]];
function parse(text:string,heavy:string,light:string,missing?:string[]){
  const residues=new Map<string,Residue>();
  const last=new Map<string,Residue>();
  let models=0;
  for(const line of text.split(/\r?\n/)){
    const record=line.slice(0,6).trim();
    if(record==='MODEL'&&(++models>1||residues.size))throw Error('Only one model is supported.');
    if(record==='HETATM')throw Error('Only protein chains H and L are supported.');
    if(record!=='ATOM')continue;
    const chain=line[21],id=line.slice(22,27).trim(),key=chain+':'+id;
    const num=Number(line.slice(22,26)),name=line.slice(12,16).trim(),element=line.slice(76,78).trim();
    const def=definitions[line.slice(17,20)];
    if(!def||!['H','L'].includes(chain)||line[16]!==' '||!/^\d+[A-Z]?$/.test(id)||!Number.isInteger(num)||
       num<1||num>128||!/^[CNOS]$/.test(element)||name[0]!==element)throw Error('Invalid model atom or chain.');
    const [aa,side,kd]=def;
    let residue=residues.get(key);
    if(!residue){
      if(num<(last.get(chain)?.num??0)||residues.size>=320)throw Error('Check the order and length of both domains.');
      residue={chain,key,num,aa,atoms:[],hydro:1+(kd+4.5)/9,
        charge:'DE'.includes(aa)?-1:'RK'.includes(aa)?1:aa==='H'?0.1:0,
        required:['N','CA','C','O',...side.split(' ').filter(Boolean)]};
      last.set(chain,residue);residues.set(key,residue);
    }
    if(last.get(chain)!==residue||residue.aa!==aa||residue.atoms.some(a=>a.name===name)||
       (name!=='OXT'&&!residue.required.includes(name)))throw Error('Unexpected or duplicate atom.');
    const [x,y,z]=[30,38,46].map(i=>Number(line.slice(i,i+8).trim()||NaN));
    if(![x,y,z].every(Number.isFinite))throw Error('Invalid coordinates.');
    residue.atoms.push({name,x,y,z});
  }
  const all=[...residues.values()];
  let length=0;
  for(const chain of ['H','L']){
    const rows=all.filter(r=>r.chain===chain);
    if(rows.length<80||rows.length>160||(rows[0].num!==1&&!(missing&&rows[0].num===2))||rows[rows.length-1].num<125||
       rows.map(r=>r.aa).join('')!==(chain==='H'?heavy:light)||
       rows.some(r=>r.required.slice(0,missing?4:undefined).some(name=>!r.atoms.some(a=>a.name===name))))
      throw Error(missing?'Incomplete Fv backbone or sequence mismatch.':'A complete IMGT H/L model with all standard heavy atoms is required.');
    if(missing)for(const r of rows)for(const name of r.required.slice(4)){
      if(!r.atoms.some(a=>a.name===name))missing.push(r.key+' '+name);
    }
    if(missing&&!rows.some(r=>r.atoms.some(a=>a.name==='CB')))throw Error('Side-chain coordinates required.');
    for(const [lo,hi] of ranges){
      const count=rows.filter(r=>r.num>=lo&&r.num<=hi).length;
      if(!count)throw Error('Incomplete CDR coordinates.');
      length+=count;
    }
  }
  return {length,all};
}

function distanceSquared(left:Atom[],right:Atom[]){
  let d=Infinity;
  for(const a of left)for(const b of right)
    d=Math.min(d,(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2);
  return d;
}

export function modelScores(text:string,heavy:string,light:string,missing?:string[]){
  const {length,all}=parse(text,heavy,light,missing);
  const area=contactArea(text);
  const surface=all.filter(r=>(area.get(r.key)??0)>=7.5);
  const loops=surface.filter(r=>ranges.some(([lo,hi])=>r.num>=lo-2&&r.num<=hi+2));
  const vicinity=surface.filter(r=>loops.some(c=>r===c||distanceSquared(c.atoms,r.atoms)<16));
  if(!loops.length)throw Error('Model surface unavailable.');
  const donors=surface.filter(r=>'KR'.includes(r.aa));
  const acceptors=surface.filter(r=>'DE'.includes(r.aa));
  for(const a of donors)for(const b of acceptors){
    const d=distanceSquared(a.atoms.filter(t=>/^(NZ|NH[12])$/.test(t.name)),b.atoms.filter(t=>/^O[DE][12]$/.test(t.name)));
    if(d<3.2**2){
      a.charge=b.charge=0;
      a.hydro=b.hydro=1+(definitions.GLY[2]+4.5)/9;
    }
  }
  const total=(chain:string)=>surface.reduce((sum,r)=>sum+(r.chain===chain?r.charge:0),0);
  let psh=0,ppc=0,pnc=0;
  for(const a of vicinity)for(const b of vicinity){
    if(a===b)continue;
    const d2=distanceSquared(a.atoms,b.atoms);
    if(!d2)throw Error('Overlapping model atoms.');
    if(d2>7.5**2)continue;
    psh+=a.hydro*b.hydro/d2;
    if(a.charge>0&&b.charge>0)ppc+=a.charge*b.charge/d2;
    if(a.charge<0&&b.charge<0)pnc+=a.charge*b.charge/d2;
  }
  // Output precision of the upstream package, before display formatting.
  return [length,...[psh,ppc,pnc].map(n=>Number(n.toFixed(4))),Number((total('H')*total('L')).toFixed(2))];
}
