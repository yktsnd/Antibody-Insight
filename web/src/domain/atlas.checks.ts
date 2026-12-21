import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { atlasProject, entries } from './atlas';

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
    }
    assert.throws(()=>atlasProject(entry,'END'));
  }
});
