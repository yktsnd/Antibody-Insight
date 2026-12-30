import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

test('fixed counters, bounded input, cleanup and no read endpoint', async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  const env={DB:{prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args)}),run:()=>db.prepare(q).run()})}};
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
  await worker.scheduled(null,env);
  assert.deepEqual(db.prepare('SELECT source,event,n FROM daily ORDER BY source').all().map(Object.values),
    [['direct','open',1],['x01','compare_ready',2]]);
  db.close();
});
