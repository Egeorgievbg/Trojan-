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
test('live menu has nine shared meal slots, vote links, and withdrawn draft budget',async()=>{
 const {html,data}=await readPlan();
 const panels=[...html.matchAll(/<section class="day-panel" data-day="([^"]+)"[\s\S]*?(?=<section class="day-panel"|<p class="helper">Изображенията)/g)];
 assert.deepEqual(panels.map(m=>m[1]),['31','01','02','03']);
 for(const p of panels)assert.deepEqual([...p[0].matchAll(/<h4>(.*?)<\/h4>/g)].map(m=>m[1]),['Сутрин','Обяд','Следобед','Вечер']);
 assert.equal((html.match(/class="dish-card"/g)||[]).length,30);
 assert.match(html,/href="\/#survey"/);assert.doesNotMatch(html,/trojan-event-os-demo|submitted_revision|family-evgeni|_vercel_share/);
 assert.equal(data.dishes.length,30);assert.equal(data.meals.length,9);assert.equal(data.approvalStatus,'approved');
 assert.equal(data.budget.status,'recalculating');assert.equal(data.budget.guests,14);assert.equal(data.budget.adults,8);assert.equal(data.budget.children,6);assert.deepEqual(data.items,[]);
 assert.match(html,/9 планирани общи сервирания — включително посрещането на 31 декември — \+ 2 идеи за следобедна закуска/);
 assert.match(html,/Питка\/хляб с луканка и лютеница/);assert.doesNotMatch(html,/Сандвичи със сирене/);
 assert.match(html,/<strong>14<\/strong><span>гости · 8 възрастни, 6 деца/);assert.match(html,/Предишната сметка не беше общ бюджет/);
 assert.doesNotMatch(html,/97,28|24,32/);
 const pendingDishes=data.dishes.filter(dish=>dish.portionPending);assert.equal(pendingDishes.length,7);
 for(const dish of pendingDishes)for(const ingredient of dish.ingredients)assert.equal(Object.hasOwn(ingredient,'quantity'),false);
 assert.equal(data.budget.pendingDishCount,7);
 assert.ok(data.dishes.some(dish=>dish.id==='02-dinner:kyufte'));
 assert.ok(data.dishes.some(dish=>dish.id==='31-dinner:fortune-banitsa'&&dish.portionPending));
 assert.match(html,/количеството зависи от индивидуалния избор/);
 for(const dish of data.dishes){assert.ok(dish.title);assert.ok(Array.isArray(dish.ingredients));}
 for(const match of html.matchAll(/src="(\/food\/[^"?]+)"/g))await access(new URL('public'+match[1],root));
 const home=await readFile(new URL('public/home.js',root),'utf8');assert.match(home,/href="\/menu\/"/);assert.match(home,/data-action="family"/);
});
test('budget proof and CSV no longer present the partial estimate as purchase-ready',async()=>{
 const {data,html}=await readPlan();
 const proof=JSON.parse(await readFile(new URL('public/menu/budget-proof.json',root),'utf8'));
 assert.equal(proof.budgetStatus,'recalculating');assert.equal(proof.guestCount,14);assert.equal(proof.adultCount,8);assert.equal(proof.childCount,6);assert.equal(proof.previousEstimateGuests,14);assert.equal(proof.totalCents,null);assert.deepEqual(proof.familySharesCents,[]);
 assert.equal(data.budget.totalCents,null);assert.equal(data.budget.subtotalCents,null);assert.deepEqual(data.budget.familySharesCents,[]);
 const csv=(await readFile(new URL('public/menu/budget-estimate.csv',root),'utf8')).replace(/^\uFEFF/,'');
 assert.match(csv,/Преизчислява се/);assert.match(csv,/Не използвай предишния CSV за покупка/i);assert.match(csv,/14 гости/);
 assert.doesNotMatch(csv,/Цена EUR|https:\/\/|\b\d+[.,]\d{2}\b/);
 assert.doesNotMatch(html,/97,28|24,32/);assert.match(html,/budget-recalculation/);assert.match(html,/offers\.html#flyers/);
});
test('brochure page keeps current offers and links while budget is recalculated',async()=>{
 const page=await readFile(new URL('public/offers.html',root),'utf8');
 const script=await readFile(new URL('public/offers.js',root),'utf8');
 assert.match(page,/Списъкът за покупки и бюджетът се преизчисляват/);
 assert.match(page,/id="flyers"/);assert.match(page,/Kaufland|Lidl|METRO|BILLA/);
 assert.match(script,/function visibleInMode/);assert.match(script,/product\.slice\(6\)\.filter/);
 assert.match(script,/Преизчислява се/);assert.match(script,/14 гости/);
});
