import type { SequenceComponent } from './webviewTypes';

export interface AtlasEntry {
  id: string;
  topic: number;
  title: string;
  resolution: string;
  chains: Record<string,string>;
  note: string;
}
const arms = { B: 'Heavy', A: 'Light', D: 'Heavy', C: 'Light' };
const fab = { B: 'Heavy', A: 'Light' };
export const entries: AtlasEntry[] = [
  { id:'1IGT', topic:0, title:'Mab231 · IgG2a', resolution:'2.80', chains:arms,
    note:'Two heavy and two light chains. Turn the model to see the Fc between the arms.' },
  { id:'1IGY', topic:0, title:'Mab61.1.3 · IgG1', resolution:'3.20', chains:arms,
    note:'An intact IgG1. Crystal packing can influence the relative positions of its arms.' },
  { id:'1HZH', topic:0, title:'Human IgG · b12', resolution:'2.70', chains:{H:'Heavy',L:'Light',K:'Heavy',M:'Light'},
    note:'Intact human IgG. Gaps in the deposited coordinates are left unfilled.' },
  { id:'1HIL', topic:1, title:'17/9 · Fab', resolution:'2.00', chains:fab,
    note:'One unbound Fab (A and B). This snapshot alone cannot establish induced fit.' },
  { id:'1DBJ', topic:1, title:'DB3 · Fab′', resolution:'2.70', chains:{H:'Heavy',L:'Light'},
    note:'Protein chains of a steroid-bound Fab′. The small-molecule ligand is omitted. This is not 17/9.' },
  { id:'1N8Z', topic:2, title:'Trastuzumab · HER2', resolution:'2.52', chains:{...fab,C:'HER2'},
    note:'Fab with the HER2 extracellular domain. The antibody Fc is not present.' },
  { id:'5JXE', topic:2, title:'Pembrolizumab · PD-1', resolution:'2.90', chains:{G:'Heavy',F:'Light',A:'PD-1'},
    note:'One Fab complex (A, F and G). Compare its chain coverage with the Fv in 5B8C.' },
  { id:'5B8C', topic:2, title:'Pembrolizumab · PD-1', resolution:'2.15', chains:{B:'VH',A:'VL',C:'PD-1'},
    note:'One Fv complex (A, B and C). Only the antibody variable domains are present.' },
  { id:'3WD5', topic:2, title:'Adalimumab · TNF-α', resolution:'3.10', chains:{H:'Heavy',L:'Light',A:'TNF-α'},
    note:'One Fab and one TNF-α chain as deposited. This view does not reconstruct the TNF trimer.' },
  { id:'6BGT', topic:2, title:'Trastuzumab variant · HER2', resolution:'2.70', chains:{...fab,C:'HER2'},
    note:'A research variant of the Fab. Do not treat this as the marketed antibody sequence.' },
];

// Keep observed coordinate fragments unnumbered. Resolve their comparison
// role from the bundled catalogue, including copies saved before role checks.
const atlasRoles = new Map<string, string>();
for (const entry of entries) {
  for (const [chain, label] of Object.entries(entry.chains)) {
    const role = label === 'Heavy' || label === 'VH' ? 'H'
      : label === 'Light' || label === 'VL' ? 'L' : 'target:' + label;
    atlasRoles.set('atlas-' + entry.id + '-' + chain, role);
  }
}

// Only bundled chain identities can supply an automatic contact partner.
export function contactOptions(c:SequenceComponent,chain:string,chains:string[],paired?:string){
  const role=atlasRole({...c,id:c.id.replace(/^atlas-manual-/,'')});
  const reverse=!!role?.startsWith('target:');
  const options=chains.flatMap(id=>{
    if(id===chain||id===paired)return [];
    if(!role)return [{id,label:id}];
    const other=atlasRoles.get(c.candidateId+'-'+id);
    if(!other)return [];
    if(reverse)return other==='H'||other==='L'?[{id,label:other+' · '+id}]:[];
    return other.startsWith('target:')?[{id,label:other.slice(7)}]:[];
  });
  return {options,reverse,automatic:!!role&&options.length===1};
}

export function atlasRole(c: SequenceComponent) {
  if(c.kind==='AA' && c.id.startsWith('atlas-manual-atlas-'))return 'manual-pair';
  return c.kind === 'AA' && c.id.slice(0, -2) === c.candidateId
    ? atlasRoles.get(c.id) : undefined;
}

export function comparisonRole(c: SequenceComponent) {
  return atlasRole(c) ?? c.chainRole;
}
