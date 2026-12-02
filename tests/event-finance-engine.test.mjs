import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allocate,normalizePolicy,normalizeFinancialEntry,calculateFinance,centsFromEUR,settle,creditsNeedingReview,guardCreditSettlement} from '../server/event-finance-engine.js';
const families=[{id:'a',title:'A',adults:2,children:2},{id:'b',title:'B',adults:2,children:1},{id:'c',title:'C',adults:2,children:1},{id:'d',title:'D',adults:2,children:2}];
const raw={mode:'weighted',childBps:6500,budgetCents:48501,reserveCents:4409,rules:{}};
const p=normalizePolicy(raw,families,['purchase:food','other:lodging','contribution']);
const purchase={id:'p',kind:'purchase',householdId:'a',cents:10000,category:'food',date:'2026-12-30',mealWeights:[{id:'dinner',weight:2},{id:'common',weight:1}]};
const expense={id:'e',kind:'expense',householdId:'b',cents:2000,category:'other:lodging',status:'approved'};
const credit={id:'c',kind:'credit',householdId:'c',cents:1000,contributionId:'one',status:'approved'};
const transfer={id:'t',kind:'transfer',householdId:'d',toHouseholdId:'a',cents:2000,status:'approved'};
test('largest remainder is exact and deterministic',()=>{
 assert.deepEqual(allocate(2,[{id:'b',weight:1},{id:'a',weight:1},{id:'c',weight:1}]),{a:1,b:1,c:0});
 assert.deepEqual(allocate(48501,[{id:'a',weight:33000},{id:'b',weight:26500},{id:'c',weight:26500},{id:'d',weight:33000}]),{a:13450,b:10801,c:10800,d:13450});
 assert.throws(()=>allocate(1,[{id:'a',weight:0}]));
 assert.equal(centsFromEUR('485.01'),48501);assert.throws(()=>centsFromEUR('1.001'));
});
test('cash, credits and transfers are distinct; balances conserve cents',()=>{
 const r=calculateFinance({families,purchases:[purchase,{...purchase,id:'void',voided:true}],entries:[expense,credit,transfer,{...expense,id:'pending',status:'pending'}],policy:p,procurement:{remainingEstimateEUR:'10.00',grossEstimateEUR:'485.01'}});
 assert.equal(r.cashCents,12000);assert.equal(r.creditCents,1000);assert.equal(r.economicCents,13000);assert.equal(r.transfersCents,2000);assert.equal(r.pendingCents,2000);assert.equal(r.forecastCents,14000);assert.equal(r.forecastWithReserveCents,18409);assert.equal(r.varianceCents,-30092);
 assert.equal(r.balances.reduce((s,f)=>s+f.balanceCents,0),0);
 assert.equal(r.balances.reduce((s,f)=>s+f.shareCents,0),13000);
 assert.equal(r.meals.reduce((s,f)=>s+f.cents,0),13000);
 const byId=Object.fromEntries(r.balances.map(f=>[f.id,f.balanceCents]));
 for(const t of r.suggestions){byId[t.from]-=t.cents;byId[t.to]+=t.cents;}
 assert.ok(Object.values(byId).every(x=>x===0));assert.ok(r.suggestions.length<=3);
 assert.throws(()=>calculateFinance({families,purchases:[purchase,purchase],policy:p}));
 assert.throws(()=>calculateFinance({families,entries:[credit,{...credit,id:'other'}],policy:p}));
});
test('approval, membership changes and category exclusions',()=>{
 assert.equal(calculateFinance({families,purchases:[purchase]}).reason,'policy-required');
 assert.equal(calculateFinance({families:[...families.slice(0,3),{...families[3],children:3}],purchases:[purchase],policy:p}).reason,'membership-changed');
 const q=normalizePolicy({...raw,mode:'families',rules:{'other:lodging':{mode:'adults',eligible:['a','b']}}},families,['other:lodging']);
 const r=calculateFinance({families,entries:[expense],policy:q});
 assert.deepEqual(r.balances.map(f=>f.shareCents),[1000,1000,0,0]);
 assert.equal(calculateFinance({families,entries:[{...transfer,status:'pending'}],policy:q}).transfersCents,0);
 assert.throws(()=>normalizePolicy({...raw,mode:'bad'},families,[]));
 assert.throws(()=>normalizePolicy({...raw,rules:{'other:lodging':{mode:'adults',eligible:['missing']}}},families,['other:lodging']));
});
test('validate transaction data',()=>{
 const x={kind:'expense',category:'lodging',cents:123,date:'2026-12-31',reference:'fixture receipt',separate:true};
 assert.equal(normalizeFinancialEntry(x).category,'other:lodging');
 assert.throws(()=>normalizeFinancialEntry({...x,separate:false}));
 assert.throws(()=>normalizeFinancialEntry({...x,date:'2026-02-30'}));
 assert.throws(()=>normalizeFinancialEntry({...x,cents:1.5}));
 assert.throws(()=>normalizeFinancialEntry({...x,reference:''}));
 assert.throws(()=>settle([{id:'a',balanceCents:1}]));
});

test('historical credits retain recorded value but changed conversion blocks forecast and settlement',()=>{
 const snapshot={household_id:'c',contribution_id:'one',target_kind:'product',target_id:'fixture',amount:500,unit:'g',proposal:{id:'one',quantity:1},stage:'delivered',revision:1,plan_version_id:1};
 const row={id:'c',kind:'credit',status:'approved',household_id:'c',contribution_id:'one',contribution_snapshot:snapshot};
 assert.deepEqual(creditsNeedingReview([row],[snapshot]),[]);
 assert.deepEqual(creditsNeedingReview([row],[{...snapshot,stage:'used',revision:2,plan_version_id:2,proposal:{quantity:1,id:'one'}}]),[]);
 for(const mapping of [[],[{...snapshot,amount:600}],[{...snapshot,target_id:'other'}],[{...snapshot,proposal:{id:'one',quantity:2}}],[{...snapshot,stage:'approved'}]])assert.deepEqual(creditsNeedingReview([row],mapping),['c']);
 assert.deepEqual(creditsNeedingReview([{...row,status:'voided'}],[]),[]);
 const calculation=calculateFinance({families,purchases:[purchase],entries:[credit],policy:p,procurement:{remainingEstimateEUR:'10.00',grossEstimateEUR:'485.01'}});
 const blocked=guardCreditSettlement(calculation,['c']);
 assert.equal(blocked.creditCents,1000);assert.equal(blocked.cashCents,10000);assert.equal(blocked.economicCents,11000);
 assert.equal(blocked.reason,'credit-review-required');assert.equal(blocked.forecastCents,null);assert.equal(blocked.forecastWithReserveCents,null);assert.equal(blocked.varianceCents,null);
 assert.deepEqual(blocked.suggestions,[]);assert.ok(blocked.balances.every(x=>x.balanceCents===null));assert.equal(blocked.creditReviewCount,1);
 assert.equal(guardCreditSettlement(calculation,[]).forecastCents,calculation.forecastCents);
});
