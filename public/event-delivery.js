import {escapeHtml as e,partyApi} from './party-ui.js';
const labels={menu:'Меню',tasks:'Задачи',announcements:'Организация',messages:'Съобщения',finance:'Финанси',decisions:'Решения'};
const states={open:'Отворен',clarify:'За уточняване',proposed:'Предложено решение',confirmed:'Потвърден',cancelled:'Отменен'};
const kinds=[['menu','Меню'],['recipes','Рецептурник'],['shopping','Общи покупки'],['remaining','Оставащи покупки'],['purchases','Записани покупки'],['contributions','Приноси'],['timeline','График'],['equipment','Оборудване'],['tasks','Семейни задачи'],['program','Програма'],['budget','Бюджет'],['settlement','Разплащане'],['summary','Общ отчет']];
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v??'')+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const input=(n,v,type='text',extra='')=>'<input type="'+type+'" name="'+n+'" value="'+e(v??'')+'" '+extra+'>';
const select=(n,xs,v)=>'<select name="'+n+'">'+xs.map(([id,t])=>'<option value="'+e(id)+'"'+(id===v?' selected':'')+'>'+e(t)+'</option>').join('')+'</select>';
const area=(n,v,max)=>'<textarea name="'+n+'" rows="3" maxlength="'+max+'">'+e(v||'')+'</textarea>';
const form=(a,body,label)=>'<form class="event-menu-form" data-delivery-action="'+a+'">'+body+'<button type="submit">'+e(label)+'</button></form>';
const check=(n,v,label)=>'<label class="event-shop-check"><input type="checkbox" name="'+n+'"'+(v?' checked':'')+'> '+e(label)+'</label>';
const details=(t,b)=>'<details><summary>'+e(t)+'</summary>'+b+'</details>';
const dt=t=>t?new Date(t).toLocaleString('bg-BG',{timeZone:'Europe/Sofia'}):'';
function decisionForm(d,x={}){
 const vis=x.source_key?[['private','Само организатор'],['household','Избрано семейство']]:[['private','Само организатор'],['household','Избрано семейство'],['shared','Общо (само обезличена информация)']];
 return details(x.id?'Редактирай':'Нов въпрос',form('decision-save',h('id',x.id)+h('revision',x.revision||0)+field('Въпрос',area('question',x.question,500))+field('Категория',input('category',x.category||'other','text','maxlength="60"'))+field('Семейство',select('householdId',[['','Няма'],...d.homes.map(h=>[h.id,h.title])],x.household_id||''))+field('Видимост',select('visibility',vis,x.visibility||'private'))+field('Срок',input('due',x.due_on,'date'))+field('Статус',select('status',Object.entries(states),x.status||'open'))+field('Предложение',area('proposal',x.proposal,1000))+field('Потвърдено решение',area('resolution',x.resolution,1000))+check('shareReviewed',false,'Прегледах въпроса, предложението и решението за лични данни. Споделям само с оправомощените получатели.'),'Запази'));
}
function decisionView(d,role){
 const admin=role==='admin';
 return (admin?'<p>Импортираните въпроси са само за организатора, докато не бъдат прегледани и насочени към конкретно семейство.</p>'+form('decision-import','','Зареди частните въпроси ('+d.sourceCount+')')+decisionForm(d):'')+
 (d.rows.map(x=>'<article class="event-hub-card"><h3>'+e(x.question)+'</h3><p>'+e(states[x.status])+' · '+e(x.category)+' · '+e(x.due_on||'Без срок')+'</p>'+
 (admin&&x.source_note?'<p>Частен източник: '+e(x.source_note)+'</p>':'')+(x.proposal?'<p>Предложение: '+e(x.proposal)+'</p>':'')+(x.resolution?'<p>Решение: '+e(x.resolution)+'</p>':'')+
 (admin?decisionForm(d,x):x.visibility==='household'&&!['confirmed','cancelled'].includes(x.status)?form('decision-save',h('id',x.id)+h('revision',x.revision)+field('Вашето предложение',area('proposal',x.proposal,1000)),'Предложи решение'):'')+'</article>').join('')||'<p>Няма достъпни въпроси.</p>');
}
export function deliveryView(d,role,tab){
 if(tab==='exports')return '<p>Отчетите се генерират от актуалните регистри. Съдържат само позволените данни за профила. CSV файлът се отваря в Excel; печатът позволява запис като PDF през браузъра.</p>'+form('event-export',field('Отчет',select('kind',kinds,'summary'))+field('Формат',select('format',[['csv','CSV'],['print','Печат / Запази като PDF']],'csv')),'Генерирай');
 if(!d)return '<p>Зареди актуалните данни.</p><button type="button" data-hub-action="delivery-load">Зареди</button>';
 if(tab==='decisions')return decisionView(d,role);
 if(tab==='inbox'){
  return '<p>Непрочетени в последните до 200 известия: '+e(d.unread)+'</p>'+form('inbox-read',h('keys',JSON.stringify(d.events.filter(x=>!x.read).map(x=>x.key))),'Отбележи всички като прочетени')+
  details('Настройки на известията в приложението',form('inbox-preferences',Object.entries(labels).map(([k,t])=>check('categories',d.preferences.includes(k),t).replace('name="categories"','name="categories" value="'+k+'"')).join(''),'Запази настройки'))+
  (d.events.map(n=>'<article class="event-hub-card"><p>'+e(n.read?'Прочетено':'Ново')+' · '+e(labels[n.category])+' · '+e(dt(n.createdAt))+'</p><h3>'+e(n.title)+'</h3><button type="button" data-hub-tab="'+e(n.tab)+'">Отвори модула</button>'+(!n.read?form('inbox-read',h('keys',JSON.stringify([n.key])),'Прочетено'):'')+'</article>').join('')||'<p>Няма известия.</p>')+
  '<p>Настройките за браузърни push известия остават в съществуващия профил. Новите Event OS известия са само в приложението.</p>';
 }
 const options=[['general|','Общ разговор'],...d.tasks.map(t=>['task|'+t.id,'Задача: '+t.title]),...d.meals.map(m=>['meal|'+m.id,'Хранене: '+m.title])];
 const context=x=>options.find(([id])=>id===x.context_kind+'|'+x.context_id)?.[1]||'Контекст';
 return '<p>Общият чат е видим за всички поканени семейства. За лични въпроси и приноси използвай отделния разговор с организаторите.</p><a class="event-hub-link" href="'+(role==='admin'?'/#admin':'/#survey')+'">Лични съобщения и push настройки</a>'+
 '<div class="event-delivery-chat">'+(d.messages.map(x=>'<article class="event-hub-card"><p>'+e(x.sender_role==='admin'?'Организатор':x.family)+' · '+e(dt(x.created_at))+' · '+e(context(x))+'</p><p>'+e(x.body)+'</p></article>').join('')||'<p>Няма общи съобщения.</p>')+'</div>'+
 form('group-send',field('Контекст',select('context',options,'general|'))+field('Съобщение',area('body','',1200)),'Изпрати до общия чат');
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
