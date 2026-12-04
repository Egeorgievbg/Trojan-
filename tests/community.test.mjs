import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {projectVotes} from '../server/community.js';
import {isolatedEvent} from './fixture.mjs';

test('shared projection uses confirmed canonical choices and never returns private fields',()=>{
  const base={household_id:'h',title:'Synthetic family',questionnaire_version:1,submitted_revision:2,submitted_at:'2026-12-01',id:'p',name:'Person',child:false,attendance:'yes'};
  const data=projectVotes([{...base,selected:{breakfast:['pancakes','pancakes','unknown'],main:['pancakes','kyufte']},restriction:{status:'has'},note:'SECRET',draft:{secret:true}},
    {...base,id:'unconfirmed-person',submitted_revision:null,selected:{main:['kebapche']}}]);
  assert.deepEqual(data.people[0].selected,['pancakes','kyufte']);
  assert.deepEqual(data.people[1].selected,[]);
  assert.equal(data.recipes.find(r=>r.id==='pancakes').label,'Палачинки');
  assert.equal(data.groups.find(g=>g.id==='main').label,'Основно и скара');
  for(const field of ['restriction','note','draft','SECRET'])assert.ok(!JSON.stringify(data).includes(field));
});

test('community routes: invitations, submitted votes, shared persistence, identity and private chat isolation',async t=>{
  const {pg,handler,organizer,invitation}=await isolatedEvent();t.after(()=>pg.close());
  async function request(path,body,cookie='',extra={}){
    const url=new URL('/api/v2/'+path,'https://example.test');let status=200,data;const headers={};
    await handler({url:url.pathname+url.search,query:Object.fromEntries(url.searchParams),method:body===undefined?'GET':'POST',body,
      headers:{host:url.host,cookie,...(body===undefined?{}:{'content-type':'application/json'}),...extra}},
      {setHeader(k,v){headers[k]=v;},getHeader(k){return headers[k];},status(v){status=v;return this;},json(v){data=v;},end(v){data=v;}});
    return {status,data,headers};
  }
  async function join(id){const result=await request('guest/join',{familyId:id,invite:await invitation(id)});assert.equal(result.status,200);return result.headers['Set-Cookie'][0].split(';')[0];}
  const a=await join('household-a'),b=await join('household-b'),admin='troian_admin='+organizer;
  for(const path of ['guest/community','admin/community','guest/group/messages'])assert.equal((await request(path)).status,401);
  assert.equal((await request('guest/group/message',{body:'x',clientId:randomUUID()})).status,401);
  const submitted={people:{'adult-a1':{selected:{breakfast:['pancakes']},restriction:{status:'has',details:'PRIVATE_MEDICAL'},note:'PRIVATE_NOTE'}},attendance:{'adult-a1':{status:'yes'}}};
  await pg.query(`INSERT INTO t27_surveys(household_id,questionnaire_version,revision,draft,submitted_revision,submitted,submitted_at)
    VALUES('household-a',1,3,$1::jsonb,2,$2::jsonb,now())`,[JSON.stringify({people:{'adult-a1':{selected:{main:['kyufte']}}}}),JSON.stringify(submitted)]);
  const shared=await request('guest/community',undefined,b);
  assert.equal(shared.status,200);assert.equal(shared.headers['Cache-Control'],'no-store');
  assert.deepEqual(shared.data.people.find(p=>p.id==='adult-a1').selected,['pancakes']);
  for(const secret of ['PRIVATE_MEDICAL','PRIVATE_NOTE','draft','restriction'])assert.ok(!JSON.stringify(shared.data).includes(secret));
  assert.equal((await request('admin/community',undefined,admin)).status,200);
  await request('guest/message',{body:'PRIVATE_CHAT'},a);
  const payload={body:'<script>text only</script>',clientId:randomUUID(),topic:'menu',recipeId:'pancakes',householdId:'household-b',role:'admin'};
  assert.equal((await request('guest/group/message',payload,a, {origin:'https://evil.test'})).status,403);
  const saved=await request('guest/group/message',payload,a);assert.equal(saved.status,200,JSON.stringify(saved.data));
  assert.equal((await request('guest/group/message',payload,a)).data.message.id,saved.data.message.id);
  const history=await request('guest/group/messages?topic=menu',undefined,b);
  assert.equal(history.data.messages.length,1);assert.equal(history.data.messages[0].familyId,'household-a');
  assert.equal(history.data.messages[0].role,'guest');assert.equal(history.data.messages[0].body,payload.body);
  assert.ok(!JSON.stringify(history.data).includes('PRIVATE_CHAT'));
  assert.equal((await request('guest/group/messages?topic=general',undefined,b)).data.messages.length,0);
  assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID(),recipeId:'fake-id'},a)).status,400);
  assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID(),topic:'invalid'},a)).status,400);
  assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID(),body:'x'.repeat(1201)},a)).status,400);
  assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID(),body:'   '},a)).status,400);
  assert.equal((await request('admin/group/message',{body:'Organizer',clientId:randomUUID(),topic:'menu'},admin)).status,200);
  for(let i=0;i<7;i++)assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID()},a)).status,200);
  assert.equal((await request('guest/group/message',{...payload,clientId:randomUUID()},a)).status,429);
  assert.equal((await request('guest/group/message',payload,a)).status,200,'retry is idempotent even at quota');
  await pg.query("UPDATE households SET archived_at=now() WHERE id='household-a'");
  assert.equal((await request('guest/community',undefined,a)).status,401);
  assert.ok(!(await request('guest/community',undefined,b)).data.people.some(p=>p.familyId==='household-a'));
  assert.ok(!(await request('guest/group/messages?topic=menu',undefined,b)).data.messages.some(m=>m.familyId==='household-a'));
});

test('public community shell contains no survey records; menu provenance matches actual proposal',async()=>{
  const html=await readFile(new URL('../public/together/index.html',import.meta.url),'utf8');
  const js=await readFile(new URL('../public/together/community.js',import.meta.url),'utf8');
  assert.match(html,/id="shared-app" hidden/);assert.match(html,/role="log"/);
  assert.match(js,/e\(m\.body\)/);assert.match(js,/crypto\.randomUUID/);
  for(const secret of ['family-desi','family-evgeni','family-vesko','family-nakata'])assert.ok(!html.includes(secret));
  const links=JSON.parse(await readFile(new URL('../public/together/menu-links.json',import.meta.url)));
  const menu=await readFile(new URL('../public/menu/index.html',import.meta.url),'utf8');
  const proposal=JSON.parse(menu.match(/<script type="application\/json" id="plan-data">(.*?)<\/script>/s)[1]);
  assert.equal(links.length,proposal.dishes.length);
  for(const link of links){assert.ok(proposal.dishes.some(d=>d.id===link.mealId+':'+link.recipeId));assert.ok(link.mealTitle);}
});
