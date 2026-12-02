import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('isolated plan migration is repeatable; staging does not activate or duplicate', async () => {
  const db = new PGlite();
  try {
    const ddl = await readFile(new URL('../sql/migrations/005-event-os.sql', import.meta.url), 'utf8');
    await db.exec(ddl); await db.exec(ddl);
    const canonical = JSON.stringify({schema_version:1,status:'draft',meals:{},cards:{},ingredients:[],products:{}});
    const stage = async data => (await db.query('SELECT t27_stage_event_plan($1) AS id',[data])).rows[0].id;
    const first = await stage(canonical);
    assert.equal(await stage(canonical),first);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM t27_event_plan_versions')).rows[0].n),1);
    assert.equal((await db.query('SELECT active_version_id FROM t27_event_plan_state WHERE id=1')).rows[0].active_version_id,null);
    await assert.rejects(stage(JSON.stringify({schema_version:1,status:'published'})));
    assert.notEqual(await stage(JSON.stringify({...JSON.parse(canonical),extra:'synthetic'})),first);
  } finally {await db.close();}
});
