import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCommand,previewCommand,connectionPrompt} from '../assets/assistant-command.js';
const origin='https://mylife-couple.vb0103.workers.dev';
const initial=()=>({trips:[],records:{},edits:{legacy:{keep:true}},schedule:[],weddingPlan:{deposit:100,paid:true,depositItem:0,items:[{name:'테스트 비용',vendor:'업체',status:'계약',amount:1000,paidAmount:200,paidDate:'2026-12-01',detail:'기존 기록',unknown:'보존'}],tasks:[],venueHistory:[{preserve:true}]},moneyPlan:{personalSchema:12,personal:{income:[300,10],groups:[{items:[['저축',100]]}]}}});
const cmd=(...operations)=>({version:1,operations});
const run=(s,...operations)=>previewCommand(s,cmd(...operations));
const add={type:'schedule.add',title:'테스트 일정',date:'2027-02-13',time:'14:00',category:'wedding',note:'메모'};
test('accept raw JSON and private fragment link, reject unsafe links and oversized requests',()=>{
 const x=cmd(add),encoded=encodeURIComponent(JSON.stringify(x));assert.deepEqual(parseCommand(origin+'/assistant.html#cmd='+encoded),x);assert.deepEqual(parseCommand(JSON.stringify(x)),x);
 assert.throws(()=>parseCommand('https://evil.example/assistant.html#cmd='+encoded));
 assert.throws(()=>parseCommand(origin+'/assistant.html?data=1#cmd='+encoded));
 assert.throws(()=>parseCommand('a'.repeat(30001)));
 assert.throws(()=>parseCommand(JSON.stringify({version:1,operations:[],extra:true})));
 assert.match(connectionPrompt(origin),/assistant.html#cmd=/);
});
test('schedule insert and edit are targeted, duplicate and missing date rejected',()=>{
 const s=initial(),next=run(s,add).state;assert.equal(s.schedule.length,0);assert.equal(next.schedule[0].title,add.title);assert.deepEqual(next.edits,s.edits);
 assert.throws(()=>run(next,add));assert.throws(()=>run(s,{...add,date:'2027-02-30'}));
 const moved=run(next,{type:'schedule.edit',match:{title:add.title,date:add.date},set:{date:'2027-02-14'}}).state;
 assert.equal(moved.schedule[0].id,next.schedule[0].id);assert.equal(moved.schedule[0].date,'2027-02-14');assert.equal(moved.schedule[0].note,'메모');
});
test('wedding cumulative payment accounts for legacy deposit without changing unrelated fields',()=>{
 const s=initial();const op={type:'wedding.edit',match:{name:'테스트 비용',vendor:'업체'},set:{paidAmount:600,paidDate:'2026-12-26'}};
 const {state,changes}=run(s,op);assert.equal(state.weddingPlan.items[0].paidAmount,500);assert.equal(state.weddingPlan.deposit,100);assert.equal(state.weddingPlan.items[0].unknown,'보존');assert.deepEqual(state.weddingPlan.venueHistory,s.weddingPlan.venueHistory);assert.equal(s.weddingPlan.items[0].paidAmount,200);assert.match(changes[0].after,/600원/);
 assert.deepEqual(run(state,op).state,state);
 assert.throws(()=>run(s,{...op,set:{paidAmount:2000,paidDate:'2026-12-26'}}));
 assert.throws(()=>run(s,{...op,set:{paidAmount:50,paidDate:'2026-12-26'}}));
 assert.throws(()=>run(s,{...op,set:{paidAmount:700}}));
});
test('invalid or ambiguous operations fail without partial modifications',()=>{
 const s=initial();assert.throws(()=>run(s,add,{type:'state.replace',state:{}}));assert.equal(s.schedule.length,0);
 s.weddingPlan.items.push({...s.weddingPlan.items[0],vendor:'다른 업체'});
 assert.throws(()=>run(s,{type:'wedding.edit',match:{name:'테스트 비용'},set:{amount:2000}}));
 assert.throws(()=>run(s,{...add,evil:'<script>'}));assert.throws(()=>run(s,{...add,time:'22:99'}));
});
test('new wedding item, task, trip, investment, monthly budget preserve untouched data',()=>{
 const s=initial();const {state,changes}=run(s,{type:'wedding.add',name:'새 비용',amount:200,status:'예상'},{type:'wedding.task',name:'준비',done:true},{type:'trip.add',name:'테스트 여행',start:'2027-04-09',end:'2027-04-10'},{type:'investment.add',title:'테스트 투자',amount:1000},{type:'budget.set',mode:'personal',name:'저축',amount:1100000});
 assert.equal(changes.length,5);assert.equal(state.trips[0].days.length,2);assert.equal(state.records['투자'][0].amount,'1000');assert.equal(state.moneyPlan.personal.groups[0].items[0][1],110);assert.equal(state.weddingPlan.tasks[0].done,true);assert.deepEqual(state.edits,s.edits);
});
test('schedule owners round trip with backward-compatible common default and precise duplicate matching',()=>{
 const s=initial();
 const {state,changes}=run(s,{...add,owner:'yeongeun'},{...add,owner:'wangyeong'},add);
 assert.deepEqual(state.schedule.map(x=>x.owner),['yeongeun','wangyeong','shared']);
 assert.match(changes[0].after,/영은/);assert.match(changes[1].after,/왕영/);
 assert.throws(()=>run(state,{...add,owner:'yeongeun'}));
 assert.throws(()=>run(s,{...add,owner:'invalid'}));
 assert.throws(()=>run(state,{type:'schedule.edit',match:{title:add.title,date:add.date},set:{note:'수정'}}));
 const edited=run(state,{type:'schedule.edit',match:{title:add.title,date:add.date,owner:'wangyeong'},set:{note:'수정'}}).state;
 assert.equal(edited.schedule[1].note,'수정');assert.equal(edited.schedule[0].note,add.note);
 const legacy=initial();legacy.schedule.push({id:'legacy',title:add.title,date:add.date,time:add.time,category:add.category});
 assert.throws(()=>run(legacy,add));
 assert.equal(run(legacy,{...add,owner:'yeongeun'}).state.schedule.length,2);
});
