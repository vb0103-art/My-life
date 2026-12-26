import {verifyAccess} from "./auth.js";
import {migrate,migrationStatus} from "./migration.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const valid=s=>s&&typeof s==='object'&&!Array.isArray(s)&&Array.isArray(s.trips)&&s.records&&typeof s.records==='object'&&!Array.isArray(s.records)&&s.edits&&typeof s.edits==='object'&&!Array.isArray(s.edits);
const SHARED_ID='shared';
const protect=r=>{const h=new Headers(r.headers);h.set('cache-control','private, no-store');h.set('x-content-type-options','nosniff');h.set('referrer-policy','no-referrer');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
export default {async fetch(request,env){
 const u=new URL(request.url);
 const user=await verifyAccess(request,env);
 if(!user)return protect(new Response('로그인이 필요하거나 공유 권한이 없는 계정입니다.',{status:403}));
 if(!env.DB||!env.ASSETS)return json({error:'이전 설정 대기 중입니다.'},503);
 try{
 if(u.pathname==='/api/migration-status'){
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  return json(await migrationStatus(env.DB));
 }
 if(u.pathname==='/api/migrate')return await migrate(request,env.DB);
 if(u.pathname==='/api/private-config'){
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  const row=await env.DB.prepare('SELECT body FROM life_config WHERE id=?').bind(SHARED_ID).first();
  return row?json(JSON.parse(row.body)):json({error:'기존 설정 이전 대기 중입니다.'},503);
 }
 if(u.pathname.startsWith('/travel/')||u.pathname.startsWith('/data/')){
  if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Method not allowed'},405);
  const path=decodeURIComponent(u.pathname).slice(1).replace(/\/$/,'/index.html');
  const row=await env.DB.prepare('SELECT body,content_type FROM private_assets WHERE path=?').bind(path).first();
  return row?protect(new Response(request.method==='HEAD'?null:row.body,{headers:{'content-type':row.content_type}})):new Response('Not found',{status:404});
 }
 if(u.pathname==='/api/venue-payment'){
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==u.origin||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Forbidden'},403);
  let q;try{q=await request.json()}catch{return json({error:'Invalid JSON'},400)}
  if(!q||typeof q.venue!=='string'||!Number.isSafeInteger(q.amount)||q.amount<=0||!/^\d{4}-\d{2}-\d{2}$/.test(q.date||''))return json({error:'Invalid payment'},400);
  const uid=SHARED_ID;
  const row=await env.DB.prepare('SELECT body,version,updated_at FROM life_state WHERE user_id=?').bind(uid).first();
  if(!row)return json({error:'Missing record'},404);
  const state=JSON.parse(row.body),p=state.weddingPlan;
  if(!p||p.venue!==q.venue||!Array.isArray(p.items))return json({error:'Venue mismatch'},409);
  const matches=p.items.filter(x=>x.vendor===q.venue&&x.name==='웨딩홀 대관료'&&x.status==='계약');
  if(matches.length!==1)return json({error:'Missing or ambiguous venue fee'},409);
  const item=matches[0];
  if(q.amount>item.amount||Number(item.paidAmount||0)>0&&Number(item.paidAmount)!==q.amount)return json({error:'Payment already recorded or exceeds fee'},409);
  const totals=()=>({contract:p.items.filter(x=>x.status==='계약').reduce((a,x)=>a+(Number(x.amount)||0),0),estimated:p.items.filter(x=>x.status==='예상').reduce((a,x)=>a+(Number(x.amount)||0),0),paid:p.items.reduce((a,x)=>a+(Number(x.paidAmount)||0),0)+(p.paid?(Number(p.deposit)||0):0)});
  if(item.paidAmount===q.amount&&!item.paymentUnconfirmed)return json({applied:true,alreadyApplied:true,version:row.version,...totals()});
  item.paidAmount=q.amount;item.paidDate=q.date;delete item.paymentUnconfirmed;
  item.detail=String(item.detail||'').replace('실제 지불액 미확인.','계약금 전액 지불 완료.')+' 지불일: '+q.date+'.';
  if(typeof p.notes==='string')p.notes=p.notes.replace('새 홀 실제 결제 여부 미확인.','새 홀 계약금 '+q.amount.toLocaleString('ko-KR')+'원 지불 완료. 지불일 '+q.date+'.');
  const result=await env.DB.prepare('UPDATE life_state SET body=?,version=version+1,updated_at=? WHERE user_id=? AND version=?').bind(JSON.stringify(state),new Date().toISOString(),uid,row.version).run();
  if(result.meta.changes!==1)return json({error:'Concurrent update; retry'},409);
  return json({applied:true,version:row.version+1,paidAmount:item.paidAmount,paidDate:item.paidDate,...totals()});
 }
 if(u.pathname==='/api/state'){
  // Both explicitly authorized accounts use the original shared private DB record.
  const uid=SHARED_ID;
  if(request.method==='GET'){
   let row=await env.DB.prepare('SELECT body,version,updated_at FROM life_state WHERE user_id=?').bind(uid).first();
   return row?json({state:JSON.parse(row.body),version:row.version,updatedAt:row.updated_at}):json({error:'기존 기록 이전 대기 중입니다.'},503);
  }
  if(request.method!=='PUT')return json({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==u.origin||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Invalid origin'},403);
  let raw;try{raw=await request.text();if(new TextEncoder().encode(raw).length>1000000)return json({error:'백업 크기 초과'},413)}catch{return json({error:'Invalid request'},400)}
  let input;try{input=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400)}
  if(!Number.isInteger(input?.version)||input.version<1||!valid(input.state))return json({error:'Invalid state'},400);
  const body=JSON.stringify(input.state),now=new Date().toISOString();
  const result=await env.DB.prepare('UPDATE life_state SET body=?,version=version+1,updated_at=? WHERE user_id=? AND version=?').bind(body,now,uid,input.version).run();
  if(result.meta.changes!==1)return json({error:'다른 기기에 새 기록이 있습니다. 기존 기록을 백업한 뒤 최신 데이터를 불러오세요.'},409);
  return json({version:input.version+1,updatedAt:now});
 }

 if(u.pathname.startsWith('/api/'))return json({error:'Not found'},404);
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
 return protect(await env.ASSETS.fetch(request));
 }catch{return json({error:'요청 처리 실패 · 설정 및 DB 상태를 확인해 주세요.'},503)}
}};
