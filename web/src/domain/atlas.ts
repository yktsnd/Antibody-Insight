import type { AtlasEntry } from './atlasCatalog';
export { entries, type AtlasEntry } from './atlasCatalog';
import { parsePdbText } from './structuralAlignment';
import type { ProjectDataset } from './webviewTypes';

export const topics = [
  ['Whole antibody', 'How are the two arms arranged?', 'Compare three intact IgG structures. Each is a different antibody and a single crystal snapshot.'],
  ['Fab fragment', 'Which chain am I looking at?', 'Isolate a heavy or light chain. These two Fabs are different antibodies, not a before-and-after pair.'],
  ['Antibody & target', 'Where is the target relative to the Fab?', 'Start with trastuzumab and HER2. Switch between a selected chain and the complex.'],
] as const;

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


// Adjacent observed residues may have nonconsecutive author numbers.
// This describes labels only. It cannot establish how many residues are missing.
export function authorNumberJump(residues: { resi:number; resiKey:string }[], position:number) {
  const pairs = [];
  for (const i of [position - 2, position - 1]) {
    const a = residues[i], b = residues[i+1];
    if (a && b && b.resi - a.resi > 1) pairs.push(a.resiKey + '→' + b.resiKey);
  }
  return pairs.length ? ' · PDB numbering ' + pairs.join(', ') : '';
}

export function atlasColor(project:ProjectDataset, chain:string) {
  const index=project.structures.findIndex(binding=>binding.chain===chain);
  return ['#14847e','#69bfaf',project.structures.length===4?'#38789e':'#e29a42','#76b7db'][index] ?? '#8995a1';
}
