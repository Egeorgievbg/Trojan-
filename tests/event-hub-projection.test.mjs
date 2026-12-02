import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectPlan} from '../server/event-hub.js';
const slots=[{"id":"31-snack","day":"2026-12-31","title":"Snack"}];
const payload={
  "schema_version": 1,
  "status": "draft",
  "cards": {
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa": {
      "slot": "31-snack",
      "title": "Fixture recipe",
      "instructions": "PRIVATE-INSTRUCTIONS",
      "portion_note": "PRIVATE-PORTION"
    }
  },
  "products": {
    "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb": {
      "title": "Fixture product",
      "category": "Fixture",
      "unit": "g",
      "pack_quantity": 1000,
      "price_eur_per_source_unit": "PRIVATE-PRICE"
    }
  },
  "ingredients": [
    {
      "recipe_id": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "product_id": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "quantity": 1200
    }
  ],
  "meals": {
    "31-snack": {
      "time": "15:00",
      "summary": "PRIVATE-SUMMARY",
      "proposed_owner": "PRIVATE-OWNER"
    }
  },
  "summary": {
    "total_eur": "12.30"
  },
  "member_references": {
    "x": {
      "name": "PRIVATE-OTHER"
    }
  },
  "member_bindings": {
    "x": "member-a",
    "y": "member-b"
  },
  "coverage": {
    "x": {
      "31-snack": "Own meal"
    },
    "y": {
      "31-snack": "PRIVATE-OTHER-COVERAGE"
    }
  },
  "notes": {
    "private": "PRIVATE-NOTES"
  }
};
const rid='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',pid='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
test('allowlisted projection excludes private notes, unrelated member coverage, and internal references',()=>{
  const p=projectPlan(payload,slots,[{id:'member-a',name:'Own family'}]);
  assert.equal(p.recipes[0].ingredients[0].quantity,1200);
  assert.equal(p.shopping[0].grossQuantity,1200);
  assert.equal(p.ownCoverage[0].meals[0].description,'Own meal');
  assert.equal(p.meals[0].time,'15:00');
  assert.equal(p.estimatedBudgetEUR,'12.30');
  assert.doesNotMatch(JSON.stringify(p),/PRIVATE-|member-a|member-b/);
  assert.equal(projectPlan(payload,slots,[]).ownCoverage.length,0);
});
test('missing plan, invalid status, ambiguous binding and invalid quantities fail closed',()=>{
  assert.equal(projectPlan(null,slots),null);
  assert.equal(projectPlan({...payload,status:'published'},slots),null);
  assert.equal(projectPlan({...payload,member_bindings:{x:'member-a',y:'member-a'}},slots,[{id:'member-a',name:'Own'}]).ownCoverage[0].meals.length,0);
  assert.equal(projectPlan({...payload,ingredients:[{recipe_id:rid,product_id:pid,quantity:-1}]},slots).shopping[0].grossQuantity,0);
  assert.equal(projectPlan({...payload,summary:{total_eur:'bad'}},slots).estimatedBudgetEUR,null);
});
test('live binding review suppresses stale or transferred personal coverage and source recipe details',()=>{
 const p={...payload,member_binding_households:{x:'home-a',y:'home-b'},member_binding_revisions:{x:4,y:2},member_references:{x:{name:'Own',child:false,meals:['31-snack']},y:{name:'Other',child:false,meals:['31-snack']}}};
 const current={id:'member-a',name:'Own',child:false,householdId:'home-a',surveyRevision:4,final:true,attending:true,meals:['31-snack']};
 const checked=m=>projectPlan(p,slots,[m],{verifyBindings:true});
 assert.equal(checked(current).ownCoverage[0].meals[0].description,'Own meal');
 for(const m of [{...current,final:false},{...current,surveyRevision:5},{...current,householdId:'home-b'},{...current,meals:[]},{...current,name:'Changed'},{...current,attending:false}])assert.equal(checked(m).ownCoverage[0].meals.length,0);
 assert.equal(checked({...current,final:false}).coverageReviewRequired,true);
 assert.equal(checked(current).recipes[0].sourceReview,undefined);
 assert.equal(projectPlan(p,slots,[],{organizer:true}).recipes[0].sourceReview.instructions,'PRIVATE-INSTRUCTIONS');
 const shared=JSON.parse(JSON.stringify(p));shared.cards[rid].reviewed=true;shared.cards[rid].public_instructions='Shared cooking steps';shared.cards[rid].public_yield='4 portions';
 const view=projectPlan(shared,slots);
 assert.equal(view.recipes[0].instructions,'Shared cooking steps');
 assert.equal(view.recipes[0].yield,'4 portions');
 assert.doesNotMatch(JSON.stringify(view),/PRIVATE-/);
});
