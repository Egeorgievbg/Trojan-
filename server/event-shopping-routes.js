import {isDeepStrictEqual} from 'node:util';
import {calculateProcurement,normalizeSupply,normalizeMapping,uuid,productId} from './event-shopping-engine.js';
const err=(status,message)=>{throw Object.assign(new Error(message),{status});};
const guestActions=new Set(['shopping-center','supply-add','supply-void','shopping-claim']);
const adminActions=new Set([...guestActions,'contribution-map']);
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
async function ready(db){
 const [r]=await db`SELECT to_regclass('public.t27_event_plan_state') IS NOT NULL AND to_regclass('public.t27_event_supply_entries') IS NOT NULL AND to_regclass('public.t27_event_contribution_mappings') IS NOT NULL AS ready`;
 if(!r?.ready)err(503,'Модулът за покупки още не е активиран.');
}
async function state(db){
 const [r]=await db`SELECT st.revision,st.active_version_id::text AS version,v.payload FROM t27_event_plan_state st LEFT JOIN t27_event_plan_versions v ON v.id=st.active_version_id WHERE st.id=1`;
 if(!r)err(503,'Липсва състояние на плана.');return r;
}
async function readCenter(db,actor){
 // One statement gives consistent menu, ledger, claims, approvals and conversion snapshots.
 const [r]=await db`SELECT st.revision,st.active_version_id::text AS version,v.payload, (SELECT coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('family',h.title)),'[]'::jsonb) FROM t27_event_supply_entries e JOIN households h ON h.id=e.household_id) AS entries, (SELECT coalesce(jsonb_agg(jsonb_build_object('productId',c.product_id,'householdId',c.household_id,'family',h.title,'archived',h.archived_at IS NOT NULL)),'[]'::jsonb) FROM t27_event_shopping_claims c JOIN households h ON h.id=c.household_id) AS claims, (SELECT coalesce(jsonb_agg(jsonb_build_object('householdId',h.id,'family',h.title,'proposal',item,'accepted',a.contribution_id IS NOT NULL,'mapping',CASE WHEN m.contribution_id IS NULL THEN NULL ELSE to_jsonb(m) END)),'[]'::jsonb) FROM t27_surveys s JOIN households h ON h.id=s.household_id CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) item LEFT JOIN t27_contribution_acceptances a ON a.household_id=h.id AND a.contribution_id=item->>'id' AND a.proposal=item LEFT JOIN t27_event_contribution_mappings m ON m.household_id=a.household_id AND m.contribution_id=a.contribution_id AND m.proposal=item WHERE h.archived_at IS NULL) AS proposals, (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title)),'[]'::jsonb) FROM households WHERE archived_at IS NULL) AS households FROM t27_event_plan_state st LEFT JOIN t27_event_plan_versions v ON v.id=st.active_version_id WHERE st.id=1`;
 if(!r)err(503,'Липсва състояние на плана.');
 const admin=actor.role==='admin', own=x=>admin||x.household_id===actor.householdId;
 const entries=r.entries.map(x=>({...x,cost_cents:Number(x.cost_cents),quantity:Number(x.quantity)}));
 const mappings=r.proposals.filter(x=>x.accepted&&x.mapping&&String(x.mapping.plan_version_id)===r.version).map(x=>x.mapping);
 const calculation=r.payload?calculateProcurement(r.payload,entries,mappings):null;
 if(calculation){
  calculation.items=calculation.items.map(x=>{const c=r.claims.find(y=>y.productId===x.id);return {...x,claim:c?{family:c.family,mine:c.householdId===actor.householdId,archived:c.archived,...(admin?{householdId:c.householdId}:{})}:null};});
  // No foreign entry identifiers in shared guest projection.
  calculation.orphanedCount=calculation.orphaned.length;delete calculation.orphaned;
 }
 const proposals=r.proposals.filter(x=>admin||x.householdId===actor.householdId).map(x=>({
  householdId:x.householdId,family:x.family,id:x.proposal.id,label:x.proposal.label||x.proposal.recipeId||'Принос',mealId:x.proposal.mealId,quantity:x.proposal.quantity,unit:x.proposal.unit,accepted:x.accepted,
  mapping:x.mapping?{targetKind:x.mapping.target_kind,targetId:x.mapping.target_id,amount:x.mapping.amount,unit:x.mapping.unit,stage:x.mapping.stage,revision:x.mapping.revision,current:String(x.mapping.plan_version_id)===r.version,...(admin?{note:x.mapping.note}:{})}:null
 }));
 return {revision:r.revision,active:!!r.payload,calculation,entries:entries.filter(own).map(x=>({id:x.id,householdId:x.household_id,family:x.family,productId:x.product_id,title:x.product_title,unit:x.unit,kind:x.kind,quantity:x.quantity,costCents:x.cost_cents,date:x.purchase_date,store:x.store,payer:x.payer,note:x.note,voided:!!x.voided_at,voidReason:x.void_reason})),proposals,households:admin?r.households:[],recipes:r.payload?Object.entries(r.payload.cards).map(([id,c])=>({id,title:c.title,slot:c.slot})):[]};
}
function actorId(actor){return actor.role==='admin'?'admin:'+actor.email:'guest:'+actor.householdId;}
function homeFor(actor,b){return actor.role==='admin'?clean(b.householdId,64):actor.householdId;}
async function existingSupply(db,id,home,b){
 const [prior]=await db`SELECT household_id,input,product_id,unit FROM t27_event_supply_entries WHERE id=${id}::uuid`;
 if(!prior)return false;
 if(prior.household_id!==home)err(409,'Идентификаторът вече е използван.');
 const normalized=normalizeSupply(b,{products:{[prior.product_id]:{unit:prior.unit}}});
 if(!isDeepStrictEqual(normalized,prior.input))err(409,'Идентификаторът вече е използван за друга покупка.');
 return true;
}
export async function handleShopping(db,path,b,actor){
 const action=path.split('/')[1],admin=actor.role==='admin',who=actorId(actor);
 if(admin?!adminActions.has(action):actor.role!=='guest'||!actor.householdId||!guestActions.has(action))err(403,'Нямаш достъп.');
 await ready(db);
 if(action==='shopping-center')return readCenter(db,actor);
 if(action==='supply-void'){
  if(!uuid(b.id)||!clean(b.reason,250))err(400,'Посочи причина за анулиране.');
  // Historical records remain correctable even if a product was removed or a household archived.
  const [r]=await db`WITH changed AS (UPDATE t27_event_supply_entries SET voided_at=now(),voided_by=${who},void_reason=${clean(b.reason,250)} WHERE id=${b.id}::uuid AND voided_at IS NULL AND (${admin} OR household_id=${actor.householdId??''}) RETURNING id), audit AS (INSERT INTO t27_event_procurement_audit(actor,action,target,detail) SELECT ${who},'supply-void',id::text,jsonb_build_object('reason',${clean(b.reason,250)}::text) FROM changed RETURNING id) SELECT id FROM audit`;
  if(!r){const [prior]=await db`SELECT voided_at FROM t27_event_supply_entries WHERE id=${b.id}::uuid AND (${admin} OR household_id=${actor.householdId??''})`;if(!prior?.voided_at)err(404,'Записът не е наличен.');}
  return {ok:true};
 }
 const home=homeFor(actor,b);
 if(action==='supply-add'){
  if(!uuid(b.id)||!home)err(400,'Невалиден запис.');
  if(await existingSupply(db,b.id,home,b))return {ok:true,id:b.id,replayed:true};
 }
 const current=await state(db);
 if(!current.payload||!Number.isSafeInteger(b.revision)||b.revision!==current.revision)err(409,'Менюто е променено или няма активен план. Обнови.');
 if(action==='supply-add'){
  const x=normalizeSupply(b,current.payload),title=current.payload.products[x.productId].title;
  const [r]=await db`WITH locked AS (SELECT active_version_id FROM t27_event_plan_state WHERE id=1 AND revision=${current.revision} FOR UPDATE), changed AS (INSERT INTO t27_event_supply_entries(id,household_id,product_id,product_title,unit,kind,quantity,cost_cents,purchase_date,store,payer,note,plan_version_id,input,created_by) SELECT ${x.id}::uuid,${home},${x.productId},${title},${x.unit},${x.kind},${x.quantity},${x.costCents},${x.date}::date,${x.store},${x.payer},${x.note},active_version_id,${JSON.stringify(x)}::jsonb,${who} FROM locked WHERE EXISTS(SELECT 1 FROM households WHERE id=${home} AND archived_at IS NULL) ON CONFLICT(id) DO NOTHING RETURNING id), audit AS (INSERT INTO t27_event_procurement_audit(actor,action,target) SELECT ${who},'supply-add',id::text FROM changed RETURNING id) SELECT id FROM audit`;
  if(!r&&!await existingSupply(db,b.id,home,b))err(409,'Планът или семейният достъп са променени.');
  return {ok:true,id:b.id,replayed:!r};
 }
 if(action==='shopping-claim'){
  if(!productId(b.productId)||!Object.hasOwn(current.payload.products,b.productId)||!['claim','release'].includes(b.action))err(400,'Невалиден продукт.');
  if(b.action==='claim'){
   if(!home)err(400,'Избери семейство.');
   const [r]=await db`WITH locked AS (SELECT id FROM t27_event_plan_state WHERE id=1 AND revision=${current.revision} FOR UPDATE), changed AS (INSERT INTO t27_event_shopping_claims(product_id,household_id) SELECT ${b.productId},${home} FROM locked WHERE EXISTS(SELECT 1 FROM households WHERE id=${home} AND archived_at IS NULL) ON CONFLICT(product_id) DO NOTHING RETURNING product_id), audit AS (INSERT INTO t27_event_procurement_audit(actor,action,target,detail) SELECT ${who},'claim',product_id,jsonb_build_object('household',${home}::text) FROM changed RETURNING id) SELECT id FROM audit`;
   if(!r){const [c]=await db`SELECT household_id FROM t27_event_shopping_claims WHERE product_id=${b.productId}`;if(c?.household_id!==home)err(409,'Продуктът вече е поет или планът е променен.');}
  }else{
   const [r]=await db`WITH locked AS (SELECT id FROM t27_event_plan_state WHERE id=1 AND revision=${current.revision} FOR UPDATE), changed AS (DELETE FROM t27_event_shopping_claims c USING locked WHERE c.product_id=${b.productId} AND (${admin} OR c.household_id=${home}) RETURNING c.product_id,c.household_id), audit AS (INSERT INTO t27_event_procurement_audit(actor,action,target,detail) SELECT ${who},'release',product_id,jsonb_build_object('household',household_id) FROM changed RETURNING id) SELECT id FROM audit`;
   if(!r)err(409,'Ангажиментът липсва, не е твой или планът е променен.');
  }
  return {ok:true};
 }
 if(action==='contribution-map'){
  const contributionId=clean(b.contributionId,100);
  if(!home||!contributionId||!Number.isSafeInteger(b.mappingRevision)||b.mappingRevision<0)err(400,'Невалидно съпоставяне.');
  const [a]=await db`SELECT a.proposal FROM t27_contribution_acceptances a JOIN households h ON h.id=a.household_id JOIN t27_surveys s ON s.household_id=h.id WHERE h.archived_at IS NULL AND a.household_id=${home} AND a.contribution_id=${contributionId} AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) item WHERE item=a.proposal)`;
  if(!a)err(409,'Приносът не е одобрен или е редактиран.');
  const x=normalizeMapping(b,current.payload,a.proposal);
  const [r]=await db`WITH locked AS (SELECT active_version_id FROM t27_event_plan_state WHERE id=1 AND revision=${current.revision} FOR UPDATE), eligible AS (SELECT l.active_version_id,a.proposal FROM locked l JOIN t27_contribution_acceptances a ON a.household_id=${home} AND a.contribution_id=${contributionId} JOIN households h ON h.id=a.household_id JOIN t27_surveys s ON s.household_id=h.id WHERE h.archived_at IS NULL AND a.proposal=${JSON.stringify(a.proposal)}::jsonb AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) item WHERE item=a.proposal)), changed AS (INSERT INTO t27_event_contribution_mappings(household_id,contribution_id,plan_version_id,proposal,target_kind,target_id,amount,unit,stage,note,actor) SELECT ${home},${contributionId},active_version_id,proposal,${x.targetKind},${x.targetId},${x.amount},${x.unit},${x.stage},${x.note},${who} FROM eligible WHERE ${b.mappingRevision}::integer=0 OR EXISTS (SELECT 1 FROM t27_event_contribution_mappings WHERE household_id=${home} AND contribution_id=${contributionId} AND revision=${b.mappingRevision}) ON CONFLICT(household_id,contribution_id) DO UPDATE SET plan_version_id=EXCLUDED.plan_version_id,proposal=EXCLUDED.proposal,target_kind=EXCLUDED.target_kind,target_id=EXCLUDED.target_id,amount=EXCLUDED.amount,unit=EXCLUDED.unit,stage=EXCLUDED.stage,note=EXCLUDED.note,actor=EXCLUDED.actor,updated_at=now(),revision=t27_event_contribution_mappings.revision+1 WHERE t27_event_contribution_mappings.revision=${b.mappingRevision} RETURNING contribution_id,revision), audit AS (INSERT INTO t27_event_procurement_audit(actor,action,target,detail) SELECT ${who},'contribution-map',contribution_id,jsonb_build_object('household',${home}::text,'mapping',${JSON.stringify(x)}::jsonb,'revision',revision) FROM changed RETURNING id) SELECT id FROM audit`;
  if(!r)err(409,'Съпоставянето, приносът или планът са променени.');
  return {ok:true};
 }
 err(404,'Няма такъв маршрут.');
}
