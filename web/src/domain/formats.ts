import type {Catalog} from './market';

export const unknownFormat='Unclassified';

// Product-level exceptions to antibody-name matching. Never propagate a
// conjugate to every presentation of the unconjugated antibody.
const labels='https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/';
const adcEvidence:[RegExp,string][]=[
  [/trastuzumab deruxtecan|トラスツズマブ デルクステカン/,labels+'761139s039lbl.pdf#page=35'],
  [/trastuzumab emtansine|トラスツズマブ エムタンシン/,labels+'125427s125lbl.pdf#page=24'],
  [/datopotamab deruxtecan|ダトポタマブ デルクステカン/,labels+'761394s006lbl.pdf#page=16'],
  [/tisotumab vedotin|チソツマブ ベドチン/,'https://www.accessdata.fda.gov/drugsatfda_docs/nda/2021/761208Orig1s000OtherR.pdf#page=35'],
  [/pivekimab sunirine/,'https://www.fda.gov/drugs/cancer-approvals/fda-approves-pivekimab-sunirine-pvzy-blastic-plasmacytoid-dendritic-cell-neoplasm-ultra-rare'],
];
const vhhEvidence:Record<string,string>={
  caplacizumab:'https://pmc.ncbi.nlm.nih.gov/articles/PMC7485114/',
  ozoralizumab:'https://pmc.ncbi.nlm.nih.gov/articles/PMC11055793/',
};

export function formatTags(raw=''):string[]{
  const tags=new Set<string>();
  for(const part of raw.split(/[,;+|]/).map(s=>s.trim()).filter(Boolean)){
    const known=[
      [/\bADC\b|antibody[- ]drug conjugate/i,'ADC'],
      [/\bBsAb\b|bi[- ]?specific|\bBiTE\b/i,'BsAb'],
      [/\bVHH\b|nanobody/i,'VHH'],
      [/\bscFv\b/i,'scFv'], [/\bFab\b/i,'Fab'],
      [/single domains?/i,'Single domain'],
    ] as const;
    const matches=known.filter(([re])=>re.test(part));
    if(!matches.length)tags.add(part);
    for(const [,tag] of matches)tags.add(tag);
  }
  return tags.size?[...tags]:[unknownFormat];
}

export function productFormat(p:{names:string[];proper:string},data:Catalog){
  const proper=p.proper.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  const adc=adcEvidence.find(([pattern])=>pattern.test(proper));
  const tags=new Set<string>();
  const sources=new Set<string>();
  if(adc){tags.add('ADC');sources.add(adc[1])}
  for(const name of p.names){
    const raw=data.links[name]?.format;
    if(!adc||raw!=='Whole mAb')for(const tag of formatTags(raw))tags.add(tag);
    if(vhhEvidence[name]){
      tags.add('VHH');
      sources.add(vhhEvidence[name]);
    }
  }
  return {tags:tags.size?[...tags]:[unknownFormat],sources:[...sources]};
}

export function matchesFormats(tags:string[],selected:string[]){
  return !selected.length||tags.some(t=>selected.includes(t));
}
