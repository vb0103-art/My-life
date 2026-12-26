import {verifyAccess} from "./auth.js";
import {migrate,migrationStatus} from "./migration.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive'}});
const valid=s=>s&&typeof s==='object'&&!Array.isArray(s)&&Array.isArray(s.trips)&&s.records&&typeof s.records==='object'&&!Array.isArray(s.records)&&s.edits&&typeof s.edits==='object'&&!Array.isArray(s.edits);
// GitHub issue inbox: public, read-only source; only the two designated accounts can submit.
const githubRepo='vb0103-art/My-life';
const githubAuthors=new Map([['vb0103-art',322068807],['7ymt4db74p-netizen',322466421]]);
const githubTitle='[MYLIFE 일정]';
const githubCategories=['personal','work','wedding','travel'];
const githubOwners=['yeongeun','wangyeong','shared'];
const ownerOf=x=>githubOwners.includes(x.owner)?x.owner:'shared';
let githubCache=null,githubCacheAt=0,githubFetchInFlight=null;
function githubIssueEvent(issue){
 if(issue?.pull_request||issue?.state!=='open'||githubAuthors.get(issue?.user?.login?.toLowerCase())!==Number(issue?.user?.id)||issue.title!==githubTitle||!Number.isSafeInteger(issue.number)||issue.number<1)return null;
 let body=String(issue.body||'').trim();if(body.length>3000)return null;
 if(body.startsWith('```'))body=body.replace(/^```(?:json)?\s*\n/i,'').replace(/\n?\s*```$/,'');
 let x;try{x=JSON.parse(body)}catch{return null}
 if(x?.kind!=='mylife.schedule.v1'||typeof x.title!=='string'||typeof x.date!=='string')return null;
 const title=x.title.trim(),date=x.date.trim(),time=String(x.time||'').trim(),category=x.category||'personal',owner=x.owner??'shared';
 if(!title||title.length>100||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!githubCategories.includes(category)||!githubOwners.includes(owner))return null;
 return {id:'github-issue-'+issue.number,title,date,time,category,owner,note:'',githubIssue:issue.number};
}
async function githubIssues(force=false){
 if(!force&&githubCache&&Date.now()-githubCacheAt<60000)return githubCache;
 if(githubFetchInFlight)return githubFetchInFlight;
 githubFetchInFlight=(async()=>{
  const all=[];
  for(const creator of githubAuthors.keys())for(let page=1;page<=3;page++){
   const url='https://api.github.com/repos/'+githubRepo+'/issues?state=open&creator='+creator+'&sort=created&direction=desc&per_page=100&page='+page;
   const res=await fetch(url,{headers:{'Accept':'application/vnd.github+json','User-Agent':'MyLife-Schedule-Sync'},redirect:'error'});
   if(!res.ok)throw Error('GitHub HTTP '+res.status);
   const data=await res.json();if(!Array.isArray(data))throw Error('Invalid GitHub response');
   all.push(...data);if(data.length<100)break;
  }
  githubCache=all.map(githubIssueEvent).filter(Boolean);githubCacheAt=Date.now();return githubCache;
 })();
 try{return await githubFetchInFlight}finally{githubFetchInFlight=null}
}
export function mergeGithubSchedule(state,events){
 const entries=Array.isArray(state.schedule)?state.schedule:[];
 const imported=new Set(Array.isArray(state.githubScheduleImported)?state.githubScheduleImported:[]);
 const fresh=[];
 for(const event of events){
  if(imported.has(event.githubIssue)||entries.some(e=>e.githubIssue===event.githubIssue||e.id===event.id))continue;
  imported.add(event.githubIssue);
  if(!entries.concat(fresh).some(e=>e.date===event.date&&e.title===event.title&&(e.time||'')===event.time&&e.category===event.category&&ownerOf(e)===ownerOf(event)))fresh.push(event);
 }
 if(imported.size===(state.githubScheduleImported||[]).length)return {changed:false,added:0};
 state.schedule=entries.concat(fresh);state.githubScheduleImported=[...imported];return {changed:true,added:fresh.length};
}
const SHARED_ID='shared';
const protect=r=>{const h=new Headers(r.headers);h.set('cache-control','private, no-store');h.set('x-content-type-options','nosniff');h.set('referrer-policy','no-referrer');h.set('x-robots-tag','noindex, nofollow, noarchive');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
// Public collaboration is a deliberate, reversible deployment setting, not an authentication bypass
// for administrative or private source-file routes. Never expose the recovery table over HTTP.
const PUBLIC_API=new Set(['/api/state','/api/private-config','/api/github-sync']);
const PRIVATE_PATH=/^\/(?:data|travel)(?:\/|$)|^\/migrate(?:\.|\/|$)/;
const publicPath=p=>!PRIVATE_PATH.test(p)&&(!p.startsWith('/api/')||PUBLIC_API.has(p));
async function ensurePublicBaseline(db){
 const exists=await db.prepare('SELECT version FROM life_public_baseline WHERE user_id=?').bind(SHARED_ID).first();
 if(exists)return true;
 await db.prepare("INSERT OR IGNORE INTO life_public_baseline (user_id,body,version,updated_at,snapshot_at) SELECT user_id,body,version,updated_at,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM life_state WHERE user_id=?").bind(SHARED_ID).run();
 return !!(await db.prepare('SELECT version FROM life_public_baseline WHERE user_id=?').bind(SHARED_ID).first());
}
export default {async fetch(request,env){
 const u=new URL(request.url);
 const publicMode=env.PUBLIC_COLLABORATION==='true';
 const isPublic=publicMode&&publicPath(u.pathname);
 if(!isPublic&&!await verifyAccess(request,env))return protect(new Response('관리자 인증이 필요한 기능입니다.',{status:403}));
 if(!env.DB||!env.ASSETS)return json({error:'이전 설정 대기 중입니다.'},503);
 try{
 // Never allow an anonymous write before a recoverable copy of the original state exists.
 if(isPublic&&PUBLIC_API.has(u.pathname)&&!await ensurePublicBaseline(env.DB))
  return json({error:'공개 공동 기록의 복구용 사본 준비 중입니다.'},503);
 if(u.pathname==='/api/migration-status'){
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  return json(await migrationStatus(env.DB));
 }
 if(u.pathname==='/api/migrate')return await migrate(request,env.DB);
 if(u.pathname==='/api/private-config'){
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  const row=await env.DB.prepare('SELECT body FROM life_config WHERE id=?').bind(SHARED_ID).first();
  if(!row)return json({error:'기존 설정 이전 대기 중입니다.'},503);
  const cfg=JSON.parse(row.body);
  // Public app only receives fields necessary for the visible travel and budget features.
  return json(isPublic?{originalTrip:cfg.originalTrip,moneyDefaults:cfg.moneyDefaults,originalTripPeople:cfg.originalTripPeople}:cfg);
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
 if(u.pathname==='/api/github-sync'){
  // GET is a public-source connectivity check only, not a DB read.
  if(request.method==='GET'){try{return json({ok:true,validRequests:(await githubIssues()).length})}catch(e){return json({ok:false,error:String(e.message)},502)}}
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==u.origin||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Invalid origin'},403);
  // Only already-authorized app editors may relay the browser's public GitHub response.
  // This fallback grants no privileges beyond their existing schedule-edit access.
  let payload=null;try{const raw=await request.text();if(new TextEncoder().encode(raw).length>350000)return json({error:'Request too large'},413);if(raw)payload=JSON.parse(raw)}catch{return json({error:'Invalid request'},400)}
  let events;
  if(payload!==null){
   if(!Array.isArray(payload.issues)||payload.issues.length>600)return json({error:'Invalid issues'},400);
   events=payload.issues.map(githubIssueEvent).filter(Boolean);
  }else{try{events=await githubIssues()}catch(e){return json({error:String(e.message)},502)}}
  for(let retry=0;retry<3;retry++){
   const row=await env.DB.prepare('SELECT body,version,updated_at FROM life_state WHERE user_id=?').bind(SHARED_ID).first();
   if(!row)return json({error:'Missing state'},404);
   const state=JSON.parse(row.body),result=mergeGithubSchedule(state,events);
   if(!result.changed)return json({ok:true,added:0,version:row.version});
   const saved=await env.DB.prepare('UPDATE life_state SET body=?,version=version+1,updated_at=? WHERE user_id=? AND version=?').bind(JSON.stringify(state),new Date().toISOString(),SHARED_ID,row.version).run();
   if(saved.meta.changes===1)return json({ok:true,added:result.added,version:row.version+1});
  }
  return json({error:'Concurrent update; retry'},409);
 }
 if(u.pathname==='/api/state'){
  // All public collaborators use the same existing shared DB record; in private mode JWT is required.
  const uid=SHARED_ID;
  if(request.method==='GET'){
   let row=await env.DB.prepare('SELECT body,version,updated_at FROM life_state WHERE user_id=?').bind(uid).first();
   return row?json({state:JSON.parse(row.body),version:row.version,updatedAt:row.updated_at,publicMode}):json({error:'기존 기록 이전 대기 중입니다.'},503);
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
