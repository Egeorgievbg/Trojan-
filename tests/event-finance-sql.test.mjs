import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('finance constraints, policy history and unique live contribution credit',async()=>{
 const pg=new PGlite();
 try{
  await pg.exec("CREATE TABLE households(id text PRIMARY KEY); INSERT INTO households VALUES ('a'),('b');");
  const sql=await readFile(new URL('../sql/migrations/008-event-finance.sql',import.meta.url),'utf8');await pg.exec(sql);await pg.exec(sql);
  assert.equal((await pg.query('SELECT revision,active_policy_id FROM t27_event_finance_state')).rows[0].active_policy_id,null);
  const a=(await pg.query("INSERT INTO t27_event_finance_policies(policy,actor) VALUES ('{}','fixture') RETURNING id")).rows[0].id;
  await pg.query('UPDATE t27_event_finance_state SET active_policy_id=$1,revision=1',[a]);
  const insert="INSERT INTO t27_event_finance_entries(id,household_id,kind,cents,contribution_id,contribution_snapshot,occurred_on,reference,status,input,actor) VALUES ($1,'a','credit',100,'one','{}','2026-12-30','fixture','approved','{}','fixture')";
  await pg.query(insert,['00000000-0000-4000-8000-000000000001']);
  await assert.rejects(pg.query(insert,['00000000-0000-4000-8000-000000000002']));
  await pg.exec("UPDATE t27_event_finance_entries SET status='voided'");
  await pg.query(insert,['00000000-0000-4000-8000-000000000002']);
  assert.equal(Number((await pg.query("SELECT count(*) AS n FROM t27_event_finance_entries WHERE status='approved'")).rows[0].n),1);
 }finally{await pg.close();}
});
