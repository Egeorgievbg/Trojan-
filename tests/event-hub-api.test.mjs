import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedEvent} from './fixture.mjs';
import {readFile} from 'node:fs/promises';

test('Event Hub authorization and inactive-plan behavior in isolated database',async t=>{
  const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
  async function request(path,body,cookie=''){
    let status=200,data;const headers={};
    const url=new URL('/api/v2/'+path,'https://example.test');
    await handler({url:url.pathname+url.search,query:Object.fromEntries(url.searchParams),method:body===undefined?'GET':'POST',body,headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},{
      setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(s){status=s;return this},json(v){data=v},end(v){data=v}
    });return {status,data,headers};
  }
  assert.equal((await request('guest/event-hub')).status,401);
  assert.equal((await request('admin/event-hub')).status,401);
  const joined=await request('guest/join',{familyId:'household-a',invite:await invitation('household-a')});
  assert.equal(joined.status,200);const cookie=joined.headers['Set-Cookie'][0].split(';')[0];
  const guest=await request('guest/event-hub?householdId=household-b',undefined,cookie);
  assert.equal(guest.status,200);assert.equal(guest.headers['Cache-Control'],'private, no-store');
  assert.equal(guest.data.role,'guest');assert.equal(guest.data.plan,null);assert.equal(guest.data.meals.length,9);
  assert.equal(guest.data.stats.participants,14);assert.doesNotMatch(JSON.stringify(guest.data),/household-b|adult-b1|submitted_revision/);
  assert.equal((await request('admin/event-hub',undefined,cookie)).status,401);
  const admin=await request('admin/event-hub',undefined,'troian_admin='+organizer);
  assert.equal(admin.status,200);assert.equal(admin.data.role,'admin');assert.equal(admin.data.family,null);
  await pg.exec(await readFile(new URL('../sql/migrations/005-event-os.sql',import.meta.url),'utf8'));
  assert.equal((await request('guest/event-hub',undefined,cookie)).data.plan,null);
  await pg.query('UPDATE households SET archived_at=now() WHERE id=$1',['household-a']);
  assert.equal((await request('guest/event-hub',undefined,cookie)).status,401);
});
