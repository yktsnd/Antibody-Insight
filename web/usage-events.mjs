// Shared with the Worker. No URL, control text or user inputs.
export const sources=['direct','x','qiita','github','search','social','other','internal',
  ...Array.from({length:30},(_,i)=>'x'+String(i+1).padStart(2,'0'))];
export const events=[
  'open','first_day','return_day','ready','load_error','example',
  'compare_open','compare_ready','compare_visible','compare_switch','compare_follow',
  'sequence','structure','plot','file_read','file_error'
];
export const screens=['landing','compare','workspace','market','atlas','synthetic'];
export const panes=['app','dialog','sequences','structures','plots','antibodies','library','design'];
export const controls={
  candidateFilter:'filter',compareSelect:'compare_select',fitSummary:'fit',inspectReferenceBtn:'inspect',
  jumpToDnaBtn:'dna',jumpToProteinBtn:'protein',metric:'metric',modeAlignBtn:'align',
  modeSingleBtn:'single',pos:'position',projectTitle:'project',seqSelect:'chain',
  stackAlignBtn:'stack',structureAnalysisToggle:'structure_options',swapCompareBtn:'swap',
  tapOverlayBtn:'overlay',tempCompareValue:'reference',themeToggle:'theme',toggleDomainsBtn:'domains',xMetric:'axis'
};
export const actions=[...Object.values(controls),'start','open','ready','load_error','file_read','file_error','residue','sequence','scheme','structure','plot',
  'click','select','toggle','tab','link','external','menu','hide','resume','leave','export','save','import','zoom','drag','scroll',
  'change','expand','submit','key','error','imgt','kabat','next','previous','search','cancel','back','reset'];
export function valid(body){
  if(typeof body!=='string'||body.length>32)return false;
  const parts=body.split('.');
  return parts.length===2&&sources.includes(parts[0])&&events.includes(parts[1]);
}
export function validRow(r){
  if(!Array.isArray(r)||r.length!==8)return false;
  const [visit,seq,elapsed,source,screen,pane,action,audience]=r;
  return typeof visit==='string'&&/^[a-f0-9]{32}$/.test(visit)
    &&Number.isInteger(seq)&&seq>0&&seq<=20000
    &&Number.isInteger(elapsed)&&elapsed>=0&&elapsed<=86400
    &&sources.includes(source)&&screens.includes(screen)&&panes.includes(pane)
    &&actions.includes(action)&&['active','unknown'].includes(audience);
}
