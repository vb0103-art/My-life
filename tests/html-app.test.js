import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';

const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
const inline=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
test('single editable HTML contains all primary UI sections and preserves secure imports and install metadata',()=>{
 assert.ok(inline,'main frontend module must be inline');
 assert.doesNotMatch(html,/<script[^>]+src="app\.js/);
 assert.doesNotMatch(html,/<link[^>]+href="planner\.css/);
 for(const label of ['홈','일정','여행','투자','결혼','월급'])assert.ok(inline.includes(label),label);
 for(const name of ['private-config.js','cloud-sync.js'])assert.ok(inline.includes("from './"+name));
 for(const resource of ['manifest.webmanifest','icon-192.png','apple-touch-icon.png','/assistant.html'])assert.ok(html.includes(resource),resource);
 assert.ok(html.includes('GitHub HTML 공동 편집'));
 const result=spawnSync(process.execPath,['--check','--input-type=module'],{input:inline,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});
test('inline schedule and wedding modules retain actual link parsing, upcoming order and payment/guest math',()=>{
 const prefix=inline.split('// ===== 화면 이동 / 여행 / 투자 / 월급 / 데이터 관리 =====')[0].replace(/^import[^\n]+\n/gm,'');
 const m=vm.runInNewContext(prefix+'\n({scheduleImport,plannerModule,weddingModule})',{URLSearchParams});
 const draft=m.scheduleImport.parseScheduleLink('#schedule-add?date=2027-02-13&title='+encodeURIComponent('테스트 일정')+'&category=wedding&time=14:00');
 assert.equal(draft.title,'테스트 일정');assert.equal(draft.category,'wedding');
 const now=new Date('2027-02-12T10:00:00Z');
 const upcoming=m.plannerModule.upcomingEvents([{date:'2027-02-10',title:'과거'},{date:'2027-02-14',title:'다음'},{date:'2027-02-13',title:'첫 일정'}],now);
 assert.equal(upcoming.length,2);assert.equal(upcoming[0].title,'첫 일정');
 const p={items:[{name:'식대 80명',vendor:'가상 홀',status:'계약',amount:4000000,detail:'보증 인원 80명 / 1인당 50000원'},{name:'홀 대관료',vendor:'가상 홀',status:'계약',amount:2000000,paidAmount:1000000}],deposit:0,paid:false};
 const t=m.weddingModule.weddingTotals(p,'2026-12-26');
 assert.equal(t.committed,6000000);assert.equal(t.paidTotal,1000000);assert.equal(t.balance,5000000);
 const g=m.weddingModule.weddingGuestScenario(p,t,100);
 assert.equal(g.guaranteed,80);assert.equal(g.projectedMeal,5000000);assert.equal(g.delta,1000000);
});
test('person filters distinguish personal and shared events without rewriting old records',()=>{
 const prefix=inline.split('// ===== 화면 이동 / 여행 / 투자 / 월급 / 데이터 관리 =====')[0].replace(/^import[^\n]+\n/gm,'');
 const m=vm.runInNewContext(prefix+'\n({scheduleImport,matchesScheduleOwner})',{URLSearchParams});
 const base='#schedule-add?date=2027-02-13&title=test';
 assert.equal(m.scheduleImport.parseScheduleLink(base).owner,'shared');
 assert.equal(m.scheduleImport.parseScheduleLink(base+'&owner=yeongeun').owner,'yeongeun');
 assert.equal(m.scheduleImport.parseScheduleLink(base+'&owner='+encodeURIComponent('왕영')).owner,'wangyeong');
 assert.throws(()=>m.scheduleImport.parseScheduleLink(base+'&owner=invalid'));
 const records=[{owner:'yeongeun'},{owner:'wangyeong'},{owner:'shared'},{}];
 const match=m.matchesScheduleOwner;
 assert.equal(records.filter(x=>match(x,'all')).length,4);
 assert.equal(records.filter(x=>match(x,'yeongeun')).length,1);
 assert.equal(records.filter(x=>match(x,'wangyeong')).length,1);
 assert.equal(records.filter(x=>match(x,'shared')).length,2);
 assert.equal(Object.hasOwn(records[3],'owner'),false);
 assert.match(inline,/if\(tab==='설정'\)/);
 const home=inline.split("if(tab==='홈'){")[1].split("if(tab==='설정'){")[0];
 assert.doesNotMatch(home,/backupPanel\(|GPT에서 가져오기/);
});
test('upcoming owner tabs default to shared and sort each owner’s future events independently',()=>{
 const prefix=inline.split('// ===== 화면 이동 / 여행 / 투자 / 월급 / 데이터 관리 =====')[0].replace(/^import[^\n]+\n/gm,'');
 const {plannerModule}=vm.runInNewContext(prefix+'\n({plannerModule})',{URLSearchParams});
 const now=new Date('2026-12-26T03:00:00Z');
 const events=[
   {title:'공통 이후',date:'2027-01-03',owner:'shared'},
   {title:'영은',date:'2026-12-27',owner:'yeongeun'},
   {title:'왕영',date:'2026-12-28',owner:'wangyeong'},
   {title:'기존',date:'2026-12-29'},
   {title:'지난 일정',date:'2026-12-20',owner:'shared'}
 ];
 const pick=owner=>Array.from(plannerModule.upcomingEventsForOwner(events,owner,now),x=>x.title);
 assert.deepEqual(pick('shared'),['기존','공통 이후']);
 assert.deepEqual(pick('yeongeun'),['영은']);
 assert.deepEqual(pick('wangyeong'),['왕영']);
 assert.match(inline,/let upcomingOwner = 'shared'/);
 assert.match(inline,/\['shared','yeongeun','wangyeong'\]/);
 assert.match(inline,/aria-label','다가오는 일정 대상'/);
});

test('Sunday-first calendar and inclusive multi-day events across weeks, months and years',()=>{
 const prefix=inline.split('// ===== 화면 이동 / 여행 / 투자 / 월급 / 데이터 관리 =====')[0].replace(/^import[^\n]+\n/gm,'');
 const {plannerModule,scheduleOverlaps,scheduleEndDate,scheduleImport}=vm.runInNewContext(prefix+'\n({plannerModule,scheduleOverlaps,scheduleEndDate,scheduleImport})',{URLSearchParams});
 assert.deepEqual(Array.from(plannerModule.weekdayNames),['일','월','화','수','목','금','토']);
 const first=plannerModule.weekStart(new Date(2027,0,1,12));
 assert.equal(first.getDay(),0);assert.equal(first.getMonth(),11);assert.equal(first.getDate(),27);
 const e={date:'2026-12-30',endDate:'2027-01-02',title:'여행',owner:'shared',time:'08:00'};
 for(const day of ['2026-12-30','2026-12-31','2027-01-01','2027-01-02'])assert.ok(scheduleOverlaps(e,day),day);
 assert.equal(scheduleOverlaps(e,'2026-12-29'),false);
 assert.equal(scheduleOverlaps(e,'2027-01-03'),false);
 assert.ok(scheduleOverlaps(e,'2026-12-27','2027-01-02'));
 assert.equal(scheduleEndDate({date:'2027-01-01'}),'2027-01-01');
 assert.equal(scheduleEndDate({date:'2027-01-01',endDate:'2026-12-01'}),'2027-01-01');
 assert.equal(scheduleOverlaps({date:'2027-01-01'},'2027-01-02'),false);
 assert.equal(plannerModule.upcomingEventsForOwner([e],'shared',new Date('2027-01-02T08:00:00Z')).length,1);
 assert.equal(plannerModule.upcomingEventsForOwner([e],'shared',new Date('2027-01-03T00:00:00Z')).length,0);
 assert.match(plannerModule.scheduleRangeLabel(e,true),/2026.*12.*30.*2027.*1.*2/);
 const base='#schedule-add?date=2026-12-30&title=test';
 assert.equal(scheduleImport.parseScheduleLink(base+'&endDate=2027-01-02').endDate,'2027-01-02');
 assert.equal(scheduleImport.parseScheduleLink(base).endDate,undefined);
 assert.throws(()=>scheduleImport.parseScheduleLink(base+'&endDate=2026-12-29'));
 assert.throws(()=>scheduleImport.parseScheduleLink(base+'&endDate=2027-02-30'));
 assert.match(inline,/\['시작일', 'date'/);
 assert.match(inline,/\['종료일', 'endDate'/);
 assert.match(inline,/const itemsOnDate = key => items.filter\(item => scheduleOverlaps\(item,key\)\)/);
});
