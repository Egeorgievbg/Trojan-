import { DEFAULT_DEFINITION, TASKS } from '../public/event-catalog.js';
import { clean, RequestError } from './v2-data.js';

const topics = new Set(['general','menu','shopping','organization']);
const fail = (status, message) => { throw new RequestError(status, message); };
const safeObject = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

// Explicit projection: no draft, restrictions, diets, notes, attendance dates or private messages.
export function projectVotes(rows, definitions = new Map([[1, DEFAULT_DEFINITION]])) {
  const people = [], families = new Map(), recipes = new Map(), groups = new Map();
  for (const row of rows) {
    const confirmed = row.submitted_revision !== null && row.submitted_revision !== undefined;
    if (!families.has(row.household_id)) families.set(row.household_id, {
      id: row.household_id, title: row.title, confirmed,
      submittedAt: confirmed ? row.submitted_at : null,
      traditions: confirmed && Array.isArray(row.traditions) ? [...new Set(row.traditions.filter(id=>['fortune-banitsa','fortune-bread'].includes(id)))] : [],
      tasks: confirmed && Array.isArray(row.tasks) ? [...new Set(row.tasks.filter(id=>Object.hasOwn(TASKS,id)))].map(id=>({id,label:TASKS[id]})) : [],
      proposedContributions: confirmed && Number.isInteger(row.contribution_count) ? row.contribution_count : 0
    });
    if (!row.id) continue;
    const definition = definitions.get(row.questionnaire_version) || { recipes: [], groups: [] };
    const allowed = new Map((definition.recipes || []).map(recipe => [recipe.id, recipe]));
    for (const group of definition.groups || []) groups.set(group.id, {id:group.id,label:group.title});
    for (const recipe of definition.recipes || []) recipes.set(recipe.id,{id:recipe.id,label:recipe.name,group:recipe.group});
    const selected = [];
    if (confirmed) for (const [group, ids] of Object.entries(safeObject(row.selected))) {
      if (!Array.isArray(ids)) continue;
      for (const id of new Set(ids)) {
        const recipe = allowed.get(id);
        if (!recipe || recipe.group !== group) continue;
        selected.push(id);
      }
    }
    people.push({id:row.id,name:row.name,child:row.child === true,familyId:row.household_id,
      confirmed,attendance:confirmed && ['yes','maybe','no'].includes(row.attendance) ? row.attendance : 'unknown',
      selected});
  }
  return {families:[...families.values()],people,recipes:[...recipes.values()],groups:[...groups.values()]};
}

async function sharedResults(db) {
  const [rows, versions] = await Promise.all([
    db`SELECT m.id,m.name,m.child,h.id AS household_id,h.title,s.questionnaire_version,
      s.submitted_revision,s.submitted_at,
      s.submitted->'shared'->'traditions' AS traditions,
      s.submitted->'shared'->'tasks' AS tasks,
      CASE WHEN jsonb_typeof(s.submitted->'shared'->'contributions')='array'
        THEN jsonb_array_length(s.submitted->'shared'->'contributions') ELSE 0 END AS contribution_count,
      s.submitted->'people'->m.id->'selected' AS selected,
      s.submitted->'attendance'->m.id->>'status' AS attendance
      FROM households h LEFT JOIN members m ON m.household_id=h.id AND m.archived_at IS NULL
      LEFT JOIN t27_surveys s ON s.household_id=h.id
      WHERE h.archived_at IS NULL ORDER BY h.title,m.ordinal,m.id`,
    db`SELECT version,definition FROM t27_questionnaire_versions`
  ]);
  return projectVotes(rows, new Map([[1,DEFAULT_DEFINITION], ...versions.filter(v=>v.version!==1).map(v=>[v.version,v.definition])]));
}

// Private source records stay inside the server. Routes may use this narrow
// projection to publish aggregate menu counts or a household's recipe tallies.
export async function menuVoteSnapshot(db) {
  const data = await sharedResults(db);
  return {
    families: data.families.map(family => ({
      id: family.id, title: family.title, confirmed: family.confirmed
    })),
    people: data.people.map(person => ({
      familyId: person.familyId, confirmed: person.confirmed,
      attendance: person.attendance, selected: person.selected
    })),
    recipes: data.recipes,
    groups: data.groups
  };
}

export async function handleCommunity(req,res,path,db,{role,householdId=null,json}) {
  const route=path.split('/').slice(1).join('/');
  if(route==='community') {
    const data=await sharedResults(db);
    return json(res,200,{...data,viewer:{role,familyId:householdId},generatedAt:new Date().toISOString()});
  }
  const topic=String(req.method==='GET' ? req.query?.topic || 'general' : req.body?.topic || 'general');
  if(!topics.has(topic)) fail(400,'Избери валидна тема.');
  if(route==='group/messages') {
    const messages=await db`SELECT m.id,m.household_id AS "familyId",m.sender_role AS role,
      CASE WHEN m.sender_role='admin' THEN 'Организатори' ELSE h.title END AS author,
      m.body,m.recipe_id AS "recipeId",m.created_at AS "createdAt"
      FROM t27_group_messages m LEFT JOIN households h ON h.id=m.household_id
      WHERE m.topic=${topic} AND (m.sender_role='admin' OR h.archived_at IS NULL)
      ORDER BY m.created_at DESC,m.id DESC LIMIT 100`;
    return json(res,200,{messages:messages.reverse(),topic});
  }
  const body=safeObject(req.body),text=clean(body.body,1201),clientId=body.clientId;
  if(!text || text.length>1200) fail(400,'Напиши съобщение от 1 до 1200 знака.');
  if(typeof clientId!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId)) fail(400,'Невалиден идентификатор. Презареди страницата.');
  const recipeId=typeof body.recipeId==='string' ? body.recipeId : '';
  if(recipeId) {
    const [valid]=await db`SELECT 1 FROM t27_questionnaire_versions WHERE definition->'recipes' @> ${JSON.stringify([{id:recipeId}])}::jsonb LIMIT 1`;
    if(!DEFAULT_DEFINITION.recipes.some(r=>r.id===recipeId) && !valid && recipeId!=='nuggets') fail(400,'Непознато ястие.');
  }
  const senderKey=role==='guest'?householdId:'organizer';
  const [existing]=await db`SELECT id,created_at FROM t27_group_messages WHERE sender_key=${senderKey} AND client_id=${clientId}::uuid`;
  if(existing) return json(res,200,{ok:true,message:existing});
  const [quota]=await db`SELECT count(*)::integer AS total FROM t27_group_messages WHERE sender_key=${senderKey} AND created_at>now()-interval '1 minute'`;
  if(quota.total>=8) fail(429,'До 8 съобщения в минута. Изчакай малко и опитай отново.');
  const [saved]=await db`INSERT INTO t27_group_messages(sender_key,household_id,sender_role,client_id,topic,recipe_id,body)
    VALUES(${senderKey},${householdId},${role},${clientId}::uuid,${topic},${recipeId},${text})
    ON CONFLICT(sender_key,client_id) DO UPDATE SET client_id=EXCLUDED.client_id RETURNING id,created_at`;
  return json(res,200,{ok:true,message:saved});
}
