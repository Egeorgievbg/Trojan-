import {calculatePlan} from './event-menu-engine.js';
const bad=m=>{throw Object.assign(new Error(m),{status:400});};
export const productId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
export const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const pos=(x,max=100000000)=>Number.isSafeInteger(x)&&x>0&&x<=max;
const units=new Set(['g','ml','piece']);
const txt=(x,max,required=false)=>{if(typeof x!=='string'||x.trim().length>max||(required&&!x.trim()))bad('Невалиден текст.');return x.trim();};
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)bad('Невалидна обща сума.');return n;};
const eur=n=>String(n/100n)+'.'+String(n%100n).padStart(2,'0');
const cents=n=>(n+5000n)/10000n;
function costMicros(p,q){
 const s=p.price_eur_per_source_unit;if(typeof s!=='string'||!/^\d{1,8}(?:\.\d{1,6})?$/.test(s))bad('Невалидна цена.');
 const [a,b='']=s.split('.'),div=10n**BigInt(b.length)*(['кг','л'].includes(p.source_unit)?1000n:1n);
 return (BigInt(q)*BigInt(a+b)*1000000n+div/2n)/div;
}
export function normalizeSupply(b,p){
 if(!uuid(b?.id)||!productId(b.productId)||!Object.hasOwn(p.products,b.productId)||!['purchase','stock'].includes(b.kind)||!pos(b.quantity))bad('Невалиден запис.');
 const item=p.products[b.productId];
 if(b.unit!==item.unit)bad('Мерната единица не съвпада.');
 const cost=b.costCents;
 if(!Number.isSafeInteger(cost)||cost<0||cost>100000000||(b.kind==='stock'&&cost!==0))bad('Невалидна цена.');
 if(typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date))bad('Невалидна дата.');
 const date=new Date(b.date+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==b.date)bad('Невалидна дата.');
 if(b.separate!==true)bad('Потвърди, че количеството не е записано другаде.');
 return {id:b.id,productId:b.productId,unit:item.unit,kind:b.kind,quantity:b.quantity,costCents:cost,date:b.date,store:txt(b.store??'',100,b.kind==='purchase'),payer:txt(b.payer??'',100,b.kind==='purchase'),note:txt(b.note??'',250)};
}
export function normalizeMapping(b,p,proposal){
 if(!proposal||!['product','recipe'].includes(b?.targetKind)||!productId(b.targetId)||!['approved','delivered','used'].includes(b.stage))bad('Невалидно съпоставяне.');
 if(b.separate!==true)bad('Потвърди, че приносът не е записан като покупка или наличност.');
 const note=txt(b.note,250,true);
 if(b.targetKind==='recipe'){
  if(!Object.hasOwn(p.cards,b.targetId)||p.cards[b.targetId].slot!==proposal.mealId||!pos(b.amount,10000))bad('Избери рецепта за същото хранене и част от партидата (1–10000).');
 }else{
  const v=p.products[b.targetId];
  if(!v||!pos(b.amount)||b.unit!==v.unit)bad('Невалидно количество или единица.');
  const known={kg:['g',1000],g:['g',1],l:['ml',1000],ml:['ml',1],item:['piece',1]}[proposal.unit];
  if(known&&known[0]===v.unit&&Number(proposal.quantity)*known[1]!==b.amount)bad('Количеството не съвпада с одобрения принос.');
 }
 return {targetKind:b.targetKind,targetId:b.targetId,amount:b.amount,unit:b.targetKind==='recipe'?'bps':p.products[b.targetId].unit,stage:b.stage,note};
}
// Only mappings joined to exact current approvals and active version enter here.
export function calculateProcurement(p,entries=[],mappings=[]){
 const gross=calculatePlan(p),byProduct=new Map(),recipeBps=new Map(),seen=new Set(),warnings=[];
 for(const x of gross.shopping)byProduct.set(x.id,{gross:x.required,prepared:0,contributed:0,delivered:0,purchased:0,stock:0,actualCents:0});
 for(const m of mappings){
  const k=JSON.stringify([m.household_id,m.contribution_id]);if(seen.has(k))bad('Дублиран принос.');seen.add(k);
  if(!['approved','delivered','used'].includes(m.stage))bad('Невалиден статус.');
  if(m.target_kind==='recipe'){
   if(!Object.hasOwn(p.cards,m.target_id)||m.unit!=='bps'||!pos(m.amount,10000))bad('Невалидна рецептурна връзка.');
   recipeBps.set(m.target_id,add(recipeBps.get(m.target_id)||0,m.amount));
  }else if(m.target_kind==='product'){
   const v=byProduct.get(m.target_id);
   if(!v||p.products[m.target_id].unit!==m.unit||!pos(m.amount))bad('Невалидна продуктова връзка.');
   v.contributed=add(v.contributed,m.amount);if(m.stage!=='approved')v.delivered=add(v.delivered,m.amount);
  }else bad('Невалиден вид принос.');
 }
 for(const [id,bps] of recipeBps)if(bps>10000)warnings.push({type:'prepared-surplus',recipeId:id,excessBps:bps-10000});
 for(const l of p.ingredients){const v=byProduct.get(l.product_id);v.prepared=add(v.prepared,Number(BigInt(l.quantity)*BigInt(Math.min(10000,recipeBps.get(l.recipe_id)||0))/10000n));}
 let actual=0;const orphaned=[];
 for(const x of entries){
  if(x.voided_at)continue;if(seen.has('entry:'+x.id))bad('Дублиран запис.');seen.add('entry:'+x.id);
  if(!['stock','purchase'].includes(x.kind)||!pos(x.quantity)||!units.has(x.unit)||!Number.isSafeInteger(x.cost_cents)||x.cost_cents<0||(x.kind==='stock'&&x.cost_cents!==0))bad('Невалиден запис за доставка.');
  if(x.kind==='purchase')actual=add(actual,x.cost_cents);
  const v=byProduct.get(x.product_id);
  if(!v||p.products[x.product_id].unit!==x.unit){orphaned.push({id:x.id,productId:x.product_id});continue;}
  if(x.kind==='purchase'){v.purchased=add(v.purchased,x.quantity);v.actualCents=add(v.actualCents,x.cost_cents);}else v.stock=add(v.stock,x.quantity);
 }
 let remainingMicros=0n;const items=[];
 for(const [id,v] of byProduct){
  const product=p.products[id],required=v.gross-v.prepared,covered=add(add(v.contributed,v.purchased),v.stock),remaining=Math.max(0,required-covered),excess=Math.max(0,covered-required),packs=Math.ceil(remaining/product.pack_quantity),buy=packs*product.pack_quantity;
  const cost=costMicros(product,buy);remainingMicros+=cost;
  items.push({id,title:product.title,category:product.category,unit:product.unit,packQuantity:product.pack_quantity,pricePerSourceUnit:product.price_eur_per_source_unit,sourceUnit:product.source_unit,purchaseWindow:product.purchase_window||'',recipeIds:p.ingredients.filter(l=>l.product_id===id).map(l=>l.recipe_id),...v,required,remaining,excess,packs,buy,estimatedRemainingEUR:eur(cents(cost)),status:remaining===0?'covered':'remaining'});
 }
 return {items,warnings,orphaned,actualCents:actual,remainingEstimateEUR:eur(cents(remainingMicros)),grossEstimateEUR:gross.totalEUR};
}
