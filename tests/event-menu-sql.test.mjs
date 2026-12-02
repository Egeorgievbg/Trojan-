import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('isolated atomic transitions and stale proposal protection',async()=>{
 const pg=new PGlite();
 try{
  await pg.exec("CREATE TABLE households(id text PRIMARY KEY, archived_at timestamptz); INSERT INTO households VALUES ('fixture',NULL);");
  for(const name of ['005-event-os.sql','006-event-menu.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+name,import.meta.url),'utf8'));
  const payload=JSON.stringify({schema_version:1,status:'draft',meals:{},cards:{},products:{},ingredients:[]});
  const v1=(await pg.query('SELECT t27_stage_event_plan($1) AS id',[payload])).rows[0].id;
  const v2=(await pg.query('SELECT t27_stage_event_plan($1) AS id',[JSON.stringify({...JSON.parse(payload),x:1})])).rows[0].id;
  const transition=async(rev,target,action,request=null)=>(await pg.query('SELECT t27_transition_event_plan($1::integer,$2::bigint,$3,$4,$5::uuid) AS revision',[rev,target,'fixture-admin',action,request])).rows[0].revision;
  assert.equal(await transition(0,v1,'activate'),1);
  assert.equal(await transition(0,v2,'edit'),null);
  const id='00000000-0000-4000-8000-000000000001';
  await pg.query('INSERT INTO t27_event_change_requests(id,household_id,base_revision,operation) VALUES ($1,$2,1,$3::jsonb)',[id,'fixture','{}']);
  assert.equal(await transition(1,null,'reject',id),1);
  assert.equal(await transition(1,v2,'accept',id),null);
  const id2='00000000-0000-4000-8000-000000000002';
  await pg.query('INSERT INTO t27_event_change_requests(id,household_id,base_revision,operation) VALUES ($1,$2,1,$3::jsonb)',[id2,'fixture','{}']);
  assert.equal(await transition(1,v2,'accept',id2),2);
  assert.equal(await transition(2,v1,'restore'),3);
  assert.equal(Number((await pg.query('SELECT count(*) AS n FROM t27_event_plan_audit')).rows[0].n),3);
  assert.equal((await pg.query('SELECT status FROM t27_event_change_requests WHERE id=$1',[id2])).rows[0].status,'accepted');
 }finally{await pg.close();}
});
