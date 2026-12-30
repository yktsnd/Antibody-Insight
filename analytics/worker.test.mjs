import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

test('fixed counters, bounded input, cleanup and no read endpoint', async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('./journey.sql',import.meta.url),'utf8'));
  const env={DB:{batch:items=>Promise.all(items.map(item=>item.run())),prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args)}),run:()=>db.prepare(q).run()})}};
  const post=async(body,extra={},url='https://usage.invalid/count')=>worker.fetch(new Request(url,{
    method:'POST',body,headers:{'content-length':String(body.length),origin:'https://yktsnd.github.io',...extra}
  }),env);
  for(const value of ['x01.compare_ready','x01.compare_ready','direct.open']){
    const res=await post(value);
    assert.equal(res.status,204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),'https://yktsnd.github.io');
  }
  for(const s of ['x01.private.fasta','x00.open','x01.open\n','direct..open','x01.unknown','file_name.open','x01.open '.repeat(10)])
    assert.ok((await post(s)).status>=400);
  assert.equal((await post('x01.open',{origin:'https://other.invalid'})).status,403);
  assert.equal((await post('x01.open',{referer:'https://yktsnd.github.io/private'})).status,403);
  assert.equal((await post('x01.open',{},'https://usage.invalid/count?leak=1')).status,404);
  assert.equal((await worker.fetch(new Request('https://usage.invalid/count'),env)).status,405);
  db.exec("INSERT INTO daily VALUES('2000-01-01','direct','open',1)");
  const url='https://usage.invalid/steps';
  const row=['a'.repeat(32),1,0,'x01','compare','sequences','kabat','active'];
  const packet=JSON.stringify([row]);
  assert.equal((await post(packet,{'user-agent':'HeadlessChrome'},url)).status,204);
  assert.equal(db.prepare('select count(*) n from journey').get().n,0);
  for(const bad of [[...row,'text'],row.with(6,'sequence.fasta'),row.with(1,-1),row.with(3,'private'),row.with(4,'file')]){
    assert.equal((await post(JSON.stringify([row,bad]),{},url)).status,400);
  }
  assert.equal(db.prepare('select count(*) n from journey').get().n,0);
  for(const _ of [1,2])assert.equal((await post(packet,{},url)).status,204);
  assert.equal(db.prepare('select count(*) n from journey').get().n,1);
  db.exec("UPDATE journey SET day='2020-03-01'");
  await worker.scheduled(null,env);
  assert.equal(db.prepare('select count(*) n from journey').get().n,0);
  assert.deepEqual(db.prepare('SELECT source,event,n FROM daily ORDER BY source').all().map(Object.values),
    [['direct','open',1],['x01','compare_ready',2]]);
  db.close();
});
