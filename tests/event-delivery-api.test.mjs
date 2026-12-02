import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {readFile} from 'node:fs/promises';
test('delivery API keeps decision and message scopes separate',async t=>{
 const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
 for(const n of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql','008-event-finance.sql','009-event-operations.sql','010-event-delivery.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
 async function req(path,body,cookie=''){let status=200,data;const headers={},url=new URL('/api/v2/'+path,'https://example.test');await handler({url:url.pathname,query:{},method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},{setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}});return {status,data,headers};}
 async function join(home){const r=await req('guest/join',{familyId:home,invite:await invitation(home)});assert.equal(r.status,200);return r.headers['Set-Cookie'][0].split(';')[0];}
 const a=await join('household-a'),b=await join('household-b'),admin='troian_admin='+organizer;
 assert.equal((await req('guest/inbox')).status,401);
 const id='00000000-0000-4000-8000-000000000001';
 const decision={id,revision:0,question:'Fixture private',visibility:'household',householdId:'household-a',status:'open',shareReviewed:true};
 assert.equal((await req('admin/decision-save',decision,admin)).status,200);
 assert.equal((await req('guest/decisions',undefined,a)).data.rows.length,1);
 assert.equal((await req('guest/decisions',undefined,b)).data.rows.length,0);
 assert.equal((await req('guest/decision-save',{id,revision:1,proposal:'Fixture'},b)).status,409);
 assert.equal((await req('guest/decision-save',{id,revision:1,proposal:'Fixture'},a)).status,200);
 const inbox=await req('guest/inbox',undefined,a);assert.equal(inbox.status,200);
 assert.ok(inbox.data.events.some(x=>x.category==='decisions'));
 assert.equal((await req('guest/inbox',undefined,b)).data.events.some(x=>x.category==='decisions'),false);
 assert.equal((await req('guest/inbox-read',{keys:inbox.data.events.map(x=>x.key)},a)).status,200);
 assert.equal((await req('guest/inbox',undefined,a)).data.unread,0);
 const msg={id:'00000000-0000-4000-8000-000000000002',contextKind:'general',contextId:'',body:'Fixture group'};
 assert.equal((await req('guest/group-send',msg,a)).status,200);
 assert.equal((await req('guest/group-send',msg,a)).data.replayed,true);
 assert.equal((await req('guest/group-chat',undefined,b)).data.messages.length,1);
 const report=await req('guest/event-export',{kind:'menu'},a);assert.equal(report.status,200);assert.ok(report.data.csv.includes('TROJAN 2027'));
});
