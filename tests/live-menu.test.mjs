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
test('live menu has nine shared meal slots, vote links, and approved planning status',async()=>{
 const {html,data}=await readPlan();
 const panels=[...html.matchAll(/<section class="day-panel" data-day="([^"]+)"[\s\S]*?(?=<section class="day-panel"|<p class="helper">Изображенията)/g)];
 assert.deepEqual(panels.map(m=>m[1]),['31','01','02','03']);
 for(const p of panels)assert.deepEqual([...p[0].matchAll(/<h4>(.*?)<\/h4>/g)].map(m=>m[1]),['Сутрин','Обяд','Следобед','Вечер']);
 assert.equal((html.match(/class="dish-card"/g)||[]).length,30);
 assert.match(html,/href="\/#survey"/);assert.doesNotMatch(html,/trojan-event-os-demo|submitted_revision|family-evgeni|_vercel_share/);
 assert.equal(data.dishes.length,30);assert.equal(data.meals.length,9);assert.equal(data.approvalStatus,'approved');
 assert.match(html,/9 планирани общи сервирания — включително посрещането на 31 декември — \+ 2 идеи за следобедна закуска/);
 assert.match(html,/Питка\/хляб с луканка и лютеница/);assert.doesNotMatch(html,/Сандвичи със сирене/);
 assert.match(html,/общо 2 kg/);assert.match(html,/не влизат в базовата сметка/);
 assert.ok(data.dishes.some(dish=>dish.id==='02-dinner:kyufte'));
 assert.ok(data.dishes.some(dish=>dish.id==='31-dinner:fortune-banitsa'&&dish.portionPending));
 assert.ok(data.dishes.some(dish=>dish.id==='01-breakfast:eggs'));
 assert.ok(data.dishes.some(dish=>dish.id==='01-snack-proposed:cookies'));
 const pendingDishes=data.dishes.filter(dish=>dish.portionPending);assert.equal(pendingDishes.length,7);
 for(const dish of pendingDishes)for(const ingredient of dish.ingredients)assert.equal(Object.hasOwn(ingredient,'quantity'),false);
 assert.equal(data.budget.pendingDishCount,7);assert.equal(data.budget.guests,14);assert.equal(data.budget.households,4);
 assert.match(html,/количеството зависи от индивидуалния избор/);
 for(const dish of data.dishes){assert.ok(dish.title);assert.ok(Array.isArray(dish.ingredients));}
 for(const match of html.matchAll(/src="(\/food\/[^"?]+)"/g))await access(new URL('public'+match[1],root));
 const home=await readFile(new URL('public/home.js',root),'utf8');assert.match(home,/href="\/menu\/"/);assert.match(home,/data-action="family"/);
});
test('partial shopping list matches only recipes with known quantities',async()=>{
 const {data}=await readPlan();
 const aliases={'Свински врат':'Свински врат на скара','Кайма':'Кайма / кебапчета','Мляко':'Прясно мляко'};
 const totals=new Map();
 for(const dish of data.dishes.filter(row=>!row.portionPending))for(const ingredient of dish.ingredients){
  if(!Number.isFinite(ingredient.quantity)||!ingredient.unit)continue;
  const key=aliases[ingredient.title]||ingredient.title;const current=totals.get(key)||{quantity:0,unit:ingredient.unit};current.quantity+=ingredient.quantity;totals.set(key,current);
 }
 assert.equal(data.items.length,26);assert.equal(new Set(data.items.map(item=>item.name)).size,data.items.length);
 assert.equal(data.items.reduce((sum,item)=>sum+item.priceCents,0),data.budget.subtotalCents);
 for(const item of data.items){
  const expected=totals.get(item.name);assert.ok(expected,`known recipe item ${item.name}`);
  assert.equal(item.requiredUnit,expected.unit);assert.ok(Math.abs(item.requiredQuantity-expected.quantity)<0.001,`${item.name} quantity is aggregated once`);
  assert.ok(Number.isInteger(item.priceCents)&&item.priceCents>0);
  assert.ok(item.recipeIds.every(id=>!data.budget.pendingDishIds.includes(id)));
  if(item.priceType==='offer'){assert.ok(item.store);assert.ok(item.validity);assert.ok(item.url);assert.ok(item.page);assert.equal(item.checkedAt,'17.12.2026');}
  else assert.match(item.conditions,/Планова цена|Няма активна/);
 }
 assert.equal(data.items.length,totals.size);
 assert.equal(data.budget.reserveCents,Math.ceil(data.budget.subtotalCents*data.budget.reservePercent/100));
 assert.equal(data.budget.totalCents,data.budget.subtotalCents+data.budget.reserveCents);
 assert.equal(data.budget.familySharesCents.length,4);
 assert.ok(data.budget.familySharesCents.every(share=>share===data.budget.familyShareCents));
 assert.equal(data.budget.familyShareCents*4,data.budget.totalCents);
 assert.equal(data.budget.noContributionsDeducted,true);
 assert.equal(data.scenarios[0].includedInSubtotal,false);assert.equal(data.scenarios[0].maximumKg,2.7);
});
test('budget proof and CSV show pending items separately from the estimate',async()=>{
 const {data,html}=await readPlan();
 const proof=JSON.parse(await readFile(new URL('public/menu/budget-proof.json',root),'utf8'));
 assert.equal(proof.approvalStatus,'approved');assert.equal(proof.partial,true);
 for(const key of ['subtotalCents','reserveCents','totalCents','familySharesCents','pendingDishCount'])assert.deepEqual(proof[key],data.budget[key]);
 const csv=(await readFile(new URL('public/menu/budget-estimate.csv',root),'utf8')).replace(/^\uFEFF/,'');
 const rows=csv.split(/\r?\n/).filter(Boolean).map(parseCsvLine);const header=rows[0];
 assert.match(csv,/Включено · частична сметка/);assert.match(csv,/Сценарий · не е в сумата/);assert.match(csv,/Сводка/);
 assert.match(html,/download-shopping/);assert.match(html,/budget-pending-categories/);assert.match(html,/offers\.html#flyers/);
 for(const dishId of data.budget.pendingDishIds){
  const dish=data.dishes.find(item=>item.id===dishId);const row=rows.find(cells=>cells[2]===dish.title&&cells[0]==='Чака количества');
  assert.ok(row,`pending dish ${dishId} appears in the CSV`);
  assert.equal(row[header.indexOf('Цена EUR')],'');assert.equal(row[header.indexOf('За покупка')],'');
 }
 assert.doesNotMatch(csv,/Изчаква одобрение/);assert.doesNotMatch(csv,/Чака количества[^\r\n]*[0-9]+,[0-9]{2}/);
 assert.match(csv,/17\.12\.2026/);assert.match(csv,/BILLA Card/);
});
