import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
const code=html.split('// BONUS CALCULATOR')[1].split('</script>')[0];
const pure=code.substring(code.indexOf('const BONUS_YEARS='),code.indexOf('function renderBonus(el)'));
const make=(saved=null)=>vm.runInNewContext(`let bonusDraft=null;const BONUS_STORAGE_KEY='mylife-local-bonus-v1';${pure}\n({bonusCalc,bonusSalary,bonusTax,bonusProgressive,bonusPlan})`,{localStorage:{getItem:()=>saved}});
const eq=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} ≠ ${expected}`);
test('bonus estimates distinguish performance year, payment year, and salary raises',()=>{
 const {bonusCalc,bonusSalary}=make();
 const plan={baseSalary:6000,growth:5,pension:120,level:'CL2',years:{2026:{grade:'나',specialRate:800,work:100}}};
 const r=bonusCalc(plan,2026);eq(r.salary,6000);eq(r.nextSalary,6300);eq(r.base,6100);eq(r.opi,3050);eq(r.special,48800);eq(r.mult,1);eq(r.tai,630);eq(r.deductionTax,24156);assert.ok(r.marketValue>0);eq(r.marketValue/3*3,r.stock);eq(r.refund,r.deductionTax+r.withheldOther-r.final.total);
 eq(bonusCalc(plan,2027).special,0);plan.years[2027]={salary:6500};eq(bonusSalary(plan,2028),6825);eq(bonusCalc(plan,2026).nextSalary,6500);
});
test('profit threshold and CL4 grade factors apply separately, tax brackets are progressive',()=>{
 const {bonusCalc,bonusProgressive}=make();const plan={baseSalary:6000,growth:5,level:'CL4',years:{2026:{grade:'나',specialRate:800,profit:199}}};
 eq(bonusCalc(plan,2026).special,0);plan.years[2026].profit=200;eq(bonusCalc(plan,2026).special,57600);eq(bonusProgressive(1400),84);eq(bonusProgressive(5000),624);eq(bonusProgressive(8800),1536);eq(bonusProgressive(50000),17406);plan.years[2027]={withheldOther:1000,insurancePaid:2000};const r=bonusCalc(plan,2026);eq(r.annualIns,2000);eq(r.withheldOther,1000);eq(r.refund,r.deductionTax+1000-r.final.total);
});
test('financial calculator is private on this browser only and cannot write public shared state',()=>{
 const p=make().bonusPlan();assert.equal(p.baseSalary,'');assert.equal(p.years[2026].grade,undefined);assert.equal(p.growth,5);const saved={baseSalary:6000,years:{2026:{grade:'다',specialRate:600}}};assert.equal(make(JSON.stringify(saved)).bonusPlan().baseSalary,6000);
 assert.match(code,/localStorage\.setItem\(BONUS_STORAGE_KEY,JSON\.stringify\(p\)\)/);assert.doesNotMatch(code,/\bstate\.bonusPlan\b|\bqueueSync\(|\bfetch\(|\bXMLHttpRequest\b|\bsendBeacon\(/);assert.match(html,/\['성과급','성과급 · 세금 · 자사주','bonus'\]/);assert.match(html,/if\(tab==='성과급'\)\{renderBonus\(v\)/);
});
