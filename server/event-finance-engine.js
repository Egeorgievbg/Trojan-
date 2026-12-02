// All amounts are integer EUR cents. Positive balance means owes, negative means is owed.
const bad=m=>{throw Object.assign(new Error(m),{status:400});};
export const modes=['people','families','adults','weighted'];
export const expenseCategories=['lodging','transport','supplies','entertainment','other'];
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
const add=(a,b)=>{if(!Number.isSafeInteger(a+b)||a+b>1000000000)bad('Прекалено голяма сума.');return a+b;};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export function centsFromEUR(s){
 if(typeof s!=='string'||!/^\d{1,8}(?:\.\d{1,2})?$/.test(s))bad('Невалидна сума в евро.');
 const [a,b='']=s.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));if(!money(n))bad('Прекалено голяма сума.');return n;
}
export function allocate(cents,weights){
 if(!money(cents)||!Array.isArray(weights)||!weights.length||new Set(weights.map(x=>x.id)).size!==weights.length||weights.some(x=>typeof x.id!=='string'||!Number.isSafeInteger(x.weight)||x.weight<0))bad('Невалидно разпределение.');
 const total=weights.reduce((s,x)=>s+BigInt(x.weight),0n);
 if(total===0n){if(cents===0)return Object.fromEntries(weights.map(x=>[x.id,0]));bad('Няма участници за разпределяне.');}
 const rows=weights.map(x=>{const n=BigInt(cents)*BigInt(x.weight);return {id:x.id,cents:Number(n/total),remainder:n%total};});
 const left=cents-rows.reduce((s,x)=>s+x.cents,0);
 rows.sort((a,b)=>a.remainder===b.remainder?cmp(a.id,b.id):a.remainder>b.remainder?-1:1);
 for(let i=0;i<left;i++)rows[i].cents++;
 return Object.fromEntries(rows.sort((a,b)=>cmp(a.id,b.id)).map(x=>[x.id,x.cents]));
}
const snapshot=families=>families.filter(f=>!f.archived&&f.adults+f.children>0).map(f=>({id:f.id,adults:f.adults,children:f.children})).sort((a,b)=>cmp(a.id,b.id));
function weightsFor(p,category){
 const r=own(p.rules||{},category)?p.rules[category]:null,mode=r?.mode||p.mode;
 return p.families.map(f=>({id:f.id,weight:r&&!r.eligible.includes(f.id)?0:mode==='families'?1:mode==='people'?f.adults+f.children:mode==='adults'?f.adults:f.adults*10000+f.children*p.childBps}));
}
export function normalizePolicy(b,families,categories){
 if(!modes.includes(b?.mode)||!Number.isSafeInteger(b.childBps)||b.childBps<0||b.childBps>10000||!money(b.budgetCents)||!money(b.reserveCents)||b.reserveCents>b.budgetCents)bad('Невалидна финансова политика.');
 const active=snapshot(families);if(!active.length)bad('Няма активни семейства.');
 const rules={};
 for(const [category,r] of Object.entries(b.rules||{})){
  if(!categories.includes(category)||!modes.includes(r?.mode)||!Array.isArray(r.eligible)||!r.eligible.length||new Set(r.eligible).size!==r.eligible.length||r.eligible.some(id=>!active.some(f=>f.id===id)))bad('Невалидно правило за категория.');
  rules[category]={mode:r.mode,eligible:[...r.eligible].sort(cmp)};
 }
 const p={mode:b.mode,childBps:b.childBps,budgetCents:b.budgetCents,reserveCents:b.reserveCents,families:active,rules};
 for(const category of ['default',...categories])allocate(1,weightsFor(p,category));
 return p;
}
export function policyIsCurrent(p,families){
 return JSON.stringify(snapshot(families))===JSON.stringify(p.families.map(f=>({id:f.id,adults:f.adults,children:f.children})).sort((a,b)=>cmp(a.id,b.id)));
}
export function normalizeFinancialEntry(b){
 const str=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))bad('Невалиден текст.');return v.trim();};
 if(!['expense','transfer','credit'].includes(b?.kind)||!money(b.cents)||!b.cents||b.separate!==true)bad('Невалидна транзакция или липсва потвърждение за отделен запис.');
 const date=str(b.date,10,true);const d=new Date(date+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)bad('Невалидна дата.');
 const base={kind:b.kind,cents:b.cents,date,reference:str(b.reference??'',160,true),note:str(b.note??'',250)};
 if(b.kind==='expense'){if(!expenseCategories.includes(b.category))bad('Невалидна категория.');return {...base,category:'other:'+b.category};}
 if(b.kind==='transfer')return {...base,toHouseholdId:str(b.toHouseholdId,64,true)};
 return {...base,contributionId:str(b.contributionId,100,true)};
}
export function calculateFinance({families,purchases=[],entries=[],policy=null,procurement=null}){
 const all=new Map(families.map(f=>[f.id,{id:f.id,title:f.title,archived:!!f.archived,adults:f.adults,children:f.children,shareCents:0,paidCents:0,creditCents:0,outgoingCents:0,incomingCents:0,balanceCents:null}]));
 const family=id=>{const f=all.get(id);if(!f)bad('Липсва семейство за транзакция.');return f;};
 const categoryTotals=new Map(),dayTotals=new Map(),mealTotals=new Map(),ids=new Set(),creditKeys=new Set();
 const inc=(map,k,n)=>map.set(k,add(map.get(k)||0,n));
 let cashCents=0,creditCents=0,pendingCents=0,transfersCents=0;
 function charge(x,category,kind){
  if(!money(x.cents))bad('Невалидна сума.');
  const f=family(x.householdId);
  if(kind==='credit'){creditCents=add(creditCents,x.cents);f.creditCents=add(f.creditCents,x.cents);}
  else{cashCents=add(cashCents,x.cents);f.paidCents=add(f.paidCents,x.cents);}
  inc(categoryTotals,category,x.cents);inc(dayTotals,x.date||'unassigned',x.cents);
  const split=Array.isArray(x.mealWeights)&&x.mealWeights.length?allocate(x.cents,x.mealWeights):{unassigned:x.cents};
  for(const [k,n] of Object.entries(split))inc(mealTotals,k,n);
 }
 for(const x of purchases){
  if(x.voided||x.kind!=='purchase')continue;
  if(ids.has('purchase:'+x.id))bad('Дублирана покупка.');ids.add('purchase:'+x.id);
  charge(x,'purchase:'+(x.category||'unassigned'),'purchase');
 }
 for(const x of entries){
  if(ids.has('entry:'+x.id))bad('Дублирана транзакция.');ids.add('entry:'+x.id);
  if(!money(x.cents)||!x.cents)bad('Невалидна транзакция.');
  if(x.status==='pending'){if(x.kind!=='transfer')pendingCents=add(pendingCents,x.cents);continue;}
  if(x.status!=='approved')continue;
  if(x.kind==='expense')charge(x,x.category,'expense');
  else if(x.kind==='credit'){
   const k=JSON.stringify([x.householdId,x.contributionId]);if(creditKeys.has(k))bad('Дублирана стойност на принос.');creditKeys.add(k);
   charge(x,'contribution','credit');
  }else if(x.kind==='transfer'){
   if(x.householdId===x.toHouseholdId)bad('Невалиден превод.');
   const a=family(x.householdId),b=family(x.toHouseholdId);a.outgoingCents=add(a.outgoingCents,x.cents);b.incomingCents=add(b.incomingCents,x.cents);transfersCents=add(transfersCents,x.cents);
  }else bad('Невалиден тип транзакция.');
 }
 const economicCents=add(cashCents,creditCents),remainingCents=procurement?centsFromEUR(procurement.remainingEstimateEUR):null;
 const forecastCents=remainingCents===null?null:add(economicCents,remainingCents);
 const current=policy?policyIsCurrent(policy,families):false;
 let reason=!policy?'policy-required':!current?'membership-changed':null;
 const allocations=[];
 if(policy&&!reason){
  for(const [category,cents] of categoryTotals){
   const w=weightsFor(policy,category);
   if(cents>0&&!w.some(x=>x.weight>0)){reason='category-without-participants';break;}
   allocations.push({shares:allocate(cents,w)});
  }
  if(!reason){
   for(const a of allocations)for(const [id,n] of Object.entries(a.shares))family(id).shareCents=add(family(id).shareCents,n);
   for(const f of all.values())f.balanceCents=f.shareCents-f.paidCents-f.creditCents-f.outgoingCents+f.incomingCents;
  }
 }
 const balances=[...all.values()];
 if(!reason&&balances.reduce((s,f)=>s+f.balanceCents,0)!==0)bad('Разплащането не се балансира.');
 return {cashCents,creditCents,economicCents,pendingCents,transfersCents,remainingCents,forecastCents,grossPlanCents:procurement?centsFromEUR(procurement.grossEstimateEUR):null,
 approvedBudgetCents:policy?.budgetCents??null,reserveCents:policy?.reserveCents??null,forecastWithReserveCents:forecastCents===null||!policy?null:add(forecastCents,policy.reserveCents),
 varianceCents:forecastCents===null||!policy?null:forecastCents+policy.reserveCents-policy.budgetCents,
 categories:[...categoryTotals].map(([category,cents])=>({category,cents})),days:[...dayTotals].map(([day,cents])=>({day,cents})),meals:[...mealTotals].map(([meal,cents])=>({meal,cents})),balances,reason,suggestions:reason?[]:settle(balances),
 budgetIllustration:policy&&!reason?allocate(policy.budgetCents,weightsFor(policy,'default')):null};
}
// Greedy largest debtor/creditor: at most n-1 transfers, not globally minimal in all cases.
export function settle(balances){
 const debt=balances.filter(f=>f.balanceCents>0).map(f=>({id:f.id,n:f.balanceCents}));
 const credit=balances.filter(f=>f.balanceCents<0).map(f=>({id:f.id,n:-f.balanceCents})),out=[];
 const order=(a,b)=>b.n-a.n||cmp(a.id,b.id);
 while(debt.length&&credit.length){debt.sort(order);credit.sort(order);const a=debt[0],b=credit[0],n=Math.min(a.n,b.n);out.push({from:a.id,to:b.id,cents:n});a.n-=n;b.n-=n;if(!a.n)debt.shift();if(!b.n)credit.shift();}
 if(debt.length||credit.length)bad('Небалансирани плащания.');return out;
}

// Historical approved credit is never silently erased. A changed or withdrawn
// conversion blocks settlement and economic forecast until explicitly reviewed.
const semanticJSON=v=>Array.isArray(v)?v.map(semanticJSON):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort(cmp).map(k=>[k,semanticJSON(v[k])])):v;
export function creditsNeedingReview(entries,mappings){
 return entries.filter(e=>e.kind==='credit'&&e.status==='approved').filter(e=>{
  const before=e.contribution_snapshot;
  const now=mappings.find(m=>m.household_id===e.household_id&&m.contribution_id===e.contribution_id&&['delivered','used'].includes(m.stage));
  if(!before||!now)return true;
  return ['household_id','contribution_id','target_kind','target_id','amount','unit','proposal'].some(k=>JSON.stringify(semanticJSON(before[k]))!==JSON.stringify(semanticJSON(now[k])));
 }).map(e=>e.id);
}
export function guardCreditSettlement(calculation,reviewIds){
 if(!reviewIds.length)return {...calculation,creditReviewCount:0};
 return {...calculation,creditReviewCount:reviewIds.length,reason:'credit-review-required',forecastCents:null,forecastWithReserveCents:null,varianceCents:null,budgetIllustration:null,
  balances:calculation.balances.map(b=>({...b,balanceCents:null})),suggestions:[]};
}
