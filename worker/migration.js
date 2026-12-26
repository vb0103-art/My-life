const result=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const encoder=new TextEncoder();
const size=v=>encoder.encode(v).length;
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',svg:'image/svg+xml'};
export async function migrationStatus(db){
 const [state,config,assets]=await Promise.all([
  db.prepare("SELECT version FROM life_state WHERE user_id='shared'").first(),
  db.prepare("SELECT id FROM life_config WHERE id='shared'").first(),
  db.prepare('SELECT COUNT(*) AS count FROM private_assets').first()
 ]);
 return {ready:!!state&&!!config,empty:!state&&!config&&!Number(assets?.count)};
}
export async function migrate(request,db){
 if(request.method!=='POST')return result({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return result({error:'Invalid origin'},403);
 let input;
 try{
  const content=await request.text();
  if(size(content)>4500000)return result({error:'파일 크기가 너무 큽니다.'},413);
  input=JSON.parse(content);
 }catch{return result({error:'올바른 JSON 파일이 아닙니다.'},400)}
 const backup=input?.backup,bundle=input?.bundle,state=backup?.state,config=bundle?.config,assets=bundle?.assets;
 if(backup?.version!==1||!object(state)||!Array.isArray(state.trips)||!object(state.records)||!object(state.edits)||state.schedule!==undefined&&!Array.isArray(state.schedule)||size(JSON.stringify(state))>1000000)
  return result({error:'기존 MY LIFE 백업을 선택해 주세요.'},400);
 if(bundle?.kind!=='mylife.private-config.v1'||!object(config)||!object(config.originalTrip)||typeof config.originalTrip.id!=='string'||!config.originalTrip.id||!object(config.moneyDefaults)||!object(config.moneyDefaults.personal)||!object(config.moneyDefaults.married)||!Number.isInteger(config.originalTripPeople)||config.originalTripPeople<1||size(JSON.stringify(config))>1000000||!Array.isArray(assets)||assets.length===0||assets.length>75)
  return result({error:'이전용 개인 설정 파일을 선택해 주세요.'},400);
 const seen=new Set();
 for(const a of assets){
  if(!object(a)||typeof a.path!=='string'||!/^(?:data|travel)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:html|js|css|json|svg)$/.test(a.path)||a.path.includes('..')||seen.has(a.path)||typeof a.body!=='string'||size(a.body)>500000)
   return result({error:'개인 여행 원본 파일 구성이 올바르지 않습니다.'},400);
  seen.add(a.path);
 }
 if(!seen.has('data/finland.json')||!seen.has('travel/index.html'))return result({error:'필수 여행 파일이 없습니다.'},400);
 const current=await migrationStatus(db);
 if(!current.empty)return result({error:'이미 기록이 있는 DB입니다. 덮어쓰지 않습니다.'},409);
 const statements=[
  db.prepare("INSERT INTO life_state(user_id,body,version,updated_at) VALUES ('shared',?,1,?)").bind(JSON.stringify(state),new Date().toISOString()),
  db.prepare("INSERT INTO life_config(id,body) VALUES ('shared',?)").bind(JSON.stringify(config)),
  ...assets.map(a=>db.prepare('INSERT INTO private_assets(path,content_type,body) VALUES (?,?,?)').bind(a.path,mime[a.path.split('.').pop()],a.body))
 ];
 try{await db.batch(statements)}catch{return result({error:'기록을 저장하지 못했습니다. 다시 접속해서 상태를 확인하세요.'},409)}
 return result({ok:true,assetCount:assets.length});
}
