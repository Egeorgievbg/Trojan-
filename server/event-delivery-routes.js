import {randomUUID} from 'node:crypto';
import {MEALS} from '../public/event-catalog.js';
import {uuid} from './event-shopping-engine.js';
import {readEventHub} from './event-hub.js';
import {handleShopping} from './event-shopping-routes.js';
import {handleFinance} from './event-finance-routes.js';
import {handleOperations} from './event-ops-routes.js';
import {categories,decisionSources,normalizeDecision,projectDecision,inbox,reportRows,toCSV,exportKinds} from './event-delivery-engine.js';
const err=(status,message)=>{throw Object.assign(new Error(message),{status});};
const key=a=>a.role==='admin'?'admin':'guest:'+a.householdId;
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
async function state(db){
 const [r]=await db`SELECT ps.revision,ps.active_version_id::text AS version,pv.payload FROM t27_event_plan_state ps LEFT JOIN t27_event_plan_versions pv ON pv.id=ps.active_version_id WHERE ps.id=1`;
 if(!r)err(503,'Липсва план.');return r;
}
async function notices(db,a){
 const home=a.householdId??'',admin=a.role==='admin',who=key(a);
 // Generic titles only. Scope finance and private messages before returning rows.
 const rows=await db`WITH events AS (SELECT 'menu:'||revision AS key,'all' AS audience,'menu' AS category,'menu' AS tab,'Промяна в менюто' AS title,created_at FROM t27_event_plan_audit UNION ALL SELECT 'request:'||id::text,'admin','menu','menu','Ново предложение за меню',created_at FROM t27_event_change_requests UNION ALL SELECT 'request-result:'||id::text,household_id,'menu','menu','Решение по предложение за меню',resolved_at FROM t27_event_change_requests WHERE resolved_at IS NOT NULL UNION ALL SELECT 'ops:'||revision,'all','tasks','tasks','Обновена организация на събитието',created_at FROM t27_event_ops_audit UNION ALL SELECT 'contribution:'||a.household_id||':'||a.contribution_id||':'||md5(a.proposal::text)||':'||a.accepted_at::text,a.household_id,'announcements','contributions','Одобрен семеен принос',a.accepted_at FROM t27_contribution_acceptances a JOIN households h ON h.id=a.household_id JOIN t27_surveys s ON s.household_id=a.household_id WHERE h.archived_at IS NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) i WHERE i=a.proposal) UNION ALL SELECT 'finance:'||id::text||':'||revision,household_id,'finance','budget','Обновен финансов запис',coalesce(resolved_at,created_at) FROM t27_event_finance_entries UNION ALL SELECT 'finance-recipient:'||id::text||':'||revision,to_household_id,'finance','budget','Обновен семеен превод',coalesce(resolved_at,created_at) FROM t27_event_finance_entries WHERE kind='transfer' UNION ALL SELECT 'finance-admin:'||id::text||':'||revision,'admin','finance','budget','Финансов запис за преглед',coalesce(resolved_at,created_at) FROM t27_event_finance_entries UNION ALL SELECT 'private-message:'||id::text,CASE WHEN sender_role='guest' THEN 'admin' ELSE household_id END,'messages','chat','Ново лично съобщение',created_at FROM t27_messages UNION ALL SELECT 'group-message:'||id::text,'all','messages','chat','Ново общо съобщение',created_at FROM t27_event_group_messages WHERE NOT (sender_role=CASE WHEN ${admin} THEN 'admin' ELSE 'guest' END AND (${admin} OR household_id=${home})) UNION ALL SELECT 'decision:'||id::text||':'||revision,CASE visibility WHEN 'private' THEN 'admin' WHEN 'shared' THEN 'all' ELSE household_id END,'decisions','decisions','Организационен въпрос за преглед',updated_at FROM t27_event_decisions UNION ALL SELECT 'decision-admin:'||id::text||':'||revision,'admin','decisions','decisions','Предложение по семеен въпрос',updated_at FROM t27_event_decisions WHERE visibility='household' AND status='proposed' UNION ALL SELECT 'task-due:'||(t->>'id')||':'||(t->>'revision')||':'||CASE WHEN (t->>'dueDay')::date < (now() AT TIME ZONE 'Europe/Sofia')::date THEN 'late' ELSE 'soon' END,t->>'owner','tasks','tasks',CASE WHEN (t->>'dueDay')::date < (now() AT TIME ZONE 'Europe/Sofia')::date THEN 'Просрочена задача' ELSE 'Наближаващ срок на задача' END,(now() AT TIME ZONE 'Europe/Sofia')::date::timestamp AT TIME ZONE 'Europe/Sofia' FROM t27_event_ops_state CROSS JOIN LATERAL jsonb_array_elements(payload->'tasks') t WHERE t->>'approved'='true' AND t->>'status' NOT IN ('done','cancelled') AND t->>'owner' IS NOT NULL AND t->>'dueDay' IS NOT NULL AND (t->>'dueDay')::date <= (now() AT TIME ZONE 'Europe/Sofia')::date+1) SELECT key,audience,category,tab,title,created_at FROM events WHERE created_at IS NOT NULL AND (audience='all' OR audience=CASE WHEN ${admin} THEN 'admin' ELSE ${home} END) ORDER BY created_at DESC,key LIMIT 300`;
 const reads=await db`SELECT event_key FROM t27_event_inbox_reads WHERE actor_key=${who} AND event_key=ANY(${rows.map(x=>x.key)}::text[])`;
 const [prefs]=await db`SELECT categories FROM t27_event_inbox_preferences WHERE actor_key=${who}`;
 const events=inbox(rows,reads.map(x=>x.event_key),prefs?.categories??null,a);
 return {events,unread:events.filter(x=>!x.read).length,preferences:prefs?.categories??categories};
}
async function decisions(db,a){
 const [s]=await db`SELECT ps.active_version_id::text AS version,v.payload FROM t27_event_plan_state ps LEFT JOIN t27_event_plan_versions v ON v.id=ps.active_version_id WHERE ps.id=1`;
 const rows=await db`SELECT * FROM t27_event_decisions WHERE ${a.role==='admin'} OR visibility='shared' OR (visibility='household' AND household_id=${a.householdId??''}) ORDER BY due_on NULLS LAST,updated_at DESC LIMIT 250`;
 const homes=a.role==='admin'?await db`SELECT id,title FROM households WHERE archived_at IS NULL ORDER BY title`:[];
 return {rows:rows.map(r=>projectDecision(r,a)).filter(Boolean),homes,sourceCount:a.role==='admin'?decisionSources(s?.payload).length:null,imported:rows.filter(r=>r.source_key).length};
}
async function reportState(db){
 const [r]=await db`SELECT ps.revision,ps.active_version_id::text AS version,md5(jsonb_build_object('households',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) FROM households x),'members',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) FROM members x),'surveys',(SELECT coalesce(jsonb_agg(jsonb_build_array(x.household_id,x.revision,x.submitted_revision,x.submitted) ORDER BY x.household_id),'[]'::jsonb) FROM t27_surveys x),'supplies',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) FROM t27_event_supply_entries x),'claims',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.product_id),'[]'::jsonb) FROM t27_event_shopping_claims x),'acceptances',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.household_id,x.contribution_id),'[]'::jsonb) FROM t27_contribution_acceptances x),'mappings',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.household_id,x.contribution_id),'[]'::jsonb) FROM t27_event_contribution_mappings x),'finance_state',(SELECT to_jsonb(x) FROM t27_event_finance_state x WHERE id=1),'finance_entries',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) FROM t27_event_finance_entries x),'ops',(SELECT to_jsonb(x) FROM t27_event_ops_state x WHERE id=1))::text) AS fingerprint FROM t27_event_plan_state ps WHERE ps.id=1`;
 if(!r)err(503,'Липсва план.');return r;
}
async function reports(db,a,kind){
 if(!exportKinds.includes(kind))err(400,'Невалиден отчет.');
 const first=await reportState(db);
 const need=kind==='summary'?exportKinds:[kind];
 const uses=(...ks)=>ks.some(k=>need.includes(k));
 const [hub,shop,ops,finance]=await Promise.all([
 readEventHub(db,a),
 uses('shopping','remaining','purchases','contributions')?handleShopping(db,a.role+'/shopping-center',{},a):null,
 uses('timeline','equipment','tasks','program','settlement')?handleOperations(db,a.role+'/ops-center',{},a):null,
 uses('budget','settlement')?handleFinance(db,a.role+'/finance-center',{},a):null
 ]);
 const last=await reportState(db);
 if(first.fingerprint!==last.fingerprint||first.revision!==last.revision||shop&&shop.revision!==last.revision||ops&&ops.planRevision!==last.revision)err(409,'Организационните данни са променени по време на отчета. Повтори.');
 const generatedAt=new Date().toISOString();
 const rows=[['TROJAN 2027',kind],['Генериран UTC',generatedAt],['Версия на плана',last.version??'Няма активен план'],['Ревизия на менюто',last.revision],['Ревизия на задачите',ops?.revision??''],['Ревизия на финансовата политика',finance?.revision??''],['Обхват',a.role==='admin'?'Организатор':'Семейство и общи данни'],['Бележка','Проверена съгласуваност на регистрите преди и след четене; отчетът не е заключен финансов финал.'],[],...reportRows(kind,{hub,shop,ops,finance,role:a.role})];
 if(shop?.calculation)rows.push([],['Обща прогноза оставащи покупки EUR',shop.calculation.remainingEstimateEUR],['Общо действителни покупки евроцентове',shop.calculation.actualCents],['Бележка','Сборът на отделно закръглените прогнозни редове може да се различава от общата сума.']);
 return {kind,generatedAt,version:last.version,rows,csv:toCSV(rows)};
}
export async function handleDelivery(db,path,b,a){
 const action=path.split('/')[1],admin=a.role==='admin',who=key(a);
 if(!admin&&(a.role!=='guest'||!a.householdId))err(403,'Нямаш достъп.');
 const [ready]=await db`SELECT to_regclass('public.t27_event_inbox_reads') IS NOT NULL AND to_regclass('public.t27_event_decisions') IS NOT NULL AND to_regclass('public.t27_event_group_messages') IS NOT NULL AS ready`;
 if(!ready?.ready)err(503,'Модулът още не е активиран.');
 if(action==='inbox')return notices(db,a);
 if(action==='inbox-preferences'){
  if(!Array.isArray(b.categories)||new Set(b.categories).size!==b.categories.length||b.categories.some(x=>!categories.includes(x)))err(400,'Невалидни настройки.');
  await db`INSERT INTO t27_event_inbox_preferences(actor_key,categories) VALUES(${who},${b.categories}::text[]) ON CONFLICT(actor_key) DO UPDATE SET categories=EXCLUDED.categories,updated_at=now()`;return {ok:true};
 }
 if(action==='inbox-read'){
  if(!Array.isArray(b.keys)||b.keys.length>200||b.keys.some(x=>typeof x!=='string'||x.length>300))err(400,'Невалидни известия.');
  const visible=new Set((await notices(db,a)).events.map(x=>x.key)),selected=[...new Set(b.keys)].filter(x=>visible.has(x));
  await db`INSERT INTO t27_event_inbox_reads(actor_key,event_key) SELECT ${who},x FROM unnest(${selected}::text[]) x ON CONFLICT DO NOTHING`;return {ok:true};
 }
 if(action==='decisions')return decisions(db,a);
 if(action==='decision-import'){
  if(!admin)err(403,'Само организаторът импортира въпроси.');
  const s=await state(db),sources=decisionSources(s.payload);if(!s.version||!sources.length)err(409,'Няма източник за импорт.');
  if(sources.length>250)err(400,'Прекалено голям импорт.');
  const values=sources.map(x=>({id:randomUUID(),source_key:x.sourceKey,source_note:x.sourceNote,question:x.question}));
  const inserted=await db`WITH locked AS (SELECT id FROM t27_event_plan_state WHERE id=1 AND revision=${s.revision} FOR UPDATE), changed AS (INSERT INTO t27_event_decisions(id,source_key,source_note,question,category,visibility,status) SELECT r.id,r.source_key,r.source_note,r.question,'other','private','open' FROM jsonb_to_recordset(${JSON.stringify(values)}::jsonb) AS r(id uuid,source_key text,source_note text,question text) CROSS JOIN locked ON CONFLICT(source_key) DO NOTHING RETURNING id,revision), audit AS (INSERT INTO t27_event_decision_audit(decision_id,actor,revision) SELECT id,${who},revision FROM changed RETURNING id) SELECT id FROM audit`;
  return {ok:true,inserted:inserted.length};
 }
 if(action==='decision-save'){
  if(!uuid(b.id)||!Number.isSafeInteger(b.revision)||b.revision<0)err(400,'Невалиден запис.');
  if(!admin){
   const proposal=clean(b.proposal,1000);if(!proposal)err(400,'Въведи предложение.');
   const [r]=await db`WITH prior AS (SELECT * FROM t27_event_decisions WHERE id=${b.id}::uuid AND revision=${b.revision} AND visibility='household' AND household_id=${a.householdId} AND status NOT IN ('confirmed','cancelled') FOR UPDATE), changed AS (UPDATE t27_event_decisions d SET proposal=${proposal},status='proposed',revision=d.revision+1,updated_at=now() FROM prior p WHERE d.id=p.id RETURNING d.id,d.revision,to_jsonb(p) AS previous), audit AS (INSERT INTO t27_event_decision_audit(decision_id,actor,revision,previous) SELECT id,${who},revision,previous FROM changed RETURNING id) SELECT id FROM audit`;
   if(!r)err(409,'Въпросът е променен или не е достъпен.');return {ok:true};
  }
  const homes=await db`SELECT id FROM households WHERE archived_at IS NULL`;
  const x=normalizeDecision(b,homes.map(h=>h.id));
  if(b.revision>0&&x.visibility==='shared'){const [origin]=await db`SELECT source_key FROM t27_event_decisions WHERE id=${b.id}::uuid`;if(origin?.source_key)err(400,'Импортираните лични въпроси не могат да се публикуват общо. Създай отделен обезличен въпрос.');}
  if(b.revision===0){
   const [r]=await db`WITH changed AS (INSERT INTO t27_event_decisions(id,question,category,household_id,visibility,due_on,status,proposal,resolution) VALUES(${b.id}::uuid,${x.question},${x.category},${x.householdId},${x.visibility},${x.due}::date,${x.status},${x.proposal},${x.resolution}) ON CONFLICT(id) DO NOTHING RETURNING id,revision), audit AS (INSERT INTO t27_event_decision_audit(decision_id,actor,revision) SELECT id,${who},revision FROM changed RETURNING id) SELECT id FROM audit`;
   if(!r)err(409,'Записът вече съществува.');return {ok:true};
  }
  const [r]=await db`WITH prior AS (SELECT * FROM t27_event_decisions WHERE id=${b.id}::uuid AND revision=${b.revision} FOR UPDATE), changed AS (UPDATE t27_event_decisions d SET question=${x.question},category=${x.category},household_id=${x.householdId},visibility=${x.visibility},due_on=${x.due}::date,status=${x.status},proposal=${x.proposal},resolution=${x.resolution},revision=d.revision+1,updated_at=now() FROM prior p WHERE d.id=p.id RETURNING d.id,d.revision,to_jsonb(p) AS previous), audit AS (INSERT INTO t27_event_decision_audit(decision_id,actor,revision,previous) SELECT id,${who},revision,previous FROM changed RETURNING id) SELECT id FROM audit`;
  if(!r)err(409,'Въпросът е променен.');return {ok:true};
 }
 if(action==='group-chat'){
  const messages=await db`SELECT m.id::text,m.sender_role,h.title AS family,m.body,m.context_kind,m.context_id,m.created_at FROM t27_event_group_messages m LEFT JOIN households h ON h.id=m.household_id ORDER BY m.created_at DESC,m.id DESC LIMIT 100`;
  const [ops]=await db`SELECT payload FROM t27_event_ops_state WHERE id=1`;
  return {messages:messages.reverse(),tasks:(ops?.payload?.tasks||[]).filter(t=>t.approved===true).map(t=>({id:t.id,title:t.title})),meals:MEALS.map(m=>({id:m.id,title:m.title+' · '+m.day}))};
 }
 if(action==='group-send'){
  const body=clean(b.body,1200),kind=b.contextKind,id=clean(b.contextId??'',100),home=admin?null:a.householdId;
  if(!uuid(b.id)||!body||!['general','task','meal'].includes(kind)||kind==='general'&&id||kind==='meal'&&!MEALS.some(m=>m.id===id))err(400,'Невалидно съобщение.');
  if(kind==='task'){const [r]=await db`SELECT EXISTS(SELECT 1 FROM t27_event_ops_state CROSS JOIN LATERAL jsonb_array_elements(payload->'tasks') t WHERE t->>'id'=${id} AND t->>'approved'='true') AS exists`;if(!r?.exists)err(400,'Задачата липсва.');}
  const replay=async()=>{const [r]=await db`SELECT household_id,sender_role,body,context_kind,context_id FROM t27_event_group_messages WHERE id=${b.id}::uuid`;if(!r)return false;if(r.household_id!==home||r.sender_role!==a.role||r.body!==body||r.context_kind!==kind||r.context_id!==id)err(409,'Идентификаторът вече е използван.');return true;};
  if(await replay())return {ok:true,replayed:true};
  const [quota]=await db`SELECT count(*)::int AS total FROM t27_event_group_messages WHERE household_id IS NOT DISTINCT FROM ${home}::text AND sender_role=${a.role} AND created_at>now()-interval '1 minute'`;
  if(quota.total>=8)err(429,'Изпрати по-късно.');
  const [r]=await db`INSERT INTO t27_event_group_messages(id,household_id,sender_role,body,context_kind,context_id) VALUES(${b.id}::uuid,${home},${a.role},${body},${kind},${id}) ON CONFLICT(id) DO NOTHING RETURNING id`;
  if(!r&&!await replay())err(409,'Записът е променен.');return {ok:true};
 }
 if(action==='event-export')return reports(db,a,b.kind);
 err(404,'Няма такъв маршрут.');
}
