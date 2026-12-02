import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('procurement schema constraints and approval conversion cascade',async()=>{
 const pg=new PGlite();
 try{
  await pg.exec("CREATE TABLE households(id text PRIMARY KEY, archived_at timestamptz); INSERT INTO households VALUES ('a',NULL),('b',NULL); CREATE TABLE t27_contribution_acceptances(household_id text REFERENCES households(id), contribution_id text, proposal jsonb NOT NULL, PRIMARY KEY(household_id,contribution_id));");
  for(const n of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql','007-event-procurement.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+n,import.meta.url),'utf8'));
  const v=(await pg.query('SELECT t27_stage_event_plan($1) AS id',[JSON.stringify({schema_version:1,status:'draft',meals:{},cards:{},products:{},ingredients:[]})])).rows[0].id;
  const product='a'.repeat(32),id='00000000-0000-4000-8000-000000000001';
  const insert="INSERT INTO t27_event_supply_entries(id,household_id,product_id,product_title,unit,kind,quantity,cost_cents,purchase_date,plan_version_id,input,created_by) VALUES ($1,'a',$2,'Fixture','g',$3,100,$4,'2026-12-30',$5,'{}','guest:a')";
  await pg.query(insert,[id,product,'purchase',50,v]);
  await assert.rejects(pg.query(insert,[id,product,'purchase',50,v]));
  await assert.rejects(pg.query(insert,['00000000-0000-4000-8000-000000000002',product,'stock',50,v]));
  await pg.query('INSERT INTO t27_event_shopping_claims(product_id,household_id) VALUES ($1,$2)',[product,'a']);
  await assert.rejects(pg.query('INSERT INTO t27_event_shopping_claims(product_id,household_id) VALUES ($1,$2)',[product,'b']));
  await pg.exec("INSERT INTO t27_contribution_acceptances VALUES ('a','c','{}')");
  await pg.query("INSERT INTO t27_event_contribution_mappings(household_id,contribution_id,plan_version_id,proposal,target_kind,target_id,amount,unit,stage,note,actor) VALUES ('a','c',$1,'{}','product',$2,100,'g','approved','reviewed','admin')",[v,product]);
  await pg.exec("DELETE FROM t27_contribution_acceptances WHERE household_id='a' AND contribution_id='c'");
  assert.equal(Number((await pg.query('SELECT count(*) AS n FROM t27_event_contribution_mappings')).rows[0].n),0);
 }finally{await pg.close();}
});
