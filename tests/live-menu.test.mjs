import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
test('live menu has four day parts per day, dish-first details and original survey navigation',async()=>{
 const html=await readFile(new URL('public/menu/index.html',root),'utf8');
 const panels=[...html.matchAll(/<section class="day-panel" data-day="([^"]+)"[\s\S]*?(?=<section class="day-panel"|<p class="helper">Изображенията)/g)];
 assert.deepEqual(panels.map(m=>m[1]),['31','01','02','03']);
 for(const p of panels)assert.deepEqual([...p[0].matchAll(/<h4>(.*?)<\/h4>/g)].map(m=>m[1]),['Сутрин','Обяд','Следобед','Вечер']);
 assert.equal((html.match(/class="dish-card"/g)||[]).length,30);
 assert.match(html,/href="\/#survey"/);assert.doesNotMatch(html,/trojan-event-os-demo|submitted_revision|family-evgeni|_vercel_share/);
 const data=JSON.parse(html.match(/<script type="application\/json" id="plan-data">([\s\S]*?)<\/script>/)[1]);
 assert.equal(data.dishes.length,30);assert.equal(data.meals.length,9);assert.deepEqual(data.items,[]);assert.equal(data.approvalStatus,'pending');
 assert.match(html,/9 планирани общи сервирания — включително посрещането на 31 декември — \+ 2 идеи за следобедна закуска/);
 assert.match(html,/Питка\/хляб с луканка и лютеница/);assert.doesNotMatch(html,/Сандвичи със сирене/);
 assert.match(html,/общо 2 kg/);assert.match(html,/при три вечери/);
 assert.ok(data.dishes.some(dish=>dish.id==='02-dinner:kyufte'));
 assert.ok(data.dishes.some(dish=>dish.id==='01-breakfast:eggs'));
 assert.ok(data.dishes.some(dish=>dish.id==='01-snack-proposed:cookies'));
 const pendingDishes=data.dishes.filter(dish=>dish.portionPending);assert.equal(pendingDishes.length,6);
 for(const dish of pendingDishes)for(const ingredient of dish.ingredients)assert.equal(Object.hasOwn(ingredient,'quantity'),false);
 assert.match(html,/количеството зависи от индивидуалния избор/);
 assert.match(html,/няма финален списък за покупка/i);
 for(const dish of data.dishes){assert.ok(dish.title);assert.ok(Array.isArray(dish.ingredients));}
 for(const match of html.matchAll(/src="(\/food\/[^"?]+)"/g))await access(new URL('public'+match[1],root));
 const home=await readFile(new URL('public/home.js',root),'utf8');assert.match(home,/href="\/menu\/"/);assert.match(home,/data-action="family"/);
});
test('budget stays unpublished until menu approval',async()=>{
 const proof=JSON.parse(await readFile(new URL('public/menu/budget-proof.json',root),'utf8'));
 assert.equal(proof.approvalStatus,'pending');assert.equal(proof.totalCents,null);assert.deepEqual(proof.familySharesCents,[]);
 const shopping=await readFile(new URL('public/menu/budget-estimate.csv',root),'utf8');
 assert.match(shopping,/Изчаква одобрение/);assert.doesNotMatch(shopping,/\b\d+[.,]\d{2}\b/);
});
