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
