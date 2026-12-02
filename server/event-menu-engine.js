// Event OS: whole canonical units per batch; never infer per-person weights.
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const id=k=>typeof k==='string'&&/^[a-f0-9]{32}$/.test(k);
const int=(v,min=0,max=100000000)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const positive=v=>int(v,1);
const ratio=s=>{
 if(typeof s!=='string'||!/^\d{1,8}(?:\.\d{1,6})?$/.test(s))fail('Невалидна десетична стойност.');
 const [a,b='']=s.split('.');return [BigInt(a+b),10n**BigInt(b.length)];
};
const cents=n=>(n+5000n)/10000n;
const money=n=>String(n/100n)+'.'+String(n%100n).padStart(2,'0');
export function calculatePlan(p){
 const cards=obj(p.cards),products=obj(p.products),totals=new Map(),seen=new Set(),cardLines=new Set();
 if(!Array.isArray(p.ingredients)||p.ingredients.length>10000||Object.keys(cards).length>300||Object.keys(products).length>500)fail('Невалиден каталог.');
 for(const [k,r] of Object.entries(cards))if(!id(k)||typeof r?.title!=='string'||!r.title.trim()||r.title.length>180)fail('Невалидна рецепта.');
 for(const l of p.ingredients){
  if(!own(cards,l?.recipe_id)||!own(products,l?.product_id)||!positive(l.quantity))fail('Невалидна съставка.');
  const key=l.recipe_id+':'+l.product_id;if(seen.has(key))fail('Дублирана съставка.');seen.add(key);cardLines.add(l.recipe_id);
  const q=(totals.get(l.product_id)||0)+l.quantity;if(!int(q))fail('Прекалено голямо количество.');totals.set(l.product_id,q);
 }
 if(Object.keys(cards).some(k=>!cardLines.has(k)))fail('Рецепта без съставки.');
 let baseMicros=0n;const shopping=[];
 for(const [k,v] of Object.entries(products)){
  if(!id(k)||typeof v?.title!=='string'||!v.title.trim()||v.title.length>180||!positive(v.pack_quantity)||!['g','ml','piece'].includes(v.unit))fail('Невалиден продукт.');
  const unitScale={'кг':['g',1000],'л':['ml',1000],'г':['g',1],'мл':['ml',1],'бр.':['piece',1]}[v.source_unit];
  if(!unitScale||unitScale[0]!==v.unit)fail('Несъвместима мерна единица.');
  const [price,den]=ratio(v.price_eur_per_source_unit),required=totals.get(k)||0,packs=Math.ceil(required/v.pack_quantity),buy=packs*v.pack_quantity;
  if(!int(buy))fail('Прекалено голяма покупка.');
  const divisor=den*BigInt(unitScale[1]),numerator=BigInt(buy)*price*1000000n,cost=(numerator+divisor/2n)/divisor;
  baseMicros+=cost;shopping.push({id:k,required,packs,buy,estimatedEUR:money(cents(cost))});
 }
 const [reserve,den]=ratio(p.budget_policy?.reserve_fraction);if(reserve>den)fail('Невалиден резерв.');
 return {shopping,baseEUR:money(cents(baseMicros)),totalEUR:money(cents((baseMicros*(den+reserve)+den/2n)/den))};
}
export function normalizeOperation(input){
 const op=obj(input);if(!id(op.recipeId)||!['scale','quantity','remove','copy','publish-recipe'].includes(op.kind))fail('Невалидна промяна.');
 const r={kind:op.kind,recipeId:op.recipeId};
 if(op.kind==='scale'){if(!int(op.percent,1,1000))fail('Мащабът трябва да е 1–1000%.');r.percent=op.percent;}
 if(op.kind==='quantity'){if(!id(op.productId)||!positive(op.quantity))fail('Невалидно количество.');r.productId=op.productId;r.quantity=op.quantity;}
 if(op.kind==='copy'){if(typeof op.slot!=='string'||op.slot.length>32)fail('Невалидно хранене.');r.slot=op.slot;}
 if(op.kind==='publish-recipe'){
  if(op.shareReviewed!==true||typeof op.instructions!=='string'||!op.instructions.trim()||op.instructions.trim().length>2000||typeof op.yield!=='string'||op.yield.trim().length>250)fail('Прегледай и попълни инструкциите за общо публикуване.');
  r.instructions=op.instructions.trim();r.yield=op.yield.trim();r.shareReviewed=true;
 }
 return r;
}
export function applyOperation(payload,input,slots,newId){
 const op=normalizeOperation(input),p=JSON.parse(JSON.stringify(payload));
 calculatePlan(p);
 if(!own(p.cards,op.recipeId))fail('Рецептата липсва.');
 const card=p.cards[op.recipeId],allowed=new Set(slots.map(s=>s.id));
 if(op.kind==='publish-recipe'){
  card.public_instructions=op.instructions;card.public_yield=op.yield;card.reviewed=true;
 }else if(op.kind==='quantity'){
  const line=p.ingredients.find(l=>l.recipe_id===op.recipeId&&l.product_id===op.productId);
  if(!line)fail('Съставката липсва.');line.quantity=op.quantity;
 }else if(op.kind==='scale'){
  for(const l of p.ingredients.filter(l=>l.recipe_id===op.recipeId)){
   const n=(BigInt(l.quantity)*BigInt(op.percent)+99n)/100n;
   if(n>100000000n)fail('Прекалено голямо количество.');l.quantity=Number(n);
  }
 }else if(op.kind==='remove'){
  delete p.cards[op.recipeId];p.ingredients=p.ingredients.filter(l=>l.recipe_id!==op.recipeId);
 }else{
  if(!allowed.has(op.slot)||!id(newId)||own(p.cards,newId))fail('Невалидно копиране.');
  p.cards[newId]={...card,slot:op.slot,reviewed:false};
  p.ingredients.push(...p.ingredients.filter(l=>l.recipe_id===op.recipeId).map(l=>({...l,recipe_id:newId})));
 }
 if(!['remove','publish-recipe'].includes(op.kind))p.cards[op.kind==='copy'?newId:op.recipeId].reviewed=false;
 for(const slot of allowed)if(!Object.values(p.cards).some(r=>r.slot===slot))fail('Хранене не може да остане без рецепта.');
 p.coverage_review_required=true;
 const c=calculatePlan(p);p.summary={...p.summary,cards:Object.keys(p.cards).length,ingredients:p.ingredients.length,base_eur:c.baseEUR,total_eur:c.totalEUR};
 return p;
}
export function validateActivation(p,slots,members,{requireRevisionBindings=false}={}){
 if(p?.schema_version!==1||p.status!=='draft')fail('Невалидна версия.');
 const allowed=new Set(slots.map(s=>s.id));
 if(Object.keys(obj(p.meals)).length!==allowed.size||[...allowed].some(k=>!own(p.meals,k)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.meals[k]?.time||'')||!Object.values(obj(p.cards)).some(r=>r.slot===k)))fail('Липсва хранене или час.');
 if(Object.values(obj(p.cards)).some(r=>r.slot!=='common'&&!allowed.has(r.slot)))fail('Невалиден слот.');
 const bindings=Object.entries(obj(p.member_bindings)),refs=obj(p.member_references),coverage=obj(p.coverage),households=obj(p.member_binding_households);
 const stableHouseholds=Object.hasOwn(p,'member_binding_households'),stableRevisions=Object.hasOwn(p,'member_binding_revisions'),revisions=obj(p.member_binding_revisions);
 if(requireRevisionBindings&&(!stableHouseholds||!stableRevisions))fail('Необходими са проверени връзки към домакинствата и актуалните ревизии на анкетите.');
 if(stableRevisions&&(!stableHouseholds||Object.keys(revisions).length!==members.length||bindings.some(([k])=>!Number.isSafeInteger(revisions[k])||revisions[k]<1)))fail('Невалидни ревизии на анкетите.');
 if(stableHouseholds&&(Object.keys(households).length!==members.length||bindings.some(([k])=>typeof households[k]!=='string'||!households[k])))fail('Непълни връзки към домакинствата.');
 if(!members.length||bindings.length!==members.length||Object.keys(refs).length!==members.length||Object.keys(coverage).length!==members.length||new Set(bindings.map(([,v])=>v)).size!==members.length)fail('Непълни индивидуални връзки.');
 const norm=s=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
 for(const m of members){
  const pair=bindings.find(([,v])=>v===m.id),key=pair?.[0],ref=refs[key];
  if(!ref||norm(ref.name)!==norm(m.name)||ref.child!==m.child||(stableHouseholds?households[key]!==m.householdId:(m.family&&norm(ref.family)!==norm(m.family)))||(stableRevisions&&revisions[key]!==m.surveyRevision)||!own(coverage,key)||!Array.isArray(ref.meals)||!Array.isArray(m.meals)||ref.meals.length!==m.meals.length||!m.meals.every(s=>ref.meals.includes(s))||ref.meals.some(s=>!allowed.has(s)||typeof coverage[key]?.[s]!=='string'||!coverage[key][s].trim()))fail('Индивидуалното меню не съвпада с актуалното присъствие.');
 }
 return calculatePlan(p);
}
