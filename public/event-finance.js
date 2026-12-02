import {escapeHtml as e,partyApi} from './party-ui.js';
const modes=[['people','Поравно на човек'],['families','Поравно на семейство'],['adults','Само възрастни'],['weighted','Възрастни + детско тегло']];
const cats=[['lodging','Настаняване'],['transport','Транспорт'],['supplies','Допълнителни консумативи'],['entertainment','Развлечения'],['other','Други общи разходи']];
const labelCategory=k=>k==='contribution'?'Непарични приноси':k?.startsWith('purchase:')?'Покупки · '+k.slice(9):cats.find(([id])=>'other:'+id===k)?.[1]||k;
const money=n=>n==null?'Не е определено':new Intl.NumberFormat('bg-BG',{style:'currency',currency:'EUR'}).format(n/100);
const euros=n=>n==null?'':(n/100).toFixed(2);
const status={pending:'Чака потвърждение',approved:'Потвърден',rejected:'Отхвърлен',voided:'Анулиран'};
const kind={expense:'Друг разход',transfer:'Превод / компенсация',credit:'Стойност на принос'};
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v)+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const opts=(xs,selected)=>xs.map(([v,t])=>'<option value="'+e(v)+'"'+(v===selected?' selected':'')+'>'+e(t)+'</option>').join('');
const check=(name,label)=>'<label class="event-shop-check"><input type="checkbox" name="'+name+'" required> '+e(label)+'</label>';
const form=(action,body,label)=>'<form class="event-menu-form" data-finance-action="'+action+'">'+body+'<button type="submit">'+e(label)+'</button></form>';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const amount=(n,v='')=>'<input type="number" step="0.01" min="0" max="10000000" name="'+n+'" value="'+e(v)+'" required>';
const metric=(label,v)=>'<div><strong>'+e(money(v))+'</strong><span>'+e(label)+'</span></div>';
function policyForm(d){
 const p=d.policy, households=d.households.filter(h=>!h.archived);
 const rules=d.categories.map((cat,i)=>{
  const rule=p?.rules?.[cat];
  return '<details><summary>'+e(labelCategory(cat))+'</summary>'+field('Модел','<select name="ruleMode'+i+'"><option value="">Общ модел</option>'+opts(modes,rule?.mode)+'</select>')+
   '<p>При отделно правило избери участващите семейства.</p>'+households.map(x=>'<label class="event-shop-check"><input type="checkbox" name="eligible'+i+'" value="'+e(x.id)+'"'+(!rule||rule.eligible.includes(x.id)?' checked':'')+'> '+e(x.title)+'</label>').join('')+'</details>';
 }).join('');
 return '<details><summary>Одобри / редактирай финансова политика</summary>'+form('finance-policy',h('revision',d.revision)+field('Разпределение','<select name="mode">'+opts(modes,p?.mode||'weighted')+'</select>')+field('Детско тегло (%)','<input name="childPercent" type="number" min="0" max="100" step="0.01" value="'+e(p?p.childBps/100:65)+'" required>')+field('Одобрен общ бюджет (€), включително резерв',amount('budget',euros(p?.budgetCents??d.calculation.grossPlanCents)))+field('Резерв (€)',amount('reserve',euros(p?.reserveCents)))+'<h3>Правила по категории</h3>'+rules+check('approved','Потвърждавам бюджета, участниците и правилата. Промените преизчисляват балансите.'),'Одобри нова версия')+'</details>';
}
function addForm(d,role,k){
 const admin=role==='admin',homes=d.households.filter(h=>!h.archived),base=h('kind',k)+(admin?field('Семейство платец','<select name="householdId" required>'+opts(homes.map(x=>[x.id,x.title]))+'</select>'):'');
 const specific=k==='expense'?field('Категория','<select name="category">'+opts(cats)+'</select>'):field('Получател','<select name="toHouseholdId" required>'+opts(d.households.filter(x=>x.id!==d.ownHouseholdId).map(x=>[x.id,x.title]))+'</select>');
 return '<details><summary>'+e(kind[k])+'</summary>'+form('finance-add',base+specific+field('Сума (€)',amount('amount'))+field('Дата','<input name="date" type="date" value="'+day()+'" required>')+field('Документ / основание','<input name="reference" maxlength="160" required>')+field('Бележка','<input name="note" maxlength="250">')+check('separate',k==='expense'?'Не е записано вече като покупка или друг разход.':'Това е действително извършен превод, не нов разход.'),'Изпрати за потвърждение')+'</details>';
}
function creditForms(d){
 return d.eligibleCredits.map(c=>'<details><summary>'+e(c.label)+' · '+e(d.households.find(h=>h.id===c.householdId)?.title)+'</summary>'+form('finance-add',h('kind','credit')+h('householdId',c.householdId)+h('contributionId',c.id)+field('Одобрена стойност (€)',amount('amount'))+field('Дата','<input name="date" type="date" value="'+day()+'" required>')+field('Основание за оценката','<input name="reference" maxlength="160" required>')+field('Бележка','<input name="note" maxlength="250">')+check('separate','Стойността не е отчетена като покупка или друг разход.')+check('approved','Одобрявам оценката на доставения принос.'),'Одобри стойност')+'</details>').join('');
}
function history(d,role){
 const name=id=>d.households.find(x=>x.id===id)?.title||id;
 return d.entries.map(x=>{
  const allowed=x.status==='pending'?(role==='admin'?['approved','rejected','voided']:x.kind==='transfer'&&x.toHouseholdId===d.ownHouseholdId?['approved','rejected']:x.householdId===d.ownHouseholdId?['voided']:[]):x.status==='approved'&&role==='admin'?['voided']:[];
  return '<article class="event-hub-meal"><h3>'+e(kind[x.kind])+' · '+e(money(x.cents))+'</h3><p>'+e(name(x.householdId))+(x.toHouseholdId?' → '+e(name(x.toHouseholdId)):'')+' · '+e(x.date)+' · '+e(status[x.status])+'</p><p>'+e(x.reference)+' · '+e(x.note||'')+'</p>'+(x.creditReviewRequired?'<p role="alert">Изисква проверка на актуалното съпоставяне с приноса. Не анулирай без проверка на действителната доставка.</p>':'')+(x.resolutionNote?'<p>'+e(x.resolutionNote)+'</p>':'')+(allowed.length?form('finance-resolve',h('id',x.id)+h('entryRevision',x.revision)+field('Действие','<select name="status">'+opts(allowed.map(k=>[k,status[k]]))+'</select>')+field('Основание','<input name="reason" maxlength="250" required>'),'Запази решение'):'')+'</article>';
 }).join('')||'<p>Няма записани финансови транзакции.</p>';
}
export function financeView(d,role){
 if(!d)return '<p>Зареди финансовия регистър.</p><button type="button" data-hub-action="finance-load">Зареди</button>';
 const c=d.calculation,name=id=>d.households.find(h=>h.id===id)?.title||id;
 const reason={'policy-required':'Няма одобрена финансова политика.','membership-changed':'Съставът на семействата е променен. Необходимо е ново одобрение.','category-without-participants':'Категория няма участници за разпределяне.','credit-review-required':'Одобрени приноси изискват повторно съпоставяне или финансова корекция. Историческите стойности са запазени; прогнозата и разплащанията са спрени до проверка.'}[c.reason];
 const breakdown=(title,rows,key,lab)=>'<details><summary>'+e(title)+'</summary>'+(rows.map(x=>'<p>'+e(lab(x[key]))+' · '+e(money(x.cents))+'</p>').join('')||'<p>Няма разходи.</p>')+'</details>';
 return '<p>Покупките се отчитат директно от общия регистър. Преводите между семейства не увеличават общия разход.</p>'+
 (!d.active?'<p role="status">Няма активен план; прогнозата за оставащи покупки не е налична.</p>':'')+
 '<div class="event-hub-metrics">'+metric('Първоначален одобрен бюджет',d.initialBudgetCents)+metric('Текущ одобрен бюджет',c.approvedBudgetCents)+metric('Брутен план покупки с резерв',c.grossPlanCents)+metric('Реално платени общи разходи',c.cashCents)+metric('Одобрена непарична стойност',c.creditCents)+metric('Оставащи прогнозни покупки',c.remainingCents)+metric('Резерв',c.reserveCents)+metric('Прогноза с резерв',c.forecastWithReserveCents)+metric('Отклонение от бюджета (+ над бюджет)',c.varianceCents)+metric('Непотвърдени разходи',c.pendingCents)+metric('Потвърдени преводи',c.transfersCents)+'</div>'+
 '<p>Прогнозата е за отчетени разходи и оставащи покупки. Не включва бъдещи незаписани допълнителни разходи или неоценени приноси.</p>'+
 (role==='admin'?policyForm(d):'')+(reason?'<p role="alert">'+e(reason)+'</p>':'')+
 '<h3>Семеен баланс</h3>'+c.balances.map(f=>'<article class="event-hub-card"><h3>'+e(f.title)+'</h3><p>Илюстративен дял от бюджет (общ модел): '+e(money(c.budgetIllustration?.[f.id]))+'</p><p>Дял от действителна стойност: '+e(money(c.reason?null:f.shareCents))+' · Платени: '+e(money(f.paidCents))+' · Принос: '+e(money(f.creditCents))+'</p><p>Изпратени: '+e(money(f.outgoingCents))+' · Получени: '+e(money(f.incomingCents))+'</p><strong>'+e(f.balanceCents==null?'Няма одобрен баланс':f.balanceCents>0?'Дължи '+money(f.balanceCents):f.balanceCents<0?'За получаване '+money(-f.balanceCents):'Баланс 0,00 €')+'</strong></article>').join('')+
 '<h3>Предложени разплащания</h3>'+(c.suggestions.map(t=>'<p>'+e(name(t.from))+' → '+e(name(t.to))+' · '+e(money(t.cents))+'</p>').join('')||'<p>Няма предложения за плащане.</p>')+'<p>Предложенията не изпращат пари и се преизчисляват при нов разход.</p>'+
 breakdown('Разход по категории',c.categories,'category',labelCategory)+breakdown('Разход по дата на плащане / принос',c.days,'day',x=>x)+breakdown('Разход по хранене (аналитично разпределение)',c.meals,'meal',x=>x==='common'?'Общи продукти':x==='unassigned'?'Неразпределени':x)+
 '<p>Покупките се разпределят по рецептурните количества от версията при покупка, не по доказана консумация.</p><h3>Добави запис</h3>'+addForm(d,role,'expense')+addForm(d,role,'transfer')+
 (role==='admin'?'<h3>Стойност на доставени приноси</h3>'+(creditForms(d)||'<p>Няма допустими неоценени приноси.</p>'):'')+
 '<h3>История</h3>'+history(d,role)+'<h3>Покупки от общия регистър</h3>'+(d.purchases.map(x=>'<p>'+e(x.title)+' · '+e(money(x.cents))+' · '+e(x.date)+(x.voided?' · Анулирана':'')+'</p>').join('')||'<p>Няма покупки.</p>');
}
function parse(s){if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s||''))throw new Error('Въведи сума с до два десетични знака.');const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export async function financeAction(role,form,data){
 const action=form.dataset.financeAction,fd=new FormData(form),b=Object.fromEntries(fd);
 if(action==='finance-policy'){
  const rules={};data.categories.forEach((cat,i)=>{const mode=fd.get('ruleMode'+i);if(mode)rules[cat]={mode,eligible:fd.getAll('eligible'+i)};});
  return partyApi(role+'/'+action,{revision:Number(b.revision),mode:b.mode,childBps:parse(b.childPercent),budgetCents:parse(b.budget),reserveCents:parse(b.reserve),approved:fd.has('approved'),rules});
 }
 if(action==='finance-add'){
  if(!form.dataset.entryId)form.dataset.entryId=crypto.randomUUID();
  return partyApi(role+'/'+action,{...b,id:form.dataset.entryId,cents:parse(b.amount),separate:fd.has('separate'),approved:fd.has('approved')});
 }
 return partyApi(role+'/'+action,{...b,entryRevision:Number(b.entryRevision)});
}
