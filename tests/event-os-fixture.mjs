// Synthetic Event OS fixture; only PGlite in memory. Never imported by production.
import {readFile} from 'node:fs/promises';
import {MEALS,NIGHTS,DEFAULT_DEFINITION} from '../public/event-catalog.js';
import {normalizeSurvey} from '../server/v2-data.js';
import {validateActivation} from '../server/event-menu-engine.js';
import {isolatedEvent} from './fixture.mjs';
export async function eventOSFixture(origin){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Fixture requires loopback');
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.VERCEL_TARGET_ENV)throw Error('Fixture must not run as a deployment');
 // The dedicated fixture process must not retain app/provider credentials.
 const keep=new Set(['PATH','Path','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','APPDATA','LOCALAPPDATA','LANG','LC_ALL','CI','PLAYWRIGHT_BROWSERS_PATH','BROWSER_EXECUTABLE','TROJAN_BROWSER','TROJAN_SCREENSHOTS','DISPLAY','XDG_RUNTIME_DIR']);
 for(const name of Object.keys(process.env))if(!keep.has(name))delete process.env[name];
 const fixture=await isolatedEvent(origin),{pg}=fixture;
 try{
  for(const name of ['005-event-os.sql','006-event-menu.sql','007-event-procurement.sql','008-event-finance.sql','009-event-operations.sql','010-event-delivery.sql'])await pg.exec(await readFile(new URL('../sql/migrations/'+name,import.meta.url),'utf8'));
  const [settings]=(await pg.query('SELECT fixture_only,enabled FROM t27_settings WHERE id=1')).rows;
  if(settings?.fixture_only!==true||settings.enabled!==true)throw Error('Fixture safety check failed');
  const members=(await pg.query('SELECT m.id,m.name,m.child,m.household_id,h.title AS family,m.archived_at FROM members m JOIN households h ON h.id=m.household_id ORDER BY m.id')).rows;
  if(members.length!==14||members.some(m=>!/^household-[a-d]$/.test(m.household_id)))throw Error('Unexpected nonfixture records');
  const meals=MEALS.map(x=>x.id),nights=NIGHTS.map(x=>x.id),homes=[...new Set(members.map(m=>m.household_id))],invites={};
  const p={schema_version:1,status:'draft',meals:{},cards:{},products:{},ingredients:[],budget_policy:{reserve_fraction:'0.1'},member_bindings:{},member_binding_households:{},member_binding_revisions:{},member_references:{},coverage:{},summary:{},notes:{}};
  const product='b'.repeat(32);p.products[product]={title:'Примерен продукт',category:'Примерни продукти',unit:'g',source_unit:'кг',pack_quantity:1000,price_eur_per_source_unit:'2'};
  for(let i=0;i<MEALS.length;i++){
   const meal=MEALS[i],rid=(i+1).toString(16).padStart(32,'0');p.meals[meal.id]={time:'12:00'};
   p.cards[rid]={title:'Примерна рецепта '+(i+1),slot:meal.id,instructions:'PRIVATE-FIXTURE-SOURCE',reviewed:true,public_instructions:'Примерни инструкции за тест',public_yield:'Примерни порции'};
   p.ingredients.push({recipe_id:rid,product_id:product,quantity:1000});
  }
  for(const home of homes){
   const people=members.filter(m=>m.household_id===home);
   const input={attendance:Object.fromEntries(people.map(m=>[m.id,{status:'yes',meals,nights}])),people:Object.fromEntries(people.map(m=>[m.id,{restriction:{status:'none'},noPreference:true}])),shared:{contributions:home==='household-a'?[{id:'fixture-contribution',quantity:1,unit:'kg',mealId:meals[0],label:'Примерен принос',recipeId:''}]:[]},progress:4};
   const payload=JSON.stringify(normalizeSurvey(input,{members:people},DEFAULT_DEFINITION,true));
   await pg.query('INSERT INTO t27_surveys(household_id,questionnaire_version,revision,draft,submitted_revision,submitted,submitted_at) VALUES($1,1,1,$2::jsonb,1,$2::jsonb,now())',[home,payload]);
   await pg.query('INSERT INTO t27_submissions(household_id,revision,questionnaire_version,snapshot) VALUES($1,1,1,$2::jsonb)',[home,payload]);
   invites[home]=await fixture.invitation(home);
  }
  members.forEach((m,i)=>{const k='ref'+i;p.member_bindings[k]=m.id;p.member_binding_households[k]=m.household_id;p.member_binding_revisions[k]=1;p.member_references[k]={name:m.name,child:m.child,family:m.family,meals};p.coverage[k]=Object.fromEntries(meals.map(s=>[s,'Примерно индивидуално меню']));});
  const calculated=validateActivation(p,MEALS,members.map(m=>({...m,householdId:m.household_id,surveyRevision:1,meals})),{requireRevisionBindings:true});
  p.summary={base_eur:calculated.baseEUR,total_eur:calculated.totalEUR};
  const [staged]=(await pg.query('SELECT t27_stage_event_plan($1) AS id',[JSON.stringify(p)])).rows;
  const [activated]=(await pg.query("SELECT t27_transition_event_plan(0,$1::bigint,'fixture','activate',NULL) AS revision",[String(staged.id)])).rows;
  if(activated.revision!==1)throw Error('Synthetic activation failed');
  return {...fixture,invites,close:()=>pg.close()};
 }catch(error){await pg.close();throw error;}
}
