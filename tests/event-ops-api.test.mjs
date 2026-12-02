import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {readFile} from 'node:fs/promises';
test('operations authorization, idempotency and stale claim protection',async t=>{
 const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
 for(const n of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql','009-event-operations.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
 async function req(path,body,cookie=''){let status=200,data;const headers={},url=new URL('/api/v2/'+path,'https://example.test');await handler({url:url.pathname,query:{},method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},{setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}});return {status,data,headers};}
 async function join(home){const r=await req('guest/join',{familyId:home,invite:await invitation(home)});assert.equal(r.status,200);return r.headers['Set-Cookie'][0].split(';')[0];}
 const a=await join('household-a'),b=await join('household-b'),admin='troian_admin='+organizer;
 assert.equal((await req('guest/ops-center')).status,401);
 const id='00000000-0000-4000-8000-000000000001',rid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const create={requestId:rid(2),workspaceRevision:0,planRevision:0,operation:{kind:'create',entity:'tasks',id,value:{title:'Fixture',category:'preparation',priority:'normal',approved:true,status:'planned'}}};
 assert.equal((await req('guest/ops-change',create,a)).status,400);
 assert.equal((await req('admin/ops-change',create,admin)).status,200);
 assert.equal((await req('admin/ops-change',create,admin)).data.replayed,true);
 const claim={requestId:rid(3),workspaceRevision:1,planRevision:0,operation:{kind:'task-action',entity:'tasks',id,revision:1,action:'claim'}};
 assert.equal((await req('guest/ops-change',claim,a)).status,200);
 assert.equal((await req('guest/ops-change',{...claim,requestId:rid(4)},b)).status,409);
 const foreign={...claim,requestId:rid(5),workspaceRevision:2,operation:{...claim.operation,revision:2,action:'done'}};
 assert.equal((await req('guest/ops-change',foreign,b)).status,400);
 assert.equal((await req('guest/ops-change',{...foreign,requestId:rid(6)},a)).status,200);
 const d=await req('guest/ops-center',undefined,a);assert.equal(d.data.tasks[0].owner,'household-a');assert.equal(d.data.summary.done,1);
 assert.equal(Number((await pg.query('SELECT count(*) AS n FROM t27_event_ops_audit')).rows[0].n),3);
});
