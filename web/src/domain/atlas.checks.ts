import { alignSequences } from './alignment';
import {formatTags,matchesFormats,productFormat} from './formats';
import { contactOptions, comparisonRole } from './atlasCatalog';
import { importReference, referenceForComponent } from './candidateSelection';
import { areComponentsComparable } from './sequenceTools';
import { workspaceIdentity, restoreWorkspaceSelection } from './workspaceSelection';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { atlasProject, authorNumberJump, entries, observedPair, alignedObservedPairs } from './atlas';
import { superposePdbStructures } from './structuralAlignment';

const counts: Record<string, Record<string, number>> = {
  '1IGT':{A:214,B:444,C:214,D:444},'1IGY':{A:213,B:430,C:213,D:434},
  '1HZH':{H:457,K:444,L:215,M:215},'1HIL':{A:217,B:214},'1DBJ':{L:216,H:219},
  '1N8Z':{A:214,B:220,C:581},'6BGT':{A:211,B:210,C:589},
  '5B8C':{A:111,B:120,C:116},'5JXE':{A:97,F:215,G:218},'3WD5':{A:152,L:211,H:210},
};
test('atlas preserves observed author keys and excludes absent chains',()=>{
  assert.deepEqual(entries.map(e=>e.id).sort(),Object.keys(counts).sort());
  for(const entry of entries){
    const pdb=fs.readFileSync('public/structures/atlas/'+entry.id+'.pdb','utf8');
    const {project,parsed}=atlasProject(entry,pdb);
    assert.equal(project.measurements.length,0);
    for(const [chain,count] of Object.entries(counts[entry.id])){
      const observed=parsed.residuesByChain[chain].map(r=>r.resiKey);
      const keys=new Set(pdb.split('\n').filter(l=>l.startsWith('ATOM') && l.slice(12,16).trim()==='CA' && l[21]===chain).map(l=>l.slice(22,27).trim()));
      assert.equal(observed.length,count,entry.id+chain);
      assert.deepEqual(observed,[...keys]);
      const residues = parsed.residuesByChain[chain];
      if (entry.id === '1IGT' && chain === 'B') {
        assert.deepEqual(observed.slice(100,102),['97','100H']);
        for (const pos of [101,102]) assert.equal(authorNumberJump(residues,pos),' · PDB numbering 97→100H');
        for (const pos of [1, observed.indexOf('82C')+1, residues.length]) assert.equal(authorNumberJump(residues,pos),'');
      }
      if (entry.id === '1N8Z' && chain === 'C')
        assert.equal(authorNumberJump(residues,102),' · PDB numbering 101→111');
    }
    assert.throws(()=>atlasProject(entry,'END'));
  }
});

function example(id: string) {
  const entry = entries.find(e=>e.id===id)!;
  return atlasProject(entry, fs.readFileSync('public/structures/atlas/'+id+'.pdb','utf8')).project;
}

test('atlas roles follow the catalogue, including variable fragments and targets', () => {
  const roles: Record<string,string[]> = {
    '1IGT':['H','L','H','L'], '1IGY':['H','L','H','L'], '1HZH':['H','L','H','L'],
    '1HIL':['H','L'], '1DBJ':['H','L'], '1N8Z':['H','L','target:HER2'],
    '6BGT':['H','L','target:HER2'], '5JXE':['H','L','target:PD-1'],
    '5B8C':['H','L','target:PD-1'], '3WD5':['H','L','target:TNF-α'],
  };
  for (const entry of entries) assert.deepEqual(example(entry.id).components.map(comparisonRole),roles[entry.id]);
  const { components } = example('1N8Z');
  const [heavy,light,target] = components;
  const unknown = { ...heavy, candidateId:'trial', id:'trial-A' };
  const known = { ...unknown, chainRole:'L' as const };
  for (const c of [heavy,light,target]) assert.equal(areComponentsComparable(c,unknown),false);
  assert.equal(areComponentsComparable(heavy,light),false);
  assert.equal(importReference(unknown,components),undefined);
  assert.equal(importReference(known,components),light);
  const pair = alignSequences(light,[{ ...known, sequence:light.sequence }],'imgt');
  assert.equal(pair.method,'Pairwise');
  assert.equal(pair.tracks.length,2);
  assert.equal(pair.tracks[1].positions[11],12);
  assert.equal(importReference(known,example('1IGT').components),undefined);
  assert.equal(referenceForComponent([...components,known],known,heavy,light),undefined);
  assert.equal(referenceForComponent([...components,known],known,light),known);
});

test('legacy atlas comparison is cleared without losing the active residue', async () => {
  const project = example('1N8Z');
  const view = { digest:await workspaceIdentity(project), componentId:'atlas-1N8Z-A',
    compareId:'atlas-1N8Z-B', position:12, scheme:'imgt' };
  const restored = await restoreWorkspaceSelection(project,{getItem:()=>JSON.stringify(view)});
  assert.equal(restored?.position,12);
  assert.equal(restored?.componentId,view.componentId);
  assert.equal(restored?.compareId,'');
});

test('observed Fab comparison keeps author numbering and fits the displayed alignment only',()=>{
  function load(id:string){
    return atlasProject(entries.find(e=>e.id===id)!,fs.readFileSync('public/structures/atlas/'+id+'.pdb','utf8'));
  }
  const hil=load('1HIL'), dbj=load('1DBJ');
  assert.throws(()=>observedPair(hil,dbj,'B','L','228'));
  assert.throws(()=>observedPair(hil,dbj,'B','H','999'));
  assert.throws(()=>observedPair(hil,hil,'B','B','228'));
  for(const [c,d] of [['B','H'],['A','L']]){
    const pair=observedPair(hil,dbj,c,d,hil.parsed.residuesByChain[c].at(-1)!.resiKey);
    const a=pair.components.find(s=>s.id===pair.defaultComponentId)!;
    const b=pair.components.find(s=>s.id===pair.defaultCompareComponentId)!;
    assert.equal(pair.defaultPosition,a.sequence.length);
    const alignment=alignSequences(a,[b],'imgt',true);
    const observedPairs=alignedObservedPairs(alignment);
    const fit=superposePdbStructures(hil.project.structures[0].embeddedPdb!,c,dbj.project.structures[0].embeddedPdb!,d,{observedPairs});
    assert.equal(fit.pairedCount,observedPairs.size);
    assert.ok(fit.rmsd!==null && Number.isFinite(fit.rmsd));
    if(c==='B'){
      assert.equal(alignment.tracks[1].unique,false);
      assert.equal(pair.defaultPosition,214);
      assert.equal(fit.pairedCount,213);
    }
    assert.equal(superposePdbStructures(hil.project.structures[0].embeddedPdb!,c,dbj.project.structures[0].embeddedPdb!,d,
      {observedPairs:new Map([[1,1],[2,2]])}).rmsd,null);
  }
});

test('TAP-2 covers five metrics in the clinical cohort and preserves zero',()=>{
  const pkg=JSON.parse(fs.readFileSync('public/references/tap2-clinical-stage.aipref.json','utf8'));
  assert.equal(pkg.distributions.length,5);
  for (const row of pkg.distributions){
    assert.equal(new Set(row.members.map((m:{id:string})=>m.id)).size,664);
    assert.ok(!row.members.some((m:{id:string})=>['C098','C099'].includes(m.id)));
  }
  assert.equal(pkg.distributions.find((r:{metric:string})=>r.metric==='CDR-vicinity PPC')
    .members.find((m:{id:string})=>m.id==='Obinutuzumab').value,0);
});
import { pdbCode, readArchiveCif } from './pdbArchive';
import { type Catalog, matchedMetric, marketBins } from './market';
import type { MeasurementObservation } from './webviewTypes';

test('PDB lookup validates IDs, keeps author insertions and uses one model',async()=>{
  assert.equal(pdbCode(' 1mlc '),'1MLC');
  assert.equal(pdbCode('PDB_00001mlc'),'1MLC');
  assert.equal(pdbCode('pdb_10000001'),'pdb_10000001');
  for(const s of ['0abc','1abc/','https://example.org','1abc?q',''])assert.equal(pdbCode(s),'');
  const columns='label_entity_id group_PDB label_comp_id auth_asym_id auth_seq_id label_atom_id type_symbol label_alt_id pdbx_PDB_ins_code Cartn_x Cartn_y Cartn_z occupancy B_iso_or_equiv pdbx_PDB_model_num';
  const cif='data_1ABC\n_entry.id 1ABC\nloop_\n_entity.id\n_entity.pdbx_description\n1 "Fab fragment"\n#\nloop_\n'+columns.split(' ').map(x=>'_atom_site.'+x+'\n').join('')+
    '1 ATOM GLY H 99 CA C . A 1 2 3 1 10 1\n1 ATOM GLY H 99 CA C . A 2 3 4 1 10 2\n#';
  const local=await openCoordinates(new File([cif.replace('_entry.id 1ABC','')],'private.cif'));
  assert.equal(local.project.structures[0].origin,'Unknown');
  assert.equal(local.project.structures[0].pdbUrl,'');
  assert.equal(local.parsed.residuesByChain.H[0].resiKey,'99A');
  assert.match(local.project.id,/^atlas-local-/);
  await assert.rejects(openCoordinates(new File([cif+'\ndata_other\n'],'multi.cif')),/single mmCIF/);
  const result=readArchiveCif('1ABC',cif);
  assert.deepEqual(result.parsed.residuesByChain.H.map(r=>r.resiKey),['99A']);
  assert.match(result.entry.note,/First model/);
  assert.equal(result.entry.chains.H,'Fab fragment');
  assert.throws(()=>readArchiveCif('1DEF',cif),/mismatch/);
  assert.throws(()=>readArchiveCif('1ABC',cif.replaceAll(' CA ',' CB ')),/Cα/);
  assert.throws(()=>readArchiveCif('1ABC',cif.replace(' H ',' HH ')),/chain IDs/);
  assert.throws(()=>readArchiveCif('1ABC',cif.replace('1 2 3','1 ? 3')),/Unsupported/);
});

test('market snapshot keeps distinct coverage units and exact calculation contracts',()=>{
  const d:Catalog=JSON.parse(fs.readFileSync(new URL('../../public/atlas/us-products.json',import.meta.url),'utf8'));
  assert.equal(d.products.length,254);
  assert.equal(new Set(d.products.map(p=>p.bla)).size,241);
  assert.equal(new Set(d.europe.map(p=>p.code)).size,235);
  assert.equal(new Set(d.japan.map(p=>p.code)).size,301);
  assert.equal(new Set(Object.values(d.links).flatMap(l=>l.pdbs)).size,165);
  assert.ok(d.japan.some(p=>p.proper.includes('リツキシマブ')&&p.names.includes('rituximab')));
  assert.ok(d.links.rituximab.pdbs.includes('2OSL'));
  assert.equal(d.metrics.length,15);
  for(const metric of d.metrics){
    if(metric.metric.includes('Extinction'))assert.equal(metric.unit,'M⁻¹ cm⁻¹');
    const n=metric.metric==='Total CDR Length'?109:110;
    assert.equal(new Set(metric.members.map(m=>m.id)).size,n);
    assert.equal(marketBins(metric,[]).bins.reduce((a,b)=>a+b),n);
    const row={...metric,kind:'CALC',value:1,candidateId:'x',id:'test'} as MeasurementObservation;
    assert.equal(matchedMetric(d,[row]),metric);
    for(const k of ['unit','conditions','kind','source'])assert.equal(matchedMetric(d,[row,{...row,[k]:'other'}]),undefined);
  }
});
import { openCoordinates } from './localCoordinates';

test('local PDB preview keeps origin unknown, uses opaque IDs and rejects invalid coordinates',async()=>{
  const raw=fs.readFileSync('public/structures/atlas/1HIL.pdb','utf8');
  const local=await openCoordinates(new File([raw],'1HIL.pdb'));
  assert.equal(local.project.components.length,2);
  assert.equal(local.project.components.every(c=>comparisonRole(c)===undefined),true);
  assert.ok(local.project.structures.every(s=>s.origin==='Unknown'&&!s.pdbUrl&&!s.id.includes('1HIL')));
  const second=await openCoordinates(new File([raw],'1HIL.pdb'));
  assert.notEqual(local.project.id,second.project.id);
  await assert.rejects(openCoordinates(new File(['END'],'x.pdb')),/protein chains/);
  await assert.rejects(openCoordinates(new File([raw],'x.csv')),/Choose one/);
  await assert.rejects(openCoordinates(new File(['ATOM  invalid'],'x.pdb')),/coordinate columns/);
});
import {coordinateDomains,coordinateValues} from './atlasValues';
import {fitLayer} from './atlasScene';
import {initializeNumberingEngine} from './sequenceTools';

test('calculate only supported coordinate values, never guess a partner or patch score',async()=>{
  await initializeNumberingEngine(fs.readFileSync('src/vendor/immunum/immunum_bg.wasm'));
  const p=example('1HIL'),d=coordinateDomains(p,p.id);
  const values=coordinateValues(d,p.components[0],'').metrics;
  assert.equal(values.length,15);
  assert.equal(values.find(m=>m.metric==='Total CDR Length')?.value,53);
  assert.equal(values.find(m=>m.metric==='VH pI')?.value.toFixed(4),'8.0042');
  assert.ok(!values.some(m=>/PSH|PPC|PNC|SFvCSP/.test(m.metric)));
  const full=example('1IGT'),domains=coordinateDomains(full,full.id);
  const before=coordinateValues(domains,full.components[0],'');
  assert.equal(before.options.length,2);
  assert.equal(before.partner,undefined);
  assert.ok(!before.metrics.some(m=>m.metric==='Total CDR Length'));
  assert.ok(coordinateValues(domains,full.components[0],before.options[0].id).metrics.some(m=>m.metric==='Total CDR Length'));
  const partial=example('3WD5');
  assert.ok(!coordinateDomains(partial,partial.id).some(d=>d.chain==='H'));
  const target=example('1N8Z');
  assert.ok(!coordinateDomains(target,target.id).some(d=>d.chain==='C'));
});

test('three structures fit to one reference and reject mismatched chain roles',()=>{
  const a=example('1HIL'),b=example('1DBJ'),c=example('1N8Z');
  const all={...a,structures:[...a.structures,...b.structures,...c.structures],components:[...a.components,...b.components,...c.components]};
  const fit=(id:string)=>fitLayer(all,a.components[0],id);
  assert.equal(fit('atlas-1DBJ-H')?.count,213);
  assert.equal(fit('atlas-1N8Z-B')?.rmsd.toFixed(2),'3.02');
  assert.equal(fit('atlas-1N8Z-A'),undefined);
  assert.equal(fit('atlas-1N8Z-C'),undefined);
  assert.equal(fit('atlas-1HIL-B'),undefined);
  assert.equal(fitLayer(all,a.components[0],'atlas-1N8Z-B',1,2),undefined);
});
import {atlasNumbering,residueAtoms,elementColor} from './residueInspection';
import {parsePdbText} from './structuralAlignment';

test('numbering switches leave the observed residue, insertions and PDB chain intact',async()=>{
  await initializeNumberingEngine(fs.readFileSync('src/vendor/immunum/immunum_bg.wasm'));
  const project=example('1HIL'),heavy=project.components.find(c=>c.id.endsWith('-B'))!;
  const parsed=parsePdbText(project.structures[0].embeddedPdb!);
  const index=parsed.residuesByChain.B.findIndex(r=>r.resiKey==='93');
  const imgt=atlasNumbering(project,heavy,'imgt');
  const kabat=atlasNumbering(project,heavy,'kabat');
  assert.equal(index,96);
  assert.deepEqual([imgt[index].aa,imgt[index].schemePos,imgt[index].region],['A','105','CDR3']);
  assert.deepEqual([kabat[index].aa,kabat[index].schemePos,kabat[index].region],['A','93','FR3']);
  assert.equal(kabat[parsed.residuesByChain.B.findIndex(r=>r.resiKey==='82C')].schemePos,'82C');
  assert.equal(imgt.at(-1)?.schemePos,'');
  const complex=example('1N8Z');
  assert.deepEqual(atlasNumbering(complex,complex.components.find(c=>c.id.endsWith('-C'))!,'imgt'),[]);
  const partial=example('3WD5');
  assert.deepEqual(atlasNumbering(partial,partial.components.find(c=>c.id.endsWith('-H'))!,'kabat'),[]);
});

test('atom inspection respects insertion codes and distinguishes alpha carbon from calcium',()=>{
  const text=fs.readFileSync('public/structures/atlas/1HIL.pdb','utf8');
  const parsed=parsePdbText(text);
  const first=residueAtoms(parsed,'B','1');
  assert.equal(first.find(a=>a.name==='CA')?.element,'C');
  assert.equal(first.find(a=>a.name==='CA')?.backbone,true);
  assert.equal(first.find(a=>a.name==='OE1')?.element,'O');
  assert.equal(first.find(a=>a.name==='OE1')?.backbone,false);
  const inserted=residueAtoms(parsed,'B','82C');
  assert.ok(inserted.length);
  assert.ok(inserted.every(a=>a.icode==='C'&&a.chain==='B'&&a.resn==='LEU'));
  assert.deepEqual(residueAtoms(parsed,'B','9999'),[]);
  assert.equal(new Set(['N','C','O','S'].map(elementColor)).size,4);
});

import {inspectionProject,initialInspection} from './inspectionProject';

test('inspection handoff keeps author selection, scheme and compared chains without editing the example',()=>{
  const source=(id:string)=>atlasProject(entries.find(e=>e.id===id)!,fs.readFileSync('public/structures/atlas/'+id+'.pdb','utf8'));
  const pair=observedPair(source('1HIL'),source('1DBJ'),'B','H','93');
  const overlay={fixed:'atlas-1HIL-B',moving:'atlas-1DBJ-H',layout:'overlay' as const,first:'',last:''};
  const selection={componentId:overlay.fixed,compareId:overlay.moving,position:97,rangeAnchor:94,scheme:'kabat' as const,overlay};
  const copy=inspectionProject(pair,selection,[]);
  assert.equal(pair.inspection,undefined);
  assert.deepEqual(initialInspection(JSON.parse(JSON.stringify(copy))),selection);
  assert.equal(initialInspection({...copy,defaultCompareComponentId:undefined})?.overlay,undefined);
  assert.equal(copy.candidates[0].source,'PDB 1HIL');
  assert.throws(()=>inspectionProject(pair,{...selection,componentId:'absent'},[]));
});

test('an unknown coordinate source is never promoted to a public PDB by copying',()=>{
  const p=example('1HIL');
  for(const s of p.structures){s.origin='Unknown';s.label='private.pdb';s.pdbUrl='';}
  const copy=inspectionProject(p,{componentId:p.defaultComponentId,compareId:'',position:1,scheme:'imgt'},[]);
  assert.equal(copy.structures[0].origin,'Unknown');
  assert.equal(copy.candidates[0].source,'Local coordinates · source unknown');
});

import {readInspectionPlot,serializeSelection} from './workspaceSelection';
test('local inspection plot preferences restore for the matching project only and discard invalid modes', async()=>{
  const p=example('1HIL');
  const inspectionPlot={mode:'reference' as const,distribution:{us:true,field:'VH pI',chosen:'',highlight:''}};
  const text=await serializeSelection(p,{componentId:p.defaultComponentId,compareId:'',scheme:'imgt',position:1,inspectionPlot});
  const storage={getItem:()=>text};
  assert.deepEqual((await restoreWorkspaceSelection(p,storage))?.inspectionPlot,inspectionPlot);
  assert.equal(await restoreWorkspaceSelection({...p,title:'Other'},storage),undefined);
  assert.equal(readInspectionPlot({...inspectionPlot,distribution:{...inspectionPlot.distribution,field:'x'.repeat(513)}}),undefined);
  assert.equal(readInspectionPlot({...inspectionPlot,mode:'unexpected' as 'reference'}),undefined);
});

test('product formats follow presentations and allow overlapping labels',()=>{
  const data:Catalog=JSON.parse(fs.readFileSync('public/atlas/us-products.json','utf8'));
  const tags=(brand:string)=>productFormat(data.products.find(p=>p.brand===brand)!,data).tags;
  assert.deepEqual(tags('Herceptin'),['Whole mAb']);
  for(const name of ['Kadcyla','Enhertu','Adcetris','Datroway'])assert.deepEqual(tags(name),['ADC']);
  assert.ok(tags('Blincyto').includes('BsAb'));
  assert.ok(tags('Cablivi').includes('VHH'));
  for(const rows of [data.japan,data.europe]){
    const shared=rows.filter(p=>p.names.includes('trastuzumab'));
    assert.ok(shared.some(p=>productFormat(p,data).tags.includes('ADC')));
    assert.ok(shared.some(p=>!productFormat(p,data).tags.includes('ADC')));
  }
  const multi=productFormat(data.japan.find(p=>p.names.includes('ozoralizumab'))!,data).tags;
  assert.ok(multi.includes('BsAb')&&multi.includes('VHH'));
  assert.deepEqual(formatTags('Fab (HC-His6 / LC κ)'),['Fab']);
  assert.deepEqual(formatTags('BsAb + ADC'),['BsAb','ADC']);
  assert.ok(matchesFormats(multi,['ADC','VHH']));
  assert.ok(!matchesFormats(formatTags(),['ADC']));
  assert.deepEqual(formatTags(),['Unclassified']);
});

test('contact selector uses target roles, never infers antigen from chain count',()=>{
  const fab=example('1HIL').components[0];
  assert.deepEqual(contactOptions(fab,'B',['A','B']).options,[]);
  const complex=example('1N8Z');
  for(const c of complex.components){
    const chain=c.id.slice(-1);
    const result=contactOptions(c,chain,['A','B','C']);
    assert.equal(result.automatic,chain!=='C');
    assert.deepEqual(result.options.map(o=>o.id),chain==='C'?['A','B']:['C']);
  }
  const manual=contactOptions({...fab,id:'custom'},'B',['A','B','C'],'A');
  assert.deepEqual(manual.options.map(o=>o.id),['C']);
  assert.equal(manual.automatic,false);
});

import {chemistry} from './chemistry';
test('linked sugars and disulfides keep author IDs separate from observed sequence indexes',async()=>{
  const raw=fs.readFileSync('public/structures/atlas/1IGT.pdb','utf8');
  const {project,parsed}=await openCoordinates(new File([raw],'example.pdb'));
  const map={resiKeyToSeqPos:new Map(parsed.residuesByChain.B.map((r,i)=>[r.resiKey,i+1])),
    seqPosToResiKey:new Map<number,string>(),unobservedSeqPositions:[]};
  const sites=chemistry(project.structures[0].embeddedPdb!,'B',map);
  const glycan=sites.find(f=>f.kind==='Glycan'&&f.keys.includes('B:314'))!;
  assert.deepEqual(glycan.positions,[298]);
  assert.equal(glycan.keys.length,10);
  assert.ok(glycan.bonds.some(([a,b])=>a==='B:314:ND2'&&b==='E:1:C1'));
  assert.ok(sites.some(f=>f.kind==='SS'&&f.label==='A:214–B:128'&&f.positions.length===1));
  assert.ok(sites.some(f=>f.kind==='SS'&&f.label==='B:22–B:92'&&f.positions.length===2));
  assert.ok(!sites.some(f=>f.keys.includes('D:314')&&f.positions.length));
  const fab=fs.readFileSync('public/structures/atlas/1DBJ.pdb','utf8');
  const steroid=chemistry(fab,'H',null).find(f=>f.kind==='Ligand')!;
  assert.match(steroid.detail,/AE2.*AETIOCHOLANOLONE/);
  assert.deepEqual(steroid.positions,[]);
});

test('mmCIF retains extended ligand IDs and explicit links without adding residues',()=>{
  const columns='label_entity_id group_PDB label_comp_id auth_asym_id auth_seq_id label_atom_id type_symbol label_alt_id pdbx_PDB_ins_code Cartn_x Cartn_y Cartn_z occupancy B_iso_or_equiv pdbx_PDB_model_num';
  const keys='conn_type_id ptnr1_auth_asym_id ptnr1_auth_seq_id ptnr1_label_atom_id ptnr2_auth_asym_id ptnr2_auth_seq_id ptnr2_label_atom_id ptnr2_symmetry';
  const cif='data_1ABC\n_entry.id 1ABC\nloop_\n'+keys.split(' ').map(k=>'_struct_conn.'+k+'\n').join('')+
    'covale H 175 SG H 301 C75 1_555\n#\nloop_\n'+columns.split(' ').map(k=>'_atom_site.'+k+'\n').join('')+
    '1 ATOM CYS H 175 CA C . ? 1 2 3 1 10 1\n1 ATOM CYS H 175 SG S . ? 2 2 3 1 10 1\n'+
    '2 HETATM A1CZS H 301 C75 C . ? 3 2 3 1 10 1\n3 HETATM HOH H 401 O O . ? 4 2 3 1 10 1\n#';
  const result=readArchiveCif('1ABC',cif);
  assert.equal(result.project.components[0].sequence,'C');
  const features=chemistry(result.project.structures[0].embeddedPdb!,'H',null);
  assert.equal(features.length,1);
  assert.deepEqual(features[0].bonds,[['H:175:SG','H:301:C75']]);
  assert.match(features[0].label,/A1CZS/);
  assert.deepEqual(chemistry(readArchiveCif('1ABC',cif.replace('1_555','2_555')).project.structures[0].embeddedPdb!,'H',null)[0].bonds,[]);
});

test('archive numbering projects across unresolved residues only with verified polymer indices',async()=>{
  await initializeNumberingEngine(fs.readFileSync('src/vendor/immunum/immunum_bg.wasm'));
  const project=example('1HIL');
  const residues=parsePdbText(project.structures[0].embeddedPdb!).residuesByChain.B;
  const scheme=['asym_id','seq_id','mon_id','pdb_strand_id'].map(k=>'_pdbx_poly_seq_scheme.'+k);
  const atoms='label_asym_id label_seq_id label_entity_id group_PDB label_comp_id auth_asym_id auth_seq_id label_atom_id type_symbol label_alt_id pdbx_PDB_ins_code Cartn_x Cartn_y Cartn_z occupancy B_iso_or_equiv pdbx_PDB_model_num'.split(' ').map(k=>'_atom_site.'+k);
  const data=['data_1ABC','_entry.id 1ABC','loop_',...scheme,
    ...residues.map((r,i)=>'X '+(i+1)+' '+r.resn+' H'),'#','loop_',...atoms,
    ...residues.flatMap((r,i)=>i===0||i===95?[]:[
      ['X',i+1,1,'ATOM',r.resn,'H',r.resi,'CA','C','.',r.icode||'?',r.ca.x,r.ca.y,r.ca.z,1,10,1].join(' ')]),'#'].join('\n');
  const p=readArchiveCif('1ABC',data).project;
  const rows=atlasNumbering(p,p.components[0],'imgt');
  assert.equal(rows.length,residues.length-2);
  assert.equal(rows[94].schemePos,'105');
  assert.equal(rows[94].seqPos,95);
  assert.equal(rows[94].polymerPos,97);
  assert.equal(atlasNumbering(p,p.components[0],'kabat')[94].schemePos,'93');
  const invalid=readArchiveCif('1ABC',data.replace('X 97 1 ATOM','X 95 1 ATOM')).project;
  assert.deepEqual(coordinateDomains(invalid,invalid.id),[]);
});

import {localPolymer} from './localCoordinates';
test('Local polymer projection requires complete and consistent deposited records',()=>{
  const lines=['SEQRES   1 H    3  GLU VAL GLN','REMARK 465     GLU H     1'];
  const ca=[{resiKey:'2',aa1:'V'},{resiKey:'3',aa1:'Q'}];
  assert.equal(localPolymer(lines,'H',ca),'REMARK 953 H EVQ 2=2,3=3');
  assert.equal(localPolymer(lines.slice(0,1),'H',ca),undefined);
  assert.equal(localPolymer([...lines,lines[1]],'H',ca),undefined);
  assert.equal(localPolymer(lines,'H',ca.slice().reverse()),undefined);
});

import {chainTable} from './chainTable';
import {createPublicMaturationProject as registeredExample} from './webviewData';
test('Registered and coordinate views keep chain calculations separate from submitted records',()=>{
  const p=registeredExample();
  const before=JSON.stringify(p);
  const chain=p.components.find(c=>c.id==='c099-h')!;
  const result=chainTable(p,chain,[chain.id],{});
  assert.equal(result.project.measurements.filter(m=>m.metric==='Chain length').length,2);
  assert.equal(result.project.measurements.find(m=>m.metric==='Chain length')?.value,230);
  assert.equal(JSON.stringify(p),before);
  const overlay={fixed:'str-c099-h',moving:'str-c098-h',first:'',last:'',layout:'overlay' as const};
  const saved={...p,inspection:{overlay,scheme:'imgt' as const}};
  assert.deepEqual(initialInspection(saved)?.overlay,overlay);
  assert.equal(initialInspection({...saved,defaultComponentId:'c099-l'})?.overlay,undefined);
});


import {observedTap} from './observedTap';

test('TAP 2.0.1 on extracted coordinates matches Oxford scores, including zeroes and partial Fvs',()=>{
  // CDR aa, PSH, PPC, PNC, SFvCSP and missing residue/atom count.
  const expected:Record<string,number[]>={
    '1DBJH+L':[51, 164.1686, 0.0364, 0.0381, -3.2, 0],
    '1HILB+A':[53, 146.1945, 0.3303, 1.7959, 0, 0],
    '1HZHH+L':[55, 130.882, 0.246, 1.1355, 5.3, 0],
    '1HZHK+M':[55, 138.3743, 0.2545, 1.1355, 10.6, 0],
    '1IGTB+A':[45, 128.9658, 0.1174, 0.1111, 6.82, 0],
    '1IGTD+C':[45, 144.4065, 0, 0, 4.62, 0],
    '1IGYB+A':[42, 130.4096, 0, 0.2186, 6.51, 1],
    '1IGYD+C':[42, 127.3548, 0, 0.2189, 6.51, 1],
    '1N8ZB+A':[47, 111.7188, 0.2407, 0.1987, 12.4, 4],
    '5B8CB+A':[51, 156.2158, 0.1487, 0.135, 3, 23],
    '5JXEG+F':[51, 138.7162, 0.0497, 0.3221, 2, 4],
    '6BGTB+A':[47, 113.2701, 0.237, 1.2199, 4.2, 0],
  };
  const seen:string[]=[];
  for(const entry of entries){
    const project=example(entry.id);
    const pdb=project.structures[0].embeddedPdb!;
    const domains=coordinateDomains(project,project.id,true);
    if(entry.id==='3WD5')assert.ok(!domains.some(r=>r.chain==='H'));
    for(const h of domains.filter(d=>d.role==='H'))for(const l of domains.filter(d=>d.role==='L')){
      const key=entry.id+h.chain+'+'+l.chain;
      if(!expected[key]){
        assert.throws(()=>observedTap(pdb,h,l),/No VH–VL contact/);
        continue;
      }
      const result=observedTap(pdb,l,h);
      assert.deepEqual([...result.metrics.map(m=>m.value),result.missing.length],expected[key],key);
      seen.push(key);
      if(key==='1IGTB+A'){
        assert.equal(result.mapping.length,225);
        assert.throws(()=>observedTap(pdb.replace(/^ATOM  .{6} N   .{3} B   1 .*$/m,''),h,l),/backbone/);
        assert.throws(()=>observedTap(pdb,h,h),/distinct/);
      }
    }
  }
  assert.deepEqual(seen.sort(),Object.keys(expected).sort());
});
