import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculatePlan,applyOperation,normalizeOperation,validateActivation} from '../server/event-menu-engine.js';
const p={"schema_version":1,"status":"draft","meals":{"s1":{"time":"12:00"},"s2":{"time":"19:00"}},"cards":{"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa":{"slot":"s1","title":"A"},"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb":{"slot":"s2","title":"B"}},"products":{"cccccccccccccccccccccccccccccccc":{"title":"C","unit":"g","pack_quantity":500,"source_unit":"кг","price_eur_per_source_unit":"2.00"}},"ingredients":[{"recipe_id":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","product_id":"cccccccccccccccccccccccccccccccc","quantity":350},{"recipe_id":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","product_id":"cccccccccccccccccccccccccccccccc","quantity":400}],"budget_policy":{"reserve_fraction":"0.1"},"member_bindings":{"x":"m"},"member_references":{"x":{"name":"Fixture","child":false,"meals":["s1","s2"]}},"coverage":{"x":{"s1":"A","s2":"B"}},"summary":{}},slots=[{"id":"s1"},{"id":"s2"}];
const a='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',c='cccccccccccccccccccccccccccccccc',d='dddddddddddddddddddddddddddddddd';
test('exact packaging budget and immutable batch edits',()=>{
 assert.equal(calculatePlan(p).totalEUR,'2.20');
 assert.equal(calculatePlan(p).shopping[0].packs,2);
 assert.equal(applyOperation(p,{kind:'scale',recipeId:a,percent:200},slots,d).ingredients[0].quantity,700);
 assert.equal(applyOperation(p,{kind:'quantity',recipeId:a,productId:c,quantity:100},slots,d).summary.total_eur,'1.10');
 assert.equal(applyOperation(p,{kind:'copy',recipeId:a,slot:'s2'},slots,d).summary.cards,3);
 assert.equal(p.ingredients[0].quantity,350);
 assert.equal(applyOperation(p,{kind:'scale',recipeId:a,percent:101},slots,d).ingredients[0].quantity,354);
 assert.equal(applyOperation(p,{kind:'scale',recipeId:a,percent:101},slots,d).coverage_review_required,true);
});
test('reject invalid quantities, duplicates, empty meals and wrong member bindings',()=>{
 assert.throws(()=>applyOperation(p,{kind:'remove',recipeId:a},slots,d));
 assert.throws(()=>normalizeOperation({kind:'quantity',recipeId:a,productId:c,quantity:-1}));
 assert.throws(()=>calculatePlan({...p,ingredients:[...p.ingredients,p.ingredients[0]]}));
 assert.equal(validateActivation(p,slots,[{id:'m',name:'Fixture',child:false,meals:['s1','s2']}]).totalEUR,'2.20');
 assert.throws(()=>validateActivation(p,slots,[{id:'other',name:'Fixture',child:false,meals:['s1','s2']}]));
 assert.throws(()=>validateActivation(p,slots,[{id:'m',name:'Fixture',child:false,meals:['s1']}]));
});

test('stable household bindings tolerate display-label differences but not cross-household binding',()=>{
 const slot={id:'31-dinner'};
 const rid='a'.repeat(32),pid='b'.repeat(32);
 const plan={schema_version:1,status:'draft',meals:{[slot.id]:{time:'20:00'}},cards:{[rid]:{title:'Fixture dish',slot:slot.id}},products:{[pid]:{title:'Fixture product',unit:'g',source_unit:'кг',pack_quantity:1000,price_eur_per_source_unit:'2'}},ingredients:[{recipe_id:rid,product_id:pid,quantity:1000}],budget_policy:{reserve_fraction:'0.1'},member_bindings:{ref:'member-a'},member_binding_households:{ref:'household-a'},member_references:{ref:{name:'Fixture',family:'Short label',child:false,meals:[slot.id]}},coverage:{ref:{[slot.id]:'Fixture coverage'}}};
 const members=[{id:'member-a',householdId:'household-a',name:'Fixture',family:'Long display label',child:false,meals:[slot.id]}];
 assert.equal(validateActivation(plan,[slot],members).totalEUR,'2.20');
 assert.throws(()=>validateActivation({...plan,member_binding_households:{ref:'household-b'}},[slot],members));
 assert.throws(()=>validateActivation({...plan,member_binding_households:{}},[slot],members));
 const legacy={...plan};delete legacy.member_binding_households;
 assert.throws(()=>validateActivation(legacy,[slot],members));
});

test('explicit reviewed public instructions are separate from private source and invalidated by a quantity edit',()=>{
 const op={kind:'publish-recipe',recipeId:a,instructions:'Reviewed steps',yield:'4 portions',shareReviewed:true};
 const published=applyOperation(p,op,slots,d);
 assert.equal(published.cards[a].reviewed,true);
 assert.equal(published.cards[a].public_instructions,'Reviewed steps');
 assert.equal(p.cards[a].public_instructions,undefined);
 assert.throws(()=>normalizeOperation({...op,shareReviewed:false}));
 assert.throws(()=>normalizeOperation({...op,instructions:' '}));
 const edited=applyOperation(published,{kind:'quantity',recipeId:a,productId:c,quantity:400},slots,d);
 assert.equal(edited.cards[a].reviewed,false);
 assert.equal(edited.cards[a].public_instructions,'Reviewed steps');
});

test('release activation requires stable current survey revisions; stale finalized preference revisions are rejected',()=>{
 const plan={...p,member_binding_households:{x:'home-a'},member_binding_revisions:{x:4}};
 const member={id:'m',name:'Fixture',child:false,householdId:'home-a',surveyRevision:4,meals:['s1','s2']};
 assert.equal(validateActivation(plan,slots,[member],{requireRevisionBindings:true}).totalEUR,'2.20');
 assert.throws(()=>validateActivation(plan,slots,[{...member,surveyRevision:5}],{requireRevisionBindings:true}));
 assert.throws(()=>validateActivation(p,slots,[member],{requireRevisionBindings:true}));
 assert.throws(()=>validateActivation({...plan,member_binding_revisions:{x:0}},slots,[member],{requireRevisionBindings:true}));
});
