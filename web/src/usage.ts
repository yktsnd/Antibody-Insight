import {sources,valid,validRow,controls} from '../usage-events.mjs';
const key='antibody-insight.usage.v2';
const oldKey='antibody-insight.usage.v1';
const dayKey=key+'.day';
const visitKey=key+'.visit';
const endpoint=import.meta.env?.VITE_USAGE_ENDPOINT||'';
const official=typeof window!=='undefined'&&import.meta.env?.VITE_PUBLIC_DEMO==='true'
  && location.origin==='https://yktsnd.github.io'&&location.pathname.startsWith('/Antibody-Insight/')
  && /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/count$/.test(endpoint);
const route=official?new URLSearchParams(location.search):new URLSearchParams();
const role=route.get('usage');
const simulator=endpoint==='https://test.usage-test.workers.dev/count'&&import.meta.env?.MODE==='usage-test';
const excluded=official&&(role==='owner'||role==='dev'||role==='test'||(!simulator&&(navigator.webdriver
  ||/bot\b|crawler|spider|headless|playwright|selenium|lighthouse/i.test(navigator.userAgent))));
export const excludedDevice=official&&(role==='owner'||role==='dev');
if(excludedDevice){
  try{localStorage.setItem(key,'off');sessionStorage.removeItem(visitKey);localStorage.removeItem(dayKey)}catch{}
}
export const enabled=official&&!excluded&&navigator.doNotTrack!=='1'
  &&!(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;
export function choice(){
  if(!enabled)return 'off';
  try{
    const value=localStorage.getItem(key);
    if(value==='on'||value==='off'||value==='history')return value;
    return localStorage.getItem(oldKey)==='off'?'off':null;
  }catch{return 'off'}
}
function channel(){
  const tag=route.get('src')?.toLowerCase();
  if(tag&&sources.includes(tag))return tag;
  try{
    const host=new URL(document.referrer).hostname;
    if(host===location.hostname)return 'internal';
    if(/(^|\.)(x\.com|twitter\.com|t\.co)$/.test(host))return 'x';
    if(/(^|\.)github\.com$/.test(host))return 'github';
    if(/(^|\.)qiita\.com$/.test(host))return 'qiita';
    if(/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/.test(host))return 'search';
    if(/(^|\.)(linkedin\.com|bsky\.app|reddit\.com|facebook\.com)$/.test(host))return 'social';
    return 'other';
  }catch{return 'direct'}
}
const source=enabled?channel():'direct';
const comparison=route.get('example')==='compare';
const screen=comparison?'compare':route.has('market')?'market':route.has('workspace')?'workspace':
  route.get('example')==='synthetic'?'synthetic':route.has('pdb')||route.has('example')?'atlas':'landing';
let started=false,appReady=false,failed=false,exampleReady=false,visible=false,switched=false,followed=false;
let actions=0;
function post(path:string,body:string){
  try{
    void fetch(path,{method:'POST',body,credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',keepalive:true}).catch(()=>{});
  }catch{/* No retries or local event archives. */}
}
function send(event:string){
  const body=source+'.'+event;
  if(started&&choice()!=='off'&&valid(body))post(endpoint,body);
}
function visibleOnce(){
  if(visible||!started||!comparison||!exampleReady||choice()==='off')return;
  visible=true;send('compare_visible');
}
export function observeSwitch(element:HTMLElement|null){
  if(!enabled||!comparison||!element||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(item=>item.isIntersecting&&item.intersectionRatio>=0.5))visibleOnce();
  },{threshold:0.5});
  observer.observe(element);
  const refresh=()=>{observer.unobserve(element);observer.observe(element)};
  window.addEventListener('usage-permission',refresh);
  return ()=>{observer.disconnect();window.removeEventListener('usage-permission',refresh)};
}
function ready(){
  send('ready');
  if(exampleReady)send('example');
  if(comparison&&exampleReady)send('compare_ready');
}
function browserDay(){
  try{
    const day=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    const prev=localStorage.getItem(dayKey);
    if(prev!==day){localStorage.setItem(dayKey,day);send(prev?'return_day':'first_day')}
  }catch{}
}
export function begin(){
  if(started||choice()==='off')return;
  started=true;
  send('open');
  if(comparison)send('compare_open');
  if(choice()==='history'){browserDay();record('open')}
  if(failed)send('load_error');else if(appReady)ready();
  window.dispatchEvent(new Event('usage-permission'));
}
export function markReady(example:boolean){
  if(appReady)return;
  appReady=true;exampleReady=example;
  if(started){ready();record('ready')}
}
export function loadError(){
  if(!failed){send('load_error');record('load_error')}
  failed=true;
}

type Visit={id:string;seq:number;start:number;last:number;source:string;active:boolean};
let visit:Visit|undefined, batch:unknown[][]=[],timer=0,revision=0;
function flush(){
  clearTimeout(timer);timer=0;
  if(batch.length&&choice()==='history')post(endpoint.replace(/count$/,'steps'),JSON.stringify(batch));
  batch=[];
}
function record(action:string,pane='app',trusted=false){
  if(!enabled||choice()!=='history')return;
  const now=Date.now();
  try{
    if(!visit){
      const saved=sessionStorage.getItem(visitKey);
      if(saved)visit=JSON.parse(saved) as Visit;
    }
    if(!visit||now-visit.last>1800000||now-visit.start>86400000||now<visit.last||visit.seq>=20000){
      visit={id:crypto.randomUUID().replaceAll('-',''),seq:0,start:now,last:now,source,active:false};
    }
    visit.last=now;visit.active ||= trusted;
    const row=[visit.id,++visit.seq,Math.floor((now-visit.start)/1000),visit.source,screen,pane,action,visit.active?'active':'unknown'];
    if(!validRow(row))return;
    sessionStorage.setItem(visitKey,JSON.stringify(visit));
    batch.push(row);revision++;
    if(batch.length>=20)flush();
    else if(!timer)timer=window.setTimeout(flush,1600);
  }catch{/* Blocked browser storage must never affect the app. */}
}
function discard(){
  visit=undefined;batch=[];clearTimeout(timer);timer=0;
  try{sessionStorage.removeItem(visitKey);localStorage.removeItem(dayKey);localStorage.removeItem(oldKey+'.day')}catch{}
}
export function setChoice(value:'on'|'off'|'history'){
  try{
    const previous=choice();
    localStorage.setItem(key,value);
    if(value!=='history')discard();
    if(value==='off')return;
    if(!started)begin();
    else if(value==='history'&&previous!=='history'){browserDay();record('start')}
  }catch{}
}
let difference:''|'previous'|'next'='';
type Action='residue'|'sequence'|'scheme'|'structure'|'plot'|'file_read'|'file_error';
export function count(action:Action,detail?:'imgt'|'kabat'){
  if(!started||choice()==='off')return;
  const sequence=['sequence','residue','scheme'].includes(action);
  record(action==='residue'&&difference?difference:(detail??action),sequence?'sequences':action==='structure'?'structures':action==='plot'?'plots':'dialog');
  if(actions++<100)send(sequence?'sequence':action);
  if(!comparison||!exampleReady)return;
  if(action==='scheme'&&!switched){visibleOnce();switched=true;send('compare_switch')}
  if(switched&&!followed&&(action==='residue'||action==='structure')){
    followed=true;send('compare_follow');
  }
}
export function paneOpened(id:string){record('tab',id)}
function pane(el:Element){
  for(const id of ['sequences','structures','plots','antibodies','library','design'])
    if(el.closest('#'+id+', [data-dock="'+id+'"]'))return id;
  return el.closest('dialog,[role="dialog"]')?'dialog':'app';
}
function interaction(e:Event){
  if(!e.isTrusted||choice()!=='history'||!(e.target instanceof Element)||e.target.closest('.usage-strip'))return;
  const el=e.target,area=pane(el);
  const control=el.closest('button,a,summary,input,select,[role=tab],[role=button]');
  const kind=control?.getAttribute('aria-label')||control?.getAttribute('title')||'';
  let action:string=e.type;
  if(e.type==='click'){
    if(control?.matches('a'))action=control.matches('[href^="http"]')?'external':'link';
    else if(control?.matches('summary'))action='expand';
    else if(control?.matches('[role=tab]'))action='tab';
    else if(/^(Export|Download)/i.test(kind))action='export';
    else if(/^Save/i.test(kind))action='save';
    else if(/^Import/i.test(kind))action='import';
    else if(/^Menu/i.test(kind))action='menu';
    else if(/^Reset/i.test(kind))action='reset';
    else if(/^Back\b/i.test(kind))action='back';
    else if(/^Cancel/i.test(kind))action='cancel';
    else if(control?.matches('input,select'))return;
  }else if(e.type==='change'){
    if(el.matches('input[type=file]'))return;
    if(el.matches('select'))action='select';
    else if(el.matches('input[type=checkbox],input[type=radio]'))action='toggle';
    else if(el.matches('input[type=search]'))action='search';
  }else if(e.type==='keydown'){
    if(!['Enter','Escape','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes((e as KeyboardEvent).key)
      ||el.closest('input,textarea,[contenteditable]'))return;
    action='key';
  }
  if(kind==='Next difference')action='next';
  if(kind==='Previous difference')action='previous';
  const id=control?.id;
  if(id&&Object.hasOwn(controls,id))action=controls[id as keyof typeof controls];
  if(action==='next'||action==='previous'){
    difference=action;
    setTimeout(()=>{difference=''},0);
  }
  if(['link','external','submit'].includes(action)||id&&Object.hasOwn(controls,id)){
    record(action,area,true);
    return;
  }
  const previous=revision;
  // Prefer a semantic callback over the generic control event.
  setTimeout(()=>{
    if(choice()!=='history')return;
    if(previous===revision)record(action,area,true);
    else if(visit&&!visit.active){
      visit.active=true;
      const latest=batch.at(-1);
      if(latest)latest[7]='active';
    }
  },0);
}

if(enabled){
  for(const event of ['click','change','keydown','submit'])document.addEventListener(event,interaction,true);
  let drag:{clientX:number;clientY:number}|undefined,lastScroll=0;
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&choice()==='history'&&e.target instanceof Element&&!e.target.closest('.usage-strip'))drag={clientX:e.clientX,clientY:e.clientY};
  },true);
  document.addEventListener('pointerup',e=>{
    if(drag&&e.isTrusted&&e.target instanceof Element&&Math.hypot(e.clientX-drag.clientX,e.clientY-drag.clientY)>10)
      record('drag',pane(e.target),true);
    drag=undefined;
  },true);
  document.addEventListener('wheel',e=>{
    if(e.isTrusted&&e.target instanceof Element&&Date.now()-lastScroll>800){
      lastScroll=Date.now();
      record(e.ctrlKey||e.target.closest('canvas')?'zoom':'scroll',pane(e.target),true);
    }
  },{passive:true,capture:true});
  window.addEventListener('pagehide',()=>{record('leave');flush()});
  document.addEventListener('visibilitychange',()=>{
    record(document.hidden?'hide':'resume');
    if(document.hidden)flush();
  });
  window.addEventListener('storage',e=>{
    if(e.key===key||!e.key){if(choice()!=='history')discard();else begin()}
  });
  window.addEventListener('error',()=>record('error'));
}
