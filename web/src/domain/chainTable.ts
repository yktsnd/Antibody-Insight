import {cai,codingTriplets,type Host} from './codonReadout';
import {gcReading} from './gcDisplay';
import {calculateProteinProperties,getCodingSequence} from './sequenceTools';
import {resolveCandidateComponent} from './candidateSelection';
import {compatibleChain} from './atlasScene';
import type {ProjectDataset,SequenceComponent,MeasurementObservation} from './webviewTypes';

// Presentation only. Never write chain summaries to the project's measurement records.
export function chainTable(p:ProjectDataset,active:SequenceComponent,visible:string[],choices:Record<string,string>){
  const observed=p.structures.some(s=>s.componentId===active.id&&s.id.startsWith('atlas-'));
  const measurements:MeasurementObservation[]=[];
  const selected=new Map<string,string>();
  const candidates=p.candidates.map(candidate=>{
    const chains=p.components.filter(c=>c.candidateId===candidate.id&&c.kind==='AA'&&p.structures.some(s=>s.componentId===c.id));
    const c=chains.find(c=>visible.includes(c.id))??chains.find(c=>choices[candidate.id]===c.id)
      ??(observed?chains.find(c=>compatibleChain(active,c))??chains[0]:resolveCandidateComponent(p.components,active,candidate.id));
    const source=c&&p.structures.find(s=>s.componentId===c.id);
    if(!source||!c||c.kind!=='AA')return candidate;
    const sample=source.label+' · '+source.chain;
    selected.set(candidate.id,c.id);
    const props=calculateProteinProperties(c.sequence);
    const add=(metric:string,value:number|null,unit:string)=>{
      if(value==null||!Number.isFinite(value))return;
      measurements.push({id:c.id+'-'+metric,candidateId:c.candidateId,metric,value,unit,kind:'CALC',
        conditions:observed?'Whole observed chain':'Whole registered sequence',source:'Sequence properties'});
    }
    add('Chain length',c.sequence.length,'aa');
    if(props.valid){
      add('Chain pI',props.theoreticalPi,'pI');
      add('Chain mass',props.molecularWeightDa,'Da');
      add('Chain GRAVY',props.gravy,'KD');
      add('Charge pH 7.4',props.netCharge,'e');
      add('Aromatic',props.aromaticPct,'%');
      add('Extinction (reduced)',props.extinctionReduced,'M⁻¹ cm⁻¹');
      add('Extinction (cystine)',props.extinctionCystine,'M⁻¹ cm⁻¹');
    }
    return {...candidate,label:observed?sample:candidate.label+' · '+source.chain};
  });
  return {selected,project:{...p,candidates,measurements,defaultMetric:'Chain length'}};
}

// Whole DNA and verified CDS are different scopes. Never match an ambiguous
// component or attach a cursor window to an unaligned candidate.
export function dnaTable(p:ProjectDataset,active:SequenceComponent,host:Host='Human'):ProjectDataset{
  const measurements:MeasurementObservation[]=[];
  for(const candidate of p.candidates){
    const c=resolveCandidateComponent(p.components,active,candidate.id);
    if(c?.kind!=='DNA')continue;
    const add=(metric:string,unit:string,value:number|null,conditions:string)=>{
      if(value!=null)measurements.push({id:c.id+'-'+metric,candidateId:c.candidateId,metric,value,
        unit,kind:'CALC',conditions,source:metric==='CAI'?'Kazusa · '+host:'Sequence properties'});
    };
    add('DNA length','nt',c.sequence.length,'Full DNA');
    add('Full GC','%',gcReading(c.sequence).percent,'Full DNA · ACGT only');
    const cds=getCodingSequence(c);
    add('CDS GC','%',gcReading(cds).percent,'Verified CDS · ACGT only');
    add('CAI','index',cai(cds,host),'Verified CDS · '+host);
    const triplets=codingTriplets(cds);
    for(let i=0;i<3;i++)add('GC'+(i+1),'%',gcReading(triplets.map(t=>t[i]).join('')).percent,'Verified CDS · sense codons');
    for(const b of 'ACGT')add(b+' count','nt',[...c.sequence].filter(v=>v===b).length,'Full DNA');
    add('Ambiguous','nt',gcReading(c.sequence).excluded,'Full DNA');
    add('dsDNA mass','Da',dnaMass(c.sequence,!!c.circular),'dsDNA · '+(c.circular?'closed':'5′ phosphate'));
  }
  return {...p,measurements,defaultMetric:'Full GC'};
}

// Average masses of paired deoxynucleotides (BioPython IUPACData).
export function dnaMass(s:string,circular:boolean){
  if(!s||/[^ACGT]/i.test(s))return null;
  const gc=gcReading(s.toUpperCase()).gc;
  return (s.length-gc)*(331.2218+322.2085)+gc*(347.2212+307.1971)-2*(s.length-(circular?0:1))*18.0153;
}

export function proteinTable(p:ProjectDataset,active:SequenceComponent){
  const measurements:MeasurementObservation[]=[];
  for(const candidate of p.candidates){
    const c=resolveCandidateComponent(p.components,active,candidate.id);
    if(!c||c.kind!=='AA')continue;
    const a=calculateProteinProperties(c.sequence);
    function add(metric:string,value:number|null,unit:string){
      if(value!=null&&Number.isFinite(value))measurements.push({id:c!.id+'-'+metric,candidateId:candidate.id,metric,value,unit,
        kind:'CALC',conditions:'Whole sequence',source:'Sequence properties'});
    }
    add('Chain length',c.sequence.length,'aa');
    if(a.valid){
      add('Chain pI',a.theoreticalPi,'pI');add('Chain mass',a.molecularWeightDa,'Da');
      add('Chain GRAVY',a.gravy,'KD');add('Charge pH 7.4',a.netCharge,'e');
      add('Aromatic',a.aromaticPct,'%');add('Extinction (reduced)',a.extinctionReduced,'M⁻¹ cm⁻¹');
      add('Extinction (cystine)',a.extinctionCystine,'M⁻¹ cm⁻¹');
    }
  }
  return {...p,measurements,defaultMetric:'Chain length'};
}
