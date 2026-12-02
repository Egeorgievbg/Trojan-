import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {MEALS} from '../public/event-catalog.js';
import {readFile} from 'node:fs/promises';
test('strict activation, organizer-only recipe publication and stale family coverage',async t=>{
 const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
 for(const n of ['005-event-os.sql','006-event-menu.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
 const rows=(await pg.query('SELECT m.id,m.name,m.child,m.household_id,h.title AS family FROM members m JOIN households h ON h.id=m.household_id')).rows;
 const meals=MEALS.map(x=>x.id),p={schema_version:1,status:'draft',meals:{},cards:{},products:{},ingredients:[],budget_policy:{reserve_fraction:'0.1'},member_bindings:{},member_binding_households:{},member_binding_revisions:{},member_references:{},coverage:{},summary:{}};
 const product='b'.repeat(32);p.products[product]={title:'Synthetic product',category:'Fixture',unit:'g',source_unit:'кг',pack_quantity:1000,price_eur_per_source_unit:'2'};
 for(let i=0;i<MEALS.length;i++){const slot=MEALS[i].id,rid=(i+1).toString(16).padStart(32,'0');p.meals[slot]={time:'12:00'};p.cards[rid]={title:'Synthetic dish '+i,slot,instructions:'PRIVATE-SOURCE',reviewed:false};p.ingredients.push({recipe_id:rid,product_id:product,quantity:1000});}
 for(const h of new Set(rows.map(m=>m.household_id))){
  const members=rows.filter(m=>m.household_id===h),attendance=Object.fromEntries(members.map(m=>[m.id,{status:'yes',meals}]));
  const payload=JSON.stringify({attendance,shared:{contributions:[]}});
  await pg.query('INSERT INTO t27_surveys(household_id,questionnaire_version,revision,draft,submitted_revision,submitted,submitted_at) VALUES($1,1,1,$2::jsonb,1,$2::jsonb,now())',[h,payload]);
 }
 rows.forEach((m,i)=>{const k='ref'+i;p.member_bindings[k]=m.id;p.member_binding_households[k]=m.household_id;p.member_binding_revisions[k]=1;p.member_references[k]={name:m.name,child:m.child,family:m.family,meals};p.coverage[k]=Object.fromEntries(meals.map(s=>[s,'Synthetic coverage']));});
 const version=String((await pg.query('SELECT t27_stage_event_plan($1) AS id',[JSON.stringify(p)])).rows[0].id);
 async function req(path,body,cookie=''){let status=200,data;const headers={},url=new URL('/api/v2/'+path,'https://example.test');await handler({url:url.pathname+url.search,query:Object.fromEntries(url.searchParams),method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},{setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}});return {status,data,headers};}
 const admin='troian_admin='+organizer,joined=await req('guest/join',{familyId:'household-a',invite:await invitation('household-a')});assert.equal(joined.status,200);const guest=joined.headers['Set-Cookie'][0].split(';')[0];
 assert.equal((await req('admin/menu-activate',{version,revision:0,reviewed:true},admin)).status,200);
 const op={kind:'publish-recipe',recipeId:Object.keys(p.cards)[0],instructions:'Shared fixture instructions',yield:'4 portions',shareReviewed:true};
 const before=await req('guest/event-hub',undefined,guest);assert.equal(before.status,200);assert.doesNotMatch(JSON.stringify(before.data),/PRIVATE-SOURCE/);assert.equal(before.data.plan.ownCoverage[0].meals.length,9);
 assert.equal((await req('guest/menu-propose',{revision:1,requestId:'00000000-0000-4000-8000-000000000001',operation:op},guest)).status,403);
 assert.equal((await req('admin/menu-edit',{revision:1,reviewed:true,operation:op},admin)).status,200);
 const published=await req('guest/event-hub',undefined,guest);assert.equal(published.data.plan.recipes.find(r=>r.id===op.recipeId).instructions,op.instructions);
 await pg.query("UPDATE t27_surveys SET revision=2,submitted_revision=2 WHERE household_id='household-a'");
 const stale=await req('guest/event-hub',undefined,guest);assert.equal(stale.data.plan.coverageReviewRequired,true);assert.ok(stale.data.plan.ownCoverage.every(m=>m.meals.length===0));
 assert.equal((await req('admin/menu-edit',{revision:2,reviewed:true,operation:op},admin)).status,400);
});
