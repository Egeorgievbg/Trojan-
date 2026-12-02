import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('delivery migration additive, private decision and read uniqueness',async()=>{
 const pg=new PGlite();try{
 await pg.exec("CREATE TABLE households(id text PRIMARY KEY); INSERT INTO households VALUES ('a'); CREATE TABLE t27_contribution_acceptances(household_id text,contribution_id text,proposal jsonb); INSERT INTO t27_contribution_acceptances VALUES ('a','old','{}')");
 const sql=await readFile(new URL('../sql/migrations/010-event-delivery.sql',import.meta.url),'utf8');await pg.exec(sql);await pg.exec(sql);
 assert.equal((await pg.query('SELECT accepted_at FROM t27_contribution_acceptances')).rows[0].accepted_at,null);
 await pg.exec("INSERT INTO t27_event_inbox_reads(actor_key,event_key) VALUES ('guest:a','x') ON CONFLICT DO NOTHING; INSERT INTO t27_event_inbox_reads(actor_key,event_key) VALUES ('guest:a','x') ON CONFLICT DO NOTHING");
 assert.equal(Number((await pg.query('SELECT count(*) AS n FROM t27_event_inbox_reads')).rows[0].n),1);
 await assert.rejects(pg.exec("INSERT INTO t27_event_decisions(id,question,category,visibility,status) VALUES ('00000000-0000-4000-8000-000000000001','Q','other','household','open')"));
 await assert.rejects(pg.exec("INSERT INTO t27_event_decisions(id,question,category,visibility,status) VALUES ('00000000-0000-4000-8000-000000000001','Q','other','private','confirmed')"));
 }finally{await pg.close();}
});
