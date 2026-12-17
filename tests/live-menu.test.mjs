import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const parseCsvLine=line=>{
 const cells=[];let value='',quoted=false;
 for(let i=0;i<line.length;i++){
  const char=line[i];
  if(char==='"'&&quoted&&line[i+1]==='"'){value+='"';i++;}
  else if(char==='"')quoted=!quoted;
  else if(char===';'&&!quoted){cells.push(value);value='';}
  else value+=char;
 }
 cells.push(value);return cells;
};
async function readPlan(){
 const html=await readFile(new URL('public/menu/index.html',root),'utf8');
 const match=html.match(/<script type="application\/json" id="plan-data">([\s\S]*?)<\/script>/);
 assert.ok(match,'public menu data exists');
 return {html,data:JSON.parse(match[1])};
}
test('live menu maps nine shared meals and two snack ideas to 14 guests',async()=>{
 const {html,data}=await readPlan();
 const panels=[...html.matchAll(/<section class="day-panel" data-day="([^"]+)"[\s\S]*?(?=<section class="day-panel"|<p class="helper">Изображенията)/g)];
 assert.deepEqual(panels.map(m=>m[1]),['31','01','02','03']);
 for(const p of panels)assert.deepEqual([...p[0].matchAll(/<h4>(.*?)<\/h4>/g)].map(m=>m[1]),['Сутрин','Обяд','Следобед','Вечер']);
 assert.equal((html.match(/class="dish-card"/g)||[]).length,30);
 assert.match(html,/href="\/#survey"/);assert.doesNotMatch(html,/trojan-event-os-demo|submitted_revision|family-evgeni|_vercel_share/);
 assert.equal(data.dishes.length,30);assert.equal(data.meals.length,9);assert.equal(data.approvalStatus,'approved');
 assert.equal(data.budget.status,'estimated');assert.equal(data.budget.guests,14);assert.equal(data.budget.adults,8);assert.equal(data.budget.children,6);
 assert.equal(data.budget.menuSlots,9);assert.equal(data.budget.afternoonSnackIdeas,2);assert.equal(data.budget.pendingDishCount,0);assert.deepEqual(data.budget.pendingDishIds,[]);
 assert.ok(data.meals.every(meal=>meal.serviceType==='Общо хранене'&&meal.portions===14));
 assert.match(html,/9 планирани общи сервирания — включително посрещането на 31 декември — \+ 2 идеи за следобедна закуска/);
 assert.match(html,/Балканско плато: питка, луканка, сирене и лютеница/);assert.ok(data.dishes.every(dish=>dish.title!=='Сандвичи със сирене'));
 assert.match(html,/<strong>14<\/strong><span>гости · 8 възрастни, 6 деца/);assert.doesNotMatch(html,/97,28|24,32/);
 for(const dish of data.dishes){
  assert.ok(dish.title);assert.ok(Array.isArray(dish.ingredients));assert.equal(dish.portionPending,false);
  assert.ok(dish.ingredients.length>0,`${dish.id} has ingredients`);
  for(const ingredient of dish.ingredients){assert.ok(Number.isFinite(ingredient.quantity)&&ingredient.quantity>0,`${dish.id}/${ingredient.title} has a quantity`);assert.ok(ingredient.unit);}
 }
 for(const match of html.matchAll(/src="(\/food\/[^"?]+)"/g))await access(new URL('public'+match[1],root));
 const home=await readFile(new URL('public/home.js',root),'utf8');assert.match(home,/href="\/menu\/"/);assert.match(home,/data-action="family"/);
});
test('purchase budget, CSV, reserve, and family shares use the full recipe set',async()=>{
 const {data,html}=await readPlan();
 const proof=JSON.parse(await readFile(new URL('public/menu/budget-proof.json',root),'utf8'));
 assert.equal(proof.budgetStatus,'estimated');assert.equal(proof.guestCount,14);assert.equal(proof.adultCount,8);assert.equal(proof.childCount,6);
 assert.equal(proof.menuSlots,9);assert.equal(proof.afternoonSnackIdeas,2);assert.equal(proof.quantifiedDishes,30);assert.equal(proof.pendingDishCount,0);
 assert.equal(data.items.length,49);assert.equal(data.items.filter(i=>i.category==='Алкохол по избор').length,3);
 const included=data.items.filter(i=>i.category!=='Алкохол по избор');
 const needInPurchaseUnit=item=>item.requiredUnit===item.purchaseUnit||((item.requiredUnit==='бр'||item.requiredUnit==='бр.')&&(item.purchaseUnit==='бр'||item.purchaseUnit==='бр.'))?item.requiredQuantity:item.requiredUnit==='g'&&item.purchaseUnit==='kg'?item.requiredQuantity/1000:item.requiredUnit==='ml'&&item.purchaseUnit==='l'?item.requiredQuantity/1000:NaN;
 assert.equal(included.length,46);assert.ok(included.every(i=>i.priceCents>0&&i.requiredQuantity>0&&i.purchaseQuantity+1e-6>=needInPurchaseUnit(i)&&i.remainingQuantity>=0&&i.url));
 assert.equal(data.budget.foodSubtotalCents+data.budget.drinkSubtotalCents+data.budget.supplySubtotalCents,data.budget.subtotalCents);
 assert.equal(data.budget.subtotalCents+data.budget.reserveCents,data.budget.totalCents);assert.equal(data.budget.totalCents,24340);
 assert.equal(data.budget.familySharesCents.reduce((a,b)=>a+b,0),data.budget.totalCents);assert.deepEqual(data.budget.familySharesCents,[6085,6085,6085,6085]);
 assert.equal(data.budget.noContributionsDeducted,true);assert.equal(data.budget.checkedAt,'2026-12-17');
 assert.equal(data.budget.optionalAlcoholCents,data.items.filter(i=>i.category==='Алкохол по избор').reduce((a,i)=>a+i.priceCents,0));
 assert.ok(data.items.find(i=>i.name==='Свински врат на скара').conditions.includes('BILLA Card; без карта 8,65 €/кг'));
 assert.match(data.items.find(i=>i.name==='Свински врат на скара').validity,/17–22\.12\.2026/);
 assert.equal(data.scenarios.length,1);assert.equal(data.scenarios[0].includedInSubtotal,false);assert.equal(data.scenarios[0].maximumKg,2.7);
 assert.match(data.scenarios[0].note,/заместват детската порция/);
 const csv=(await readFile(new URL('public/menu/budget-estimate.csv',root),'utf8')).replace(/^\uFEFF/,'');
 const rows=csv.trim().split(/\r?\n/).map(parseCsvLine);
 assert.equal(rows[0][0],'Статус');assert.equal(rows.filter(row=>row[0]==='Включено · основен план').length,46);
 assert.equal(rows.filter(row=>row[0]==='Опционално · алкохол').length,3);assert.ok(rows.some(row=>row[0]==='Алтернатива · не е в сумата'));
 assert.match(csv,/243,40/);assert.match(csv,/60,85/);assert.match(csv,/17\.12\.2026/);assert.match(data.budget.priceBasis,/31\.12\.2026–03\.01\.2027/);
 assert.doesNotMatch(csv,/97,28|24,32/);assert.match(html,/offers\.html#flyers/);assert.match(html,/Цените са ориентир към 17\.12\.2026/);
});
test('brochure page keeps visible links, current conditions, and date limits',async()=>{
 const page=await readFile(new URL('public/offers.html',root),'utf8');
 const script=await readFile(new URL('public/offers.js',root),'utf8');
 assert.match(page,/Плановата сметка за 14 гости е в менюто/);assert.doesNotMatch(page,/бюджетът се преизчисляват/);
 assert.match(page,/id="flyers"/);assert.match(page,/Kaufland|Lidl|METRO|BILLA/);
 assert.match(script,/function visibleInMode/);assert.match(script,/product\.slice\(6\)\.filter/);assert.match(script,/Карта METRO|BILLA Card|без карта/);
 assert.match(script,/14 гости/);
});
