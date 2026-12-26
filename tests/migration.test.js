import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {migrate,migrationStatus} from '../worker/migration.js';
const sample={backup:{version:1,state:{trips:[],records:{},edits:{},schedule:[{id:'fictional-1'}]}},bundle:{kind:'mylife.private-config.v1',config:{originalTrip:{id:'fictional-trip'},moneyDefaults:{personal:{},married:{}},originalTripPeople:2},assets:[{path:'data/finland.json',body:'{}'},{path:'travel/index.html',body:'<p>fictional</p>'}]}};
const origin='https://example.test';
function req(input=sample,from=origin){return new Request(origin+'/api/migrate',{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(input)})}
async function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const filename of ['0000_state.sql','0001_private_config.sql'])db.exec(await readFile(new URL('../migrations/'+filename,import.meta.url),'utf8'));
 return {raw:db,prepare(sql){return {first:async()=>db.prepare(sql).get(),bind(...args){return {sql,args,first:async()=>db.prepare(sql).get(...args)}}}},async batch(statements){db.exec('BEGIN');try{for(const s of statements)db.prepare(s.sql).run(...s.args);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
}
test('migration rejects invalid origin, malformed bundle; import once and preserve exact state',async()=>{
 const db=await fixture();
 assert.deepEqual(await migrationStatus(db),{ready:false,empty:true});
 assert.equal((await migrate(req(sample,'https://other.test'),db)).status,403);
 const invalid=structuredClone(sample);invalid.bundle.assets[0].path='../../index.html';
 assert.equal((await migrate(req(invalid),db)).status,400);
 assert.equal((await migrate(req(),db)).status,200);
 assert.deepEqual(await migrationStatus(db),{ready:true,empty:false});
 assert.deepEqual(JSON.parse(db.raw.prepare('select body from life_state').get().body),sample.backup.state);
 assert.equal(db.raw.prepare('select count(*) as n from private_assets').get().n,2);
 assert.equal((await migrate(req(),db)).status,409);
 db.raw.close();
});
test('state and settings are rolled back if an asset insert fails',async()=>{
 const db=await fixture();
 db.raw.exec("CREATE TRIGGER reject_asset BEFORE INSERT ON private_assets BEGIN SELECT RAISE(ABORT,'test failure'); END;");
 assert.equal((await migrate(req(),db)).status,409);
 assert.deepEqual(await migrationStatus(db),{ready:false,empty:true});
 db.raw.close();
});
