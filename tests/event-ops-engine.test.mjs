import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,sourceProposals,changeWorkspace,operationalSummary,projectOperations} from '../server/event-ops-engine.js';
const ids=Array.from({length:20},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const ctx={homes:[{id:'a'},{id:'b'}],version:'1',slots:[{id:'meal',day:'2026-12-31'}],plan:{meals:{meal:{time:'20:00'}},cards:{},products:{},notes:{'График':[['Дата','Начало','Край','Дейност','Предложен отговорник','Зависимост'],['31.12','18:00','19:00','Fixture cook','Fixture owner','Fixture resource'],['29–30.12','-','-','Fixture range',null,null]],'Инвентар':[['Артикул','Статус','Кой носи/купува'],['Fixture oven','За проверка',null]],'Програма':[['Дата','Час','Занимание','Бележка'],['31.12','20:00','Вечеря','Fixture note']]}}};
const admin={role:'admin'},a={role:'guest',householdId:'a'},b={role:'guest',householdId:'b'};
const create=(state,entity,id,value)=>changeWorkspace(state,{kind:'create',entity,id,value},admin,ctx,()=>ids[19]);
const edit=(state,entity,id,revision,value)=>changeWorkspace(state,{kind:'edit',entity,id,revision,value},admin,ctx,()=>ids[19]);
const action=(state,id,revision,act,actor)=>changeWorkspace(state,{kind:'task-action',entity:'tasks',id,revision,action:act},actor,ctx,()=>ids[19]);
const task={title:'Fixture',category:'cooking',priority:'normal',day:'2026-12-31',start:'18:00',end:'19:00',dueDay:'2026-12-31',dueTime:'19:00',status:'planned',approved:true,mealId:'meal',dependsOn:[],resources:[]};
test('source rows remain proposals, unknown ranges and equipment are not fabricated',()=>{
 const s=sourceProposals(ctx.plan,ctx.slots);assert.equal(s.tasks.length,2);assert.equal(s.tasks[0].owner,null);assert.equal(s.tasks[0].approved,false);assert.equal(s.tasks[1].day,null);assert.equal(s.equipment[0].quantity,null);assert.equal(s.equipment[0].status,'unchecked');assert.equal(s.program[0].mealId,'meal');
 let i=0;const w=changeWorkspace(emptyWorkspace(),{kind:'import'},admin,ctx,()=>ids[i++]);assert.equal(w.importedVersion,'1');assert.throws(()=>changeWorkspace(w,{kind:'import'},admin,ctx,()=>ids[i++]));assert.throws(()=>action(w,w.tasks[0].id,1,'claim',a));
});
test('ownership, stale revisions and dependency graph',()=>{
 let w=create(emptyWorkspace(),'tasks',ids[0],task);
 w=action(w,ids[0],1,'claim',a);assert.equal(w.tasks[0].owner,'a');assert.equal(w.tasks[0].status,'claimed');
 assert.throws(()=>action(w,ids[0],1,'claim',b));assert.throws(()=>action(w,ids[0],2,'done',b));
 w=create(w,'tasks',ids[1],{...task,owner:'b',status:'claimed',dependsOn:[ids[0]]});
 assert.throws(()=>action(w,ids[1],1,'done',b));assert.throws(()=>edit(w,'tasks',ids[0],2,{...w.tasks[0],dependsOn:[ids[1]]}));
 w=action(w,ids[0],2,'done',a);w=action(w,ids[1],1,'done',b);assert.equal(w.tasks[1].status,'done');
 assert.throws(()=>create(w,'tasks',ids[2],{...task,start:'20:00'}));assert.throws(()=>create(w,'equipment',ids[3],{title:'Oven',status:'available'}));
});
test('operational warnings are derived, not readiness guesses',()=>{
 let w=create(emptyWorkspace(),'equipment',ids[3],{title:'Oven',status:'unchecked'});
 w=create(w,'tasks',ids[0],{...task,owner:'a',status:'claimed',resources:[ids[3]]});
 w=create(w,'tasks',ids[1],{...task,owner:'a',status:'claimed',resources:[ids[3]]});
 const s=operationalSummary(w,ctx,'2027-01-01T10:00');
 assert.equal(s.conflicts.length,2);assert.equal(s.overdue.length,2);assert.equal(s.unverified,1);assert.equal(s.remainingProducts,null);assert.equal(s.readiness[0].coverageUnknown,true);assert.equal(s.readiness[0].uncheckedEquipment,1);
});

test('assigned planned tasks are accepted only by the assigned family; stale meal links are blocked',()=>{
 let w=create(emptyWorkspace(),'tasks',ids[0],{...task,owner:'a'});
 assert.throws(()=>action(w,ids[0],1,'claim',b));
 w=action(w,ids[0],1,'claim',a);assert.equal(w.tasks[0].status,'claimed');
 w=action(w,ids[0],2,'release',a);assert.equal(w.tasks[0].owner,null);assert.equal(w.tasks[0].status,'planned');
 w.tasks[0].recipeId='removed';
 assert.throws(()=>action(w,ids[0],3,'claim',a));
});

test('unreviewed imported operations are admin-only; guest references cannot reveal hidden titles',()=>{
 let i=0;let w=changeWorkspace(emptyWorkspace(),{kind:'import'},admin,ctx,()=>ids[i++]);
 assert.equal(projectOperations(w,'guest').tasks.length,0);
 assert.equal(projectOperations(w,'guest').equipment.length,0);
 assert.equal(projectOperations(w,'guest').program.length,0);
 assert.equal(projectOperations(w,'admin').tasks.length,2);
 const hidden=w.tasks[0].id,eq=w.equipment[0].id;
 w=create(w,'tasks',ids[9],{...task,dependsOn:[hidden],resources:[eq]});
 const guest=projectOperations(w,'guest');
 assert.equal(guest.tasks.length,1);assert.equal(guest.tasks[0].dependsOn.length,0);
 assert.equal(guest.tasks[0].resources.length,0);assert.equal(guest.tasks[0].hiddenDependencies,1);
 assert.equal(guest.tasks[0].hiddenResources,1);assert.equal(guest.tasks[0].sourceNote,undefined);
});
