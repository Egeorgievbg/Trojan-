import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectOperations} from '../server/event-ops-engine.js';
import {projectDecision,toCSV} from '../server/event-delivery-engine.js';
import {readFile} from 'node:fs/promises';
test('private source records do not reach shared operation or decision projections',()=>{
 const w={tasks:[{id:'one',title:'Private fixture',approved:false,dependsOn:[],resources:[],sourceNote:'PRIVATE'},{id:'two',title:'Shared fixture',approved:true,dependsOn:['one'],resources:['eq'],sourceNote:'PRIVATE'}],equipment:[{id:'eq',title:'Private fixture',shared:false}],program:[],importedVersion:'1'};
 const guest=projectOperations(w,'guest');assert.equal(guest.tasks.length,1);assert.equal(guest.tasks[0].hiddenDependencies,1);assert.equal(guest.tasks[0].hiddenResources,1);assert.doesNotMatch(JSON.stringify(guest),/Private fixture|PRIVATE/);
 assert.equal(projectDecision({visibility:'private',question:'PRIVATE'}, {role:'guest',householdId:'a'}),null);
 assert.ok(toCSV([['\t=2+2']]).includes("'"));
});
test('release workflow and API enforce security contracts (static assertions)',async()=>{
 const api=await readFile(new URL('../server/v2-routes.js',import.meta.url),'utf8');
 const sw=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
 const cfg=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 const delivery=await readFile(new URL('../server/event-delivery-routes.js',import.meta.url),'utf8');
 assert.match(api,/h\.archived_at IS NULL/);assert.match(api,/private, no-store/);
 assert.match(api,/if \(!organizer\) return json\(res, 401/);
 assert.doesNotMatch(sw,/caches\.open|caches\.match/);
 const csp=cfg.headers[0].headers.find(h=>h.key==='Content-Security-Policy').value;assert.match(csp,/frame-ancestors 'none'/);assert.match(csp,/script-src 'self'/);
 assert.match(delivery,/first\.fingerprint!==last\.fingerprint/);
 assert.match(delivery,/t->>'approved'='true'/);
});
