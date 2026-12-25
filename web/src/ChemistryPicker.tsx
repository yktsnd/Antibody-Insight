import type {Feature} from './domain/chemistry';

export interface ChemistryView {
  features:Feature[];
  selected:number;
  choose:(index:number)=>void;
}

export function ChemistryPicker({view,jump}:{view?:ChemistryView;jump:(n:number)=>void}){
  if(!view?.features.length)return null;
  const {features,selected,choose}=view;
  const current=features[selected];
  return <div className="chemistry-picker">
    <select aria-label="Modification" title="Modification" value={selected} onChange={e=>{
      const i=Number(e.target.value);
      choose(i);
      const pos=features[i]?.positions[0];
      if(pos)jump(pos);
    }}>
      <option value={-1}>Modification</option>
      {(['Linker–payload','Glycan','Modification','Ligand','SS'] as const).map(kind=>
        features.some(f=>f.kind===kind)&&<optgroup key={kind} label={kind==='SS'?'Disulfide (SS)':kind==='Modification'?'Other modifications':kind}>
          {features.map((f,i)=>f.kind===kind&&<option key={i} value={i}>{kind} · {f.label}</option>)}
        </optgroup>)}
    </select>
    {current&&<>
      {current.positions.map(pos=><button key={pos} type="button" onClick={()=>jump(pos)}>Seq {pos}</button>)}
      <button type="button" aria-label="Clear feature" onClick={()=>choose(-1)}>×</button>
      <details><summary>{current.positions.length?'Details':'No site on this sequence'}</summary>{current.detail}</details>
    </>}
  </div>;
}
