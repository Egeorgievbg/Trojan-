import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isolatedEvent } from './fixture.mjs';

test('public menu votes expose only family totals and PIN edits stay menu-only', async t => {
  const { pg, handler, menuEditPin } = await isolatedEvent();
  async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
    let status = 200, data;
    const res = {
      setHeader() {}, getHeader() { return undefined; },
      status(code) { status = code; return this; },
      json(value) { data = value; return this; }
    };
    await handler({
      method, query: { path: 'v2/' + path }, url: '/api/v2/' + path,
      body, headers: { host: 'example.test', 'content-type': 'application/json' }
    }, res);
    return { status, data };
  }

  await pg.query(`INSERT INTO t27_surveys(household_id,questionnaire_version,revision,draft,submitted_revision,submitted,submitted_at)
    VALUES ('household-a',1,1,'{}'::jsonb,1,
      '{"people":{"adult-a1":{"selected":{"main":["pork-neck"]}}},"attendance":{"adult-a1":{"status":"yes"}}}'::jsonb,now())`);

  await t.test('public GET returns counts without household or participant identifiers', async () => {
    const result = await request('menu/votes');
    assert.equal(result.status, 200);
    assert.equal(result.data.householdCount, 4);
    assert.equal(result.data.votingHouseholds, 1);
    assert.equal(result.data.votes.find(vote => vote.id === 'pork-neck').votes, 1);
    const serialized = JSON.stringify(result.data);
    for (const privateValue of ['household-a','Примерно семейство А','Гост А1','adult-a1','familyId','name']) {
      assert.equal(serialized.includes(privateValue), false, `public result contains ${privateValue}`);
    }
  });

  await t.test('wrong PIN is rejected and a valid PIN changes only the menu ballot', async () => {
    const choices = { main: ['kebapche'], side: [], breakfast: [], sweet: [], drink: [], tradition: [] };
    assert.equal((await request('menu/votes/edit', { familyNumber: 1, pin: '1234', selections: choices })).status, 401);
    const saved = await request('menu/votes/edit', { familyNumber: 1, pin: menuEditPin, selections: choices });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.votes.find(vote => vote.id === 'kebapche').votes, 1);
    assert.equal(saved.data.votes.find(vote => vote.id === 'pork-neck').votes, 0);
    const [privateSurvey] = (await pg.query("SELECT submitted->'people'->'adult-a1'->'selected' AS choices FROM t27_surveys WHERE household_id='household-a'")).rows;
    assert.deepEqual(privateSurvey.choices, { main: ['pork-neck'] });
  });

  await t.test('invalid menu choices and family numbers are rejected', async () => {
    const base = { pin: menuEditPin, selections: { main: ['private-restriction'] } };
    assert.equal((await request('menu/votes/edit', { ...base, familyNumber: 1 })).status, 400);
    assert.equal((await request('menu/votes/edit', { familyNumber: 99, pin: menuEditPin, selections: { main: [] } })).status, 400);
  });

  await pg.close();
});
