const conflictKey='mylife-sync-conflict-v1';
const pendingKey='mylife-sync-pending-v1',versionKey='mylife-sync-version-v1';
let version=0,pending=null,inflight=false,blocked=false,timer,initialized=false,revision=0;
const indicator=()=>document.getElementById('sync-status');
function showPublicMode(data){const n=document.getElementById('public-mode-note');if(n)n.hidden=data?.publicMode!==true}
function status(text,kind='neutral'){const s=indicator();if(s){s.textContent=text;s.dataset.kind=kind}}
function writePending(){if(pending)localStorage.setItem(pendingKey,JSON.stringify({version,state:pending}));else localStorage.removeItem(pendingKey)}
const hasWedding=s=>Array.isArray(s?.weddingPlan?.items)&&s.weddingPlan.items.some(i=>Number(i.amount)>0||Number(i.paidAmount)>0);
const hasRecords=s=>hasWedding(s)||!!s?.moneyPlan||!!s?.trips?.length||Object.values(s?.records||{}).some(a=>Array.isArray(a)&&a.length)||Object.keys(s?.edits||{}).length>0;
async function remote(){const r=await fetch('/api/state',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error(r.status===403?'공유 권한이 없는 계정입니다.':'DB 연결 실패');return r.json()}
export async function startSync(local){
 let stored;try{stored=JSON.parse(localStorage.getItem(pendingKey)||'null')}catch{}
 try{
  const data=await remote();showPublicMode(data);if(!data.state)throw Error('서버 데이터 이전 대기');version=data.version;localStorage.setItem(versionKey,String(version));initialized=true;
  if(stored?.state){
   // An empty or outdated offline cache must never hide the recovered wedding budget.
   if(data.state&&hasRecords(data.state)&&!hasRecords(stored.state)){
    pending=null;localStorage.removeItem(pendingKey);
   }else if(data.state&&(stored.version!==version||hasWedding(data.state)&&!hasWedding(stored.state))){
    localStorage.setItem(conflictKey,JSON.stringify(stored));
    pending=null;localStorage.removeItem(pendingKey);
    status('서버 기록 복원 · 이전 기기 변경사항 별도 보존','ok');
    return data.state;
   }else{
    pending=stored.state;
    if(stored.version!==version){blocked=true;status('충돌 · 백업 후 최신 데이터 불러오기','error')}
    else{status('저장 대기','pending');queueMicrotask(flush)}
    return pending;
   }
  }
  status(data.state?'동기화 완료':'서버 기록 없음 · 백업 복원 필요',data.state?'ok':'error');return data.state||local;
 }catch(e){
  status('접속 확인 필요 · 기존 저장소 보호 중','error');throw e;
 }
}
export function queueSync(state){
 revision++;
 pending=JSON.parse(JSON.stringify(state));try{writePending()}catch{}
 if(blocked){status('충돌 · 백업 후 최신 데이터 불러오기','error');return}
 status('저장 대기','pending');clearTimeout(timer);timer=setTimeout(flush,150);
}
export async function flush(){
 if(inflight||blocked||!pending)return;
 inflight=true;
 try{
  if(!initialized){const data=await remote();initialized=true;if(data.version!==version){blocked=true;status('충돌 · 최신 데이터 확인 필요','error');return}}
  while(pending&&!blocked){
   const sent=pending;status('동기화 중','pending');const r=await fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({version,state:sent}),keepalive:JSON.stringify(sent).length<45000});
   if(r.status===409){blocked=true;status('충돌 · 백업 후 최신 데이터 불러오기','error');break}
   if(!r.ok)throw Error('save failed');
   const result=await r.json();version=result.version;localStorage.setItem(versionKey,String(version));if(pending===sent)pending=null;try{writePending()}catch{}
   status('동기화 완료','ok');
  }
 }catch{status('동기화 실패 · 기기에 보존됨','error')}
 finally{inflight=false}
}
export async function pullSync(){
 if(inflight)throw Error('저장 중입니다. 잠시 후 다시 시도하세요.');
 const data=await remote();showPublicMode(data);if(!data.state)throw Error('서버에 저장된 데이터가 없습니다.');
 version=data.version;initialized=true;pending=null;blocked=false;localStorage.removeItem(pendingKey);localStorage.setItem(versionKey,String(version));status('동기화 완료','ok');return data.state;
}
window.addEventListener('online',flush);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});

// Refresh the shared state while visible, without replacing an unsaved form or pending write.
export function watchSync(apply,canApply){
 let checking=false;
 async function poll(){
  if(checking||inflight||blocked||pending||document.visibilityState==='hidden'||!canApply())return;
  checking=true;const at=revision;
  try{
   const data=await remote();showPublicMode(data);
   if(at!==revision||inflight||blocked||pending||!canApply())return;
   if(data.state&&(!initialized||data.version!==version)){
    version=data.version;initialized=true;localStorage.setItem(versionKey,String(version));
    apply(data.state);if(!pending)status('공유 동기화 완료','ok');
   }
  }catch{}finally{checking=false}
 }
 const interval=setInterval(poll,8000);
 window.addEventListener('focus',poll);
 document.addEventListener('visibilitychange',poll);
 return ()=>{clearInterval(interval);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll)};
}

async function publicGithubIssues(){
 const out=[],authors=new Map([['vb0103-art',322068807],['7ymt4db74p-netizen',322466421]]);
 for(const creator of authors.keys())for(let page=1;page<=3;page++){
  const r=await fetch('https://api.github.com/repos/vb0103-art/My-life/issues?state=open&creator='+encodeURIComponent(creator)+'&sort=created&direction=desc&per_page=100&page='+page,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{Accept:'application/vnd.github+json'}});
  if(!r.ok)throw Error('GitHub 연결 실패 (HTTP '+r.status+')');
  const entries=await r.json();if(!Array.isArray(entries))throw Error('GitHub 응답 오류');
  for(const i of entries)if(i?.title==='[MYLIFE 일정]'&&authors.get(i?.user?.login?.toLowerCase())===Number(i?.user?.id)&&i.state==='open'&&!i.pull_request&&typeof i.body==='string'&&i.body.length<=3000)out.push({number:i.number,title:i.title,body:i.body,state:i.state,user:{login:i.user.login,id:i.user.id}});
  if(entries.length<100)break;
 }
 return out;
}
let githubBusy=false,githubLast=0;
export async function syncGithub(force=false){
 if(githubBusy||inflight||blocked||pending)return null;
 if(!force&&Date.now()-githubLast<300000)return null;
 githubBusy=true;githubLast=Date.now();
 try{
  const post=body=>fetch('/api/github-sync',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  let r=await post();
  if(r.status===502){
   const issues=await publicGithubIssues();
   if(inflight||blocked||pending)return null;
   r=await post({issues});
  }
  const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'GitHub 연결 실패');
  return data.added;
 }finally{githubBusy=false}
}
