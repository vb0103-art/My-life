import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.js';
const origin='https://example.test';
const mockState={trips:[],records:{},edits:{},schedule:[{id:'fictional',title:'fictional event'}]};
function fixture(migrated=true){
 const sql=new DatabaseSync(':memory:');
 for(const path of ['0000_state.sql','0001_private_config.sql'])sql.exec(readFileSync(new URL('../migrations/'+path,import.meta.url),'utf8'));
 sql.prepare('INSERT INTO life_state VALUES (?,?,?,?)').run('shared',JSON.stringify(mockState),1,'2030-01-01');
 sql.prepare('INSERT INTO life_config VALUES (?,?)').run('shared',JSON.stringify({originalTrip:{id:'fictional'},moneyDefaults:{},originalTripPeople:1,privateControl:'not public'}));
 sql.prepare('INSERT INTO private_assets VALUES (?,?,?)').run('travel/index.html','text/html','not public');
 if(migrated)sql.exec(readFileSync(new URL('../migrations/0002_public_baseline.sql',import.meta.url),'utf8'));
 const DB={prepare(q){return {bind(...a){return {first:async()=>sql.prepare(q).get(...a),run:async()=>({meta:sql.prepare(q).run(...a)})}}}}};
 const env={DB,ASSETS:{fetch:async()=>new Response('app')},PUBLIC_COLLABORATION:'true'};
 const get=(path,opts={})=>worker.fetch(new Request(origin+path,opts),env);
 const put=(version,state,from=origin)=>get('/api/state',{method:'PUT',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify({version,state})});
 return {sql,env,get,put};
}
test('explicit public mode opens the same state and ordinary app pages to anonymous readers and editors',async()=>{
 const f=fixture();
 try{
  for(const p of ['/','/index.html','/assistant.html','/icon-192.png']){const r=await f.get(p);assert.equal(r.status,200);assert.match(r.headers.get('x-robots-tag'),/noindex/)}
  const before=await(await f.get('/api/state')).json();assert.deepEqual(before.state,mockState);assert.equal(before.publicMode,true);
  const cfg=await(await f.get('/api/private-config')).json();assert.equal(cfg.originalTrip.id,'fictional');assert.equal(cfg.privateControl,undefined);
  const updated={...mockState,schedule:[]}; // Deliberately public edits, including removal, are supported.
  assert.equal((await f.put(1,updated,'https://other.example')).status,403);
  assert.equal((await f.put(1,updated)).status,200);
  assert.equal((await f.put(1,mockState)).status,409);
  const after=await(await f.get('/api/state')).json();assert.deepEqual(after.state,updated);assert.equal(after.version,2);
  const backup=f.sql.prepare('SELECT body,version FROM life_public_baseline WHERE user_id=?').get('shared');assert.equal(backup.version,1);assert.deepEqual(JSON.parse(backup.body),mockState);
 }finally{f.sql.close()}
});
test('maintenance, original travel files and recovery data remain closed to anonymous requests',async()=>{
 const f=fixture();try{
  for(const p of ['/migrate.html','/migrate.js','/api/migrate','/api/migration-status','/api/venue-payment','/travel/index.html','/data/finland.json','/api/public-baseline'])assert.equal((await f.get(p)).status,403,p);
  f.env.PUBLIC_COLLABORATION='false';assert.equal((await f.get('/')).status,403);assert.equal((await f.get('/api/state')).status,403);
 }finally{f.sql.close()}
});
test('public writes fail closed before recovery migration and snapshot remains unchanged after repeated writes',async()=>{
 const f=fixture(false);try{
  assert.equal((await f.put(1,{...mockState,schedule:[]})).status,503);
  const initial=f.sql.prepare('SELECT version FROM life_state').get();assert.equal(initial.version,1);
  f.sql.exec(readFileSync(new URL('../migrations/0002_public_baseline.sql',import.meta.url),'utf8'));
  assert.equal((await f.put(1,{...mockState,schedule:[]})).status,200);
  assert.equal((await f.put(2,mockState)).status,200);
  assert.equal(f.sql.prepare('SELECT version FROM life_public_baseline').get().version,1);
 }finally{f.sql.close()}
});
