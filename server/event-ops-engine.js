// Event-local wall clock (Europe/Sofia); no guessed durations or physical stock.
const bad=m=>{throw Object.assign(new Error(m),{status:400});};
export const taskStates=['planned','claimed','doing','done','blocked','cancelled'];
export const groups=['preparation','shopping','transport','cooking','serving','cleanup','other'];
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const text=(x,max,required=false)=>{if(typeof x!=='string'||x.trim().length>max||(required&&!x.trim()))bad('Невалиден текст.');return x.trim();};
const clock=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
function day(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>='2026-12-02'&&x<='2027-01-03'&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;}
function optionalDay(x){if(x==null||x==='')return null;if(!day(x))bad('Невалидна дата.');return x;}
function optionalClock(x){if(x==null||x==='')return null;if(!clock(x))bad('Невалиден час.');return x;}
const copy=x=>JSON.parse(JSON.stringify(x));
export function emptyWorkspace(){return {tasks:[],equipment:[],program:[],importedVersion:null};}
function sourceDay(s){const m=String(s).match(/(?:^|до )(\d{2})\.(12|01)$/);if(!m)return null;const d=(m[2]==='12'?'2026':'2027')+'-'+m[2]+'-'+m[1];return day(d)?d:null;}
export function sourceProposals(payload,slots){
 const n=payload?.notes||{}, tasks=[],equipment=[],program=[];
 const table=(name,head)=>{const t=n[name];if(!Array.isArray(t)||!Array.isArray(t[0])||head.some((v,i)=>t[0][i]!==v))return [];return t.slice(1).filter(Array.isArray);};
 for(const [i,r] of table('График',['Дата','Начало','Край','Дейност','Предложен отговорник','Зависимост']).entries()){
  if(typeof r[3]!=='string'||!r[3].trim())continue;
  const d=sourceDay(r[0]), start=clock(r[1])?r[1]:null,end=clock(r[2])?r[2]:null;
  tasks.push({source:'schedule:'+i,title:r[3].slice(0,250),description:'',category:d&&d>='2026-12-31'&&start?'cooking':'preparation',priority:'normal',day:d,start,end,dueDay:d,dueTime:end,owner:null,status:'planned',approved:false,dependsOn:[],resources:[],mealId:null,recipeId:null,productId:null,sourceNote:[r[0],r[4],r[5]].filter(Boolean).join(' · ').slice(0,350)});
 }
 for(const [i,r] of table('Инвентар',['Артикул','Статус','Кой носи/купува']).entries()){
  if(typeof r[0]!=='string'||!r[0].trim())continue;
  equipment.push({source:'equipment:'+i,title:r[0].slice(0,250),quantity:null,location:'',owner:null,responsible:null,status:'unchecked',shared:false,note:'',sourceNote:[r[1],r[2]].filter(Boolean).join(' · ').slice(0,350)});
 }
 for(const [i,r] of table('Програма',['Дата','Час','Занимание','Бележка']).entries()){
  if(typeof r[2]!=='string'||!r[2].trim())continue;
  const d=sourceDay(r[0]),start=clock(r[1])?r[1]:null;
  const linked=slots.find(s=>s.day===d&&payload.meals?.[s.id]?.time===start&&/вечеря|закуска|обяд|хапване/i.test(r[2]));
  program.push({source:'program:'+i,title:r[2].slice(0,250),day:d,start,end:null,mealId:linked?.id||null,owner:null,approved:false,dependsOn:[],note:'',sourceNote:String(r[3]||'').slice(0,350)});
 }
 return {tasks,equipment,program,decisionCount:Array.isArray(n['Решения'])?Math.max(0,n['Решения'].length-1):0};
}
function ids(xs,max=100){if(!Array.isArray(xs)||xs.length>max||new Set(xs).size!==xs.length||xs.some(x=>!uuid(x)))bad('Невалидни връзки.');return xs;}
function household(x,ctx){if(x==null||x==='')return null;if(!ctx.homes.some(h=>h.id===x&&!h.archived))bad('Невалидно семейство.');return x;}
function link(x,allowed){if(x==null||x==='')return null;if(!allowed.includes(x))bad('Невалидна връзка към плана.');return x;}
function span(b){
 const d=optionalDay(b.day),start=optionalClock(b.start),end=optionalClock(b.end);
 if((start||end)&&!d||end&&!start||start&&end&&end<=start)bad('Невалиден времеви интервал.');
 return {day:d,start,end};
}
function item(kind,b,ctx){
 const title=text(b.title,250,true);
 if(kind==='equipment'){
  const quantity=b.quantity==null||b.quantity===''?null:b.quantity;
  if(quantity!==null&&(!Number.isSafeInteger(quantity)||quantity<1||quantity>10000))bad('Невалидно количество оборудване.');
  if(!['unchecked','available','missing','bring'].includes(b.status)||b.status==='available'&&quantity===null)bad('Невалидна проверка на оборудване.');
  return {title,quantity,location:text(b.location||'',150),owner:household(b.owner,ctx),responsible:household(b.responsible,ctx),status:b.status,shared:b.shared===true,note:text(b.note||'',350)};
 }
 const timing=span(b),owner=household(b.owner,ctx),mealId=link(b.mealId,ctx.slots.map(s=>s.id));
 if(kind==='program')return {title,...timing,owner,mealId,approved:b.approved===true,dependsOn:ids(b.dependsOn||[]),note:text(b.note||'',350)};
 if(!groups.includes(b.category)||!['low','normal','high'].includes(b.priority)||!taskStates.includes(b.status))bad('Невалидна задача.');
 if(['claimed','doing','done','blocked'].includes(b.status)&&!owner)bad('Задачата трябва да има отговорник.');
 if(b.approved!==true&&b.status!=='planned'&&b.status!=='cancelled')bad('Неодобрена задача.');
 const dueDay=optionalDay(b.dueDay),dueTime=optionalClock(b.dueTime);
 if(dueTime&&!dueDay||dueDay&&timing.day&&dueDay<timing.day||dueDay===timing.day&&dueTime&&timing.end&&dueTime<timing.end)bad('Невалиден краен срок.');
 const recipeId=link(b.recipeId,Object.keys(ctx.plan?.cards||{})),productId=link(b.productId,Object.keys(ctx.plan?.products||{}));
 if(recipeId&&mealId&&ctx.plan.cards[recipeId].slot!==mealId)bad('Рецептата е за друго хранене.');
 return {title,description:text(b.description||'',500),category:b.category,priority:b.priority,...timing,dueDay,dueTime,owner,status:b.status,approved:b.approved===true,dependsOn:ids(b.dependsOn||[]),resources:ids(b.resources||[]),mealId,recipeId,productId};
}
function graph(w){
 const tasks=new Map(w.tasks.map(t=>[t.id,t])),equipment=new Set(w.equipment.map(e=>e.id)),visiting=new Set(),done=new Set();
 function visit(id){if(visiting.has(id))bad('Циклични зависимости.');if(done.has(id))return;const t=tasks.get(id);if(!t)bad('Липсва зависима задача.');visiting.add(id);for(const d of t.dependsOn)visit(d);visiting.delete(id);done.add(id);}
 for(const t of w.tasks){visit(t.id);if(t.resources.some(id=>!equipment.has(id)))bad('Липсва оборудване.');if(t.status==='done'&&t.dependsOn.some(id=>tasks.get(id)?.status!=='done'))bad('Зависимостите не са завършени.');}
 for(const p of w.program)if(p.dependsOn.some(id=>!tasks.has(id)))bad('Липсва зависима задача в програмата.');
}
export function changeWorkspace(state,op,actor,ctx,newId){
 const w=copy(state),admin=actor.role==='admin',home=actor.householdId;
 if(!admin&&(actor.role!=='guest'||!ctx.homes.some(h=>h.id===home&&!h.archived)))bad('Нямаш достъп.');
 if(op.kind==='import'){
  if(!admin||!ctx.plan||!ctx.version||w.importedVersion!==null||w.tasks.length||w.equipment.length||w.program.length)bad('Импортът изисква празен регистър и активен план.');
  const source=sourceProposals(ctx.plan,ctx.slots);
  if(['tasks','equipment','program'].some(k=>source[k].length>250))bad('Прекалено голям оперативен импорт.');
  for(const k of ['tasks','equipment','program'])w[k]=source[k].map(x=>({...x,id:newId(),revision:1}));
  w.importedVersion=ctx.version;
 }else if(op.kind==='review-plan'){
  if(!admin||!ctx.version||op.reviewed!==true)bad('Изисква се проверка на актуалния план.');
  if(w.tasks.some(t=>t.status!=='cancelled'&&(t.recipeId&&!Object.hasOwn(ctx.plan?.cards||{},t.recipeId)||t.productId&&!Object.hasOwn(ctx.plan?.products||{},t.productId))))bad('Има остарели връзки. Коригирай ги.');
  w.importedVersion=ctx.version;
 }else{
  const k=op.entity;if(!['tasks','equipment','program'].includes(k))bad('Невалиден регистър.');
  const index=w[k].findIndex(x=>x.id===op.id),old=w[k][index];
  if(op.kind==='create'){
   if(!admin||!uuid(op.id)||old||w[k].length>=250)bad('Невалиден нов запис.');
   w[k].push({...item(k,op.value,ctx),id:op.id,revision:1});
  }else{
   if(!old||op.revision!==old.revision)throw Object.assign(new Error('Записът е променен.'),{status:409});
   if(op.kind==='edit'){
    if(!admin)bad('Само организаторът редактира общия план.');
    w[k][index]={...item(k,op.value,ctx),id:old.id,revision:old.revision+1,source:old.source,sourceNote:old.sourceNote};
   }else if(op.kind==='task-action'&&k==='tasks'){
    if(admin||!old.approved)bad('Задачата не е достъпна за поемане.');
    let next;
    if(['claim','done'].includes(op.action)&&(old.recipeId&&!Object.hasOwn(ctx.plan?.cards||{},old.recipeId)||old.productId&&!Object.hasOwn(ctx.plan?.products||{},old.productId)))bad('Връзката към менюто е остаряла.');
    if(op.action==='claim'&&old.status==='planned'&&(!old.owner||old.owner===home))next={owner:home,status:'claimed'};
    else if(old.owner===home&&['claimed','doing','blocked'].includes(old.status)&&['doing','done','blocked','release'].includes(op.action))next=op.action==='release'?{owner:null,status:'planned'}:{status:op.action};
    else bad('Невалидно действие за задачата.');
    w[k][index]={...old,...next,revision:old.revision+1};
   }else bad('Невалидна операция.');
  }
 }
 graph(w);return w;
}
export function operationalSummary(w,ctx,nowLocal,procurement=null){
 const open=w.tasks.filter(t=>t.status!=='cancelled'),active=open.filter(t=>t.approved),conflicts=[],warnings=[];
 const timed=active.filter(t=>t.status!=='done'&&t.day&&t.start&&t.end);
 for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){
  const a=timed[i],b=timed[j];if(a.day!==b.day||a.start>=b.end||b.start>=a.end)continue;
  if(a.owner&&a.owner===b.owner)conflicts.push({type:'household-overlap',a:a.id,b:b.id});
  for(const id of a.resources.filter(id=>b.resources.includes(id)))conflicts.push({type:'equipment-overlap-review',a:a.id,b:b.id,equipmentId:id});
 }
 const stale=w.importedVersion!==null&&String(w.importedVersion)!==String(ctx.version);
 const staleLinks=open.filter(t=>t.recipeId&&!Object.hasOwn(ctx.plan?.cards||{},t.recipeId)||t.productId&&!Object.hasOwn(ctx.plan?.products||{},t.productId)).map(t=>t.id);
 const archivedOwners=open.filter(t=>t.owner&&!ctx.homes.some(h=>h.id===t.owner&&!h.archived)).map(t=>t.id);
 const overdue=active.filter(t=>t.status!=='done'&&t.dueDay&&((t.dueTime?t.dueDay+'T'+t.dueTime:t.dueDay+'T23:59')<nowLocal)).map(t=>t.id);
 const unverified=w.equipment.filter(e=>e.status!=='available').length;
 const uncertainDuration=active.filter(t=>!t.day||!t.start||!t.end).length;
 const readiness=ctx.slots.map(s=>{
  const tasks=active.filter(t=>t.mealId===s.id), recipes=Object.entries(ctx.plan?.cards||{}).filter(([,r])=>r.slot===s.id).map(([id])=>id);
  const items=procurement?procurement.items.filter(i=>i.recipeIds.some(id=>recipes.includes(id))):[];
  return {mealId:s.id,taskCount:tasks.length,done:tasks.filter(t=>t.status==='done').length,remainingProducts:procurement?items.filter(i=>i.remaining>0).length:null,uncheckedEquipment:[...new Set(tasks.flatMap(t=>t.resources))].filter(id=>w.equipment.find(e=>e.id===id)?.status!=='available').length,coverageUnknown:!tasks.length||!recipes.length||!procurement||tasks.some(t=>t.hiddenDependencies||t.hiddenResources)};
 });
 const taskMap=new Map(w.tasks.map(t=>[t.id,t]));
 for(const t of timed)for(const id of t.dependsOn){const p=taskMap.get(id);if(p?.day&&p.end&&p.day+'T'+p.end>t.day+'T'+t.start)warnings.push({type:'dependency-time',a:id,b:t.id});}
 return {total:active.length,done:active.filter(t=>t.status==='done').length,proposed:open.filter(t=>!t.approved).length,unassigned:active.filter(t=>!t.owner).length,blocked:active.filter(t=>t.status==='blocked').length,overdue,unverified,uncertainDuration,conflicts,warnings,stale,staleLinks,archivedOwners,remainingProducts:procurement?procurement.items.filter(i=>i.remaining>0).length:null,readiness};
}

// Imported rows may contain private dietary/household information. Approval publishes
// a task/program; equipment needs a separate explicit sharing review.
export function projectOperations(w,role){
 if(role==='admin')return w;
 const tasks=w.tasks.filter(t=>t.approved===true),equipment=w.equipment.filter(e=>e.shared===true),program=w.program.filter(p=>p.approved===true);
 const taskIds=new Set(tasks.map(t=>t.id)),equipmentIds=new Set(equipment.map(e=>e.id));
 const safe=x=>{const {sourceNote,source,...row}=x;return row;};
 return {...w,tasks:tasks.map(t=>({...safe(t),dependsOn:t.dependsOn.filter(id=>taskIds.has(id)),resources:t.resources.filter(id=>equipmentIds.has(id)),hiddenDependencies:t.dependsOn.filter(id=>!taskIds.has(id)).length,hiddenResources:t.resources.filter(id=>!equipmentIds.has(id)).length})),equipment:equipment.map(safe),program:program.map(p=>({...safe(p),dependsOn:p.dependsOn.filter(id=>taskIds.has(id))}))};
}
