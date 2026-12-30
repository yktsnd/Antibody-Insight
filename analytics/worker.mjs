import {valid,validRow} from '../web/usage-events.mjs';

const site='https://yktsnd.github.io';
const headers={'Access-Control-Allow-Origin':site,'Cache-Control':'no-store'};
const reply=status=>new Response(null,{status,headers});
// Bound D1 work during bursts. This is per isolate, not proof of human use.
let second=0, hits=0;
const upsert=`INSERT INTO daily(day,source,event,n)
 VALUES(date('now','+9 hours'),?,?,1)
 ON CONFLICT(day,source,event) DO UPDATE SET n=n+1 WHERE n<100000`;

export default {
  async fetch(req,env){
    const url=new URL(req.url);
    const history=url.pathname==='/steps';
    if((!history && url.pathname!=='/count')||url.search)return reply(404);
    if(req.method!=='POST')return reply(405);
    if(req.headers.get('origin')!==site || req.headers.has('referer'))return reply(403);
    if(!/^text\/plain(;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||'')
      || req.headers.has('content-encoding'))return reply(415);
    const length=Number(req.headers.get('content-length'));
    if(!Number.isInteger(length)||length<1||length>(history?4096:32))return reply(413);
    try{
      const body=await req.text();
      if(body.length!==length)return reply(400);
      const now=Math.floor(Date.now()/1000);
      if(second!==now){hits=0;second=now}
      if(++hits>30)return reply(429);
      if(/bot\b|crawler|spider|headless|playwright|selenium|curl\/|python-requests|lighthouse/i.test(req.headers.get('user-agent')||''))return reply(204);
      if(history){
        let rows;
        try{rows=JSON.parse(body)}catch{return reply(400)}
        if(!Array.isArray(rows)||!rows.length||rows.length>24||!rows.every(validRow))return reply(400);
        const sql="INSERT OR IGNORE INTO journey(day,visit,seq,elapsed,source,screen,pane,action,audience) VALUES(date('now','+9 hours'),?,?,?,?,?,?,?,?)";
        await env.DB.batch(rows.map(r=>env.DB.prepare(sql).bind(...r)));
        return reply(204);
      }
      if(!valid(body))return reply(400);
      const [source,event]=body.split('.');
      await env.DB.prepare(upsert).bind(source,event).run();
      return reply(204);
    }catch{return reply(503)}
  },
  async scheduled(_event,env){
    await env.DB.prepare("DELETE FROM journey WHERE day < date('now','+9 hours','-29 days')").run();
    await env.DB.prepare("DELETE FROM daily WHERE day < date('now','+9 hours','-89 days')").run();
  }
};
