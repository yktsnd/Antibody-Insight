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
    }
    return {...candidate,label:observed?sample:candidate.label+' · '+source.chain};
  });
  return {selected,project:{...p,candidates,measurements,defaultMetric:'Chain length'}};
}

// Whole DNA and verified CDS are different scopes. Never match an ambiguous
// component or attach a cursor window to an unaligned candidate.
export function dnaTable(p:ProjectDataset,active:SequenceComponent):ProjectDataset{
  const measurements:MeasurementObservation[]=[];
  for(const candidate of p.candidates){
    const c=resolveCandidateComponent(p.components,active,candidate.id);
    if(c?.kind!=='DNA')continue;
    const add=(metric:string,unit:string,value:number|null,conditions:string)=>{
      if(value!=null)measurements.push({id:c.id+'-'+metric,candidateId:c.candidateId,metric,value,
        unit,kind:'CALC',conditions,source:'Sequence properties'});
    };
    add('DNA length','nt',c.sequence.length,'Full DNA');
    add('Full GC','%',gcReading(c.sequence).percent,'Full DNA · ACGT only');
    add('CDS GC','%',gcReading(getCodingSequence(c)).percent,'Verified CDS · ACGT only');
  }
  return {...p,measurements,defaultMetric:'Full GC'};
}
