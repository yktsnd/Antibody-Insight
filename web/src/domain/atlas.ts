import { parsePdbText } from './structuralAlignment';
import type { ProjectDataset } from './webviewTypes';

export const topics = [
  ['Whole antibody', 'How are the two arms arranged?', 'Compare three intact IgG structures. Each is a different antibody and a single crystal snapshot.'],
  ['Fab fragment', 'Which chain am I looking at?', 'Isolate a heavy or light chain. These two Fabs are different antibodies, not a before-and-after pair.'],
  ['Antibody & target', 'Where is the target relative to the Fab?', 'Start with trastuzumab and HER2. Switch between a selected chain and the complex.'],
] as const;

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

export function atlasProject(entry: AtlasEntry, pdb: string) {
  const parsed = parsePdbText(pdb);
  const id = 'atlas-' + entry.id;
  if (parsed.chains.length !== Object.keys(entry.chains).length) throw Error('Unexpected chain count');
  const components = Object.entries(entry.chains).map(([chain, label]) => {
    const residues = parsed.residuesByChain[chain];
    if (!residues?.length) throw Error('Missing coordinates for ' + chain);
    return { id: id + '-' + chain, candidateId: id, label: label + ' · ' + chain, kind: 'AA' as const,
      sequence: residues.map(r => r.aa1).join('') };
  });
  const project: ProjectDataset = {
    id, title: entry.title, subtitle: entry.id, note: entry.note, candidates:[{id, label:entry.title}],
    components, measurements:[], defaultMetric:'', defaultComponentId:components[0].id, defaultPosition:1,
    structures:components.map(c=>({
      id:c.id, candidateId:id, componentId:c.id, label:entry.id, origin:'Experimental',
      chain:c.id.slice(-1), defaultStyle:'Cartoon', resolution:entry.resolution+' Å',
      pdbUrl:'/structures/atlas/'+entry.id+'.pdb', embeddedPdb:pdb,
    })),
  };
  return {project, parsed};
}


export function atlasColor(project:ProjectDataset, chain:string) {
  const index=project.structures.findIndex(binding=>binding.chain===chain);
  return ['#14847e','#69bfaf',project.structures.length===4?'#38789e':'#e29a42','#76b7db'][index] ?? '#8995a1';
}
