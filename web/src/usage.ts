import {sources,valid} from '../usage-events.mjs';

const key='antibody-insight.usage.v1';
const dayKey=key+'.day';
const endpoint=import.meta.env?.VITE_USAGE_ENDPOINT || '';
const official=typeof window!=='undefined' && import.meta.env?.VITE_PUBLIC_DEMO==='true'
  && location.origin==='https://yktsnd.github.io' && location.pathname.startsWith('/Antibody-Insight/')
  && /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/count$/.test(endpoint);
export const enabled=official && navigator.doNotTrack!=='1'
  && !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;
const route=enabled ? new URLSearchParams(location.search) : new URLSearchParams();
const tag=route.get('src')?.toLowerCase();
const source=tag && sources.includes(tag) ? tag : 'direct';
const comparison=route.get('example')==='compare';
let started=false;
let appReady=false;
let failed=false;
let exampleReady=false;
let visible=false;
let switched=false;
function visibleOnce(){
  if(visible || !started || !comparison || !exampleReady || choice()!=='on')return;
  visible=true;
  send('compare_visible');
}
export function observeSwitch(element:HTMLElement|null){
  if(!enabled || !comparison || !element || typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(item=>item.isIntersecting && item.intersectionRatio>=0.5))visibleOnce();
  },{threshold:0.5});
  observer.observe(element);
  const refresh=()=>{observer.unobserve(element);observer.observe(element)};
  window.addEventListener('usage-permission',refresh);
  return ()=>{observer.disconnect();window.removeEventListener('usage-permission',refresh)};
}

let followed=false;
let actions=0;
export function choice(){
  if(!enabled)return 'off';
  try {return localStorage.getItem(key)} catch {return 'off'}
}
function send(event:string){
  const body=source+'.'+event;
  if(!started || choice()!=='on' || !valid(body))return;
  try{
    void fetch(endpoint,{method:'POST',body,credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',keepalive:true}).catch(()=>{});
  }catch{/* Counting must never block the workspace. */}
}
function ready(){
  send('ready');
  if(exampleReady)send('example');
  if(comparison && exampleReady)send('compare_ready');
}
export function begin(){
  if(started || choice()!=='on')return;
  started=true;
  send('open');
  if(comparison)send('compare_open');
  try{
    const day=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    const prev=localStorage.getItem(dayKey);
    if(prev!==day){
      localStorage.setItem(dayKey,day);
      send(prev?'return_day':'first_day');
    }
  }catch{/* Private storage may be unavailable. */}
  if(failed)send('load_error');
  else if(appReady)ready();
  window.dispatchEvent(new Event('usage-permission'));
}
export function setChoice(value:'on'|'off'){
  try{
    localStorage.setItem(key,value);
    if(value==='off')localStorage.removeItem(dayKey);
    else begin();
  }catch{/* Default to no transmission. */}
}
export function markReady(example:boolean){
  if(appReady)return;
  appReady=true;
  exampleReady=example;
  if(started)ready();
}
export function loadError(){
  if(!failed)send('load_error');
  failed=true;
}
type Action='residue'|'sequence'|'scheme'|'structure'|'plot'|'file_read'|'file_error';
export function count(action:Action){
  if(!started || choice()!=='on' || actions>=100)return;
  actions++;
  send(action==='scheme'||action==='residue'?'sequence':action);
  if(!comparison || !exampleReady)return;
  if(action==='scheme' && !switched){visibleOnce();switched=true;send('compare_switch')}
  if(switched && !followed && (action==='residue'||action==='structure')){
    followed=true;
    send('compare_follow');
  }
}
