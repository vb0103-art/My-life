// Private, device-only wedding plan. No couple-specific or contract data is bundled.
const emptyPlan=()=>({date:'',contractDate:'',agency:'',venue:'',deposit:0,paid:false,depositItem:-1,depositPaidDate:'',items:[],notes:'',tasks:[]});
const cleanText=(x,max=500)=>String(x??'').slice(0,max);
const cash=x=>Math.max(0,Math.min(1e10,Math.round(Number(x)||0)));
const validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x))?String(x):'';
function cleanPlan(p){
 if(!p||!Array.isArray(p.items)||!Array.isArray(p.tasks))throw Error('invalid plan');
 return {date:validDate(p.date),contractDate:validDate(p.contractDate),agency:cleanText(p.agency,100),venue:cleanText(p.venue,100),deposit:cash(p.deposit),paid:p.paid===true,depositItem:Number.isInteger(p.depositItem)&&p.depositItem>=0&&p.depositItem<Math.min(p.items.length,100)&&p.items[p.depositItem]?.status==='계약'?p.depositItem:-1,depositPaidDate:validDate(p.depositPaidDate),items:p.items.slice(0,100).map(x=>({name:cleanText(x.name,100),vendor:cleanText(x.vendor,100),amount:cash(x.amount),listPrice:cash(x.listPrice),status:['계약','예상','미정','서비스'].includes(x.status)?x.status:'미정',detail:cleanText(x.detail),paidAmount:cash(x.paidAmount),paidDate:validDate(x.paidDate),dueDate:validDate(x.dueDate)})),notes:cleanText(p.notes,3000),tasks:p.tasks.slice(0,100).map(x=>({name:cleanText(x.name,150),when:cleanText(x.when,100),done:x.done===true}))};
}

function mergeWeddingHash(state,save){
 const prefix='#wedding-merge=';
 const clear=()=>history.replaceState(null,'',location.pathname+location.search);
 try{
  const raw=location.hash.slice(prefix.length);if(raw.length>60000)throw Error('oversize');
  const decoded=raw.startsWith('b64.')?new TextDecoder().decode(Uint8Array.from(atob(raw.slice(4).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))):decodeURIComponent(raw);
  const payload=JSON.parse(decoded),id=cleanText(payload.id,100);
  if(!id||!payload.plan)throw Error('invalid merge');
  const incoming=cleanPlan(payload.plan),old=state.weddingPlan??emptyPlan();
  if((old.mergeIds||[]).includes(id)){alert('이미 등록된 계약입니다. 기존 기록은 그대로 유지됩니다.');clear();return true;}
  const normalized=x=>String(x??'').replace(/\s+/g,'').toLowerCase();
  const exact=(a,b)=>normalized(a.name)===normalized(b.name)&&normalized(a.vendor)===normalized(b.vendor);
  const placeholder=x=>x.status==='미정'&&!cash(x.amount)&&!cash(x.paidAmount)&&(!normalized(x.vendor)||normalized(x.vendor)==='업체미정');
  const items=old.items.map(x=>({...x})), additions=[], updates=[];
  for(const x of incoming.items){
   const existing=items.findIndex(y=>exact(x,y)&&!placeholder(y));if(existing>=0)continue;
   const i=items.findIndex(y=>normalized(x.name)===normalized(y.name)&&placeholder(y));
   if(i>=0){items[i]={...items[i],...x,detail:[items[i].detail,x.detail].filter(Boolean).join('\n')};updates.push(x)}
   else{items.push(x);additions.push(x)}
  }
  const changed=[...updates,...additions];
  const duplicateVendor=incoming.items.some(x=>x.vendor&&old.items.some(y=>normalized(y.vendor)===normalized(x.vendor)));
  const incomingPaid=sum(changed,x=>cash(x.paidAmount));
  const oldDepositWarning=old.paid&&cash(old.deposit)===incomingPaid&&incomingPaid>0;
  const warnings=[duplicateVendor?'같은 업체 기록이 이미 있습니다. 동일한 항목은 건너뛰지만 기존에 합산 입력한 비용이 있으면 중복될 수 있어요.':'',oldDepositWarning?'기존 계약금과 새 지불액이 같은 금액입니다. 동일 결제라면 취소하고 기존 기록을 먼저 확인하세요.':'',old.date&&incoming.date&&old.date!==incoming.date?'기존 예식일 '+old.date+'을 '+incoming.date+'로 변경합니다.':'',old.venue&&incoming.venue&&old.venue!==incoming.venue?'웨딩홀 정보를 '+incoming.venue+'로 변경합니다.':''].filter(Boolean);
  if(!confirm('결혼 계약을 기존 계획에 반영할까요?\n\n'+(incoming.venue||'')+' '+(incoming.date||'')+'\n미정 항목 채우기 '+updates.length+'건, 새 비용 '+additions.length+'건, 동일 항목 건너뛰기 '+(incoming.items.length-changed.length)+'건\n새 지불액 '+incomingPaid.toLocaleString('ko-KR')+'원\n기존 비용·스드메·일정·계약금은 보존합니다.'+(warnings.length?'\n\n확인: '+warnings.join('\n'):''))){clear();return true;}
  const tasks=old.tasks.map(x=>({...x}));
  for(const x of incoming.tasks){const i=tasks.findIndex(y=>normalized(y.name)===normalized(x.name));if(i<0)tasks.push(x);else if(x.done&&!tasks[i].done)tasks[i]={...tasks[i],done:true,when:x.when||tasks[i].when}}
  const merged={...old,date:incoming.date||old.date,venue:incoming.venue||old.venue,contractDate:old.contractDate||incoming.contractDate,agency:old.agency||incoming.agency,items,tasks,notes:[old.notes,incoming.notes].filter(Boolean).join('\n\n'),mergeIds:[...(old.mergeIds||[]),id]};
  state.weddingPlan=merged;
  if(!save()){state.weddingPlan=old;return true;}
  clear();alert('계약을 추가했습니다. 비용 및 잔금 현황에서 확인하세요.');return true;
 }catch(e){alert('계약을 가져오지 못했습니다. 기존 계획은 유지됩니다.');return true;}
}

export function importWeddingHash(state,save){
 if(location.hash.startsWith('#wedding-merge='))return mergeWeddingHash(state,save);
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

const localDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const sum=(arr,fn)=>arr.reduce((a,x)=>a+fn(x),0);
export function weddingTotals(p,today=localDate()){
 const deposit=cash(p.deposit),legacyPaid=p.paid?deposit:0;
 const allocation=Number.isInteger(p.depositItem)&&p.items[p.depositItem]?.status==='계약'?p.depositItem:-1;
 const items=p.items.map((x,i)=>{
  const amount=cash(x.amount),manual=cash(x.paidAmount),credit=i===allocation?legacyPaid:0,paid=manual+credit;
  const known=x.status!=='미정'&&(x.status!=='예상'||amount>0);
  const balance=known?Math.max(0,amount-paid):null;
  const due=validDate(x.dueDate),date=[validDate(x.paidDate),credit?validDate(p.depositPaidDate):''].filter(Boolean).sort().pop()||'';
  const status=!known?'미정':paid>amount?'초과 납부':amount===0?'금액 없음':balance===0?'납부 완료':due&&due<today?'기한 경과':paid>0?'부분 납부':'미납';
  return {i,x,amount,manual,credit,paid,balance,due,date,status};
 });
 const confirmed=items.filter(r=>r.x.status==='계약');
 const committed=sum(confirmed,r=>r.amount),estimated=sum(items.filter(r=>r.x.status==='예상'),r=>r.amount);
 const unallocated=allocation<0?legacyPaid:0;
 const contractPaid=sum(confirmed,r=>r.paid)+unallocated;
 const paidTotal=sum(items,r=>r.manual)+legacyPaid;
 const balance=Math.max(0,sum(confirmed,r=>r.balance||0)-unallocated);
 const progress=committed?Math.min(100,Math.round((committed-balance)/committed*100)):0;
 return {items,allocation,deposit,legacyPaid,unallocated,committed,estimated,contractPaid,paidTotal,balance,progress,completed:confirmed.filter(r=>r.status==='납부 완료').length,count:confirmed.length};
}
// Compare only the contracted meal and its separate expected additional guest line.
export function weddingGuestScenario(p,t=weddingTotals(p),requested){
 const mealName=x=>/식대|식사비|식사 비용|연회비/.test(String(x.name||''));
 const base=t.items.filter(r=>r.x.status==='계약'&&mealName(r.x));
 if(base.length!==1||!base[0].amount)return null;
 const meal=base[0],desc=[meal.x.name,meal.x.detail].join(' ');
 const countMatch=desc.match(/보증\s*(?:인원\s*)?[:：]?\s*([\d,]+)\s*명/)||desc.match(/([\d,]+)\s*명/);
 const priceMatch=desc.match(/(?:1인(?:당)?|인당)\s*[:：]?\s*([\d,]+)\s*원/)||desc.match(/([\d,]+)\s*원\s*[×xX*]/);
 const number=m=>m?Number(m[1].replace(/,/g,'')):0;
 const detectedPrice=number(priceMatch);
 const guaranteed=number(countMatch)||(detectedPrice&&meal.amount%detectedPrice===0?meal.amount/detectedPrice:0)||200;
 if(!Number.isInteger(guaranteed)||guaranteed<1||meal.amount%guaranteed!==0)return null;
 const unit=meal.amount/guaranteed;
 const extras=t.items.filter(r=>r.x.status==='예상'&&(mealName(r.x)||(/추가|초과/.test(r.x.name||'')&&/하객|인원|식사|명/.test(r.x.name||'')&&(!r.x.vendor||r.x.vendor===meal.x.vendor))));
 // If multiple possible additional lines exist, do not assume which one to replace.
 if(extras.length>1)return null;
 const extra=extras[0],existingExtra=extra?.amount||0,extraPaid=extra?.paid||0;
 const inferred=existingExtra&&existingExtra%unit===0?guaranteed+existingExtra/unit:guaranteed+100;
 const guests=Math.max(guaranteed,Math.min(10000,Math.round(Number(requested)||inferred)));
 const delta=(guests-guaranteed)*unit;
 const otherExpected=t.estimated-existingExtra;
 const otherExpectedBalance=sum(t.items.filter(r=>r.x.status==='예상'&&r!==extra),r=>r.balance||0);
 const venueItems=t.items.filter(r=>r.x.status==='계약'&&r!==meal&&/대관료|홀 대관|홀대관|웨딩홀/.test(String(r.x.name||''))&&r.x.vendor===meal.x.vendor);
 const venue=venueItems.length===1?venueItems[0]:null;
 const venueExtras=t.items.filter(r=>r.x.status==='계약'&&r!==meal&&r!==venue&&r.x.vendor===meal.x.vendor&&/본식.*앨범|본식.*사진|필수.*앨범/.test(String(r.x.name||'')));
 const fixed=(venue?.amount||0)+sum(venueExtras,r=>r.amount);
 const venuePaid=(venue?.paid||0)+meal.paid+sum(venueExtras,r=>r.paid);
 const venueBalance=(venue?.balance||0)+meal.balance+sum(venueExtras,r=>r.balance||0);
 return {meal,extra,guaranteed,unit,guests,inferred,delta,baseMeal:meal.amount,projectedMeal:meal.amount+delta,baseMealBalance:meal.balance,projectedMealBalance:meal.balance+Math.max(0,delta-extraPaid),baseVenue:venue?fixed+meal.amount:null,projectedVenue:venue?fixed+meal.amount+delta:null,venuePaid,projectedVenuePaid:venuePaid+extraPaid,venueBalance,projectedVenueBalance:venueBalance+Math.max(0,delta-extraPaid),baseTotal:t.committed+otherExpected,projectedTotal:t.committed+otherExpected+delta,baseBalance:t.balance+otherExpectedBalance,projectedBalance:t.balance+otherExpectedBalance+Math.max(0,delta-extraPaid)};
}
export function renderWedding(el,state,save,render,records){
 const p=state.weddingPlan??=emptyPlan(),today=localDate(),t=weddingTotals(p,today);
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>Number(x||0).toLocaleString('ko-KR')+'원';
 const guestScenario=weddingGuestScenario(p,t);
 const compareRows=g=>[
  ['인원',g.guaranteed.toLocaleString('ko-KR')+'명',g.guests.toLocaleString('ko-KR')+'명'],
  ['식대',money(g.baseMeal),money(g.projectedMeal)],
  ['추가 식대','—',money(g.delta)],
  ['식대 잔금',money(g.baseMealBalance),money(g.projectedMealBalance)],
  ...(g.baseVenue!==null?[['홀 계약 총액',money(g.baseVenue),money(g.projectedVenue)],['홀 지불금액',money(g.venuePaid),money(g.projectedVenuePaid)],['홀 잔금',money(g.venueBalance),money(g.projectedVenueBalance)]]:[]),
  ['전체 예상 결혼 비용',money(g.baseTotal),money(g.projectedTotal)],
  ['전체 예상 잔금',money(g.baseBalance),money(g.projectedBalance)]
 ].map(([label,a,b],i)=>'<tr'+((label.includes('잔금')||label.includes('전체 예상'))?' class="w-guest-total"':'')+'><th scope="row">'+label+'</th><td>'+a+'</td><td>'+b+'</td></tr>').join('');
 const guestCard=g=>g?'<article class="w-card w-guest"><div class="w-head"><h3>하객 인원별 식대 비교</h3><small>1인 '+money(g.unit)+'</small></div><div class="w-guest-input"><label for="w-guests">예상 하객 수</label><input id="w-guests" type="number" min="'+g.guaranteed+'" max="10000" step="1" value="'+g.guests+'"><span>명</span></div><table class="w-guest-table"><thead><tr><th>구분</th><th>계약 '+g.guaranteed+'명</th><th id="w-guest-heading">예상 '+g.guests+'명</th></tr></thead><tbody id="w-guest-rows">'+compareRows(g)+'</tbody></table><p class="w-hint" id="w-guest-note">계약 인원은 유지하고, 추가 식대 '+money(g.delta)+'만 예상 비용에 반영한 비교입니다. 비교용이며 확정 계약·지불액이나 저장된 예상 항목은 바뀌지 않습니다.</p></article>':'';
 const d=p.date?Math.round((Date.parse(p.date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):NaN;
 const statusClass=s=>({'납부 완료':'done','부분 납부':'partial','기한 경과':'late','미납':'unpaid','초과 납부':'late'}[s]||'neutral');
 const badge=s=>'<span class="w-badge '+statusClass(s)+'">'+s+'</span>';
 const dateText=(date,fallback)=>date?esc(date):fallback;
 const fields=(x={})=>'<div class="w-fields"><label>항목<input name="name" required value="'+esc(x.name)+'" placeholder="예: 본식 스냅"></label><label>업체<input name="vendor" value="'+esc(x.vendor)+'"></label><label>총 금액 (원)<input name="amount" type="number" min="0" max="10000000000" value="'+cash(x.amount)+'"></label><label>정가 (원, 선택)<input name="listPrice" type="number" min="0" max="10000000000" value="'+cash(x.listPrice)+'"></label><label>계약 상태<select name="status">'+['미정','계약','예상','서비스'].map(s=>'<option '+((x.status||'미정')===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>누적 지불액 (원)<input name="paidAmount" type="number" min="0" max="10000000000" value="'+cash(x.paidAmount)+'"></label><label>최근 지불일<input name="paidDate" type="date" value="'+esc(validDate(x.paidDate))+'"></label><label>잔금 예정일<input name="dueDate" type="date" value="'+esc(validDate(x.dueDate))+'"></label><label class="w-wide">계약 상세<textarea name="detail">'+esc(x.detail)+'</textarea></label></div>';
 const itemForm=r=>'<form class="w-edit w-form" data-index="'+r.i+'">'+(r.credit?'<p class="w-hint">기존 계약금 '+money(r.credit)+'은 자동 포함됩니다. 누적 지불액에는 그 외 지불액만 입력하세요.</p>':'')+fields(r.x)+'<div class="w-actions"><button class="w-primary">저장</button>'+(r.x.status==='계약'&&r.balance>0?'<button type="button" class="w-complete" data-index="'+r.i+'">잔금 지불 완료</button>':'')+'<button type="button" class="w-delete" data-index="'+r.i+'">삭제</button></div></form>';
 const rows=t.items.map(r=>'<tr class="w-data-row" data-status="'+esc(r.status)+'" data-index="'+r.i+'"><th scope="row"><button type="button" class="w-row-edit" data-edit="'+r.i+'" aria-expanded="false"><b>'+esc(r.x.name||'이름 없음')+'</b><small>'+esc(r.x.vendor||'업체 미정')+' · '+esc(r.x.status)+'</small></button></th><td class="w-num" data-label="총 금액">'+(r.balance===null?'미정':money(r.amount))+(cash(r.x.listPrice)>r.amount?'<small style="color:#087e70">정가 '+money(r.x.listPrice)+'<br>할인 '+money(cash(r.x.listPrice)-r.amount)+'</small>':'')+'</td><td class="w-num" data-label="지불금액">'+(r.x.paymentUnconfirmed&&!r.paid?'미확인':money(r.paid))+'<small>'+dateText(r.date,r.paid?'지불일 미입력':r.x.paymentUnconfirmed?'실제 결제 확인 필요':'—')+'</small></td><td class="w-num w-balance" data-label="잔금">'+(r.balance===null?'미정':money(r.balance))+'<small>'+dateText(r.due,r.balance===0?'—':'예정일 미정')+'</small></td><td data-label="현황">'+badge(r.x.paymentUnconfirmed&&!r.paid?'지불 미확인':r.status)+'</td><td class="w-edit-cell"><button type="button" class="w-row-edit w-edit-btn" data-edit="'+r.i+'" aria-expanded="false">수정</button></td></tr><tr class="w-detail-row" data-detail="'+r.i+'" hidden><td colspan="6">'+itemForm(r)+'</td></tr>').join('');
 const depositRow=t.deposit>0&&t.allocation<0?'<tr class="w-data-row w-legacy-deposit" data-status="'+(p.paid?'납부 완료':'미납')+'"><th scope="row"><b>기존 계약금·플래닝피</b><small>미배정 · 계약금 설정</small></th><td class="w-num" data-label="총 금액">'+money(t.deposit)+'</td><td class="w-num" data-label="지불금액">'+money(t.legacyPaid)+'<small>'+dateText(validDate(p.depositPaidDate),p.paid?'지불일 미입력':'—')+'</small></td><td class="w-num" data-label="잔금">'+money(p.paid?0:t.deposit)+'<small>별도 합산 제외</small></td><td data-label="현황">'+badge(p.paid?'납부 완료':'미납')+'</td><td class="w-edit-cell"><button type="button" id="w-deposit-jump">설정</button></td></tr>':'';
 const upcoming=t.items.filter(r=>r.x.status==='계약'&&r.balance>0&&r.due).sort((a,b)=>a.due.localeCompare(b.due));
 const due=upcoming[0];
 el.innerHTML=`<style>
 .w-card{border-color:#e8dce6}.w-hero{background:linear-gradient(135deg,#fcecf4,#fff8f5);border-color:#efdae7}.w-hero h2{margin:8px 0}.w-hero .w-date{font-size:27px;letter-spacing:-1px;font-weight:800}.w-tag{color:#934269;font-weight:750}.w-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.w-stats article{margin:0;padding:15px;min-width:0}.w-stats strong{display:block;font-size:clamp(17px,4.5vw,24px);letter-spacing:-.7px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.w-stats .w-paid strong{color:#087e70}.w-stats .w-remain strong{color:#a34b2a}.w-progress{margin:12px 0;padding:16px 18px}.w-progress-head{display:flex;justify-content:space-between;gap:10px;align-items:center}.w-progress-track{background:#f0e8ee;border-radius:99px;height:10px;margin:12px 0;overflow:hidden}.w-progress-track span{display:block;height:100%;background:#b65b8a;border-radius:99px;transition:width .25s ease}.w-progress small{display:block}.w-card h3{margin:0}.w-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}.w-head small{font-size:13px}.w-filters{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}.w-filters button{padding:7px 12px;min-height:36px;font-size:13px;background:white;border:1px solid #e4e8f0;color:#536278}.w-filters button[aria-pressed=true]{background:#fceaf3;border-color:#eecadd;color:#963e69}.w-table-wrap{overflow-x:auto;max-width:100%}.w-table{border-collapse:collapse;width:100%;font-size:14px;text-align:left}.w-table th,.w-table td{padding:13px 8px;border-bottom:1px solid #edf0f4;vertical-align:middle}.w-table thead th{background:#f7f8fb;font-size:13px;color:#526176;white-space:nowrap;font-weight:650}.w-table thead th:first-child{border-radius:9px 0 0 9px}.w-table thead th:last-child{border-radius:0 9px 9px 0}.w-table small{display:block;font-size:12px;margin-top:3px;line-height:1.35;font-weight:400}.w-num{font-weight:650;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}.w-balance{color:#a34b2a}.w-row-edit:not(.w-edit-btn){background:none;border:0;box-shadow:none;text-align:left;padding:0;color:#17243a;min-height:0;overflow-wrap:anywhere}.w-row-edit small{white-space:normal}.w-edit-cell button{padding:6px 9px;min-height:34px;font-size:13px;white-space:nowrap}.w-badge{display:inline-block;font-size:12px;font-weight:700;white-space:nowrap;border-radius:6px;padding:4px 8px;background:#eef2f6;color:#526176}.w-badge.done{background:#e3f6ed;color:#147951}.w-badge.partial{background:#fff1d8;color:#946000}.w-badge.late{background:#ffeded;color:#b13238}.w-badge.unpaid{background:#fcebf0;color:#a74769}.w-legacy-deposit{background:#faf8fb}.w-hint{background:#f8f1f6;border-radius:10px;padding:10px 12px;font-size:13px;color:#77506b;line-height:1.5}.w-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.w-wide{grid-column:1/-1}.w-form label{display:block;font-size:14px;color:#526176}.w-form input,.w-form textarea,.w-form select{min-width:0}.w-actions{display:flex;flex-wrap:wrap;gap:6px}.w-actions button{margin:0}.w-primary{background:#ad4f7d!important;color:white!important;border:0}.w-delete{background:#fff1f2!important;color:#b13238!important}.w-complete{background:#e4f5ec!important;color:#147951!important}.w-add-box{margin-top:16px}.w-add-box summary{font-weight:650;color:#963e69}.w-task{display:flex;gap:10px;align-items:center;border-top:1px solid #edf0f4;padding:9px 0}.w-task input{width:20px;min-height:20px;accent-color:#a04b77}.w-task button{margin-left:auto;min-height:32px;padding:4px 8px}.w-task small{display:block}.w-task .done{text-decoration:line-through;color:#64748b}.w-empty{text-align:center;color:#64748b;padding:20px 4px}.w-next{margin:12px 0 0;font-size:14px;color:#526176}.w-detail-row[hidden],.w-data-row[hidden]{display:none!important}
 .w-guest-input{display:flex;gap:9px;align-items:center;margin:14px 0;flex-wrap:wrap}.w-guest-input input{width:96px;min-width:0;margin:0;text-align:center}.w-guest-input label{font-size:14px;font-weight:650}.w-guest-table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}.w-guest-table th,.w-guest-table td{padding:10px 4px;border-bottom:1px solid #edf0f4;text-align:right;overflow-wrap:anywhere}.w-guest-table th:first-child{text-align:left;width:33%;font-weight:600}.w-guest-table thead th{background:#fbf1f6;color:#934269}.w-guest-table td:last-child{font-weight:750;color:#934269}.w-guest-table .w-guest-total{background:#faf7fa}.w-guest-table .w-guest-total th,.w-guest-table .w-guest-total td{font-weight:750}
 @media(max-width:650px){.w-table,.w-table tbody{display:block}.w-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.w-table .w-data-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px 5px;padding:13px 0;border-bottom:1px solid #edf0f4}.w-table .w-data-row th{grid-column:1/3;grid-row:1;padding:0;border:0}.w-table .w-data-row td{padding:0;border:0;min-width:0;white-space:normal;overflow-wrap:anywhere;text-align:left}.w-table .w-data-row td:nth-child(5){grid-column:3;grid-row:1;text-align:right;align-self:center}.w-table .w-data-row td:nth-child(6){display:none}.w-table .w-data-row .w-num{font-size:13px;letter-spacing:-.25px}.w-table .w-data-row .w-num:before{content:attr(data-label);display:block;color:#64748b;font-size:12px;font-weight:500;margin-bottom:3px}.w-table .w-detail-row,.w-table .w-detail-row td{display:block;padding:5px 0;border:none}.w-stats article{padding:12px}.w-card{padding:16px}.w-fields{gap:6px 8px}}
 @media(min-width:700px){.w-stats{grid-template-columns:repeat(4,minmax(0,1fr))}}
 @media(prefers-reduced-motion:reduce){.w-progress-track span{transition:none}}
 </style>`+
 '<article class="w-hero"><small class="w-tag">WEDDING PLAN</small><h2>우리의 결혼 준비</h2><div class="w-date">'+esc(p.date||'예식일 미정')+'</div><p>'+esc(p.venue||'웨딩홀 미정')+(p.venueTime?' · '+esc(p.venueTime):'')+(Number.isFinite(d)?' · D'+(d>=0?'-'+d:'+'+Math.abs(d)):'')+'</p><small>'+esc(p.agency||'웨딩플래너 미정')+(p.contractDate?' · 계약 '+esc(p.contractDate):'')+'</small></article>'+
 '<div class="w-stats"><article><small>확정 계약 총액</small><strong>'+money(t.committed)+'</strong></article><article class="w-paid"><small>실제 지불 총액</small><strong>'+money(t.paidTotal)+'</strong></article><article class="w-remain"><small>확정 잔금</small><strong>'+money(t.balance)+'</strong></article><article><small>추가 예상액</small><strong>'+money(t.estimated)+'</strong></article></div>'+
 '<article class="w-progress"><div class="w-progress-head"><b>납부 진행률</b><strong>'+t.progress+'% · '+t.completed+'/'+t.count+'건 완료</strong></div><div class="w-progress-track" role="progressbar" aria-label="확정 계약 납부 진행률" aria-valuenow="'+t.progress+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+t.progress+'%"></span></div><small>예상 포함 총비용 '+money(t.committed+t.estimated)+' · 예상 포함 잔액 '+money(t.balance+t.estimated)+'</small><small>확정 계약 기준 · 납부액 '+money(t.contractPaid)+'</small>'+(due?'<p class="w-next"><b>'+(due.due<today?'기한 경과':'다음 잔금')+'</b> · '+esc(due.x.name)+' · '+esc(due.due)+' · '+money(due.balance)+'</p>':'<p class="w-next">등록된 미납 잔금 예정일이 없습니다.</p>')+'</article>'+
 guestCard(guestScenario)+
 '<article class="w-card"><div class="w-head"><h3>비용 및 잔금 현황</h3><small>원 단위 · 항목명을 눌러 수정</small></div><div class="w-filters" aria-label="납부 상태 필터">'+['전체','미납·부분','납부 완료'].map((s,i)=>'<button type="button" data-filter="'+i+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('')+'</div>'+ (t.unallocated?'<p class="w-hint">기존 납부 계약금 '+money(t.unallocated)+'은 확정 잔금 합계에서 차감했지만 개별 항목에는 아직 배정하지 않았습니다. 아래 설정에서 항목을 지정하면 잔금에 자동 반영돼요.</p>':'')+
 '<div class="w-table-wrap"><table class="w-table"><thead><tr><th scope="col">항목 / 업체</th><th scope="col" style="text-align:right">총 금액</th><th scope="col" style="text-align:right">지불금액 / 지불일</th><th scope="col" style="text-align:right">잔금 / 예정일</th><th scope="col">납부 현황</th><th scope="col">편집</th></tr></thead><tbody>'+rows+depositRow+'</tbody></table></div><p class="w-empty" id="w-empty" '+(rows||depositRow?'hidden':'')+'>표시할 비용 항목이 없습니다.</p>'+
 '<details class="w-add-box"><summary>+ 비용 항목 추가</summary><form id="w-add" class="w-form">'+fields()+'<button class="w-primary">추가</button></form></details><details class="w-add-box"><summary>계약 가져오기</summary><form id="w-import" class="w-form"><label>가져오기 링크 또는 코드<textarea name="code" rows="3" required placeholder="받은 계약 링크 또는 코드를 붙여넣으세요"></textarea></label><button class="w-primary">계약 반영</button></form><small>기존 계약과 기록은 유지됩니다.</small></details></article>'+
 (p.venueHistory?.length?'<article class="w-card"><h3>이전 홀 계약 이력</h3>'+p.venueHistory.map(h=>{const paid=sum(h.items||[],x=>cash(x.paidAmount))+(h.legacyDeposit?.paid?cash(h.legacyDeposit.deposit):0);return '<p><b>'+esc(h.venue)+'</b> · '+esc(h.archivedAt||'')+' 변경</p><small>기존 지불액 '+money(paid)+' · 환불 '+esc(h.refundStatus||'미확인')+' · 현재 계약 합계에는 포함하지 않음</small>'}).join('')+'</article>':'')+
 '<article><h3>결혼 준비 일정</h3><div id="w-tasks">'+p.tasks.map((t,i)=>'<div class="w-task"><input type="checkbox" aria-label="'+esc(t.name)+'" data-task="'+i+'" '+(t.done?'checked':'')+'><span class="'+(t.done?'done':'')+'"><b>'+esc(t.name)+'</b><small>'+esc(t.when)+'</small></span><button data-remove="'+i+'" type="button">삭제</button></div>').join('')+'</div><form id="w-task-add"><input name="name" required placeholder="준비할 일"><input name="when" placeholder="날짜 또는 시기"><button>일정 추가</button></form></article>'+
 '<article id="w-settings-card"><h3>결제 및 계약 확인사항</h3><form id="w-settings" class="w-form"><label>예식 예정일<input type="date" name="date" value="'+esc(p.date)+'"></label><label>계약일<input type="date" name="contractDate" value="'+esc(p.contractDate)+'"></label><label>플래너 업체<input name="agency" value="'+esc(p.agency)+'"></label><label>웨딩홀<input name="venue" value="'+esc(p.venue)+'"></label><label>기존 계약금 및 플래닝피 (원)<input name="deposit" type="number" min="0" max="10000000000" value="'+cash(p.deposit)+'"></label><label style="display:flex;align-items:center;gap:8px"><input style="width:20px;min-height:20px" type="checkbox" name="paid" '+(p.paid?'checked':'')+'> 납부 완료</label><label>기존 계약금 지불일<input name="depositPaidDate" type="date" value="'+esc(validDate(p.depositPaidDate))+'"></label><label>기존 계약금 배정<select name="depositItem"><option value="-1">미배정 (확정 합계에서만 차감)</option>'+t.items.filter(r=>r.x.status==='계약').map(r=>'<option value="'+r.i+'" '+(t.allocation===r.i?'selected':'')+'>'+esc(r.x.name)+'</option>').join('')+'</select></label><p class="w-hint">이미 납부한 기존 계약금은 여기에 한 번만 등록하세요. 특정 항목에 배정하면 해당 항목의 지불금액에 자동 포함됩니다.</p><label>결제 일정 / 확인 메모<textarea name="notes" rows="6">'+esc(p.notes)+'</textarea></label><button>저장</button></form><small>로그인 계정의 비공개 저장소에 동기화되며 홈에서 백업할 수 있어요.</small></article><section id="w-legacy"></section>';
 const guestInput=el.querySelector('#w-guests');
 if(guestInput)guestInput.addEventListener('input',()=>{
  if(!guestInput.validity.valid||!guestInput.value)return;
  const g=weddingGuestScenario(p,t,Number(guestInput.value));if(!g)return;
  el.querySelector('#w-guest-heading').textContent='예상 '+g.guests+'명';
  el.querySelector('#w-guest-rows').innerHTML=compareRows(g);
  el.querySelector('#w-guest-note').textContent='계약 인원은 유지하고, 추가 식대 '+money(g.delta)+'만 예상 비용에 반영한 비교입니다. 비교용이며 확정 계약·지불액이나 저장된 예상 항목은 바뀌지 않습니다.';
 });
 const finish=()=>{save();render()};
 const fdata=f=>Object.fromEntries(new FormData(f));
 const itemData=f=>{const x=fdata(f);return {...x,amount:cash(x.amount),listPrice:cash(x.listPrice),paidAmount:cash(x.paidAmount),paidDate:validDate(x.paidDate),dueDate:validDate(x.dueDate)}};
 function toggle(i,open){const row=el.querySelector('[data-detail="'+i+'"]');if(!row)return;const show=open??row.hidden;row.hidden=!show;el.querySelectorAll('[data-edit="'+i+'"]').forEach(b=>b.setAttribute('aria-expanded',String(show)))}
 el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>toggle(b.dataset.edit));
 el.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
  const filter=Number(b.dataset.filter);let count=0;
  el.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  el.querySelectorAll('.w-data-row').forEach(row=>{const s=row.dataset.status;const show=filter===0||filter===1&&['미납','부분 납부','기한 경과'].includes(s)||filter===2&&s==='납부 완료';row.hidden=!show;if(show)count++;else if(row.dataset.index!==undefined)toggle(row.dataset.index,false)});
  el.querySelector('#w-empty').hidden=!!count;
 });
 el.querySelector('#w-import').onsubmit=e=>{e.preventDefault();let raw=String(fdata(e.target).code||'').trim();const prefix='#wedding-merge=';if(raw.includes(prefix))raw=raw.slice(raw.indexOf(prefix)+prefix.length);if(!raw||(!raw.startsWith('b64.')&&!raw.startsWith('%7B'))){alert('올바른 계약 링크 또는 코드를 붙여넣으세요.');return}location.hash=prefix+raw};
 el.querySelector('#w-add').onsubmit=e=>{e.preventDefault();p.items.push(itemData(e.target));finish()};
 el.querySelectorAll('.w-edit').forEach(f=>f.onsubmit=e=>{e.preventDefault();const i=+f.dataset.index,x=itemData(f);if(t.allocation===i&&x.status!=='계약'){if(!confirm('계약금 배정이 해제됩니다. 계속할까요?'))return;p.depositItem=-1}p.items[i]=x;finish()});
 el.querySelectorAll('.w-complete').forEach(b=>b.onclick=()=>{const i=+b.dataset.index,r=t.items[i];if(!confirm(r.x.name+' 잔금 '+money(r.balance)+'을 오늘('+today+') 지불 완료 처리할까요?'))return;p.items[i].paidAmount=r.manual+r.balance;p.items[i].paidDate=today;finish()});
 el.querySelectorAll('.w-delete').forEach(b=>b.onclick=()=>{if(confirm('항목을 삭제할까요?')){const i=+b.dataset.index;if(t.allocation===i)p.depositItem=-1;else if(t.allocation>i)p.depositItem=t.allocation-1;p.items.splice(i,1);finish()}});
 const jump=el.querySelector('#w-deposit-jump');if(jump)jump.onclick=()=>el.querySelector('#w-settings-card').scrollIntoView({behavior:'smooth',block:'start'});
 el.querySelectorAll('[data-task]').forEach(b=>b.onchange=()=>{p.tasks[+b.dataset.task].done=b.checked;finish()});
 el.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(confirm('일정을 삭제할까요?')){p.tasks.splice(+b.dataset.remove,1);finish()}});
 el.querySelector('#w-task-add').onsubmit=e=>{e.preventDefault();p.tasks.push({...fdata(e.target),done:false});finish()};
 el.querySelector('#w-settings').onsubmit=e=>{e.preventDefault();const x=fdata(e.target);Object.assign(p,x,{deposit:cash(x.deposit),depositItem:Number(x.depositItem),paid:x.paid==='on',depositPaidDate:validDate(x.depositPaidDate)});finish()};
 records(el.querySelector('#w-legacy'),'결혼','기존 결혼 기록',false);
}

