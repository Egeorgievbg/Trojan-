import {escapeHtml as e,partyApi} from './party-ui.js';
const labels={menu:'Меню',tasks:'Задачи',announcements:'Организация',messages:'Съобщения',finance:'Финанси',decisions:'Решения'};
const states={open:'Отворен',clarify:'За уточняване',proposed:'Предложено решение',confirmed:'Потвърден',cancelled:'Отменен'};
const stateTone={open:'warn',clarify:'warn',proposed:'info',confirmed:'ok',cancelled:'neutral'};
const visLabels={private:'Само организатор',household:'Избрано семейство',shared:'Общо'};
const visTone={private:'danger',household:'info',shared:'ok'};
const kinds=[
 ['summary','Общ отчет','Пълно резюме на плана, участниците, менюто и бюджета'],
 ['menu','Меню','Всички хранения по дни, часове и избрани ястия'],
 ['recipes','Рецептурник','Списък с рецепти, количества и инструкции'],
 ['shopping','Общи покупки','Пълният списък с необходими продукти и цени'],
 ['remaining','Оставащи покупки','Само продуктите, които все още не са купени'],
 ['purchases','Записани покупки','История на направените покупки и разходи'],
 ['contributions','Приноси','Семейни продукти и ястия от вкъщи'],
 ['budget','Бюджет','Финансов преглед по категории и отклонения'],
 ['settlement','Разплащане','Семейни баланси и предложени преводи'],
 ['tasks','Семейни задачи','Всички задачи, отговорници и крайни срокове'],
 ['timeline','График','Хронологичен кухненски график за готвене'],
 ['equipment','Оборудване','Посуда, скара и принадлежности във вилата'],
 ['program','Програма','Празнична програма по дни и часове']
];
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v??'')+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const input=(n,v,type='text',extra='')=>'<input type="'+type+'" name="'+n+'" value="'+e(v??'')+'" '+extra+'>';
const select=(n,xs,v)=>'<select name="'+n+'">'+xs.map(([id,t])=>'<option value="'+e(id)+'"'+(id===v?' selected':'')+'>'+e(t)+'</option>').join('')+'</select>';
const area=(n,v,max)=>'<textarea name="'+n+'" rows="3" maxlength="'+max+'">'+e(v||'')+'</textarea>';
const form=(a,body,label,btnClass='',extraCls='')=>'<form class="event-menu-form'+(extraCls?' '+extraCls:'')+'" data-delivery-action="'+a+'">'+body+'<button type="submit"'+(btnClass?' class="'+btnClass+'"':'')+'>'+e(label)+'</button></form>';
const check=(n,v,label)=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'"'+(v?' checked':'')+'> '+e(label)+'</label>';
const details=(t,b)=>'<details class="eh-sub-details"><summary>'+e(t)+'</summary>'+b+'</details>';
const dt=t=>t?new Date(t).toLocaleString('bg-BG',{timeZone:'Europe/Sofia',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';

function decisionForm(d,x={}){
 const vis=x.source_key?[['private','Само организатор'],['household','Избрано семейство']]:[['private','Само организатор'],['household','Избрано семейство'],['shared','Общо (само обезличена информация)']];
 return details(x.id?'Редактирай':'Нов въпрос',form('decision-save',h('id',x.id)+h('revision',x.revision||0)+field('Въпрос',area('question',x.question,500))+field('Категория',input('category',x.category||'other','text','maxlength="60"'))+field('Семейство',select('householdId',[['','Няма'],...d.homes.map(h=>[h.id,h.title])],x.household_id||''))+field('Видимост',select('visibility',vis,x.visibility||'private'))+field('Срок',input('due',x.due_on,'date'))+field('Статус',select('status',Object.entries(states),x.status||'open'))+field('Предложение',area('proposal',x.proposal,1000))+field('Потвърдено решение',area('resolution',x.resolution,1000))+check('shareReviewed',false,'Прегледах въпроса, предложението и решението за лични данни. Споделям само с оправомощените получатели.'),'Запази'));
}

function decisionView(d,role){
 const admin=role==='admin';
 const adminBar=admin?'<div class="eh-callout-row"><p>Импортираните въпроси са само за организатора, докато не бъдат прегледани и насочени към конкретно семейство.</p>'+form('decision-import','','Зареди частните въпроси ('+d.sourceCount+')','eh-btn--secondary','eh-compact-form')+'</div>'+decisionForm(d):'';
 const list=d.rows.length?'<div class="eh-cards-grid">'+d.rows.map(x=>{
  const stTone=stateTone[x.status]||'neutral';
  const vTone=visTone[x.visibility]||'neutral';
  const vLabel=visLabels[x.visibility]||x.visibility;
  return '<article class="event-hub-card eh-decision-card">'
   +'<div class="eh-card-head"><h3>'+e(x.question)+'</h3><span class="eh-badge eh-badge--'+stTone+'">'+e(states[x.status]||x.status)+'</span></div>'
   +'<div class="eh-chip-row"><span class="eh-badge eh-badge--neutral">'+e(x.category)+'</span><span class="eh-badge eh-badge--'+vTone+'">'+e(vLabel)+'</span><span class="eh-badge eh-badge--neutral">Срок: '+e(x.due_on||'Без срок')+'</span></div>'
   +(admin&&x.source_note?'<p class="eh-muted">Частен източник: '+e(x.source_note)+'</p>':'')
   +(x.proposal?'<div class="eh-note-box"><h4>Предложение</h4><p>'+e(x.proposal)+'</p></div>':'')
   +(x.resolution?'<div class="eh-note-box eh-note-box--ok"><h4>Потвърдено решение</h4><p>'+e(x.resolution)+'</p></div>':'')
   +(admin?decisionForm(d,x):x.visibility==='household'&&!['confirmed','cancelled'].includes(x.status)?form('decision-save',h('id',x.id)+h('revision',x.revision)+field('Вашето предложение',area('proposal',x.proposal,1000)),'Предложи решение','eh-btn--secondary'):'')
   +'</article>';
 }).join('')+'</div>':'<p class="eh-empty">Няма достъпни въпроси.</p>';
 return adminBar+list;
}

export function deliveryView(d,role,tab){
 if(tab==='exports'){
  const quickCards='<div class="eh-cards-grid eh-export-grid">'+kinds.map(([id,title,desc])=>
   '<article class="eh-sub-card eh-export-card"><div class="eh-export-copy"><strong>'+e(title)+'</strong><p class="eh-muted">'+e(desc)+'</p></div><div class="eh-export-actions">'
    +'<form data-delivery-action="event-export">'+h('kind',id)+h('format','csv')+'<button type="submit" class="eh-btn--secondary">CSV</button></form>'
    +'<form data-delivery-action="event-export">'+h('kind',id)+h('format','print')+'<button type="submit" class="eh-btn--ghost">Печат / PDF</button></form>'
   +'</div></article>'
  ).join('')+'</div>';
  return '<p class="event-hub-notice">Отчетите се генерират на живо от актуалните регистри и съдържат само разрешените за профила данни. CSV се отваря директно в Excel; Печат позволява запис като PDF.</p>'
   +form('event-export',field('Отчет',select('kind',kinds.map(([id,t])=>[id,t]),'summary'))+field('Формат',select('format',[['csv','CSV (Excel)'],['print','Печат / Запази като PDF']],'csv')),'Генерирай','','eh-filter-bar')
   +'<div class="eh-section-block"><h3>Бърз експорт по модули</h3>'+quickCards+'</div>';
 }
 if(!d)return '<p>Зареди актуалните данни.</p><button type="button" data-hub-action="delivery-load">Зареди</button>';
 if(tab==='decisions')return decisionView(d,role);
 if(tab==='inbox'){
  const unreadKeys=d.events.filter(x=>!x.read).map(x=>x.key);
  return '<div class="eh-callout-row"><p>Непрочетени в последните до 200 известия: <strong>'+e(d.unread)+'</strong></p>'
   +form('inbox-read',h('keys',JSON.stringify(unreadKeys)),'Отбележи всички като прочетени','eh-btn--secondary','eh-compact-form')+'</div>'
   +details('Настройки на известията в приложението',form('inbox-preferences',Object.entries(labels).map(([k,t])=>check('categories',d.preferences.includes(k),t).replace('name="categories"','name="categories" value="'+k+'"')).join(''),'Запази настройки'))
   +(d.events.length?'<div class="eh-inbox-list">'+d.events.map(n=>
    '<article class="event-hub-card eh-inbox-item'+(n.read?'':' eh-inbox-item--unread')+'">'
     +'<div class="eh-inbox-meta">'+(n.read?'':'<span class="eh-unread-dot" aria-hidden="true"></span>')+'<span class="eh-badge eh-badge--'+(n.read?'neutral':'ok')+'">'+e(n.read?'Прочетено':'Ново')+'</span><span class="eh-badge eh-badge--info">'+e(labels[n.category]||n.category)+'</span><span class="eh-muted">'+e(dt(n.createdAt))+'</span></div>'
     +'<h3>'+e(n.title)+'</h3>'
     +'<div class="eh-inbox-actions"><button type="button" class="eh-btn--secondary" data-hub-tab="'+e(n.tab)+'">Отвори модула →</button>'+(!n.read?form('inbox-read',h('keys',JSON.stringify([n.key])),'Прочетено','eh-btn--ghost','eh-compact-form'):'')+'</div>'
    +'</article>'
   ).join('')+'</div>':'<p class="eh-empty">Няма известия.</p>')
   +'<p class="eh-muted">Настройките за браузърни push известия остават в профила за анкета. Известията тук са вътрешни за Event OS.</p>';
 }
 const options=[['general|','Общ разговор'],...d.tasks.map(t=>['task|'+t.id,'Задача: '+t.title]),...d.meals.map(m=>['meal|'+m.id,'Хранене: '+m.title])];
 const context=x=>options.find(([id])=>id===x.context_kind+'|'+x.context_id)?.[1]||'Общ разговор';
 return '<div class="eh-profile-banner"><div><p>Общият чат е видим за всички поканени семейства. За лични въпроси и приноси използвай директния разговор с организаторите.</p></div><a class="event-hub-link" href="'+(role==='admin'?'/#admin':'/#survey')+'">Лични съобщения и push →</a></div>'
  +'<div class="event-delivery-chat eh-chat-thread">'
   +(d.messages.length?d.messages.map(x=>{
    const isAdmin=x.sender_role==='admin';
    return '<article class="eh-bubble '+(isAdmin?'eh-bubble--admin':'eh-bubble--family')+'"><div class="eh-bubble-head"><strong>'+e(isAdmin?'Организатор':x.family)+'</strong><span class="eh-badge eh-badge--'+(isAdmin?'ok':'neutral')+'">'+e(context(x))+'</span><span class="eh-bubble-time">'+e(dt(x.created_at))+'</span></div><p class="eh-bubble-body">'+e(x.body)+'</p></article>';
   }).join(''):'<p class="eh-empty">Все още няма общи съобщения. Напиши първото!</p>')
  +'</div>'
  +'<div class="eh-chat-composer">'+form('group-send',field('Тема / Контекст',select('context',options,'general|'))+field('Съобщение',area('body','',1200)),'Изпрати до общия чат')+'</div>';
}

function download(result){
 const blob=new Blob([result.csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='trojan-2027-'+result.kind+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function printReport(result){
 // No window.open or inline script; render escaped rows in an ephemeral same-document print surface.
 const node=document.createElement('section');node.className='event-print-report';
 node.innerHTML='<h1>TROJAN 2027</h1><table>'+result.rows.map(r=>'<tr>'+r.map(v=>'<td>'+e(v)+'</td>').join('')+'</tr>').join('')+'</table>';
 document.querySelector('.event-print-report')?.remove();document.body.append(node);
 const cleanup=()=>node.remove();window.addEventListener('afterprint',cleanup,{once:true});try{window.print();}finally{cleanup();}
}

export async function deliveryAction(role,form){
 const a=form.dataset.deliveryAction,fd=new FormData(form),b=Object.fromEntries(fd);
 if(a==='inbox-read')b.keys=JSON.parse(b.keys);
 if(a==='inbox-preferences')b.categories=fd.getAll('categories');
 if(a==='decision-save'){
  if(!b.id){if(!form.dataset.entryId)form.dataset.entryId=crypto.randomUUID();b.id=form.dataset.entryId;}
  b.revision=Number(b.revision);b.shareReviewed=fd.has('shareReviewed');
 }
 if(a==='group-send'){
  if(!form.dataset.entryId)form.dataset.entryId=crypto.randomUUID();b.id=form.dataset.entryId;[b.contextKind,b.contextId]=b.context.split('|');
 }
 const result=await partyApi(role+'/'+a,b);
 if(a==='event-export'){if(b.format==='print')printReport(result);else download(result);}
 return result;
}
