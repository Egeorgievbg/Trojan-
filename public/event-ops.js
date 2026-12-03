import {escapeHtml as e,partyApi} from './party-ui.js';
const states={planned:'Планирана',claimed:'Поета',doing:'В изпълнение',done:'Завършена',blocked:'Блокирана',cancelled:'Отменена'};
const stateTone={planned:'neutral',claimed:'info',doing:'info',done:'ok',blocked:'danger',cancelled:'neutral'};
const cats={preparation:'Подготовка',shopping:'Пазаруване',transport:'Транспорт',cooking:'Готвене',serving:'Сервиране',cleanup:'Почистване',other:'Други'};
const eqStates={unchecked:'За проверка',available:'Потвърдено налично',missing:'Липсва',bring:'За донасяне'};
const eqTone={unchecked:'info',available:'ok',missing:'danger',bring:'warn'};
const priorities={low:'Нисък',normal:'Нормален',high:'Висок'};
const prioTone={low:'neutral',normal:'neutral',high:'danger'};
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v??'')+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const opts=(xs,v)=>xs.map(([id,label])=>'<option value="'+e(id)+'"'+(id===v?' selected':'')+'>'+e(label)+'</option>').join('');
const select=(n,xs,v)=>'<select name="'+n+'">'+opts(xs,v)+'</select>';
const input=(n,v,type='text',extra='')=>'<input type="'+type+'" name="'+n+'" value="'+e(v??'')+'" '+extra+'>';
const check=(n,v,t)=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'"'+(v?' checked':'')+'> '+e(t)+'</label>';
const form=(op,body,label,btnClass='',extraCls='')=>'<form class="event-menu-form'+(extraCls?' '+extraCls:'')+'" data-ops-action="'+op+'">'+body+'<button type="submit"'+(btnClass?' class="'+btnClass+'"':'')+'>'+e(label)+'</button></form>';
const homes=d=>[['','Без отговорник'],...d.homes.filter(h=>!h.archived).map(h=>[h.id,h.title])];
const meals=d=>[['','Без връзка'],...d.meals.map(m=>[m.id,m.day+' · '+m.title])];
const date=(n,v)=>input(n,v,'date','min="2026-12-02" max="2027-01-03"');
const time=(n,v)=>input(n,v,'time');
const refs=(n,xs,selected=[])=>xs.map(([id,t])=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'" value="'+e(id)+'"'+(selected.includes(id)?' checked':'')+'> '+e(t)+'</label>').join('')||'<p class="eh-muted">Няма записи.</p>';
const details=(title,body,open=false)=>'<details class="eh-sub-details"'+(open?' open':'')+'><summary>'+e(title)+'</summary>'+body+'</details>';
const name=(d,id)=>d.homes.find(h=>h.id===id)?.title||'Свободно';
const dayHeading=day=>day?new Date(day+'T12:00:00Z').toLocaleDateString('bg-BG',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Sofia'}):'Неуточнена дата';
const timeSlot=x=>x.start&&x.end?x.start+'–'+x.end:x.start||'Час за уточнение';
const span=x=>[x.day,timeSlot(x)].filter(Boolean).join(' · ');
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
  }else body+=field('Бележка',input('note',x.note,'text','maxlength="350"'))+'<p class="eh-muted">Ако е свързано с хранене, датата и началният час се определят от менюто.</p>';
 }
 return details(existing?'Редактирай / потвърди':'Добави запис',form(existing?'edit':'create',body,existing?'Запази промяната':'Създай'));
}

function taskButtons(t,d){
 if(!t.approved)return '';
 let actions=[];
 if(t.status==='planned'&&(!t.owner||t.owner===d.ownHouseholdId))actions=[['claim',t.owner?'Приеми назначената задача':'Поеми задачата']];
 else if(t.owner===d.ownHouseholdId&&['claimed','doing','blocked'].includes(t.status))actions=[['doing','В изпълнение'],['done','Завърши'],['blocked','Блокирай'],['release','Освободи']];
 return actions.length?form('task-action',h('entity','tasks')+h('id',t.id)+h('revision',t.revision)+field('Действие',select('action',actions,actions[0][0])),'Потвърди','eh-btn--secondary','eh-inline-action-form'):'';
}

function taskCard(t,d,role){
 const s=d.summary,dep=t.dependsOn.map(id=>d.tasks.find(x=>x.id===id)?.title||id),eq=t.resources.map(id=>d.equipment.find(x=>x.id===id)?.title||id);
 const stLabel=t.approved?states[t.status]:'Предложение · чака одобрение';
 const stTone=t.approved?(stateTone[t.status]||'neutral'):'warn';
 return '<article class="event-hub-card event-ops-item eh-task-card">'
  +'<div class="eh-card-head"><h3>'+e(t.title)+'</h3><span class="eh-badge eh-badge--'+stTone+'">'+e(stLabel)+'</span></div>'
  +'<div class="eh-chip-row">'
   +'<span class="eh-badge eh-badge--neutral">'+e(cats[t.category]||t.category)+'</span>'
   +'<span class="eh-badge eh-badge--'+(prioTone[t.priority]||'neutral')+'">Приоритет: '+e(priorities[t.priority]||t.priority)+'</span>'
   +'<span class="eh-badge '+(t.owner?'eh-badge--ok':'eh-badge--warn')+'">Отговорник: '+e(name(d,t.owner))+'</span>'
  +'</div>'
  +'<p class="eh-meta-line">'+e(span(t))+' · '+e(duration(t))+(t.dueDay?' · Срок: '+e(t.dueDay+' '+(t.dueTime||'')):'')+'</p>'
  +(s.overdue.includes(t.id)?'<p role="alert">Просрочена задача</p>':'')
  +(s.staleLinks.includes(t.id)?'<p role="alert">Връзката към менюто е остаряла.</p>':'')
  +(t.description?'<p>'+e(t.description)+'</p>':'')
  +(t.hiddenDependencies||t.hiddenResources?'<p role="alert">Има непубликувани зависимости или оборудване; уточни с организатора.</p>':'')
  +(dep.length||eq.length?'<div class="eh-tag-row">'+dep.map(x=>'<span class="eh-tag">Зависи от: '+e(x)+'</span>').join('')+eq.map(x=>'<span class="eh-tag">Оборудване: '+e(x)+'</span>').join('')+'</div>':'')
  +(role==='admin'&&t.sourceNote?'<p class="eh-muted">Оригинално предложение: '+e(t.sourceNote)+'</p>':'')
  +'<div class="eh-card-actions">'+(role==='admin'?editor(d,'tasks',t):taskButtons(t,d))+'</div></article>';
}

function filters(d,v){
 return form('filter',
  field('Ден',select('day',[['','Всички дни'],...Array.from(new Set(d.tasks.map(t=>t.day).filter(Boolean))).sort().map(x=>[x,x]),['unknown','Неуточнена дата']],v.day||''))
  +field('Категория',select('category',[['','Всички'],...Object.entries(cats)],v.category||''))
  +field('Статус',select('status',[['','Всички'],['proposed','Предложения'],...Object.entries(states)],v.status||''))
  +field('Отговорник',select('owner',[['','Всички'],['free','Свободни'],...(d.ownHouseholdId?[['mine','Моите']]:[]),...d.homes.map(h=>[h.id,h.title])],v.owner||'')),
  'Филтрирай','eh-btn--secondary','eh-filter-bar');
}

function selectedTasks(d,v){
 return d.tasks.filter(t=>(!v.day||(v.day==='unknown'?!t.day:t.day===v.day))&&(!v.category||t.category===v.category)&&(!v.status||(v.status==='proposed'?!t.approved:t.status===v.status))&&(!v.owner||(v.owner==='mine'?t.owner===d.ownHouseholdId:v.owner==='free'?!t.owner:t.owner===v.owner)));
}

const metric=(n,t,cls='')=>'<div'+(cls?' class="'+cls+'"':'')+'><strong>'+e(n??'—')+'</strong><span>'+e(t)+'</span></div>';

export function opsView(d,role,tab,filter={}){
 if(!d)return '<p>Зареди актуалния оперативен регистър.</p><button type="button" data-hub-action="ops-load">Зареди</button>';
 const s=d.summary,admin=role==='admin',title=id=>d.tasks.find(t=>t.id===id)?.title||id;
 const importBox=admin&&d.sourceCounts&&d.importedVersion===null&&!d.tasks.length&&!d.equipment.length&&!d.program.length?'<div class="eh-callout-row"><p>Частният план съдържа '+e(d.sourceCounts.tasks)+' задачи, '+e(d.sourceCounts.equipment)+' позиции оборудване, '+e(d.sourceCounts.program)+' програмни предложения и '+e(d.sourceCounts.decisions)+' въпроса за уточняване. Импортът не потвърждава ангажименти.</p>'+form('import','','Зареди предложенията')+'</div>':'';
 const review=s.stale?'<p role="alert">Менюто е променено. Провери сроковете, задачите и оборудването.</p>'+(admin?form('review-plan',check('reviewed',false,'Прегледах всички връзки и актуалността на графика.'),'Потвърди проверката'):''):'';

 const extraWarnCount=s.proposed+s.unverified+s.conflicts.length+s.uncertainDuration+s.archivedOwners.length+s.staleLinks.length;
 const alertsSummary=extraWarnCount>0?details('Детайлна готовност и предупреждения ('+extraWarnCount+')',
  '<div class="event-hub-metrics">'
   +metric(s.proposed,'Предложения')
   +metric(s.unverified,'Непотвърдено оборудване')
   +metric(s.conflicts.length,'Потенциални застъпвания')
   +metric(s.uncertainDuration,'Неуточнено време')
   +metric(s.archivedOwners.length,'Неактивни отговорници')
   +metric(s.staleLinks.length,'Остарели връзки')
  +'</div>'):'';

 const issueTotal=s.overdue.length+s.blocked;
 const top=importBox+review+'<div class="event-hub-metrics">'
  +metric(s.total?Math.round(s.done*100/s.total)+'% ('+s.done+'/'+s.total+')':'—','Завършени задачи',s.total&&s.done===s.total?'eh-kpi--ok':'')
  +metric(s.unassigned,'Без отговорник',s.unassigned>0?'eh-kpi--warn':'')
  +metric(issueTotal,'Просрочени / Блокирани',issueTotal>0?'eh-kpi--danger':'')
  +metric(s.remainingProducts,'Оставащи продукти')
 +'</div>'+alertsSummary;

 if(tab==='equipment'){
  return top+(admin?editor(d,'equipment'):'')
   +(d.equipment.length?'<div class="eh-cards-grid">'+d.equipment.map(x=>{
    const tone=eqTone[x.status]||'neutral';
    return '<article class="event-hub-card eh-equip-card"><div class="eh-card-head"><h3>'+e(x.title)+'</h3><span class="eh-badge eh-badge--'+tone+'">'+e(eqStates[x.status]||x.status)+'</span></div>'
     +'<div class="eh-chip-row"><span class="eh-badge eh-badge--neutral">'+e(x.quantity==null?'Количество за проверка':x.quantity+' бр.')+'</span><span class="eh-badge eh-badge--neutral">'+e(x.location||'Местоположение за проверка')+'</span><span class="eh-badge '+(x.responsible?'eh-badge--ok':'eh-badge--neutral')+'">Отговорник: '+e(name(d,x.responsible))+'</span>'+(admin?'<span class="eh-badge '+(x.shared?'eh-badge--info':'eh-badge--warn')+'">'+e(x.shared?'Споделено':'Само организатор')+'</span>':'')+'</div>'
     +(x.note?'<p class="eh-muted">'+e(x.note)+'</p>':'')
     +(admin?editor(d,'equipment',x):'')+'</article>';
   }).join('')+'</div>':'<p class="eh-empty">Няма добавено оборудване.</p>');
 }

 if(tab==='program'){
  const linked=d.program.filter(p=>p.mealId),other=d.program.filter(p=>!p.mealId);
  const timeline=[...d.meals.map(m=>({day:m.day,start:m.time,title:m.title,meal:m,annotations:linked.filter(p=>p.mealId===m.id)})),...other].sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999')||(a.start||'99').localeCompare(b.start||'99'));
  const byDay=new Map();
  for(const item of timeline){
   const key=item.day||'';
   const list=byDay.get(key)||[];
   list.push(item);
   byDay.set(key,list);
  }
  const groups=[...byDay.entries()].map(([dayKey,list])=>
   '<div class="eh-day-section"><h3 class="eh-day-heading">'+e(dayHeading(dayKey))+'</h3><div class="eh-timeline">'
   +list.map(x=>{
    const isMeal=!!x.meal;
    const typeBadge=isMeal?'<span class="eh-badge eh-badge--ok">Хранене</span>':x.approved?'<span class="eh-badge eh-badge--info">Празнично занимание</span>':'<span class="eh-badge eh-badge--warn">Предложение</span>';
    return '<div class="eh-timeline-row"><div class="eh-timeline-time"><strong>'+e(timeSlot(x))+'</strong></div><article class="event-hub-card eh-program-card '+(isMeal?'eh-program-card--meal':'eh-program-card--event')+'"><div class="eh-card-head"><h3>'+e(x.title)+'</h3>'+typeBadge+'</div>'
     +(isMeal?(x.annotations.length?x.annotations.map(p=>'<div class="eh-note-box"><p><strong>'+e(p.title)+'</strong> <span class="eh-badge eh-badge--'+(p.approved?'ok':'warn')+'">'+e(p.approved?'Одобрена бележка':'Предложение')+'</span></p>'+(p.note?'<p>'+e(p.note)+'</p>':'')+(admin?editor(d,'program',p):'')+'</div>').join(''):'<p class="eh-muted">'+e(d.active?'Хранене от активното меню':'Час за уточнение')+'</p>')
      :(x.note?'<p>'+e(x.note)+'</p>':'')+(admin?(x.sourceNote?'<p class="eh-muted">Частно предложение: '+e(x.sourceNote)+'</p>':'')+editor(d,'program',x):''))
     +'</article></div>';
   }).join('')+'</div></div>'
  ).join('');
  return top+(admin?editor(d,'program'):'')+(groups||'<p class="eh-empty">Програмата все още е празна.</p>');
 }

 if(tab==='family'){
  const mine=d.tasks.filter(t=>t.owner===d.ownHouseholdId&&t.owner!==null&&t.status!=='cancelled');
  const myEq=d.equipment.filter(x=>d.ownHouseholdId&&(x.responsible===d.ownHouseholdId||x.owner===d.ownHouseholdId));
  return '<div class="eh-section-block"><h3>Семейни ангажименти и оборудване</h3>'+top
   +(mine.length?'<div class="eh-cards-grid">'+mine.map(t=>taskCard(t,d,role)).join('')+'</div>':'<p class="eh-muted">Нямаш поети задачи към момента.</p>')
   +(myEq.length?'<div class="eh-chip-row">'+myEq.map(x=>'<span class="eh-badge eh-badge--'+(eqTone[x.status]||'neutral')+'">'+e(x.title)+' · '+e(eqStates[x.status])+'</span>').join('')+'</div>':'')
   +'<div class="eh-quick-strip"><button type="button" class="eh-btn--secondary" data-hub-tab="shopping">Покупки →</button><button type="button" class="eh-btn--secondary" data-hub-tab="contributions">Приноси →</button><button type="button" class="eh-btn--secondary" data-hub-tab="budget">Разходи →</button></div></div>';
 }

 const tasks=selectedTasks(d,filter).filter(t=>tab!=='timeline'||['cooking','serving','cleanup','preparation'].includes(t.category)).sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999')||(a.start||'99').localeCompare(b.start||'99'));
 const conflicts=s.conflicts.map(c=>'<p role="alert">'+e(c.type==='household-overlap'?'Застъпване на семейство':'Провери капацитета на оборудването')+': '+e(title(c.a))+' / '+e(title(c.b))+'</p>').join('');
 const depWarnings=s.warnings.map(c=>'<p role="alert">Провери времето на зависимостта: '+e(title(c.a))+' / '+e(title(c.b))+'</p>').join('');

 const readiness=tab==='timeline'?details('Готовност по хранения',
  '<div class="eh-cards-grid">'+s.readiness.map(r=>{
   const mTitle=d.meals.find(m=>m.id===r.mealId)?.title||r.mealId;
   const ready=r.taskCount>0&&r.done===r.taskCount&&r.remainingProducts===0&&r.uncheckedEquipment===0&&!r.coverageUnknown;
   return '<article class="eh-sub-card"><div class="eh-card-head"><strong>'+e(mTitle)+'</strong><span class="eh-badge eh-badge--'+(ready?'ok':'warn')+'">'+e(ready?'✓ Готово':'В подготовка')+'</span></div><div class="eh-chip-row"><span class="eh-badge eh-badge--neutral">Задачи '+e(r.done+'/'+r.taskCount)+'</span><span class="eh-badge '+(r.remainingProducts===0?'eh-badge--ok':'eh-badge--warn')+'">Оставащи продукти: '+e(r.remainingProducts??'неизвестно')+'</span><span class="eh-badge '+(r.uncheckedEquipment===0?'eh-badge--ok':'eh-badge--info')+'">Непотвърдено обор.: '+e(r.uncheckedEquipment)+'</span>'+(r.coverageUnknown?'<span class="eh-badge eh-badge--danger">Непълно покритие</span>':'')+'</div></article>';
  }).join('')+'</div>',true):'';

 if(tab==='timeline'){
  const byDay=new Map();
  for(const t of tasks){
   const k=t.day||'';
   const list=byDay.get(k)||[];
   list.push(t);
   byDay.set(k,list);
  }
  const tlHtml=[...byDay.entries()].map(([dayKey,list])=>
   '<div class="eh-day-section"><h3 class="eh-day-heading">'+e(dayHeading(dayKey))+'</h3><div class="eh-timeline">'
   +list.map(t=>'<div class="eh-timeline-row"><div class="eh-timeline-time"><strong>'+e(timeSlot(t))+'</strong><span>'+e(duration(t))+'</span></div>'+taskCard(t,d,role)+'</div>').join('')
   +'</div></div>'
  ).join('');
  return top+conflicts+depWarnings+readiness+filters(d,filter)+(admin?editor(d,'tasks'):'')+(tlHtml||'<p class="eh-empty">Няма кухненски задачи в този изглед.</p>');
 }

 return top+conflicts+depWarnings+filters(d,filter)+(admin?editor(d,'tasks'):'')+(tasks.length?'<div class="eh-cards-grid">'+tasks.map(t=>taskCard(t,d,role)).join('')+'</div>':'<p class="eh-empty">Няма задачи в този изглед.</p>');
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
