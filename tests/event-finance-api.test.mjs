import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {readFile} from 'node:fs/promises';
test('finance API isolates family records and approves transfers only once',async t=>{
 const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
 for(const n of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql','008-event-finance.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
 async function req(path,body,cookie=''){
  let status=200,data;const headers={},url=new URL('/api/v2/'+path,'https://example.test');
  await handler({url:url.pathname,query:{},method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},{setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}});return {status,data,headers};
 }
 async function join(home){const r=await req('guest/join',{familyId:home,invite:await invitation(home)});assert.equal(r.status,200);return r.headers['Set-Cookie'][0].split(';')[0];}
 const a=await join('household-a'),b=await join('household-b'),admin='troian_admin='+organizer;
 assert.equal((await req('guest/finance-center')).status,401);
 const entry={id:'00000000-0000-4000-8000-000000000001',kind:'expense',category:'lodging',householdId:'household-b',cents:1000,date:'2026-12-30',reference:'fixture private reference',separate:true};
 assert.equal((await req('guest/finance-add',entry,a)).status,200);
 assert.equal((await req('guest/finance-add',entry,a)).data.replayed,true);
 assert.equal((await req('guest/finance-add',{...entry,cents:2000},a)).status,409);
 assert.equal((await req('guest/finance-center',undefined,b)).data.entries.length,0);
 assert.equal((await req('guest/finance-resolve',{id:entry.id,entryRevision:1,status:'approved',reason:'fixture'},a)).status,409);
 assert.equal((await req('admin/finance-resolve',{id:entry.id,entryRevision:1,status:'approved',reason:'fixture'},admin)).status,200);
 const transfer={...entry,id:'00000000-0000-4000-8000-000000000002',kind:'transfer',toHouseholdId:'household-b',cents:200};
 assert.equal((await req('guest/finance-add',transfer,a)).status,200);
 assert.equal((await req('guest/finance-resolve',{id:transfer.id,entryRevision:1,status:'approved',reason:'fixture'},a)).status,409);
 assert.equal((await req('guest/finance-resolve',{id:transfer.id,entryRevision:1,status:'approved',reason:'fixture'},b)).status,200);
 assert.equal((await req('guest/finance-resolve',{id:transfer.id,entryRevision:1,status:'approved',reason:'fixture'},b)).status,409);
 const d=await req('admin/finance-center',undefined,admin);
 assert.equal(d.data.calculation.cashCents,1000);assert.equal(d.data.calculation.transfersCents,200);
 assert.equal(d.data.calculation.reason,'policy-required');
 assert.equal((await req('guest/finance-center',undefined,a)).data.entries[0].householdId,'household-a');
});
