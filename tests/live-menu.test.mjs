import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
test('live menu has four day parts per day, dish-first details and original survey navigation',async()=>{
 const html=await readFile(new URL('public/menu/index.html',root),'utf8');
 const panels=[...html.matchAll(/<section class="day-panel" data-day="([^"]+)"[\s\S]*?(?=<section class="day-panel"|<p class="helper">Изображенията)/g)];
 assert.deepEqual(panels.map(m=>m[1]),['31','01','02','03']);
 for(const p of panels)assert.deepEqual([...p[0].matchAll(/<h4>(.*?)<\/h4>/g)].map(m=>m[1]),['Сутрин','Обяд','Следобед','Вечер']);
 assert.equal((html.match(/class="dish-card"/g)||[]).length,29);
 assert.match(html,/href="\/#survey"/);assert.doesNotMatch(html,/trojan-event-os-demo|submitted_revision|family-evgeni|_vercel_share/);
 const data=JSON.parse(html.match(/<script type="application\/json" id="plan-data">([\s\S]*?)<\/script>/)[1]);
 assert.equal(data.dishes.length,29);assert.equal(data.items.find(i=>i.id==='nuggets').qty,10.2);
 for(const dish of data.dishes){assert.ok(dish.title);assert.ok(Array.isArray(dish.ingredients));}
 for(const match of html.matchAll(/src="(\/food\/[^"?]+)"/g))await access(new URL('public'+match[1],root));
 const home=await readFile(new URL('public/home.js',root),'utf8');assert.match(home,/href="\/menu\/"/);assert.match(home,/data-action="family"/);
});
test('forecast preserves every cent across four equal family shares',async()=>{
 const proof=JSON.parse(await readFile(new URL('public/menu/budget-proof.json',root),'utf8'));
 assert.equal(proof.totalCents,49027);assert.equal(proof.familySharesCents.length,4);
 assert.equal(proof.familySharesCents.reduce((a,b)=>a+b,0),proof.totalCents);
 assert.ok(Math.max(...proof.familySharesCents)-Math.min(...proof.familySharesCents)<=1);
});
