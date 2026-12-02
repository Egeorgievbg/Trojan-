import {isDeepStrictEqual} from 'node:util';
import {calculateFinance,normalizePolicy,normalizeFinancialEntry,expenseCategories,creditsNeedingReview,guardCreditSettlement} from './event-finance-engine.js';
import {calculateProcurement,uuid} from './event-shopping-engine.js';
const err=(status,message)=>{throw Object.assign(new Error(message),{status});};
const actorKey=a=>a.role==='admin'?'admin:'+a.email:'guest:'+a.householdId;
const clean=(x,max)=>typeof x==='string'&&x.trim().length<=max?x.trim():'';
async function snapshot(db){
 const [r]=await db`SELECT fs.revision,fp.policy, (SELECT policy->>'budgetCents' FROM t27_event_finance_policies ORDER BY id LIMIT 1) AS initial_budget, ps.active_version_id::text AS version,pv.payload, (SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'title',h.title,'archived',h.archived_at IS NOT NULL,'adults',(SELECT count(*)::int FROM members m JOIN t27_surveys s ON s.household_id=m.household_id WHERE m.household_id=h.id AND m.archived_at IS NULL AND NOT m.child AND s.submitted->'attendance'->m.id->>'status'='yes'),'children',(SELECT count(*)::int FROM members m JOIN t27_surveys s ON s.household_id=m.household_id WHERE m.household_id=h.id AND m.archived_at IS NULL AND m.child AND s.submitted->'attendance'->m.id->>'status'='yes'))),'[]'::jsonb) FROM households h) AS families, (SELECT coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('category',v.payload->'products'->e.product_id->>'category','mealWeights',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.slot,'weight',q.qty)),'[]'::jsonb) FROM (SELECT v.payload->'cards'->(l->>'recipe_id')->>'slot' AS slot,sum((l->>'quantity')::bigint) AS qty FROM jsonb_array_elements(v.payload->'ingredients') l WHERE l->>'product_id'=e.product_id GROUP BY 1) q WHERE q.slot IS NOT NULL))),'[]'::jsonb) FROM t27_event_supply_entries e JOIN t27_event_plan_versions v ON v.id=e.plan_version_id) AS supplies, (SELECT coalesce(jsonb_agg(to_jsonb(e)),'[]'::jsonb) FROM t27_event_finance_entries e) AS entries, (SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) FROM t27_event_contribution_mappings m JOIN t27_contribution_acceptances a ON a.household_id=m.household_id AND a.contribution_id=m.contribution_id AND a.proposal=m.proposal JOIN households h ON h.id=m.household_id JOIN t27_surveys s ON s.household_id=h.id WHERE h.archived_at IS NULL AND m.plan_version_id=ps.active_version_id AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) i WHERE i=m.proposal)) AS mappings FROM t27_event_finance_state fs CROSS JOIN t27_event_plan_state ps LEFT JOIN t27_event_finance_policies fp ON fp.id=fs.active_policy_id LEFT JOIN t27_event_plan_versions pv ON pv.id=ps.active_version_id WHERE fs.id=1 AND ps.id=1`;
 if(!r)err(503,'Липсва финансово състояние.');return r;
}
function categories(r){
 return [...new Set(['purchase:unassigned','contribution',...expenseCategories.map(x=>'other:'+x),...Object.values(r.payload?.products||{}).map(x=>'purchase:'+(x.category||'unassigned')),...r.supplies.map(x=>'purchase:'+(x.category||'unassigned'))])].sort();
}
function projection(r,a){
 const admin=a.role==='admin', mine=id=>admin||id===a.householdId;
 const supplies=r.supplies.map(x=>({...x,cost_cents:Number(x.cost_cents),quantity:Number(x.quantity)}));
 const purchases=supplies.map(x=>({id:x.id,kind:x.kind,householdId:x.household_id,cents:x.cost_cents,category:x.category,date:x.purchase_date,voided:!!x.voided_at,mealWeights:(x.mealWeights||[]).map(w=>({id:w.id,weight:Number(w.weight)}))}));
 const entries=r.entries.map(x=>({id:x.id,kind:x.kind,householdId:x.household_id,toHouseholdId:x.to_household_id,contributionId:x.contribution_id,cents:Number(x.cents),category:x.category,status:x.status,date:x.occurred_on,reference:x.reference,note:x.note,revision:x.revision,resolutionNote:x.resolution_note}));
 const procurement=r.payload?calculateProcurement(r.payload,supplies,r.mappings):null;
 const reviewIds=creditsNeedingReview(r.entries,r.mappings),reviewSet=new Set(reviewIds);
 const c=guardCreditSettlement(calculateFinance({families:r.families,purchases,entries,policy:r.policy,procurement}),reviewIds);
 // Shared totals are visible; individual ledger, balances and suggested transfers are scoped.
 c.balances=c.balances.filter(f=>mine(f.id));
 c.suggestions=c.suggestions.filter(t=>admin||t.from===a.householdId||t.to===a.householdId);
 if(c.budgetIllustration)c.budgetIllustration=Object.fromEntries(Object.entries(c.budgetIllustration).filter(([id])=>mine(id)));
 const policy=r.policy?{mode:r.policy.mode,childBps:r.policy.childBps,budgetCents:r.policy.budgetCents,reserveCents:r.policy.reserveCents,...(admin?{rules:r.policy.rules}:{})}:null;
 const eligibleCredits=admin?r.mappings.filter(m=>['delivered','used'].includes(m.stage)&&!entries.some(e=>e.kind==='credit'&&e.householdId===m.household_id&&e.contributionId===m.contribution_id&&['pending','approved'].includes(e.status))).map(m=>({householdId:m.household_id,id:m.contribution_id,label:m.proposal.label||m.proposal.recipeId||'Принос'})):[];
 return {active:!!r.payload,revision:r.revision,initialBudgetCents:r.initial_budget==null?null:Number(r.initial_budget),policy,calculation:c,categories:categories(r),households:r.families.map(f=>({id:f.id,title:f.title,archived:f.archived})),entries:entries.filter(e=>mine(e.householdId)||(e.kind==='transfer'&&mine(e.toHouseholdId))).map(e=>({...e,creditReviewRequired:reviewSet.has(e.id)})),purchases:supplies.filter(x=>mine(x.household_id)&&x.kind==='purchase').map(x=>({id:x.id,householdId:x.household_id,title:x.product_title,cents:x.cost_cents,date:x.purchase_date,voided:!!x.voided_at})),eligibleCredits,ownHouseholdId:a.householdId??null};
}
export async function handleFinance(db,path,b,a){
 const action=path.split('/')[1],admin=a.role==='admin',who=actorKey(a);
 if(admin?!['finance-center','finance-policy','finance-add','finance-resolve'].includes(action):a.role!=='guest'||!a.householdId||!['finance-center','finance-add','finance-resolve'].includes(action))err(403,'Нямаш достъп.');
 const [ready]=await db`SELECT to_regclass('public.t27_event_finance_state') IS NOT NULL AND to_regclass('public.t27_event_supply_entries') IS NOT NULL AS ready`;
 if(!ready?.ready)err(503,'Финансовият модул още не е активиран.');
 const r=await snapshot(db);
 if(action==='finance-center')return projection(r,a);
 if(action==='finance-policy'){
  if(!admin||b.approved!==true||!Number.isSafeInteger(b.revision)||b.revision!==r.revision)err(409,'Политиката е променена или не е потвърдена.');
  const p=normalizePolicy(b,r.families,categories(r));
  const [x]=await db`WITH locked AS (SELECT id FROM t27_event_finance_state WHERE id=1 AND revision=${r.revision} FOR UPDATE), version AS (INSERT INTO t27_event_finance_policies(policy,actor) SELECT ${JSON.stringify(p)}::jsonb,${who} FROM locked RETURNING id), changed AS (UPDATE t27_event_finance_state SET active_policy_id=version.id,revision=revision+1 FROM version WHERE t27_event_finance_state.id=1 RETURNING revision,active_policy_id), audit AS (INSERT INTO t27_event_finance_audit(actor,action,target,detail) SELECT ${who},'policy',active_policy_id::text,jsonb_build_object('revision',revision) FROM changed RETURNING id) SELECT revision FROM changed`;
  if(!x)err(409,'Политиката е променена.');return {ok:true,revision:x.revision};
 }
 if(action==='finance-add'){
  if(!uuid(b.id))err(400,'Невалиден идентификатор.');
  const home=admin?clean(b.householdId,64):a.householdId,x=normalizeFinancialEntry(b);
  if(!home||(!admin&&x.kind==='credit'))err(403,'Нямаш право за този запис.');
  const retry=async()=>{const [old]=await db`SELECT household_id,input FROM t27_event_finance_entries WHERE id=${b.id}::uuid`;if(!old)return false;if(old.household_id!==home||!isDeepStrictEqual(old.input,x))err(409,'Идентификаторът вече е използван.');return true;};
  if(await retry())return {ok:true,replayed:true};
  if(!r.families.some(f=>f.id===home&&!f.archived))err(400,'Семейството не е активно.');
  if(x.kind==='transfer'&&(x.toHouseholdId===home||!r.families.some(f=>f.id===x.toHouseholdId)))err(400,'Невалиден получател.');
  let credit=null;
  if(x.kind==='credit'){
   credit=r.mappings.find(m=>m.household_id===home&&m.contribution_id===x.contributionId&&['delivered','used'].includes(m.stage));
   if(!credit||b.approved!==true)err(409,'Изисква се доставен принос и изрично одобрение на стойността.');
  }
  const status=x.kind==='credit'?'approved':'pending';
  // Recheck credit eligibility inside the insert; snapshot retained for financial history.
  const [saved]=await db`WITH changed AS (INSERT INTO t27_event_finance_entries(id,household_id,kind,cents,category,to_household_id,contribution_id,contribution_snapshot,occurred_on,reference,note,status,input,actor,resolved_by,resolved_at) SELECT ${b.id}::uuid,${home},${x.kind},${x.cents},${x.category??null},${x.toHouseholdId??null},${x.contributionId??null},${credit?JSON.stringify(credit):null}::jsonb,${x.date}::date,${x.reference},${x.note},${status},${JSON.stringify(x)}::jsonb,${who},${credit?who:null},CASE WHEN ${status}='approved' THEN now() ELSE NULL END WHERE EXISTS(SELECT 1 FROM households WHERE id=${home} AND archived_at IS NULL) AND (${x.kind}<>'credit' OR EXISTS(SELECT 1 FROM t27_event_contribution_mappings m JOIN t27_contribution_acceptances a ON a.household_id=m.household_id AND a.contribution_id=m.contribution_id AND a.proposal=m.proposal JOIN t27_event_plan_state st ON st.active_version_id=m.plan_version_id JOIN t27_surveys s ON s.household_id=m.household_id WHERE m.household_id=${home} AND m.contribution_id=${x.contributionId??null} AND m.stage IN ('delivered','used') AND to_jsonb(m)=${credit?JSON.stringify(credit):null}::jsonb AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) i WHERE i=m.proposal))) ON CONFLICT DO NOTHING RETURNING id), audit AS (INSERT INTO t27_event_finance_audit(actor,action,target) SELECT ${who},'add',id::text FROM changed RETURNING id) SELECT id FROM audit`;
  if(!saved&&!await retry())err(409,'Записът е дублиран или приносът е променен.');return {ok:true,replayed:!saved};
 }
 if(action==='finance-resolve'){
  if(!uuid(b.id)||!Number.isSafeInteger(b.entryRevision)||!['approved','rejected','voided'].includes(b.status)||!clean(b.reason,250))err(400,'Невалидно решение.');
  // Organizer may resolve all. Recipient may confirm/reject pending transfer; sender may withdraw own pending entry.
  const [changed]=await db`WITH updated AS (UPDATE t27_event_finance_entries SET status=${b.status},revision=revision+1,resolved_by=${who},resolved_at=now(),resolution_note=${clean(b.reason,250)} WHERE id=${b.id}::uuid AND revision=${b.entryRevision} AND ((status='pending' AND ((${admin} AND ${b.status} IN ('approved','rejected','voided')) OR (kind='transfer' AND to_household_id=${a.householdId??''} AND ${b.status} IN ('approved','rejected')) OR (household_id=${a.householdId??''} AND ${b.status}='voided'))) OR (status='approved' AND ${admin} AND ${b.status}='voided')) RETURNING id,revision), audit AS (INSERT INTO t27_event_finance_audit(actor,action,target,detail) SELECT ${who},${b.status},id::text,jsonb_build_object('reason',${clean(b.reason,250)}::text,'revision',revision) FROM updated RETURNING id) SELECT id FROM audit`;
  if(!changed)err(409,'Записът е променен или нямаш право за това действие.');return {ok:true};
 }
 err(404,'Няма такъв маршрут.');
}
