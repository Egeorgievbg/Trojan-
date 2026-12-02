import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('operational state and unique audit revision',async()=>{
 const pg=new PGlite();try{
  const sql=await readFile(new URL('../sql/migrations/009-event-operations.sql',import.meta.url),'utf8');await pg.exec(sql);await pg.exec(sql);
  const [state]=(await pg.query('SELECT * FROM t27_event_ops_state')).rows;assert.equal(state.revision,0);assert.deepEqual(state.payload.tasks,[]);
  await pg.exec("INSERT INTO t27_event_ops_audit(request_id,actor,operation,revision,previous_payload) VALUES ('00000000-0000-4000-8000-000000000001','fixture','{}',1,'{}')");
  await assert.rejects(pg.exec("INSERT INTO t27_event_ops_audit(request_id,actor,operation,revision,previous_payload) VALUES ('00000000-0000-4000-8000-000000000002','fixture','{}',1,'{}')"));
 }finally{await pg.close();}
});
