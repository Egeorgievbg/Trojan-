import {escapeHtml as e,partyApi} from './party-ui.js';
const states={planned:'Планирана',claimed:'Поета',doing:'В изпълнение',done:'Завършена',blocked:'Блокирана',cancelled:'Отменена'};
const cats={preparation:'Подготовка',shopping:'Пазаруване',transport:'Транспорт',cooking:'Готвене',serving:'Сервиране',cleanup:'Почистване',other:'Други'};
const eqStates={unchecked:'За проверка',available:'Потвърдено налично',missing:'Липсва',bring:'За донасяне'};
const priorities={low:'Нисък',normal:'Нормален',high:'Висок'};
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v??'')+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const opts=(xs,v)=>xs.map(([id,label])=>'<option value="'+e(id)+'"'+(id===v?' selected':'')+'>'+e(label)+'</option>').join('');
const select=(n,xs,v)=>'<select name="'+n+'">'+opts(xs,v)+'</select>';
const input=(n,v,type='text',extra='')=>'<input type="'+type+'" name="'+n+'" value="'+e(v??'')+'" '+extra+'>';
const check=(n,v,t)=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'"'+(v?' checked':'')+'> '+e(t)+'</label>';
const form=(op,body,label)=>'<form class="event-menu-form" data-ops-action="'+op+'">'+body+'<button type="submit">'+e(label)+'</button></form>';
const homes=d=>[['','Без отговорник'],...d.homes.filter(h=>!h.archived).map(h=>[h.id,h.title])];
const meals=d=>[['','Без връзка'],...d.meals.map(m=>[m.id,m.day+' · '+m.title])];
const date=(n,v)=>input(n,v,'date','min="2026-12-02" max="2027-01-03"');
const time=(n,v)=>input(n,v,'time');
const refs=(n,xs,selected=[])=>xs.map(([id,t])=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'" value="'+e(id)+'"'+(selected.includes(id)?' checked':'')+'> '+e(t)+'</label>').join('')||'<p>Няма записи.</p>';
const details=(title,body)=>'<details><summary>'+e(title)+'</summary>'+body+'</details>';
const name=(d,id)=>d.homes.find(h=>h.id===id)?.title||'Свободно';
const span=x=>[x.day,x.start&&x.end?x.start+'–'+x.end:x.start||'Час за уточнение'].filter(Boolean).join(' · ');
const duration=x=>{if(!x.start||!x.end)return 'Продължителност за проверка';const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));return (mins(x.end)-mins(x.start))+' мин';};
function editor(d,k,x={}){
 const existing=!!x.id;
 let body=h('entity',k)+h('id',x.id)+h('revision',x.revision)+field('Заглавие',input('title',x.title,'text','required maxlength="250"'));
 if(k==='equipment'){
  body+=field('Проверено количество (празно = неизвестно)',input('quantity',x.quantity,'number','min="1" max="10000"'))+field('Статус',select('status',Object.entries(eqStates),x.status||'unchecked'))+field('Местоположение',input('location',x.location,'text','maxlength="150"'))+field('Собственик',select('owner',homes(d),x.owner||''))+field('Кой отговаря',select('responsible',homes(d),x.responsible||''))+field('Бележка',input('note',x.note,'text','maxlength="350"'))+check('shared',x.shared,'Прегледах за лични данни; покажи на всички семейства');
 }else{
  body+=field('Дата',date('day',x.day))+field('Начало',time('start',x.start))+field('Край',time('end',x.end))+field('Отговорник',select('owner',homes(d),x.owner||''))+field('Хранене',select('mealId',meals(d),x.mealId||''))+check('approved',x.approved,'Одобрено и прегледано за общо публикуване')+details('Зависими задачи',refs('dependsOn',d.tasks.filter(t=>t.id!==x.id).map(t=>[t.id,t.title]),x.dependsOn));
  if(k==='tasks'){
   body+=field('Описание',input('description',x.description,'text','maxlength="500"'))+field('Категория',select('category',Object.entries(cats),x.category||'preparation'))+field('Приоритет',select('priority',Object.entries(priorities),x.priority||'normal'))+field('Статус',select('status',Object.entries(states),x.status||'planned'))+field('Краен срок – дата',date('dueDay',x.dueDay))+field('Краен срок – час',time('dueTime',x.dueTime))+field('Рецепта',select('recipeId',[['','Без връзка'],...d.recipes.map(r=>[r.id,r.title])],x.recipeId||''))+field('Продукт',select('productId',[['','Без връзка'],...d.products.map(p=>[p.id,p.title])],x.productId||''))+details('Необходимо оборудване',refs('resources',d.equipment.map(q=>[q.id,q.title]),x.resources));
  }else body+=field('Бележка',input('note',x.note,'text','maxlength="350"'))+'<p>Ако е свързано с хранене, датата и началният час се определят от менюто.</p>';
 }
 return details(existing?'Редактирай / потвърди':'Добави запис',form(existing?'edit':'create',body,existing?'Запази промяната':'Създай'));
}
function taskButtons(t,d){
 if(!t.approved)return '';
 let actions=[];
 if(t.status==='planned'&&(!t.owner||t.owner===d.ownHouseholdId))actions=[['claim',t.owner?'Приеми назначената задача':'Поеми задачата']];
 else if(t.owner===d.ownHouseholdId&&['claimed','doing','blocked'].includes(t.status))actions=[['doing','В изпълнение'],['done','Завърши'],['blocked','Блокирай'],['release','Освободи']];
 return actions.length?form('task-action',h('entity','tasks')+h('id',t.id)+h('revision',t.revision)+field('Действие',select('action',actions,actions[0][0])),'Потвърди'):'';
}
function taskCard(t,d,role){
 const s=d.summary,dep=t.dependsOn.map(id=>d.tasks.find(x=>x.id===id)?.title||id),eq=t.resources.map(id=>d.equipment.find(x=>x.id===id)?.title||id);
 return '<article class="event-hub-card event-ops-item"><h3>'+e(t.title)+'</h3><p class="event-ops-meta">'+e(t.approved?states[t.status]:'Предложение · чака одобрение')+' · '+e(cats[t.category])+' · '+e(priorities[t.priority])+'</p><p>'+e(span(t))+' · '+e(duration(t))+'</p><p>Отговорник: '+e(name(d,t.owner))+'</p>'+
 (t.dueDay?'<p>Срок: '+e(t.dueDay+' '+(t.dueTime||''))+'</p>':'')+(s.overdue.includes(t.id)?'<p role="alert">Просрочена задача</p>':'')+
 (s.staleLinks.includes(t.id)?'<p role="alert">Връзката към менюто е остаряла.</p>':'')+(t.description?'<p>'+e(t.description)+'</p>':'')+
 (t.hiddenDependencies||t.hiddenResources?'<p role="alert">Има непубликувани зависимости или оборудване; уточни с организатора.</p>':'')+(dep.length?'<p>Зависимости: '+e(dep.join(', '))+'</p>':'')+(eq.length?'<p>Оборудване: '+e(eq.join(', '))+'</p>':'')+
 (role==='admin'&&t.sourceNote?'<p>Оригинално предложение: '+e(t.sourceNote)+'</p>':'')+(role==='admin'?editor(d,'tasks',t):taskButtons(t,d))+'</article>';
}
function filters(d,v){
 return form('filter',field('Ден',select('day',[['','Всички дни'],...Array.from(new Set(d.tasks.map(t=>t.day).filter(Boolean))).sort().map(x=>[x,x]),['unknown','Неуточнена дата']],v.day||''))+field('Категория',select('category',[['','Всички'],...Object.entries(cats)],v.category||''))+field('Статус',select('status',[['','Всички'],['proposed','Предложения'],...Object.entries(states)],v.status||''))+field('Отговорник',select('owner',[['','Всички'],['free','Свободни'],...(d.ownHouseholdId?[['mine','Моите']]:[]),...d.homes.map(h=>[h.id,h.title])],v.owner||'')),'Филтрирай');
}
function selectedTasks(d,v){
 return d.tasks.filter(t=>(!v.day||(v.day==='unknown'?!t.day:t.day===v.day))&&(!v.category||t.category===v.category)&&(!v.status||(v.status==='proposed'?!t.approved:t.status===v.status))&&(!v.owner||(v.owner==='mine'?t.owner===d.ownHouseholdId:v.owner==='free'?!t.owner:t.owner===v.owner)));
}
const metric=(n,t)=>'<div><strong>'+e(n??'—')+'</strong><span>'+e(t)+'</span></div>';
export function opsView(d,role,tab,filter={}){
 if(!d)return '<p>Зареди актуалния оперативен регистър.</p><button type="button" data-hub-action="ops-load">Зареди</button>';
 const s=d.summary,admin=role==='admin',title=id=>d.tasks.find(t=>t.id===id)?.title||id;
 const importBox=admin&&d.sourceCounts&&d.importedVersion===null&&!d.tasks.length&&!d.equipment.length&&!d.program.length?'<p>Частният план съдържа '+e(d.sourceCounts.tasks)+' задачи, '+e(d.sourceCounts.equipment)+' позиции оборудване, '+e(d.sourceCounts.program)+' програмни предложения и '+e(d.sourceCounts.decisions)+' въпроса за уточняване. Импортът не потвърждава ангажименти.</p>'+form('import','','Зареди предложенията'):'';
 const review=s.stale?'<p role="alert">Менюто е променено. Провери сроковете, задачите и оборудването.</p>'+(admin?form('review-plan',check('reviewed',false,'Прегледах всички връзки и актуалността на графика.'),'Потвърди проверката'):''):'';
 const top=importBox+review+'<div class="event-hub-metrics">'+metric(s.total?Math.round(s.done*100/s.total)+'% ('+s.done+'/'+s.total+')':'—','Завършени одобрени задачи')+metric(s.proposed,'Предложения')+metric(s.unassigned,'Без отговорник')+metric(s.overdue.length,'Просрочени')+metric(s.blocked,'Блокирани')+metric(s.unverified,'Непотвърдено оборудване')+metric(s.remainingProducts,'Оставащи продуктови позиции')+metric(s.conflicts.length,'Потенциални застъпвания')+metric(s.uncertainDuration,'Неуточнено време')+metric(s.archivedOwners.length,'Неактивни отговорници')+metric(s.staleLinks.length,'Остарели връзки')+'</div>';
 if(tab==='equipment')return top+(admin?editor(d,'equipment'):'')+d.equipment.map(x=>'<article class="event-hub-card"><h3>'+e(x.title)+'</h3><p>'+e(eqStates[x.status])+' · '+e(x.quantity==null?'Количество за проверка':x.quantity+' бр.')+'</p><p>'+e(x.location||'Местоположение за проверка')+' · Отговорник: '+e(name(d,x.responsible))+'</p><p>'+e(x.note||'')+'</p>'+(admin?'<p>'+e(x.shared?'Споделено':'Само организатор')+'</p>'+editor(d,'equipment',x):'')+'</article>').join('');
 if(tab==='program'){
  const linked=d.program.filter(p=>p.mealId),other=d.program.filter(p=>!p.mealId),timeline=[...d.meals.map(m=>({day:m.day,start:m.time,title:m.title,meal:m,annotations:linked.filter(p=>p.mealId===m.id)})),...other].sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999')||(a.start||'99').localeCompare(b.start||'99'));
  return top+(admin?editor(d,'program'):'')+timeline.map(x=>'<article class="event-hub-card"><h3>'+e(x.title)+'</h3><p>'+e(span(x))+' · '+e(x.meal?(d.active?'Хранене от активното меню':'Час за уточнение'):x.approved?'Одобрено':'Предложение')+'</p>'+(x.meal?x.annotations.map(p=>'<p>'+e(p.title)+' · '+e(p.approved?'Одобрена бележка':'Предложение')+' · '+e(p.note||'')+'</p>'+(admin?editor(d,'program',p):'')).join(''):'<p>'+e(x.note||'')+'</p>'+(admin?(x.sourceNote?'<p>Частно предложение: '+e(x.sourceNote)+'</p>':'')+editor(d,'program',x):''))+'</article>').join('');
 }
 if(tab==='family'){
  const mine=d.tasks.filter(t=>t.owner===d.ownHouseholdId&&t.owner!==null&&t.status!=='cancelled');
  return top+'<p>Семейни ангажименти и оборудване за донасяне.</p>'+mine.map(t=>taskCard(t,d,role)).join('')+
  d.equipment.filter(x=>d.ownHouseholdId&&(x.responsible===d.ownHouseholdId||x.owner===d.ownHouseholdId)).map(x=>'<p>'+e(x.title)+' · '+e(eqStates[x.status])+'</p>').join('')+
  '<p><button type="button" data-hub-tab="shopping">Покупки</button> <button type="button" data-hub-tab="contributions">Приноси</button> <button type="button" data-hub-tab="budget">Разходи</button></p>';
 }
 const tasks=selectedTasks(d,filter).filter(t=>tab!=='timeline'||['cooking','serving','cleanup','preparation'].includes(t.category)).sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999')||(a.start||'99').localeCompare(b.start||'99'));
 const conflicts=s.conflicts.map(c=>'<p role="alert">'+e(c.type==='household-overlap'?'Застъпване на семейство':'Провери капацитета на оборудването')+': '+e(title(c.a))+' / '+e(title(c.b))+'</p>').join('');
 const readiness=tab==='timeline'?details('Готовност по хранения',s.readiness.map(r=>'<p>'+e(d.meals.find(m=>m.id===r.mealId)?.title)+' · задачи '+e(r.done+'/'+r.taskCount)+' · оставащи продукти '+e(r.remainingProducts??'неизвестно')+' · непотвърдено оборудване '+e(r.uncheckedEquipment)+(r.coverageUnknown?' · непълно покритие':'')+'</p>').join('')):'';
 return top+conflicts+s.warnings.map(c=>'<p role="alert">Провери времето на зависимостта: '+e(title(c.a))+' / '+e(title(c.b))+'</p>').join('')+readiness+filters(d,filter)+(admin?editor(d,'tasks'):'')+(tasks.map(t=>taskCard(t,d,role)).join('')||'<p>Няма задачи в този изглед.</p>');
}
export async function opsAction(role,form,d){
 const kind=form.dataset.opsAction,fd=new FormData(form),b=Object.fromEntries(fd);
 if(kind==='filter')return {filter:b};
 const op={kind};
 if(['create','edit','task-action'].includes(kind)){
  op.entity=b.entity;op.id=b.id;
  if(kind==='create'){if(!form.dataset.entityId)form.dataset.entityId=crypto.randomUUID();op.id=form.dataset.entityId;}else op.revision=Number(b.revision);
  if(kind==='task-action')op.action=b.action;
  else {
   const value={...b,approved:fd.has('approved'),dependsOn:fd.getAll('dependsOn'),resources:fd.getAll('resources')};
   if(b.entity==='equipment'){value.quantity=b.quantity===''?null:Number(b.quantity);value.shared=fd.has('shared');}
   op.value=value;
  }
 }
 if(kind==='review-plan')op.reviewed=fd.has('reviewed');
 if(!form.dataset.requestId)form.dataset.requestId=crypto.randomUUID();
 return partyApi(role+'/ops-change',{requestId:form.dataset.requestId,workspaceRevision:d.revision,planRevision:d.planRevision,operation:op});
}
