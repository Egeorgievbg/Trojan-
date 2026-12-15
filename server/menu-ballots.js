import { createHash, timingSafeEqual } from 'node:crypto';
import { DEFAULT_DEFINITION, FOOD_GROUPS } from '../public/event-catalog.js';
import { menuVoteSnapshot } from './community.js';
import { RequestError } from './v2-data.js';

const fail = (status, message) => { throw new RequestError(status, message); };
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const currentRecipes = new Map(DEFAULT_DEFINITION.recipes.map(recipe => [recipe.id, recipe]));
const currentGroups = new Map(FOOD_GROUPS.map(group => [group.id, group]));
const failedPins = new Map();

async function ensureSchema(db) {
  const [table] = await db`SELECT to_regclass('public.t27_menu_ballots') IS NOT NULL AS present`;
  if (table?.present) return;
  await db`
    CREATE TABLE IF NOT EXISTS t27_menu_ballots (
      household_id text PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
      selections jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(selections) = 'object'),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `;
}

function safeSelections(input) {
  if (!isObject(input)) fail(400, 'Избери ястията за това семейство.');
  const result = {};
  for (const [groupId, group] of currentGroups) {
    const values = input[groupId] ?? [];
    if (!Array.isArray(values)) fail(400, 'Невалиден списък с избори.');
    const ids = [...new Set(values)];
    if (ids.length > group.limit) fail(400, `Избери до ${group.limit} предложения в „${group.title}“.`);
    for (const id of ids) {
      if (typeof id !== 'string' || currentRecipes.get(id)?.group !== groupId) {
        fail(400, 'В списъка има непознато ястие.');
      }
    }
    result[groupId] = ids;
  }
  return result;
}

function pinMatches(supplied, expected) {
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(supplied), digest(expected));
}

function verifyPin(req, supplied, expected) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const address = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || String(req.headers?.['x-real-ip'] || 'unknown');
  const key = createHash('sha256').update(address).digest('hex');
  const now = Date.now(), prior = failedPins.get(key);
  if (prior && prior.until <= now) failedPins.delete(key);
  const current = failedPins.get(key);
  if (current && current.count >= 5) fail(429, 'Твърде много опити за код. Изчакай 15 минути.');
  if (!/^\d{4}$/.test(supplied) || !pinMatches(supplied, expected)) {
    const entry = current && current.until > now ? current : { count: 0, until: now + 15 * 60 * 1000 };
    entry.count++;
    failedPins.set(key, entry);
    fail(401, 'Кодът за редакция не е верен.');
  }
  failedPins.delete(key);
}

async function summarize(db) {
  await ensureSchema(db);
  const source = await menuVoteSnapshot(db);
  const ballots = await db`
    SELECT b.household_id, b.selections FROM t27_menu_ballots b
      JOIN households h ON h.id = b.household_id
      WHERE h.archived_at IS NULL
  `;
  const activeFamilies = source.families;
  const familyIds = new Set(activeFamilies.map(family => family.id));
  const selectionsByFamily = new Map(activeFamilies.map(family => [family.id, new Map()]));
  const recipesById = new Map(source.recipes.map(recipe => [recipe.id, recipe]));

  // Start with previously submitted survey choices, collapsed to one vote per family.
  for (const person of source.people) {
    if (!person.confirmed || person.attendance === 'no' || !familyIds.has(person.familyId)) continue;
    for (const id of person.selected) {
      const recipe = recipesById.get(id);
      if (!recipe) continue;
      if (!selectionsByFamily.get(person.familyId).has(recipe.group)) selectionsByFamily.get(person.familyId).set(recipe.group, new Set());
      selectionsByFamily.get(person.familyId).get(recipe.group).add(id);
    }
  }

  // A menu-only ballot replaces that family's displayed survey choices without changing its private survey.
  for (const ballot of ballots) {
    if (!familyIds.has(ballot.household_id)) continue;
    const choices = new Map();
    for (const [groupId, ids] of Object.entries(isObject(ballot.selections) ? ballot.selections : {})) {
      for (const id of Array.isArray(ids) ? ids : []) {
        const recipe = currentRecipes.get(id);
        if (!recipe || recipe.group !== groupId) continue;
        if (!choices.has(groupId)) choices.set(groupId, new Set());
        choices.get(groupId).add(id);
      }
    }
    selectionsByFamily.set(ballot.household_id, choices);
  }

  const allRecipes = new Map(source.recipes.map(recipe => [recipe.id, recipe]));
  for (const recipe of currentRecipes.values()) if (!allRecipes.has(recipe.id)) allRecipes.set(recipe.id, recipe);
  const votes = [...allRecipes.values()].map(recipe => {
    const familyVotes = [...selectionsByFamily.values()].filter(groups => groups.get(recipe.group)?.has(recipe.id)).length;
    return { id: recipe.id, title: recipe.label || recipe.name, group: recipe.group, votes: familyVotes };
  }).sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title, 'bg'));
  const votingFamilies = [...selectionsByFamily.values()].filter(groups => [...groups.values()].some(ids => ids.size)).length;
  const groups = FOOD_GROUPS.map(group => ({
    id: group.id, title: group.title, prompt: group.prompt, limit: group.limit
  }));
  const options = [...currentRecipes.values()].filter(recipe => !recipe.archived && recipe.id !== 'sandwich').map(recipe => ({
    id: recipe.id, title: recipe.name, group: recipe.group
  }));
  return {
    householdCount: activeFamilies.length,
    votingHouseholds: votingFamilies,
    menuOnlyBallots: ballots.filter(ballot => familyIds.has(ballot.household_id)).length,
    groups,
    options,
    votes,
    generatedAt: new Date().toISOString()
  };
}

export async function handleMenuBallots(req, res, db, { json }) {
  if (req.method === 'GET') return json(res, 200, await summarize(db));
  const expected = process.env.TROJAN_MENU_EDIT_PIN;
  if (!expected) fail(503, 'Редактирането на изборите временно е изключено.');
  const body = isObject(req.body) ? req.body : {};
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  verifyPin(req, pin, expected);

  const familyNumber = Number(body.familyNumber);
  if (!Number.isInteger(familyNumber) || familyNumber < 1) fail(400, 'Избери семейство.');
  const selections = safeSelections(body.selections);
  await ensureSchema(db);
  const source = await menuVoteSnapshot(db);
  const family = source.families[familyNumber - 1];
  if (!family) fail(400, 'Това семейство вече не е активно.');
  await db`
    INSERT INTO t27_menu_ballots(household_id, selections)
      VALUES (${family.id}, ${JSON.stringify(selections)}::jsonb)
      ON CONFLICT (household_id) DO UPDATE
        SET selections = EXCLUDED.selections, updated_at = now()
  `;
  return json(res, 200, await summarize(db));
}
