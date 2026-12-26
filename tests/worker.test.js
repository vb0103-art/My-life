import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker from '../worker/index.js';
import {verifyAccess} from '../worker/auth.js';
const env={ACCESS_TEAM_DOMAIN:'example-team.cloudflareaccess.com',ACCESS_AUDIENCE:'fictional-app-audience',ALLOWED_EMAILS:'first@example.test,second@example.test',ASSETS:{fetch:async()=>new Response('private app')}};
const origin='https://example.test';
let privateKey,publicJwk,db;
const oldFetch=globalThis.fetch;
function b64(x){return Buffer.from(x).toString('base64url')}
async function jwt(email,overrides={},signer=privateKey){
 const now=Math.floor(Date.now()/1000);
 const head=b64(JSON.stringify({alg:'RS256',kid:'key1',typ:'JWT'}));
 const body=b64(JSON.stringify({email,iss:'https://'+env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUDIENCE],iat:now,exp:now+300,...overrides}));
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signer,new TextEncoder().encode(head+'.'+body));
 return head+'.'+body+'.'+b64(sig);
}
async function req(path,email,options={}){
 const headers=new Headers(options.headers);
 if(email)headers.set('cf-access-jwt-assertion',await jwt(email));
 return new Request(origin+path,{...options,headers});
}
async function call(path,email,options){return worker.fetch(await req(path,email,options),env)}
before(async()=>{
 const kp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 privateKey=kp.privateKey;publicJwk={...await crypto.subtle.exportKey('jwk',kp.publicKey),kid:'key1',alg:'RS256',use:'sig'};
 globalThis.fetch=async url=>{
  assert.equal(url,'https://'+env.ACCESS_TEAM_DOMAIN+'/cdn-cgi/access/certs');
  return Response.json({keys:[publicJwk]});
 };
 db=new DatabaseSync(':memory:');
 db.exec(await readFile(new URL('../migrations/0000_state.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../migrations/0001_private_config.sql',import.meta.url),'utf8'));
 env.DB={prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:db.prepare(sql).run(...args)})}}}}};
});
after(()=>{globalThis.fetch=oldFetch;db?.close()});
test('rejects anonymous, spoofed Sites/Access header, unauthorized and invalid JWT',async()=>{
 for(const path of ['/','/api/state','/api/private-config','/travel/index.html']){
  assert.equal((await call(path,null,{headers:{'oai-authenticated-user-email':'first@example.test','cf-access-authenticated-user-email':'first@example.test'}})).status,403);
 }
 assert.equal((await call('/','stranger@example.test')).status,403);
 for(const override of [{exp:1},{aud:['bad-audience']},{iss:'https://attacker.example'},{nbf:9999999999}]){
  const r=new Request(origin,{headers:{'cf-access-jwt-assertion':await jwt('first@example.test',override)}});
  assert.equal(await verifyAccess(r,env),null);
 }
 const t=await jwt('first@example.test');
 const [header,body,sig]=t.split('.');
 const forged=header+'.'+body+'.'+(sig[0]==='A'?'B':'A')+sig.slice(1);
 assert.equal(await verifyAccess(new Request(origin,{headers:{'cf-access-jwt-assertion':forged}}),env),null);
 assert.equal(await verifyAccess(await req('/','first@example.test'),{...env,ALLOWED_EMAILS:''}),null);
});
test('requires a migrated private state and configuration; does not create empty state',async()=>{
 assert.equal((await call('/api/state','first@example.test')).status,503);
 assert.equal((await call('/api/private-config','second@example.test')).status,503);
 const r=await call('/api/state','first@example.test',{method:'PUT',headers:{origin,'content-type':'application/json'},body:JSON.stringify({version:0,state:{trips:[],records:{},edits:{}}})});
 assert.equal(r.status,400);
});
test('both authorized accounts read one DB; write conflict and invalid origin are rejected',async()=>{
 const state={trips:[],records:{},edits:{},schedule:[]};
 db.prepare('INSERT INTO life_state VALUES (?,?,?,?)').run('shared',JSON.stringify(state),1,'2030-01-01');
 db.prepare('INSERT INTO life_config VALUES (?,?)').run('shared',JSON.stringify({originalTrip:{id:'fictional'},moneyDefaults:{}}));
 db.prepare('INSERT INTO private_assets VALUES (?,?,?)').run('travel/index.html','text/html','private mock');
 assert.equal(await (await call('/','first@example.test')).text(),'private app');
 assert.equal((await call('/','first@example.test')).headers.get('cache-control'),'private, no-store');
 assert.equal((await (await call('/api/state','second@example.test')).json()).version,1);
 assert.equal((await (await call('/api/private-config','second@example.test')).json()).originalTrip.id,'fictional');
 assert.equal(await (await call('/travel/index.html','second@example.test')).text(),'private mock');
 const payload={version:1,state:{...state,schedule:[{id:'test-1',title:'test'}]}};
 const put=(email,from)=>call('/api/state',email,{method:'PUT',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(payload)});
 assert.equal((await put('first@example.test','https://attacker.test')).status,403);
 assert.equal((await put('second@example.test',origin)).status,200);
 const updated=await(await call('/api/state','first@example.test')).json();
 assert.equal(updated.version,2);assert.equal(updated.state.schedule[0].id,'test-1');
 assert.equal((await put('first@example.test',origin)).status,409);
});

test('GitHub schedule deduplication respects separate owners and treats old entries as shared',async()=>{
 const {mergeGithubSchedule}=await import('../worker/index.js');
 const base={title:'test',date:'2027-01-02',time:'',category:'personal'};
 const state={schedule:[{...base,id:'old'}]};
 const events=[{...base,id:'github-issue-1',githubIssue:1,owner:'shared'},{...base,id:'github-issue-2',githubIssue:2,owner:'yeongeun'},{...base,id:'github-issue-3',githubIssue:3,owner:'wangyeong'}];
 assert.equal(mergeGithubSchedule(state,events).added,2);
 assert.deepEqual(state.schedule.map(x=>x.owner),[undefined,'yeongeun','wangyeong']);
 assert.equal(mergeGithubSchedule(state,events).added,0);
});
