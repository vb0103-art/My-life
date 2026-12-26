const fail=m=>{throw new Error(m)};
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const text=(x,label,max=100,empty=false)=>{if(typeof x!=='string'||x.length>max||(!empty&&!x.trim()))fail(label+'을(를) 확인하세요.');return x.trim()};
const date=(x,label='날짜',empty=false)=>{if(empty&&x==='')return '';if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x+'T12:00:00Z'))||new Date(x+'T12:00:00Z').toISOString().slice(0,10)!==x)fail(label+'은 YYYY-MM-DD 형식의 실제 날짜여야 합니다.');return x};
const time=x=>{if(x!==''&&(typeof x!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))fail('시간은 HH:mm 형식이어야 합니다.');return x};
const cash=x=>{if(!Number.isSafeInteger(x)||x<0||x>1e10)fail('금액은 0 이상 100억 원 이하의 정수여야 합니다.');return x};
const choices=(x,list,label)=>{if(!list.includes(x))fail(label+'을(를) 확인하세요.');return x};
const cat=x=>choices(x,['personal','work','wedding','travel'],'일정 분류');
const owners={yeongeun:'영은',wangyeong:'왕영',shared:'공통'};
const owner=x=>choices(x,Object.keys(owners),'일정 대상');
const ownerOf=x=>Object.hasOwn(owners,x.owner)?x.owner:'shared';
const status=x=>choices(x,['계약','예상','미정','서비스'],'계약 상태');
const won=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const exact=(a,b)=>String(a??'').trim()===b;
function keys(x,allowed){if(!plain(x)||Object.keys(x).some(k=>!allowed.includes(k)))fail('지원하지 않는 변경 항목이 있습니다. 연결 문구를 다시 사용해 주세요.')}
function find(arr,pred,label){const found=arr.filter(pred);if(found.length!==1)fail(label+(found.length?'이(가) 여러 개입니다. 정확히 구분해 주세요.':'을(를) 찾지 못했습니다. 기존 이름과 날짜를 확인해 주세요.'));return found[0]}
function validateFields(obj,fields){keys(obj,Object.keys(fields));const out={};for(const [k,v] of Object.entries(obj))out[k]=fields[k](v);return out}
const eventFields={title:x=>text(x,'제목'),date:x=>date(x),time,category:cat,owner,note:x=>text(x,'메모',1000,true)};
const costFields={name:x=>text(x,'항목'),vendor:x=>text(x,'업체',100,true),amount:cash,listPrice:cash,status,detail:x=>text(x,'상세 내용',2000,true),paidAmount:cash,paidDate:x=>date(x,'지불일',true),dueDate:x=>date(x,'잔금 예정일',true)};
const same=(a,b,fields)=>fields.every(k=>String(a[k]??'')===String(b[k]??''));
const scheduleLabel=x=>[x.date,x.time||'종일',x.title,owners[ownerOf(x)],({personal:'개인',work:'업무',wedding:'결혼',travel:'여행'})[x.category],x.note].filter(Boolean).join(' · ');
const costLabel=(x,credit=0)=>[x.name,x.vendor,x.status,'계약/예상액 '+won(x.amount),'정가 '+won(x.listPrice),'총 지불 '+won(Number(x.paidAmount||0)+credit),'잔금 '+won(Math.max(0,Number(x.amount||0)-Number(x.paidAmount||0)-credit)),x.paidDate?'지불일 '+x.paidDate:'',x.dueDate?'잔금 예정 '+x.dueDate:'',x.detail].filter(Boolean).join(' · ');
// Accept only the fixed fragment or literal JSON. Never execute model output.
export function parseCommand(raw,origin='https://mylife-couple.vb0103.workers.dev'){
 let s=String(raw||'').trim();if(s.length>30000)fail('요청이 너무 깁니다.');
 s=s.replace(/^\x60\x60\x60(?:json)?\s*\n/i,'').replace(/\n?\x60\x60\x60$/,'').trim();
 const md=s.match(/^\[[^\]]*\]\((https:\/\/[^\s]+)\)$/);if(md)s=md[1];
 if(s.startsWith('https://')){const u=new URL(s);if(u.origin!==origin||u.pathname!=='/assistant.html'||u.search)fail('MY LIFE 등록 링크만 사용할 수 있습니다.');s=u.hash}
 if(s.startsWith('#cmd=')){try{s=decodeURIComponent(s.slice(5))}catch{fail('링크 인코딩이 올바르지 않습니다. JSON 코드를 붙여넣어 주세요.')}}
 let cmd;try{cmd=JSON.parse(s)}catch{fail('링크나 JSON 코드를 읽을 수 없습니다. GPT 답변의 코드만 복사해 주세요.')}
 keys(cmd,['version','operations']);if(cmd.version!==1||!Array.isArray(cmd.operations)||cmd.operations.length<1||cmd.operations.length>20)fail('변경 요청은 1~20개여야 합니다.');
 return cmd;
}
export function previewCommand(state,cmd){
 if(!plain(state)||!Array.isArray(state.trips)||!plain(state.records)||!plain(state.edits))fail('기존 데이터가 준비되지 않았습니다.');
 const next=structuredClone(state),changes=[];
 const change=(label,before,after)=>changes.push({label,before,after});
 const wedding=()=>{const p=next.weddingPlan;if(!plain(p)||!Array.isArray(p.items)||!Array.isArray(p.tasks))fail('기존 결혼 계획을 먼저 확인해 주세요.');return p};
 const schedule=()=>{if(next.schedule===undefined)next.schedule=[];if(!Array.isArray(next.schedule))fail('일정 데이터 오류');return next.schedule};
 const checkCost=(x,c=0)=>{if(Number(x.paidAmount||0)+c>Number(x.amount||0))fail('지불액이 총 금액을 초과합니다.');if(Number(x.paidAmount||0)>0&&!x.paidDate)fail('실제 지불일을 함께 입력해 주세요.')};
 const credit=(p,x)=>p.paid&&p.items[p.depositItem]===x&&x.status==='계약'?Number(p.deposit||0):0;
 const checkMatch=(m,fields)=>{keys(m,fields);if(!Object.keys(m).length)fail('수정 대상을 정확히 지정해 주세요.');return m};
 for(const op of cmd.operations){
  if(!plain(op))fail('변경 요청 형식이 잘못되었습니다.');
  if(op.type==='schedule.add'){
   keys(op,['type','title','date','time','category','owner','note']);const {type,...fields}=op;
   const x={time:'',category:'personal',owner:'shared',note:'',...validateFields(fields,eventFields)};
   text(x.title,'제목');date(x.date);const items=schedule();
   if(items.some(y=>same(x,y,['date','title','time','category'])&&ownerOf(x)===ownerOf(y)))fail('이미 같은 일정이 등록되어 있습니다: '+x.title);
   items.push({id:crypto.randomUUID(),...x});change('일정 추가','없음',scheduleLabel(x));
  }else if(op.type==='schedule.edit'){
   keys(op,['type','match','set']);const m=checkMatch(op.match,['title','date','time','owner']);text(m.title,'기존 제목');date(m.date,'기존 날짜');if(own(m,'time'))time(m.time);if(own(m,'owner'))owner(m.owner);
   const x=find(schedule(),y=>exact(y.title,m.title)&&y.date===m.date&&(!own(m,'time')||(y.time||'')===m.time)&&(!own(m,'owner')||ownerOf(y)===m.owner),'기존 일정');
   const patch=validateFields(op.set,eventFields);if(!Object.keys(patch).length)fail('변경할 내용을 입력해 주세요.');
   const before=scheduleLabel(x);Object.assign(x,patch);if(schedule().some(y=>y!==x&&same(x,y,['title','date','time','category'])&&ownerOf(x)===ownerOf(y)))fail('수정 결과가 이미 등록된 일정과 중복됩니다.');change('일정 수정',before,scheduleLabel(x));
  }else if(op.type==='wedding.add'){
   keys(op,['type',...Object.keys(costFields)]);const {type,...fields}=op;const p=wedding();
   const x={vendor:'',amount:0,listPrice:0,status:'미정',detail:'',paidAmount:0,paidDate:'',dueDate:'',...validateFields(fields,costFields)};
   text(x.name,'항목');checkCost(x);if(p.items.some(y=>same(x,y,['name','vendor'])))fail('같은 결혼 비용 항목이 있습니다. 추가 대신 수정을 요청해 주세요.');
   p.items.push(x);change('결혼 비용 추가','없음',costLabel(x));
  }else if(op.type==='wedding.edit'){
   keys(op,['type','match','set']);const p=wedding(),m=checkMatch(op.match,['name','vendor']);text(m.name,'기존 항목');if(own(m,'vendor'))text(m.vendor,'기존 업체',100,true);
   const x=find(p.items,y=>exact(y.name,m.name)&&(!own(m,'vendor')||exact(y.vendor,m.vendor)),'결혼 비용 항목');
   const patch=validateFields(op.set,costFields);if(!Object.keys(patch).length)fail('변경할 내용을 입력해 주세요.');
   const c=credit(p,x),before=costLabel(x,c);if(c&&patch.status&&patch.status!=='계약')fail('기존 계약금이 배정된 항목의 계약 상태는 앱에서 변경하세요.');
   if(own(patch,'paidAmount')){if(patch.paidAmount<c)fail('배정된 기존 계약금보다 적은 총 지불액입니다.');if(patch.paidAmount!==Number(x.paidAmount||0)+c&&!own(patch,'paidDate'))fail('지불액 변경 시 지불일을 입력해 주세요.');patch.paidAmount-=c}
   Object.assign(x,patch);if(own(patch,'paidAmount'))delete x.paymentUnconfirmed;checkCost(x,c);if(p.items.some(y=>y!==x&&same(x,y,['name','vendor'])))fail('수정 결과가 다른 비용 항목과 중복됩니다.');
   change('결혼 비용 / 지불 수정',before,costLabel(x,c));
  }else if(op.type==='wedding.task'){
   keys(op,['type','name','when','done']);const p=wedding(),name=text(op.name,'준비 항목',150);
   const when=own(op,'when')?text(op.when,'준비 일정',100,true):undefined;
   if(own(op,'done')&&typeof op.done!=='boolean')fail('완료 상태를 확인하세요.');
   const hits=p.tasks.filter(x=>exact(x.name,name));if(hits.length>1)fail('동일 준비 항목이 여러 개입니다.');
   const x=hits[0];const label=y=>[y.name,y.when,y.done?'완료':'미완료'].filter(Boolean).join(' · ');
   if(x){const before=label(x);if(when!==undefined)x.when=when;if(own(op,'done'))x.done=op.done;change('결혼 준비 수정',before,label(x))}
   else{const y={name,when:when||'',done:op.done===true};p.tasks.push(y);change('결혼 준비 추가','없음',label(y))}
  }else if(op.type==='trip.add'){
   keys(op,['type','name','start','end']);const name=text(op.name,'여행 이름'),start=date(op.start,'시작일'),end=date(op.end,'종료일');
   const count=(Date.parse(end)-Date.parse(start))/86400000+1;if(count<1||count>366)fail('여행 기간은 1~366일이어야 합니다.');
   if(next.trips.some(x=>x.name===name&&x.start===start&&x.end===end))fail('이미 같은 여행이 등록되었습니다.');
   const days=Array.from({length:count},(_,i)=>({date:new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),items:[],events:[]}));
   next.trips.push({id:crypto.randomUUID(),name,start,end,days,stays:[]});change('여행 추가','없음',name+' · '+start+' ~ '+end);
  }else if(op.type==='investment.add'){
   keys(op,['type','title','amount']);const title=text(op.title,'투자 기록 제목'),amount=cash(op.amount);
   next.records['투자']??=[];if(!Array.isArray(next.records['투자']))fail('투자 기록 데이터 오류.');
   if(next.records['투자'].some(x=>x.title===title&&Number(x.amount)===amount))fail('동일한 투자 기록이 있습니다.');
   next.records['투자'].push({title,amount:String(amount)});change('투자 기록 추가','없음',title+' · '+won(amount));
  }else if(op.type==='budget.set'){
   keys(op,['type','mode','name','amount']);const mode=choices(op.mode,['personal','married'],'가계 유형'),name=text(op.name,'예산 항목'),amount=cash(op.amount),p=next.moneyPlan,q=p?.[mode];
   if(!q||!Array.isArray(q.groups)||!Array.isArray(q.income)||mode==='personal'&&p.personalSchema!==12)fail('월급관리 화면에서 최신 예산을 먼저 확인해 주세요.');
   let item,old;
   const incomeNames=mode==='personal'?['본인 월급','회사 지원 개인연금']:['본인 월급','여자친구 월급'];
   const ix=incomeNames.indexOf(name);
   if(ix>=0){old=Number(q.income[ix]);q.income[ix]=amount/10000}
   else{item=find(q.groups.flatMap(g=>g.items||[]),x=>Array.isArray(x)&&exact(x[0],name),'월 예산 항목');old=Number(item[1]);item[1]=amount/10000}
   change((mode==='personal'?'개인':'결혼 후')+' 월 예산 수정',name+' · '+won(old*10000),name+' · '+won(amount));
  }else fail('아직 지원하지 않는 작업입니다. 연결 문구에 나온 작업만 사용해 주세요.');
 }
 return {state:next,changes};
}
export function connectionPrompt(origin){
 return `너는 MY LIFE 공동 인생관리 앱의 입력 도우미야. 무료 ChatGPT에서 직접 웹사이트를 조작하거나 GitHub에 개인 정보를 올리지 마. 내가 요청하면 한국 시간 날짜를 사용해 아래 JSON 형식으로 변환해 줘. 모르는 날짜·금액·기존 항목 이름은 질문해. 금액은 정수 원 단위, paidAmount는 추가 납부액이 아니라 기존 배정 계약금 포함 누적 실제 지불 총액이야. 누적액을 모르면 질문해. version:1, operations 배열(최대 20건). 사용 가능한 작업 예시:
{"type":"schedule.add","title":"촬영","date":"2027-02-13","time":"14:00","category":"wedding","owner":"shared","note":""}
{"type":"schedule.edit","match":{"title":"촬영","date":"2027-02-13","owner":"shared"},"set":{"date":"2027-02-14","time":"15:00"}}
{"type":"wedding.add","name":"테스트 비용","vendor":"예시 업체","amount":100000,"listPrice":120000,"status":"계약","paidAmount":30000,"paidDate":"2026-12-26","dueDate":"2027-02-01"}
{"type":"wedding.edit","match":{"name":"테스트 비용","vendor":"예시 업체"},"set":{"paidAmount":100000,"paidDate":"2027-02-01"}}
{"type":"wedding.task","name":"준비 항목","when":"2027-02-01","done":false}
{"type":"trip.add","name":"여행","start":"2027-04-09","end":"2027-04-10"}
{"type":"investment.add","title":"투자 기록","amount":100000}
{"type":"budget.set","mode":"personal","name":"본인 월급","amount":3600000}
대상 owner는 yeongeun(영은), wangyeong(왕영), shared(공통) 중 하나. 대상을 모르면 질문해. 분류 personal/work/wedding/travel, 시간 미정은 "". 계약 상태는 계약/예상/미정/서비스. 수정에서는 match에 기존 정확한 제목/날짜 또는 항목/업체를 넣고 set에는 요청한 필드만 넣어. 전체 데이터 교체, 삭제, 추측, 임의 추가는 하지 마.
답변에는 실제 요청만 담은 완전한 JSON 코드 블록을 제공하고, 가능하면 그 JSON을 encodeURIComponent로 인코딩한 [MY LIFE에 반영하기](${origin}/assistant.html#cmd=인코딩된JSON) 링크도 제공해. 인코딩이 자신 없으면 JSON 코드만 제공하고 ${origin}/assistant.html 링크를 안내해. 사용자가 앱에서 확인 후 저장해야만 반영되며, 저장했다고 말하지 마. 링크에 민감한 정보를 넣기보다 JSON 직접 붙여넣기를 권장해.`;
}
