import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {sealInvitation,openInvitation,parseInvitation,invitationUrl} from '../server/invitation-vault.js';
import {isolatedEvent} from './fixture.mjs';

test('invitation vault encrypts tokens with household binding and authenticates ciphertext',()=>{
  const previous=process.env.SESSION_SECRET;process.env.SESSION_SECRET='synthetic-invitation-vault-secret-at-least-32';
  try{
    const token=randomBytes(32).toString('base64url'),cipher=sealInvitation('household-a',token);
    assert.ok(!cipher.includes(token));assert.equal(openInvitation('household-a',cipher),token);
    assert.notEqual(sealInvitation('household-a',token),cipher);
    assert.throws(()=>openInvitation('household-b',cipher),/не може да се отключи/);
    const parts=cipher.split('.'),bytes=Buffer.from(parts[2],'base64url');bytes[0]^=1;parts[2]=bytes.toString('base64url');
    assert.throws(()=>openInvitation('household-a',parts.join('.')),/не може да се отключи/);
    process.env.SESSION_SECRET='different-synthetic-secret-at-least-32';
    assert.throws(()=>openInvitation('household-a',cipher),/не може да се отключи/);
    const url=invitationUrl('https://example.test','household-a',token);
    assert.deepEqual(parseInvitation(url),{householdId:'household-a',token});
    assert.throws(()=>parseInvitation('https://example.test/?invite='+token));
    assert.throws(()=>parseInvitation('javascript:alert(1)'));
  }finally{if(previous===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=previous;}
});

test('existing invitation can be imported, recaptured on use and read again without rotation or session loss',async t=>{
  const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
  async function request(path,body,cookie=''){
    const url=new URL('/api/v2/'+path,'https://example.test');let status=200,data;const headers={};
    await handler({url:url.pathname+url.search,query:Object.fromEntries(url.searchParams),method:body===undefined?'GET':'POST',body,
      headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'})}},
      {setHeader(k,v){headers[k]=v;},getHeader(k){return headers[k];},status(v){status=v;return this;},json(v){data=v;},end(v){data=v;}});
    return {status,data,headers};
  }
  const admin='troian_admin='+organizer,token=await invitation('household-a'),url=invitationUrl('https://example.test','household-a',token);
  const before=(await pg.query("SELECT token_hash,issued_at,expires_at FROM invitations WHERE household_id='household-a'")).rows[0];
  assert.equal((await request('admin/invitation?id=household-a')).status,401);
  assert.deepEqual((await request('admin/invitation?id=household-a',undefined,admin)).data,{available:false,reason:'not-saved'});
  assert.equal((await request('admin/invitation/restore',{householdId:'household-a',url})).status,401);
  assert.equal((await request('admin/invitation/restore',{householdId:'household-b',url},admin)).status,400);
  const result=await request('admin/invitation/restore',{householdId:'household-a',url},admin);
  assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.url,url);
  assert.equal((await request('admin/invitation?id=household-a',undefined,admin)).data.url,url);
  const saved=(await pg.query("SELECT token_hash,issued_at,expires_at,token_ciphertext FROM invitations WHERE household_id='household-a'")).rows[0];
  assert.ok(saved.token_ciphertext&&!saved.token_ciphertext.includes(token));
  assert.deepEqual({token_hash:saved.token_hash,issued_at:saved.issued_at,expires_at:saved.expires_at},before);
  const joined=await request('guest/join',{familyId:'household-a',invite:token});assert.equal(joined.status,200);
  const guest=joined.headers['Set-Cookie'][0].split(';')[0];
  assert.equal((await request('admin/invitation?id=household-a',undefined,guest)).status,401);
  assert.equal((await request('admin/invitation/restore',{householdId:'household-a',url},admin)).status,200);
  assert.equal((await request('guest/state',undefined,guest)).status,200,'import preserves existing family session');
  const overview=JSON.stringify((await request('admin/overview',undefined,admin)).data);
  const guestState=JSON.stringify((await request('guest/state',undefined,guest)).data);
  for(const payload of [overview,guestState]){assert.ok(!payload.includes(token));assert.ok(!payload.includes(saved.token_ciphertext));}
  const bToken=await invitation('household-b');
  assert.equal((await request('guest/join',{familyId:'household-b',invite:bToken})).status,200);
  assert.equal((await request('admin/invitation?id=household-b',undefined,admin)).data.url,invitationUrl('https://example.test','household-b',bToken),'old link captured on verified use');
  const fake=invitationUrl('https://example.test','household-a',randomBytes(32).toString('base64url'));
  assert.equal((await request('admin/invitation/restore',{householdId:'household-a',url:fake},admin)).status,409);
  assert.equal((await request('guest/state',undefined,guest)).status,200);
  const replaced=await request('admin/invite',{householdId:'household-a'},admin);assert.equal(replaced.status,200);
  assert.equal((await request('admin/invitation?id=household-a',undefined,admin)).data.url,replaced.data.url,'new invitation survives reload');
  assert.equal((await request('admin/invitation/restore',{householdId:'household-a',url},admin)).status,409,'old revoked link cannot be restored');
  assert.equal((await request('guest/state',undefined,guest)).status,401,'explicit rotation keeps revocation semantics');
  const expired=await invitation('household-c','2000-01-01');
  const imported=await request('admin/invitation/restore',{householdId:'household-c',url:invitationUrl('https://example.test','household-c',expired)},admin);
  assert.equal(imported.data.expired,true);
  assert.equal((await request('guest/join',{familyId:'household-c',invite:expired})).status,401,'showing expired link does not reactivate it');
});

test('organizer offers existing-link read and restore before explicit rotation',async()=>{
  const source=await readFile(new URL('../public/organizer.js',import.meta.url),'utf8');
  assert.match(source,/Покажи издадения линк/);assert.match(source,/Запази съществуващ линк от Viber/);
  assert.match(source,/admin\/invitation\?id=/);assert.match(source,/Подмяна на линка/);
  assert.match(source,/Новият линк ще обезсили предишния/);
});
