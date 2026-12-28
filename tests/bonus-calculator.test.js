import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
const code=html.split('// BONUS CALCULATOR')[1].split('</script>')[0];
const pure=code.substring(code.indexOf('const BONUS_YEARS='),code.indexOf('function renderBonus(el)'));
const make=(saved=null)=>vm.runInNewContext(`let bonusDraft=null;const BONUS_STORAGE_KEY='mylife-local-bonus-v1';${pure}\n({bonusCalc,bonusSalary,bonusTax,bonusProgressive,bonusPlan,bonusMean,bonusProfit,bonusTimeline,bonusIsDemo})`,{localStorage:{getItem:()=>saved}});
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`);
test('verified broker sample means use the same DS segment and available annual estimates',()=>{
 const {bonusMean,bonusProfit}=make();eq(bonusMean(2026),376.4);eq(bonusMean(2027),556.2);eq(bonusMean(2028),487.8);eq(bonusProfit({years:{2026:{profit:0}}},2026),0);eq(bonusProfit({years:{2026:{profit:''}}},2026),376.4)
});
test('salary and profit drive automatic scenario, threshold, annual pay, and tax',()=>{
 const {bonusCalc,bonusSalary,bonusProgressive}=make();const p={baseSalary:6000,years:{2026:{profit:370}}};const r=bonusCalc(p,2026);eq(r.salary,6000);eq(r.nextSalary,6300);eq(r.opi,3000);eq(r.special,51000);eq(r.tai,630);eq(r.deductionTax,25245);eq(r.stock,r.special-r.deductionTax-r.specialIns);eq(r.refund,r.deductionTax+r.withheldOther-r.final.total);p.years[2026].profit=199;eq(bonusCalc(p,2026).special,0);p.years[2026].profit=200;assert.ok(bonusCalc(p,2026).special>0);p.years[2027]={salary:6500};eq(bonusSalary(p,2028),6825);eq(bonusCalc(p,2026).nextSalary,6500);eq(bonusProgressive(1400),84);eq(bonusProgressive(5000),624);eq(bonusProgressive(8800),1536);eq(bonusProgressive(50000),17406);
});
test('cashflow chart never counts previously unlocked shares as newly liquid; assets retain all shares',()=>{
 const {bonusCalc,bonusTimeline}=make();const p={baseSalary:6000,years:{}};const rows=bonusTimeline(p);assert.equal(rows.length,5);const a=bonusCalc(p,2026),b=bonusCalc(p,2027),c=bonusCalc(p,2028);eq(rows[0].fresh,a.stock/3);eq(rows[1].fresh,(a.stock+b.stock)/3);eq(rows[2].fresh,(a.stock+b.stock+c.stock)/3);eq(rows[3].fresh,(b.stock+c.stock)/3);eq(rows[4].fresh,c.stock/3);eq(rows[4].locked,0);eq(rows[4].unlocked,a.stock+b.stock+c.stock);eq(rows[1].refund,a.refund);eq(rows[1].liquid,rows[1].cash+rows[1].fresh+rows[1].refund);eq(rows[3].cash,0);
});
test('calculator shows a labeled fictional demo until salary entered and stores only on device',()=>{
 const {bonusPlan,bonusIsDemo,bonusSalary}=make();const p=bonusPlan();assert.equal(p.baseSalary,'');assert.ok(bonusIsDemo(p,2026));eq(bonusSalary(p,2026),6000);assert.equal(p.growth,5);const saved={baseSalary:6100,years:{2026:{grade:'다',specialRate:600}}};assert.equal(make(JSON.stringify(saved)).bonusPlan().baseSalary,6100);assert.ok(!bonusIsDemo(saved,2026));
 assert.match(code,/localStorage\.setItem\(BONUS_STORAGE_KEY,JSON\.stringify\(p\)\)/);assert.doesNotMatch(code,/\bstate\.bonusPlan\b|\bqueueSync\(|\bfetch\(|\bXMLHttpRequest\b|\bsendBeacon\(/);assert.match(html,/const tabs=\['홈','일정','여행','투자','결혼','월급','성과급'\]/);assert.doesNotMatch(html,/\['성과급','성과급 · 세금 · 자사주','bonus'\]/);assert.match(html,/if\(tab==='성과급'\)\{renderBonus\(v\)/);assert.equal((code.match(/<input /g)||[]).length,2)
});
