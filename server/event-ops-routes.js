import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {MEALS} from '../public/event-catalog.js';
import {uuid} from './event-shopping-engine.js';
import {handleShopping} from './event-shopping-routes.js';
import {changeWorkspace,sourceProposals,operationalSummary} from './event-ops-engine.js';
const error=(status,message)=>{throw Object.assign(new Error(message),{status});};
const actorKey=a=>a.role==='admin'?'admin:'+a.email:'guest:'+a.householdId;
function localMinute(){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
async function snapshot(db){
 const [r]=await db`SELECT os.revision,os.payload AS workspace,ps.revision AS plan_revision,ps.active_version_id::text AS version,pv.payload AS plan,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'archived',archived_at IS NOT NULL)),'[]'::jsonb) FROM households) AS homes FROM t27_event_ops_state os CROSS JOIN t27_event_plan_state ps LEFT JOIN t27_event_plan_versions pv ON pv.id=ps.active_version_id WHERE os.id=1 AND ps.id=1`;
 if(!r)error(503,'Липсва оперативен регистър.');
 return r;
}
function context(r){return {homes:r.homes,plan:r.plan,version:r.version,slots:MEALS};}
async function projection(db,r,actor){
 const admin=actor.role==='admin',ctx=context(r),w=r.workspace;
 let procurement=null;
 try{
  const result=await handleShopping(db,actor.role+'/shopping-center',{},actor);
  if(result.revision===r.plan_revision)procurement=result.calculation;
 }catch(e){if(e.status!==503)throw e;}
 const summary=operationalSummary(w,ctx,localMinute(),procurement);
 const publicRow=x=>{const {sourceNote,...row}=x;return admin?x:row;};
 const program=w.program.map(p=>{
  const slot=MEALS.find(s=>s.id===p.mealId);
  return {...publicRow(p),...(slot?{day:slot.day,start:r.plan?.meals?.[slot.id]?.time||null,end:null}:{} )};
 });
 return {revision:r.revision,planRevision:r.plan_revision,active:!!r.plan,importedVersion:w.importedVersion,ownHouseholdId:actor.householdId??null,
 homes:r.homes.map(h=>({id:h.id,title:h.title,archived:h.archived})),tasks:w.tasks.map(publicRow),equipment:w.equipment.map(publicRow),program,
 meals:MEALS.map(s=>({id:s.id,day:s.day,title:s.title,time:r.plan?.meals?.[s.id]?.time||null})),
 recipes:Object.entries(r.plan?.cards||{}).map(([id,c])=>({id,title:c.title,slot:c.slot})),products:Object.entries(r.plan?.products||{}).map(([id,p])=>({id,title:p.title})),
 sourceCounts:admin&&r.plan?(()=>{const p=sourceProposals(r.plan,MEALS);return {tasks:p.tasks.length,equipment:p.equipment.length,program:p.program.length,decisions:p.decisionCount};})():null,
 summary};
}
export async function handleOperations(db,path,b,actor){
 const admin=actor.role==='admin',action=path.split('/')[1],who=actorKey(actor);
 if(!['ops-center','ops-change'].includes(action)||(!admin&&(actor.role!=='guest'||!actor.householdId)))error(403,'Нямаш достъп.');
 const [schema]=await db`SELECT to_regclass('public.t27_event_ops_state') IS NOT NULL AND to_regclass('public.t27_event_ops_audit') IS NOT NULL AND to_regclass('public.t27_event_plan_state') IS NOT NULL AS ready`;
 if(!schema?.ready)error(503,'Оперативният модул още не е активиран.');
 if(action==='ops-center')return projection(db,await snapshot(db),actor);
 if(!uuid(b.requestId)||!Number.isSafeInteger(b.workspaceRevision)||!Number.isSafeInteger(b.planRevision)||!b.operation||typeof b.operation!=='object'||Array.isArray(b.operation)||JSON.stringify(b.operation).length>20000)error(400,'Невалидна заявка.');
 // Include expected revisions in the retry identity; never replay another user's request.
 const input={workspaceRevision:b.workspaceRevision,planRevision:b.planRevision,operation:b.operation};
 const retry=async()=>{const [old]=await db`SELECT actor,operation,revision FROM t27_event_ops_audit WHERE request_id=${b.requestId}::uuid`;if(!old)return null;if(old.actor!==who||!isDeepStrictEqual(old.operation,input))error(409,'Идентификаторът вече е използван.');return {ok:true,revision:old.revision,replayed:true};};
 const old=await retry();if(old)return old;
 const r=await snapshot(db);
 if(r.revision!==b.workspaceRevision||r.plan_revision!==b.planRevision)error(409,'Планът е променен. Обнови и прегледай.');
 const ctx=context(r);
 const next=changeWorkspace(r.workspace,b.operation,actor,ctx,randomUUID);
 const [saved]=await db`WITH plan_lock AS (SELECT id FROM t27_event_plan_state WHERE id=1 AND revision=${r.plan_revision} FOR UPDATE), changed AS (UPDATE t27_event_ops_state st SET payload=${JSON.stringify(next)}::jsonb,revision=revision+1 FROM plan_lock WHERE st.id=1 AND st.revision=${r.revision} AND (${admin} OR EXISTS(SELECT 1 FROM households WHERE id=${actor.householdId??''} AND archived_at IS NULL)) RETURNING st.revision), audit AS (INSERT INTO t27_event_ops_audit(request_id,actor,operation,revision,previous_payload) SELECT ${b.requestId}::uuid,${who},${JSON.stringify(input)}::jsonb,revision,${JSON.stringify(r.workspace)}::jsonb FROM changed RETURNING revision) SELECT revision FROM audit`;
 if(!saved){const replay=await retry();if(replay)return replay;error(409,'Планът или задачите са променени. Обнови.');}
 return {ok:true,revision:saved.revision};
}
