import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {readFile} from 'node:fs/promises';
test('shopping API uses household session, idempotency, claims and void audit',async t=>{
 const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
 const product='a'.repeat(32),recipe='b'.repeat(32);
 const payload={schema_version:1,status:'draft',meals:{},cards:{[recipe]:{title:'Fixture dish',slot:'31-dinner'}},products:{[product]:{title:'Fixture product',category:'Fixture',unit:'g',pack_quantity:500,source_unit:'кг',price_eur_per_source_unit:'2'}},ingredients:[{recipe_id:recipe,product_id:product,quantity:1000}],budget_policy:{reserve_fraction:'0.1'}};
 for(const n of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
 const v=(await pg.query('SELECT t27_stage_event_plan($1) AS id',[JSON.stringify(payload)])).rows[0].id;
 await pg.query("SELECT t27_transition_event_plan(0,$1::bigint,'fixture-admin','activate',NULL)",[v]);
 async function req(path,body,cookie=''){
  let status=200,data;const headers={},url=new URL('/api/v2/'+path,'https://example.test');
  await handler({url:url.pathname,query:{},method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},
   {setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}});
  return {status,data,headers};
 }
 async function join(home){
  const r=await req('guest/join',{familyId:home,invite:await invitation(home)});
  assert.equal(r.status,200);return r.headers['Set-Cookie'][0].split(';')[0];
 }
 const a=await join('household-a'),b=await join('household-b'),admin='troian_admin='+organizer;
 assert.equal((await req('admin/purchase',{},admin)).status,409);
 assert.equal((await req('admin/menu',{},admin)).status,409);
 assert.equal((await req('admin/shopping.csv',undefined,admin)).status,409);
 assert.equal((await req('guest/shopping-center')).status,401);
 const entry={id:'00000000-0000-4000-8000-000000000001',revision:1,householdId:'household-b',productId:product,unit:'g',kind:'purchase',quantity:200,costCents:100,date:'2026-12-30',store:'Fixture store',payer:'Private payer',note:'Private note',separate:true};
 assert.equal((await req('guest/supply-add',entry,a)).status,200);
 assert.equal((await req('guest/supply-add',entry,a)).data.replayed,true);
 assert.equal((await req('guest/supply-add',{...entry,quantity:300},a)).status,409);
 assert.equal((await req('guest/supply-add',entry,b)).status,409);
 const first=await req('guest/shopping-center',undefined,a),other=await req('guest/shopping-center',undefined,b);
 assert.equal(first.data.entries[0].householdId,'household-a');
 assert.equal(other.data.entries.length,0);assert.doesNotMatch(JSON.stringify(other.data),/Private payer|Private note/);
 assert.equal(other.data.calculation.items[0].remaining,800);assert.equal(other.data.calculation.actualCents,100);
 assert.equal((await req('guest/shopping-claim',{revision:1,productId:product,action:'claim'},a)).status,200);
 assert.equal((await req('guest/shopping-claim',{revision:1,productId:product,action:'claim'},b)).status,409);
 assert.equal((await req('guest/shopping-claim',{revision:1,productId:product,action:'release'},b)).status,409);
 assert.equal((await req('guest/supply-void',{id:entry.id,reason:'Correction'},b)).status,404);
 assert.equal((await req('admin/contribution-map',{},a)).status,401);
 assert.equal((await req('guest/supply-void',{id:entry.id,reason:'Correction'},a)).status,200);
 assert.equal((await req('guest/supply-void',{id:entry.id,reason:'Correction'},a)).status,200);
 const final=await req('admin/shopping-center',undefined,admin);
 assert.equal(final.data.entries.length,1);assert.equal(final.data.entries[0].voided,true);assert.equal(final.data.calculation.actualCents,0);
 assert.equal(final.data.calculation.items[0].remaining,1000);
 assert.equal(Number((await pg.query('SELECT count(*) AS n FROM t27_event_procurement_audit')).rows[0].n),3);
 await pg.query("UPDATE households SET archived_at=now() WHERE id='household-b'");
 assert.equal((await req('guest/shopping-center',undefined,b)).status,401);
});
