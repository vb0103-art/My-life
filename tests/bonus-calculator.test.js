import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
const code=html.split('// BONUS CALCULATOR')[1].split('</script>')[0];
const pure=code.substring(code.indexOf('const BONUS_YEARS='),code.indexOf('function renderBonus(el)'));
const make=(saved=null)=>vm.runInNewContext(`let bonusDraft=null;const BONUS_STORAGE_KEY='mylife-local-bonus-v1';${pure}\n({bonusCalc,bonusSalary,bonusTax,bonusProgressive,bonusPlan,bonusMean,bonusProfit,bonusTimeline,bonusAnnualSummary,bonusIsDemo,bonusPsu,bonusPsuAnnual,bonusPsuMultiplier})`,{localStorage:{getItem:()=>saved}});
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`);
test('verified broker sample means use the same DS segment and available annual estimates',()=>{
 const {bonusMean,bonusProfit}=make();eq(bonusMean(2026),376.4);eq(bonusMean(2027),556.2);eq(bonusMean(2028),487.8);eq(bonusProfit({years:{2026:{profit:0}}},2026),0);eq(bonusProfit({years:{2026:{profit:''}}},2026),376.4)
});
test('salary and profit drive automatic scenario, threshold, annual pay, and tax',()=>{
 const {bonusCalc,bonusSalary,bonusProgressive}=make();const p={baseSalary:6000,years:{2026:{profit:370}}};const r=bonusCalc(p,2026);eq(r.salary,6000);eq(r.nextSalary,6300);eq(r.opi,3000);eq(r.special,51000);eq(r.tai,630);eq(r.deductionTax,25245);eq(r.stock,r.special-r.deductionTax-r.specialIns);eq(r.refund,r.deductionTax+r.withheldOther-r.final.total);p.years[2026].profit=199;eq(bonusCalc(p,2026).special,0);p.years[2026].profit=200;assert.ok(bonusCalc(p,2026).special>0);p.years[2027]={salary:6500};eq(bonusSalary(p,2028),6825);eq(bonusCalc(p,2026).nextSalary,6500);eq(bonusProgressive(1400),84);eq(bonusProgressive(5000),624);eq(bonusProgressive(8800),1536);eq(bonusProgressive(50000),17406);
});
test('cashflow chart never counts previously unlocked shares as newly liquid; assets retain all shares',()=>{
 const {bonusCalc,bonusTimeline}=make();const p={baseSalary:6000,years:{}};const rows=bonusTimeline(p);assert.equal(rows.length,7);
 const grants=[2026,2027,2028,2029,2030].map(y=>bonusCalc(p,y));
 for(let i=0;i<rows.length;i++){const t=rows[i];eq(t.fresh,grants.filter(g=>t.pay-g.y>=1&&t.pay-g.y<=3).reduce((sum,g)=>sum+g.stock/3,0));eq(t.liquid,t.cash+t.fresh+t.refund+t.psu.net)}
 eq(rows[6].locked,0);eq(rows[6].unlocked,grants.reduce((sum,g)=>sum+g.stock,0));eq(rows[1].refund,grants[0].refund);eq(rows[5].refund,grants[4].refund);assert.ok(rows[3].cash>0&&rows[4].cash>0);eq(rows[5].cash,0);eq(rows[6].cash,0);
});
test('calculator shows a labeled fictional demo until salary entered and stores only on device',()=>{
 const {bonusPlan,bonusIsDemo,bonusSalary}=make();const p=bonusPlan();assert.equal(p.baseSalary,'');assert.ok(bonusIsDemo(p,2026));eq(bonusSalary(p,2026),6000);assert.equal(p.growth,5);const saved={baseSalary:6100,years:{2026:{grade:'다',specialRate:600}}};assert.equal(make(JSON.stringify(saved)).bonusPlan().baseSalary,6100);assert.ok(!bonusIsDemo(saved,2026));
 assert.match(code,/localStorage\.setItem\(BONUS_STORAGE_KEY,JSON\.stringify\(p\)\)/);assert.doesNotMatch(code,/\bstate\.bonusPlan\b|\bqueueSync\(|\bfetch\(|\bXMLHttpRequest\b|\bsendBeacon\(/);assert.match(html,/const tabs=\['홈','일정','여행','투자','결혼','월급','성과급'\]/);assert.doesNotMatch(html,/\['성과급','성과급 · 세금 · 자사주','bonus'\]/);assert.match(html,/if\(tab==='성과급'\)\{renderBonus\(v\)/);assert.equal((code.match(/<input /g)||[]).length,3)
});

test('PSU thresholds match the published CL1–2 share award schedule',()=>{
 const {bonusPsu,bonusPsuMultiplier}=make();
 for(const [price,multi] of [[0,0],[102461,0],[102462,.5],[119538,.5],[119539,1],[136615,1],[136616,1.3],[153692,1.3],[153693,1.7],[170769,1.7],[170770,2],[180000,2]])eq(bonusPsuMultiplier(price),multi);
 const t=bonusPsu({});eq(t.price,180000);eq(t.shares,400);eq(t.gross,7200);
 eq(bonusPsu({psuEnabled:false}).shares,0);eq(bonusPsu({psuPrice:119539}).shares,200);
});
test('PSU pays 2028–2030 only, uses incremental combined tax, and never counts unpaid awards or repeats net cash',()=>{
 const {bonusTimeline,bonusPsu,bonusTax,bonusCalc}=make();const p={baseSalary:6000,years:{},psuPrice:180000};
 const rows=bonusTimeline(p);const baseline=bonusTimeline({...p,psuEnabled:false});eq(rows[0].psu.shares,0);eq(rows[4].psu.shares,0);
 eq(rows.reduce((a,t)=>a+t.psu.shares,0),400);eq(rows.reduce((a,t)=>a+t.psu.gross,0),bonusPsu(p).gross);
 const g=bonusCalc(p,2027),t=rows[1].psu;eq(t.tax,bonusTax(g.gross+t.gross,g.annualIns+t.insurance,0,0,0).total-g.final.total);
 for(let i=0;i<rows.length;i++){const r=rows[i];eq(r.liquid-baseline[i].liquid,r.psu.net);eq(r.psuHeld,rows.slice(0,i+1).reduce((sum,x)=>sum+x.psu.net,0));eq(r.psu.gross-r.psu.tax-r.psu.insurance,r.psu.net);eq(r.refund,baseline[i].refund)}
 assert.ok(rows[1].psu.net<rows[1].psu.gross);const late=bonusCalc(p,2029),latePsu=rows[3].psu;eq(latePsu.tax,bonusTax(late.gross+latePsu.gross,late.annualIns+latePsu.insurance,0,0,0).total-late.final.total);
});

test('2030 and 2031 payout assumptions use 300 trillion prior-year profit with the later 100 trillion threshold',()=>{
 const {bonusProfit,bonusMean,bonusCalc,bonusTimeline}=make();const p={baseSalary:6000,years:{}};
 eq(bonusProfit(p,2029),300);eq(bonusProfit(p,2030),300);eq(bonusMean(2029),0);eq(bonusMean(2030),0);
 const rows=bonusTimeline(p);eq(rows[3].grant.y,2029);eq(rows[4].grant.y,2030);
 assert.ok(rows[3].grant.special>0&&rows[4].grant.special>0);
 p.years[2029]={profit:99};eq(bonusCalc(p,2029).special,0);p.years[2029].profit=100;assert.ok(bonusCalc(p,2029).special>0);p.years[2029].profit='';eq(bonusProfit(p,2029),300);
 assert.match(code,/BONUS_REPORT_YEARS\.map/);
});

test('final annual table sums net available funds only once and keeps restricted stock separate',()=>{
 const {bonusTimeline,bonusAnnualSummary}=make();const p={baseSalary:6000,years:{},psuPrice:180000};
 const timeline=bonusTimeline(p),summary=bonusAnnualSummary(timeline);
 assert.equal(summary.length,7);eq(summary[0].year,2027);eq(summary[6].year,2033);
 let available=0,receivedStock=0,receivedCash=0;
 for(let i=0;i<summary.length;i++){
  const t=timeline[i],s=summary[i];
  available+=t.cash+t.fresh+t.refund+t.psu.net;receivedStock+=t.grant?.stock||0;receivedCash+=t.cash+t.refund+t.psu.net;
  eq(s.annualLiquid,t.liquid);eq(s.cumulativeLiquid,available);eq(s.locked,t.locked);eq(s.total,available+t.locked);eq(s.total,receivedStock+receivedCash);
 }
 eq(summary[6].locked,0);eq(summary[6].total,summary[6].cumulativeLiquid);
 const negative=bonusAnnualSummary([{pay:2027,liquid:100,locked:50},{pay:2028,liquid:-20,locked:30}]);eq(negative[1].cumulativeLiquid,80);eq(negative[1].total,110);
 assert.match(code,/id="bonusFinalTable"/);assert.match(code,/누적 총액/);
});
