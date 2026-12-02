import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decisionSources,normalizeDecision,projectDecision,inbox,toCSV,reportRows} from '../server/event-delivery-engine.js';
const a={role:'guest',householdId:'a'},b={role:'guest',householdId:'b'},admin={role:'admin'};
test('private source questions remain private and confirmed decisions require a resolution',()=>{
 const s=decisionSources({notes:{'Решения':[['За кого','Въпрос','Решение/следваща стъпка','Срок'],['fixture','Question','Private source','Date']]}});
 assert.equal(s.length,1);assert.equal(s[0].question,'Question');
 const d={visibility:'household',household_id:'a',source_note:'secret',question:'Q'};
 assert.equal(projectDecision(d,b),null);assert.equal(projectDecision(d,a).source_note,undefined);assert.equal(projectDecision(d,admin).source_note,'secret');
 const raw={question:'Q',visibility:'household',householdId:'a',status:'open',shareReviewed:true};
 assert.equal(normalizeDecision(raw,['a']).householdId,'a');
 assert.throws(()=>normalizeDecision({...raw,shareReviewed:false},['a']));
 assert.throws(()=>normalizeDecision({...raw,status:'confirmed'},['a']));
 assert.throws(()=>normalizeDecision({...raw,householdId:'b'},['a']));
 assert.throws(()=>normalizeDecision({...raw,due:'2026-02-30'},['a']));
});
test('inbox scope, deduplication, read state, category settings',()=>{
 const n={key:'1',audience:'a',category:'finance',tab:'budget',title:'Generic',created_at:'2026-12-02'};
 assert.equal(inbox([n,n],['1'],null,a).length,1);assert.equal(inbox([n],['1'],null,a)[0].read,true);
 assert.equal(inbox([n],[],null,b).length,0);assert.equal(inbox([n],[],['tasks'],a).length,0);
 assert.equal(inbox([{...n,audience:'admin'}],[],null,admin).length,1);
 assert.equal(inbox([{...n,tab:'invalid'}],[],null,a).length,0);
});
test('CSV formula injection and export family scope',()=>{
 const csv=toCSV([[' =1+1','@cmd','-x','\tbad','hello"world',-5]]);
 assert.ok(csv.includes("\"' =1+1\""));assert.ok(csv.includes("\"'@cmd\""));assert.ok(csv.includes("\"'-x\""));assert.ok(csv.includes("\"'\tbad\""));assert.ok(csv.includes('"hello""world"'));assert.ok(csv.includes('"-5"'));
 const ops={ownHouseholdId:'a',tasks:[{title:'A',owner:'a'},{title:'B',owner:'b'},{title:'Free',owner:null}],homes:[]};
 assert.equal(reportRows('tasks',{ops}).length,2);assert.equal(reportRows('tasks',{ops,role:'admin'}).length,4);
 const shop={calculation:{items:[{title:'A',remaining:0},{title:'B',remaining:2}]}};
 assert.equal(reportRows('remaining',{shop}).length,2);
});

test('all thirteen reports tolerate empty datasets; monetary and quantity values are preserved',()=>{
 for(const kind of ['menu','recipes','shopping','remaining','purchases','contributions','timeline','equipment','tasks','program','budget','settlement','summary'])assert.ok(reportRows(kind,{}).length>0);
 const shop={calculation:{items:[{title:'Fixture',unit:'g',gross:1000,prepared:100,contributed:200,stock:300,purchased:100,remaining:300,packs:1,estimatedRemainingEUR:'2.40'}]}};
 const line=reportRows('shopping',{shop})[1];assert.equal(line[7],300);assert.equal(line[9],'2.40');
 const finance={calculation:{cashCents:1234,creditCents:300,remainingCents:240,forecastWithReserveCents:2000}};
 const budget=reportRows('budget',{finance});
 assert.equal(budget.find(r=>r[0]==='Платени')[1],1234);assert.equal(budget.find(r=>r[0]==='Непаричен принос')[1],300);
 assert.throws(()=>reportRows('bad',{}));
});
