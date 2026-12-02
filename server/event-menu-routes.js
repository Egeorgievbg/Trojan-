import {randomUUID,createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {MEALS} from '../public/event-catalog.js';
import {projectPlan} from './event-hub.js';
import {calculatePlan,applyOperation,normalizeOperation,validateActivation} from './event-menu-engine.js';
const err=(status,message)=>{throw Object.assign(new Error(message),{status});};
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const ver=x=>typeof x==='string'&&/^[1-9]\d{0,17}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0&&x<2147483647;
const newId=()=>randomUUID().replaceAll('-','');
async function ready(db){
 const [r]=await db`SELECT to_regclass('public.t27_event_plan_state') IS NOT NULL AND to_regclass('public.t27_event_change_requests') IS NOT NULL AND to_regprocedure('public.t27_transition_event_plan(integer,bigint,text,text,uuid)') IS NOT NULL AS ready`;
 if(!r?.ready)err(503,'Модулът за редакции още не е активиран.');
}
async function state(db){
 const [r]=await db`SELECT st.revision,st.active_version_id::text AS version,v.payload FROM t27_event_plan_state st LEFT JOIN t27_event_plan_versions v ON v.id=st.active_version_id WHERE st.id=1`;
 if(!r)err(503,'Липсва състояние на плана.');return r;
}
async function version(db,key){
 if(!ver(key))err(400,'Невалидна версия.');
 const [r]=await db`SELECT id::text AS id,payload FROM t27_event_plan_versions WHERE id=${key}::bigint`;
 if(!r)err(404,'Версията липсва.');return r;
}
async function members(db){
 const rows=await db`SELECT m.id,m.name,m.child,m.household_id AS "householdId",h.title AS family,s.revision=s.submitted_revision AS final,s.submitted_revision AS "surveyRevision",s.submitted->'attendance'->m.id AS attendance FROM members m JOIN households h ON h.id=m.household_id LEFT JOIN t27_surveys s ON s.household_id=h.id WHERE m.archived_at IS NULL AND h.archived_at IS NULL`;
 if(rows.some(r=>r.final!==true||r.attendance?.status!=='yes'))err(409,'Присъствието се нуждае от уточнение.');
 return rows.map(r=>({...r,meals:r.attendance.meals}));
}
async function transition(db,current,target,actor,action,request=null){
 // Lock current member/survey rows before comparing the target's revision bindings.
 // The existing transition function still owns the menu CAS and audit.
 const [r]=await db`WITH live AS MATERIALIZED (
   SELECT m.id,m.household_id,s.revision,s.submitted_revision FROM members m
   JOIN households h ON h.id=m.household_id JOIN t27_surveys s ON s.household_id=h.id
   WHERE m.archived_at IS NULL AND h.archived_at IS NULL FOR SHARE OF m,h,s
 ), target AS (SELECT payload FROM t27_event_plan_versions WHERE id=${target}::bigint)
 SELECT CASE WHEN ${action}='reject' OR EXISTS(
   SELECT 1 FROM target t WHERE jsonb_typeof(t.payload->'member_bindings')='object'
   AND jsonb_typeof(t.payload->'member_binding_households')='object'
   AND jsonb_typeof(t.payload->'member_binding_revisions')='object'
   AND (SELECT count(*) FROM live)=(SELECT count(*) FROM jsonb_each_text(t.payload->'member_bindings'))
   AND (SELECT count(*) FROM members m JOIN households h ON h.id=m.household_id WHERE m.archived_at IS NULL AND h.archived_at IS NULL)=(SELECT count(*) FROM live)
   AND NOT EXISTS(SELECT 1 FROM jsonb_each_text(t.payload->'member_bindings') b LEFT JOIN live l ON l.id=b.value
      WHERE l.id IS NULL OR l.revision IS DISTINCT FROM l.submitted_revision
      OR l.household_id IS DISTINCT FROM t.payload->'member_binding_households'->>b.key
      OR l.submitted_revision::text IS DISTINCT FROM t.payload->'member_binding_revisions'->>b.key)
 ) THEN t27_transition_event_plan(${current.revision}::integer,${target}::bigint,${actor},${action},${request}::uuid) ELSE NULL END AS revision`;
 if(r?.revision==null)err(409,'Планът или предложението са променени. Обнови страницата.');return {ok:true,revision:r.revision};
}
async function stage(db,p){
 const canonical=JSON.stringify(p),digest=createHash('sha256').update(canonical).digest('hex');
 const [r]=await db`INSERT INTO t27_event_plan_versions(digest,payload) VALUES (${digest},${canonical}::jsonb) ON CONFLICT(digest) DO UPDATE SET digest=EXCLUDED.digest WHERE t27_event_plan_versions.payload=EXCLUDED.payload RETURNING id::text AS id`;
 if(!r)err(409,'Конфликт на версия.');return r.id;
}
const guestPaths=new Set(['guest/menu-requests','guest/menu-propose']);
const adminPaths=new Set(['admin/menu-versions','admin/menu-preview','admin/menu-activate','admin/menu-edit','admin/menu-resolve']);
export async function handleEventMenu(db,path,body,query,actor){
 const admin=actor.role==='admin';
 if(admin?!adminPaths.has(path):actor.role!=='guest'||!actor.householdId||!guestPaths.has(path))err(403,'Нямаш достъп.');
 await ready(db);const current=await state(db);
 if(path==='guest/menu-requests'){
  return {requests:await db`SELECT id::text,base_revision AS revision,operation,status FROM t27_event_change_requests WHERE household_id=${actor.householdId} ORDER BY created_at DESC LIMIT 50`};
 }
 if(path==='admin/menu-versions'){
  const versions=await db`SELECT id::text,created_at,digest FROM t27_event_plan_versions ORDER BY id DESC LIMIT 50`;
  const requests=await db`SELECT r.id::text,r.base_revision AS revision,r.operation,r.status,h.title AS family FROM t27_event_change_requests r JOIN households h ON h.id=r.household_id WHERE r.status='pending' AND h.archived_at IS NULL ORDER BY r.created_at DESC LIMIT 100`;
  return {versions,requests,revision:current.revision,activeVersion:current.version};
 }
 if(path==='admin/menu-preview'){
  const v=await version(db,query?.id),warnings=[];let calculated=null;
  try{calculated=validateActivation(v.payload,MEALS,await members(db),{requireRevisionBindings:true});}catch(e){if(!e.status||e.status>=500)throw e;warnings.push(e.message);}
  const activeMembers=await members(db).catch(e=>{if(e.status===409)return [];throw e;});
  return {id:v.id,plan:projectPlan(v.payload,MEALS,activeMembers,{organizer:true}),calculated,warnings,coverageReviewRequired:true};
 }
 if(path==='guest/menu-propose'){
  if(body.operation?.kind==='publish-recipe')err(403,'Само организаторът публикува прегледани инструкции.');
  if(!uuid(body.requestId))err(400,'Липсва идентификатор на предложението.');
  const [prior]=await db`SELECT household_id,base_revision,operation FROM t27_event_change_requests WHERE id=${body.requestId}::uuid`;
  if(prior){if(prior.household_id!==actor.householdId||prior.base_revision!==body.revision||!isDeepStrictEqual(prior.operation,normalizeOperation(body.operation)))err(409,'Идентификаторът вече е използван.');return {ok:true,id:body.requestId,replayed:true};}
 }
 if(!rev(body.revision)||body.revision!==current.revision)err(409,'Планът е променен. Обнови страницата.');
 if(path==='guest/menu-propose'){
  if(!current.payload)err(409,'Няма активен план.');
  const operation=normalizeOperation(body.operation);applyOperation(current.payload,operation,MEALS,newId());
  const requestId=body.requestId;
  const [r]=await db`INSERT INTO t27_event_change_requests(id,household_id,base_revision,operation) SELECT ${requestId}::uuid,${actor.householdId},revision,${JSON.stringify(operation)}::jsonb FROM t27_event_plan_state WHERE id=1 AND revision=${current.revision} AND EXISTS (SELECT 1 FROM households WHERE id=${actor.householdId} AND archived_at IS NULL) ON CONFLICT(id) DO NOTHING RETURNING id::text`;
  if(!r){const [prior]=await db`SELECT household_id,base_revision,operation FROM t27_event_change_requests WHERE id=${requestId}::uuid`;if(prior?.household_id===actor.householdId&&prior.base_revision===current.revision&&isDeepStrictEqual(prior.operation,operation))return {ok:true,id:requestId,replayed:true};err(409,'Планът или предложението са променени.');}return {ok:true,id:r.id};
 }
 if(path==='admin/menu-resolve'&&body.decision==='reject'){
  if(!uuid(body.id))err(400,'Невалидно предложение.');return transition(db,current,null,actor.email,'reject',body.id);
 }
 if(body.reviewed!==true)err(400,'Потвърди проверката на индивидуалните менюта и съставките.');
 if(path==='admin/menu-activate'){
  const v=await version(db,body.version);validateActivation(v.payload,MEALS,await members(db),{requireRevisionBindings:true});
  return transition(db,current,v.id,actor.email,current.version?'restore':'activate');
 }
 if(path==='admin/menu-resolve'){
  if(!uuid(body.id)||body.decision!=='accept')err(400,'Невалидно решение.');
  const [r]=await db`SELECT r.operation,r.base_revision FROM t27_event_change_requests r JOIN households h ON h.id=r.household_id WHERE r.id=${body.id}::uuid AND r.status='pending' AND h.archived_at IS NULL`;
  if(!r||r.base_revision!==current.revision||!current.payload)err(409,'Предложението е остаряло или вече обработено.');
  if(r.operation?.kind==='publish-recipe')err(403,'Публикуването изисква пряка организаторска редакция.');
  const p=applyOperation(current.payload,r.operation,MEALS,newId());validateActivation(p,MEALS,await members(db),{requireRevisionBindings:true});
  return transition(db,current,await stage(db,p),actor.email,'accept',body.id);
 }
 if(path==='admin/menu-edit'){
  if(!current.payload)err(409,'Няма активен план.');
  const p=applyOperation(current.payload,body.operation,MEALS,newId());validateActivation(p,MEALS,await members(db),{requireRevisionBindings:true});
  return transition(db,current,await stage(db,p),actor.email,'edit');
 }
 err(404,'Няма такъв маршрут.');
}
