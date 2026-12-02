import { MEALS } from '../public/event-catalog.js';

export function projectPlan(payload, slots, ownMembers = [], options = {}) {
  if (!payload || payload.schema_version !== 1 || payload.status !== 'draft') return null;
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const str = (v, max=180) => typeof v === 'string' ? v.slice(0,max) : '';
  const count = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  const validKey = k => /^[a-f0-9]{32}$/.test(k);
  const known = new Set(slots.map(s=>s.id));
  const products = Object.entries(obj(payload.products)).filter(([k,p])=>validKey(k) && ['g','ml','piece'].includes(p?.unit) && str(p.title))
    .map(([id,p])=>({id,title:str(p.title),category:str(p.category),unit:p.unit,packQuantity:count(p.pack_quantity)}));
  const productMap = new Map(products.map(p=>[p.id,p]));
  const recipes = Object.entries(obj(payload.cards)).filter(([k,r])=>validKey(k) && (known.has(r?.slot)||r?.slot==='common') && str(r.title))
    .map(([id,r])=>({id,slot:r.slot,title:str(r.title),ingredients:[],reviewed:r.reviewed===true,
      instructions:r.reviewed===true?str(r.public_instructions,2000):'',yield:r.reviewed===true?str(r.public_yield,250):'',
      ...(options.organizer===true?{sourceReview:{instructions:str(r.instructions,3000),portion:str(r.portion_note,500),yield:str(r.yield_note,500),allergens:str(r.allergen_note,700),equipment:str(r.equipment,500),time:str(r.time_note,500)}}:{})}));
  const recipeMap = new Map(recipes.map(r=>[r.id,r]));
  const gross = new Map();
  for (const l of Array.isArray(payload.ingredients)?payload.ingredients:[]) {
    const recipe=recipeMap.get(l?.recipe_id), product=productMap.get(l?.product_id), quantity=count(l?.quantity);
    if (!recipe || !product || !quantity) continue;
    recipe.ingredients.push({productId:product.id,title:product.title,unit:product.unit,quantity});
    const sum=(gross.get(product.id)||0)+quantity;
    if (!Number.isSafeInteger(sum)) throw new Error('Invalid plan quantity');
    gross.set(product.id,sum);
  }
  const meals=slots.map(s=>({id:s.id,day:s.day,title:s.title,time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(obj(payload.meals)[s.id]?.time||'')?payload.meals[s.id].time:null,recipeIds:recipes.filter(r=>r.slot===s.id).map(r=>r.id)}));
  const bindings=Object.entries(obj(payload.member_bindings));
  const norm=s=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
  const ownCoverage=ownMembers.map(m=>{
    const keys=bindings.filter(([,id])=>id===m.id).map(([k])=>k);
    const key=keys[0],ref=obj(payload.member_references)[key];
    const valid=keys.length===1&&(!options.verifyBindings||(
      m.final===true&&ref&&norm(ref.name)===norm(m.name)&&ref.child===m.child&&
      (Object.hasOwn(payload,'member_binding_households')?obj(payload.member_binding_households)[key]===m.householdId&&Number.isSafeInteger(obj(payload.member_binding_revisions)[key])&&obj(payload.member_binding_revisions)[key]===m.surveyRevision:norm(ref.family)===norm(m.family))&&
      Array.isArray(m.meals)&&Array.isArray(ref.meals)&&m.meals.length===ref.meals.length&&m.meals.every(s=>ref.meals.includes(s))&&
      m.attending===true
    ));
    const coverage=valid?obj(obj(payload.coverage)[key]):{};
    return {name:str(m.name,100),meals:slots.map(s=>({id:s.id,description:str(coverage[s.id],350)})).filter(s=>s.description)};
  });
  const total=String(obj(payload.summary).total_eur??'');
  return {coverageReviewRequired:payload.coverage_review_required===true||ownCoverage.some(m=>m.meals.length===0),unreviewedRecipes:recipes.filter(r=>!r.reviewed&&r.slot!=='common').length,meals,recipes,shopping:products.map(p=>({...p,grossQuantity:gross.get(p.id)||0,packCount:p.packQuantity?Math.ceil((gross.get(p.id)||0)/p.packQuantity):null})),estimatedBudgetEUR:/^\d{1,8}(?:\.\d{1,2})?$/.test(total)?total:null,ownCoverage};
}

export async function readEventHub(db, {role, householdId=null}) {
  if (!['guest','admin'].includes(role) || (role==='guest'&&!householdId)) throw new Error('Missing authenticated actor');
  let family=null, ownMembers=[];
  if (role==='guest') {
    const [row]=await db`SELECT h.title, s.revision, s.submitted_revision
      FROM households h LEFT JOIN t27_surveys s ON s.household_id=h.id
      WHERE h.id=${householdId} AND h.archived_at IS NULL`;
    if (!row) return null;
    family={title:row.title,submitted:row.submitted_revision!=null && row.submitted_revision===row.revision};
    const rows=await db`SELECT m.id,m.name,m.child,m.household_id AS "householdId",h.title AS family,s.revision=s.submitted_revision AS final,s.submitted_revision AS "surveyRevision",s.submitted->'attendance'->m.id AS attendance FROM members m JOIN households h ON h.id=m.household_id LEFT JOIN t27_surveys s ON s.household_id=h.id WHERE m.household_id=${householdId} AND m.archived_at IS NULL AND h.archived_at IS NULL ORDER BY m.ordinal,m.id`;
    ownMembers=rows.map(m=>({...m,meals:m.attendance?.meals,attending:m.attendance?.status==='yes'}));
  }
  const [stats]=await db`SELECT count(DISTINCT h.id)::integer AS families,count(m.id)::integer AS participants,
    count(m.id) FILTER (WHERE m.child)::integer AS children,
    count(m.id) FILTER (WHERE NOT m.child)::integer AS adults
    FROM households h LEFT JOIN members m ON m.household_id=h.id AND m.archived_at IS NULL WHERE h.archived_at IS NULL`;
  const attendance=await db`SELECT m.child, s.submitted->'attendance'->m.id AS attendance
    FROM members m JOIN households h ON h.id=m.household_id LEFT JOIN t27_surveys s ON s.household_id=h.id
    WHERE h.archived_at IS NULL AND m.archived_at IS NULL`;
  const meals=MEALS.map(meal=>{
    const confirmed=attendance.filter(r=>r.attendance?.status==='yes' && Array.isArray(r.attendance.meals) && r.attendance.meals.includes(meal.id));
    return {id:meal.id,day:meal.day,title:meal.title,confirmed:confirmed.length,children:confirmed.filter(r=>r.child).length};
  });
  const [contributions]=await db`SELECT count(*)::integer AS proposed,count(a.contribution_id)::integer AS accepted
    FROM t27_surveys s JOIN households h ON h.id=s.household_id
    CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.submitted->'shared'->'contributions','[]'::jsonb)) item
    LEFT JOIN t27_contribution_acceptances a ON a.household_id=h.id AND a.contribution_id=item->>'id' AND a.proposal=item
    WHERE h.archived_at IS NULL`;
  const [schema]=await db`SELECT to_regclass('public.t27_event_plan_state') IS NOT NULL AND to_regclass('public.t27_event_plan_versions') IS NOT NULL AS ready`;
  let plan=null, revision=null;
  if (schema?.ready) {
    const [row]=await db`SELECT st.revision,v.payload FROM t27_event_plan_state st JOIN t27_event_plan_versions v ON v.id=st.active_version_id WHERE st.id=1`;
    if (row) {plan=projectPlan(row.payload,MEALS,ownMembers,{organizer:role==='admin',verifyBindings:true}); if(plan)revision=row.revision;}
  }
  return {role,family,stats,meals,contributions,plan,revision};
}
