// Run from web with node --import tsx scripts/plot-stats.cjs
const {createPublicMaturationProject}=require('../src/domain/webviewData.ts');
const {getCodingSequence}=require('../src/domain/sequenceTools.ts');
const {hosts,cai,minMax}=require('../src/domain/codonReadout.ts');
const out=createPublicMaturationProject().components.filter(c=>c.kind==='DNA').map(c=>{
  const cds=getCodingSequence(c);
  return {id:c.id,cds,v:hosts.map(h=>[h,cai(cds,h),minMax(cds,h,18)])};
});
require('fs').writeFileSync('../build/plot-check.json',JSON.stringify(out));
