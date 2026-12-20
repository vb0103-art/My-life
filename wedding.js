// Private, device-only wedding plan. No couple-specific or contract data is bundled.
const emptyPlan=()=>({date:'',contractDate:'',agency:'',venue:'',deposit:0,paid:false,items:[],notes:'',tasks:[]});
const cleanText=(x,max=500)=>String(x??'').slice(0,max);
const cash=x=>Math.max(0,Math.min(1e10,Math.round(Number(x)||0)));
const validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x))?String(x):'';
function cleanPlan(p){
 if(!p||!Array.isArray(p.items)||!Array.isArray(p.tasks))throw Error('invalid plan');
 return {date:validDate(p.date),contractDate:validDate(p.contractDate),agency:cleanText(p.agency,100),venue:cleanText(p.venue,100),deposit:cash(p.deposit),paid:p.paid===true,items:p.items.slice(0,100).map(x=>({name:cleanText(x.name,100),vendor:cleanText(x.vendor,100),amount:cash(x.amount),status:['계약','예상','미정','서비스'].includes(x.status)?x.status:'미정',detail:cleanText(x.detail)})),notes:cleanText(p.notes,3000),tasks:p.tasks.slice(0,100).map(x=>({name:cleanText(x.name,150),when:cleanText(x.when,100),done:x.done===true}))};
}
export function importWeddingHash(state,save){
 const prefix='#wedding-import=';
 if(!location.hash.startsWith(prefix))return false;
 try{
  const raw=location.hash.slice(prefix.length);if(raw.length>60000)throw Error();
  const data=cleanPlan(JSON.parse(decodeURIComponent(raw)));
  if(state.weddingPlan&&(state.weddingPlan.items?.length||state.weddingPlan.tasks?.length)&&!confirm('기존 결혼 계획을 가져온 계획으로 교체할까요? 기존 결혼 기록은 유지됩니다.'))return true;
  const previous=state.weddingPlan;state.weddingPlan=data;
  if(!save()){state.weddingPlan=previous;return true;}
  history.replaceState(null,'',location.pathname+location.search);
  return true;
 }catch(e){alert('결혼 계획을 가져오지 못했습니다.');return true;}
}
export function renderWedding(el,state,save,render,records){
 const p=state.weddingPlan??=emptyPlan();
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>cash(x).toLocaleString('ko-KR')+'원';
 const committed=p.items.filter(x=>x.status==='계약').reduce((a,x)=>a+cash(x.amount),0);
 const estimated=p.items.filter(x=>x.status==='예상').reduce((a,x)=>a+cash(x.amount),0);
 const left=Math.max(0,committed-(p.paid?p.deposit:0));
 const d=p.date?Math.round((Date.parse(p.date+'T00:00:00Z')-Date.parse(new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'})+'T00:00:00Z'))/86400000):NaN;
 const rows=p.items.map((x,i)=>'<details class="w-item"><summary><span><b>'+esc(x.name)+'</b><small>'+esc(x.vendor||'업체 미정')+' · '+esc(x.status)+'</small></span><strong>'+(x.status==='미정'?'미정':money(x.amount))+'</strong></summary><p class="muted">'+esc(x.detail)+'</p><form class="w-edit" data-index="'+i+'"><label>항목<input name="name" required value="'+esc(x.name)+'"></label><label>업체<input name="vendor" value="'+esc(x.vendor)+'"></label><label>금액 (원)<input name="amount" type="number" min="0" max="10000000000" value="'+cash(x.amount)+'"></label><label>상태<select name="status">'+['계약','예상','미정','서비스'].map(s=>'<option '+(x.status===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>상세<textarea name="detail">'+esc(x.detail)+'</textarea></label><button>저장</button><button type="button" class="w-delete" data-index="'+i+'">삭제</button></form></details>').join('');
 el.innerHTML='<style>.w-card{border-color:#f0dce8}.w-hero{background:linear-gradient(130deg,#fff0f5,#fff7ef);border-color:#f0dce8}.w-hero h2{margin:8px 0}.w-hero .w-date{font-size:27px;letter-spacing:-1px;font-weight:800}.w-tag{color:#a04b77;font-weight:700}.w-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.w-stats article{margin:0;padding:14px}.w-stats strong{display:block;font-size:clamp(16px,4.6vw,24px);letter-spacing:-.6px}.w-item{border-top:1px solid #edf0f4;padding:12px 0;margin:0}.w-item summary{display:flex;align-items:center;justify-content:space-between;gap:12px;list-style:none;cursor:pointer}.w-item summary small{display:block;margin-top:4px}.w-item summary strong{white-space:nowrap}.w-item summary:after{content:"›";color:#a04b77}.w-task{display:flex;gap:10px;align-items:center;border-top:1px solid #edf0f4;padding:9px 0}.w-task input{width:20px;min-height:20px;accent-color:#a04b77}.w-task button{margin-left:auto;min-height:32px;padding:4px 8px}.w-task small{display:block}.w-task .done{text-decoration:line-through;color:#64748b}.w-form label{display:block;font-size:13px;color:#64748b}.w-notes{white-space:pre-wrap;overflow-wrap:anywhere}.w-hero .w-date,.w-stats strong{overflow-wrap:anywhere}</style><article class="w-hero"><small class="w-tag">WEDDING PLAN</small><h2>우리의 결혼 준비</h2><div class="w-date">'+esc(p.date||'예식일 미정')+'</div><p>'+esc(p.venue||'웨딩홀 미정')+(Number.isFinite(d)?' · D'+(d>=0?'-'+d:'+'+Math.abs(d)):'')+'</p><small>'+esc(p.agency||'웨딩플래너 미정')+(p.contractDate?' · 계약 '+esc(p.contractDate):'')+'</small></article><div class="w-stats"><article><small>확정 계약금액</small><strong>'+money(committed)+'</strong></article><article><small>추가 예상액</small><strong>'+money(estimated)+'</strong></article><article><small>계약금·플래닝피 '+(p.paid?'납부 완료':'납부 확인 필요')+'</small><strong>'+money(p.deposit)+'</strong></article><article><small>확정 미납 금액</small><strong>'+money(left)+'</strong></article></div><article class="w-card"><h3>계약 및 비용 관리</h3><p class="muted">각 항목을 눌러 계약 상세 내용과 금액을 수정할 수 있어요.</p>'+rows+'<details><summary>비용 항목 추가</summary><form id="w-add" class="w-form"><label>항목<input name="name" required placeholder="예: 본식 스냅"></label><label>업체<input name="vendor"></label><label>금액 (원)<input name="amount" type="number" min="0" max="10000000000"></label><label>상태<select name="status"><option>미정</option><option>계약</option><option>예상</option><option>서비스</option></select></label><label>계약 상세<textarea name="detail"></textarea></label><button>추가</button></form></details></article><article><h3>결혼 준비 일정</h3><div id="w-tasks">'+p.tasks.map((t,i)=>'<div class="w-task"><input type="checkbox" aria-label="'+esc(t.name)+'" data-task="'+i+'" '+(t.done?'checked':'')+'><span class="'+(t.done?'done':'')+'"><b>'+esc(t.name)+'</b><small>'+esc(t.when)+'</small></span><button data-remove="'+i+'" type="button">삭제</button></div>').join('')+'</div><form id="w-task-add"><input name="name" required placeholder="준비할 일"><input name="when" placeholder="날짜 또는 시기"><button>일정 추가</button></form></article><article><h3>결제 및 계약 확인사항</h3><form id="w-settings" class="w-form"><label>예식 예정일<input type="date" name="date" value="'+esc(p.date)+'"></label><label>계약일<input type="date" name="contractDate" value="'+esc(p.contractDate)+'"></label><label>플래너 업체<input name="agency" value="'+esc(p.agency)+'"></label><label>웨딩홀<input name="venue" value="'+esc(p.venue)+'"></label><label>계약금 및 플래닝피 (원)<input name="deposit" type="number" min="0" max="10000000000" value="'+cash(p.deposit)+'"></label><label style="display:flex;align-items:center;gap:8px"><input style="width:20px;min-height:20px" type="checkbox" name="paid" '+(p.paid?'checked':'')+'> 납부 완료</label><label>결제 일정 / 확인 메모<textarea name="notes" rows="6">'+esc(p.notes)+'</textarea></label><button>저장</button></form><small>이 정보는 기기에만 저장되며 홈의 데이터 관리에서 백업할 수 있어요.</small></article><section id="w-legacy"></section>';
 const finish=()=>{save();render()};
 const fdata=f=>Object.fromEntries(new FormData(f));
 el.querySelector('#w-add').onsubmit=e=>{e.preventDefault();p.items.push({...fdata(e.target),amount:cash(fdata(e.target).amount)});finish()};
 el.querySelectorAll('.w-edit').forEach(f=>f.onsubmit=e=>{e.preventDefault();p.items[+f.dataset.index]={...fdata(f),amount:cash(fdata(f).amount)};finish()});
 el.querySelectorAll('.w-delete').forEach(b=>b.onclick=()=>{if(confirm('항목을 삭제할까요?')){p.items.splice(+b.dataset.index,1);finish()}});
 el.querySelectorAll('[data-task]').forEach(b=>b.onchange=()=>{p.tasks[+b.dataset.task].done=b.checked;finish()});
 el.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(confirm('일정을 삭제할까요?')){p.tasks.splice(+b.dataset.remove,1);finish()}});
 el.querySelector('#w-task-add').onsubmit=e=>{e.preventDefault();p.tasks.push({...fdata(e.target),done:false});finish()};
 el.querySelector('#w-settings').onsubmit=e=>{e.preventDefault();const x=fdata(e.target);Object.assign(p,x,{deposit:cash(x.deposit),paid:x.paid==='on'});finish()};
 records(el.querySelector('#w-legacy'),'결혼','기존 결혼 기록',false);
}