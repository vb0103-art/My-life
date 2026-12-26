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
