import {escapeHtml as e,partyApi} from './party-ui.js';
const modes=[['people','Поравно на човек'],['families','Поравно на семейство'],['adults','Само възрастни'],['weighted','Възрастни + детско тегло']];
const cats=[['lodging','Настаняване'],['transport','Транспорт'],['supplies','Допълнителни консумативи'],['entertainment','Развлечения'],['other','Други общи разходи']];
const labelCategory=k=>k==='contribution'?'Непарични приноси':k?.startsWith('purchase:')?'Покупки · '+k.slice(9):cats.find(([id])=>'other:'+id===k)?.[1]||k;
const money=n=>n==null?'Не е определено':new Intl.NumberFormat('bg-BG',{style:'currency',currency:'EUR'}).format(n/100);
const euros=n=>n==null?'':(n/100).toFixed(2);
const status={pending:'Чака потвърждение',approved:'Потвърден',rejected:'Отхвърлен',voided:'Анулиран'};
const statusTone={pending:'warn',approved:'ok',rejected:'danger',voided:'neutral'};
const kind={expense:'Друг разход',transfer:'Превод / компенсация',credit:'Стойност на принос'};
const h=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v)+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const opts=(xs,selected)=>xs.map(([v,t])=>'<option value="'+e(v)+'"'+(v===selected?' selected':'')+'>'+e(t)+'</option>').join('');
const check=(name,label)=>'<label class="event-shop-check"><input type="checkbox" name="'+name+'" required> '+e(label)+'</label>';
const form=(action,body,label,btnClass='')=>'<form class="event-menu-form" data-finance-action="'+action+'">'+body+'<button type="submit"'+(btnClass?' class="'+btnClass+'"':'')+'>'+e(label)+'</button></form>';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const amount=(n,v='')=>'<input type="number" step="0.01" min="0" max="10000000" name="'+n+'" value="'+e(v)+'" required>';
const metric=(label,v,cls='')=>'<div'+(cls?' class="'+cls+'"':'')+'><strong>'+e(money(v))+'</strong><span>'+e(label)+'</span></div>';

function policyForm(d){
 const p=d.policy, households=d.households.filter(h=>!h.archived);
 const rules=d.categories.map((cat,i)=>{
  const rule=p?.rules?.[cat];
  return '<details class="eh-sub-details"><summary>'+e(labelCategory(cat))+'</summary>'+field('Модел','<select name="ruleMode'+i+'"><option value="">Общ модел</option>'+opts(modes,rule?.mode)+'</select>')+
   '<p class="eh-muted">При отделно правило избери участващите семейства.</p>'+households.map(x=>'<label class="event-shop-check"><input type="checkbox" name="eligible'+i+'" value="'+e(x.id)+'"'+(!rule||rule.eligible.includes(x.id)?' checked':'')+'> '+e(x.title)+'</label>').join('')+'</details>';
 }).join('');
 return '<details class="eh-sub-details"><summary>Одобри / редактирай финансова политика</summary>'+form('finance-policy',h('revision',d.revision)+field('Разпределение','<select name="mode">'+opts(modes,p?.mode||'weighted')+'</select>')+field('Детско тегло (%)','<input name="childPercent" type="number" min="0" max="100" step="0.01" value="'+e(p?p.childBps/100:65)+'" required>')+field('Одобрен общ бюджет (€), включително резерв',amount('budget',euros(p?.budgetCents??d.calculation.grossPlanCents)))+field('Резерв (€)',amount('reserve',euros(p?.reserveCents)))+'<h4>Правила по категории</h4>'+rules+check('approved','Потвърждавам бюджета, участниците и правилата. Промените преизчисляват балансите.'),'Одобри нова версия')+'</details>';
}

function addForm(d,role,k){
 const admin=role==='admin',homes=d.households.filter(h=>!h.archived),base=h('kind',k)+(admin?field('Семейство платец','<select name="householdId" required>'+opts(homes.map(x=>[x.id,x.title]))+'</select>'):'');
 const specific=k==='expense'?field('Категория','<select name="category">'+opts(cats)+'</select>'):field('Получател','<select name="toHouseholdId" required>'+opts(d.households.filter(x=>x.id!==d.ownHouseholdId).map(x=>[x.id,x.title]))+'</select>');
 return '<details class="eh-sub-details"><summary>'+e(kind[k])+'</summary>'+form('finance-add',base+specific+field('Сума (€)',amount('amount'))+field('Дата','<input name="date" type="date" value="'+day()+'" required>')+field('Документ / основание','<input name="reference" maxlength="160" required>')+field('Бележка','<input name="note" maxlength="250">')+check('separate',k==='expense'?'Не е записано вече като покупка или друг разход.':'Това е действително извършен превод, не нов разход.'),'Изпрати за потвърждение')+'</details>';
}

function creditForms(d){
 return d.eligibleCredits.map(c=>'<details class="eh-sub-details"><summary>'+e(c.label)+' · '+e(d.households.find(h=>h.id===c.householdId)?.title)+'</summary>'+form('finance-add',h('kind','credit')+h('householdId',c.householdId)+h('contributionId',c.id)+field('Одобрена стойност (€)',amount('amount'))+field('Дата','<input name="date" type="date" value="'+day()+'" required>')+field('Основание за оценката','<input name="reference" maxlength="160" required>')+field('Бележка','<input name="note" maxlength="250">')+check('separate','Стойността не е отчетена като покупка или друг разход.')+check('approved','Одобрявам оценката на доставения принос.'),'Одобри стойност')+'</details>').join('');
}

function history(d,role){
 const name=id=>d.households.find(x=>x.id===id)?.title||id;
 if(!d.entries.length)return '<p class="eh-muted">Няма записани финансови транзакции.</p>';
 return '<div class="eh-cards-grid">'+d.entries.map(x=>{
  const allowed=x.status==='pending'?(role==='admin'?['approved','rejected','voided']:x.kind==='transfer'&&x.toHouseholdId===d.ownHouseholdId?['approved','rejected']:x.householdId===d.ownHouseholdId?['voided']:[]):x.status==='approved'&&role==='admin'?['voided']:[];
  return '<article class="eh-sub-card"><div class="eh-card-head"><strong>'+e(kind[x.kind])+' · '+e(money(x.cents))+'</strong><span class="eh-badge eh-badge--'+(statusTone[x.status]||'neutral')+'">'+e(status[x.status])+'</span></div>'
   +'<p class="eh-meta-line">'+e(name(x.householdId))+(x.toHouseholdId?' → '+e(name(x.toHouseholdId)):'')+' · '+e(x.date)+'</p>'
   +'<p class="eh-muted">'+e(x.reference)+(x.note?' · '+e(x.note):'')+'</p>'
   +(x.creditReviewRequired?'<p role="alert">Изисква проверка на актуалното съпоставяне с приноса. Не анулирай без проверка на действителната доставка.</p>':'')
   +(x.resolutionNote?'<p class="eh-muted">Решение: '+e(x.resolutionNote)+'</p>':'')
   +(allowed.length?form('finance-resolve',h('id',x.id)+h('entryRevision',x.revision)+field('Действие','<select name="status">'+opts(allowed.map(k=>[k,status[k]]))+'</select>')+field('Основание','<input name="reason" maxlength="250" required>'),'Запази решение','eh-btn--secondary'):'')
   +'</article>';
 }).join('')+'</div>';
}

function barBreakdown(title,rows,key,lab,openDefault=false){
 const total=rows.reduce((a,r)=>a+Math.max(0,r.cents||0),0);
 const body=rows.length?'<div class="eh-bars">'+rows.map(x=>{
  const pct=total>0?Math.max(2,Math.round(Math.max(0,x.cents||0)*100/total)):0;
  return '<div class="eh-bar-row"><div class="eh-bar-meta"><span>'+e(lab(x[key]))+'</span><strong>'+e(money(x.cents))+(total>0?' <small>('+Math.round(Math.max(0,x.cents||0)*100/total)+'%)</small>':'')+'</strong></div><div class="eh-bar-track"><div class="eh-bar-fill" style="width:'+pct+'%"></div></div></div>';
 }).join('')+'</div>':'<p class="eh-muted">Няма разходи.</p>';
 return '<details class="eh-sub-details"'+(openDefault&&rows.length?' open':'')+'><summary>'+e(title)+' <span class="eh-badge eh-badge--neutral">'+rows.length+'</span></summary>'+body+'</details>';
}

export function financeView(d,role){
 if(!d)return '<p>Зареди финансовия регистър.</p><button type="button" data-hub-action="finance-load">Зареди</button>';
 const c=d.calculation,name=id=>d.households.find(h=>h.id===id)?.title||id;
 const reason={'policy-required':'Няма одобрена финансова политика.','membership-changed':'Съставът на семействата е променен. Необходимо е ново одобрение.','category-without-participants':'Категория няма участници за разпределяне.','credit-review-required':'Одобрени приноси изискват повторно съпоставяне или финансова корекция. Историческите стойности са запазени; прогнозата и разплащанията са спрени до проверка.'}[c.reason];

 const base=Math.max(c.approvedBudgetCents||0,c.forecastWithReserveCents||0,1);
 const cashPct=Math.min(100,Math.round((c.cashCents||0)*100/base));
 const creditPct=Math.min(100-cashPct,Math.round((c.creditCents||0)*100/base));
 const remPct=Math.min(100-cashPct-creditPct,Math.round((c.remainingCents||0)*100/base));
 const varianceCls=c.varianceCents!=null?(c.varianceCents>0?'eh-kpi--danger':'eh-kpi--ok'):'';

 const utilBar='<div class="eh-progress-card"><div class="eh-progress-head"><span>Усвояване на бюджета</span><strong>Реално платени: '+e(money(c.cashCents))+' · Прогноза: '+e(money(c.forecastWithReserveCents))+'</strong></div>'
  +'<div class="eh-stacked-track"><div class="eh-seg-cash" style="width:'+cashPct+'%" title="Реално платени"></div><div class="eh-seg-credit" style="width:'+creditPct+'%" title="Непарични приноси"></div><div class="eh-seg-rem" style="width:'+remPct+'%" title="Оставащи прогнозни покупки"></div></div>'
  +'<div class="eh-legend"><span><i class="eh-dot eh-dot--cash"></i>Платени: '+e(money(c.cashCents))+'</span><span><i class="eh-dot eh-dot--credit"></i>Приноси: '+e(money(c.creditCents))+'</span><span><i class="eh-dot eh-dot--rem"></i>Оставащи покупки: '+e(money(c.remainingCents))+'</span><span><i class="eh-dot eh-dot--res"></i>Резерв: '+e(money(c.reserveCents))+'</span></div></div>';

 const balancesHtml='<div class="eh-cards-grid">'+c.balances.map(f=>{
  const balBadge=f.balanceCents==null
   ?'<span class="eh-badge eh-badge--warn">Няма одобрен баланс</span>'
   :f.balanceCents>0?'<span class="eh-badge eh-badge--danger">Дължи '+e(money(f.balanceCents))+'</span>'
   :f.balanceCents<0?'<span class="eh-badge eh-badge--ok">За получаване '+e(money(-f.balanceCents))+'</span>'
   :'<span class="eh-badge eh-badge--neutral">Баланс 0,00 €</span>';
  return '<article class="event-hub-card eh-balance-card"><div class="eh-card-head"><h3>'+e(f.title)+'</h3>'+balBadge+'</div>'
   +'<div class="eh-kv-grid">'
    +'<div><span>Дял (действителен)</span><strong>'+e(money(c.reason?null:f.shareCents))+'</strong></div>'
    +'<div><span>Платени</span><strong>'+e(money(f.paidCents))+'</strong></div>'
    +'<div><span>Принос</span><strong>'+e(money(f.creditCents))+'</strong></div>'
    +'<div><span>Преводи (изпр. / пол.)</span><strong>'+e(money(f.outgoingCents))+' / '+e(money(f.incomingCents))+'</strong></div>'
   +'</div>'
   +'<p class="eh-muted">Илюстративен дял от бюджет: '+e(money(c.budgetIllustration?.[f.id]))+'</p></article>';
 }).join('')+'</div>';

 const transfersHtml=c.suggestions.length
  ?'<div class="eh-transfers-list">'+c.suggestions.map(t=>'<div class="eh-transfer-card"><span class="eh-transfer-party">'+e(name(t.from))+'</span><span class="eh-transfer-arrow">→ <strong>'+e(money(t.cents))+'</strong> →</span><span class="eh-transfer-party">'+e(name(t.to))+'</span></div>').join('')+'</div>'
  :'<p class="eh-muted">Всички баланси са изравнени — няма предложения за плащане.</p>';

 return '<p class="event-hub-notice">Покупките се отчитат директно от общия регистър. Преводите между семейства не увеличават общия разход.</p>'
  +(!d.active?'<p role="status">Няма активен план; прогнозата за оставащи покупки не е налична.</p>':'')
  +'<div class="event-hub-metrics eh-metrics-3">'+metric('Одобрен бюджет',c.approvedBudgetCents)+metric('Прогноза с резерв',c.forecastWithReserveCents)+metric('Отклонение (+ над бюджет)',c.varianceCents,varianceCls)+'</div>'
  +utilBar
  +'<details class="eh-sub-details"><summary>Всички финансови показатели (11)</summary><div class="event-hub-metrics">'+metric('Първоначален одобрен бюджет',d.initialBudgetCents)+metric('Текущ одобрен бюджет',c.approvedBudgetCents)+metric('Брутен план покупки с резерв',c.grossPlanCents)+metric('Реално платени общи разходи',c.cashCents)+metric('Одобрена непарична стойност',c.creditCents)+metric('Оставащи прогнозни покупки',c.remainingCents)+metric('Резерв',c.reserveCents)+metric('Прогноза с резерв',c.forecastWithReserveCents)+metric('Отклонение от бюджета (+ над бюджет)',c.varianceCents)+metric('Непотвърдени разходи',c.pendingCents)+metric('Потвърдени преводи',c.transfersCents)+'</div><p class="eh-muted">Прогнозата е за отчетени разходи и оставащи покупки. Не включва бъдещи незаписани допълнителни разходи или неоценени приноси.</p></details>'
  +(role==='admin'?policyForm(d):'')
  +(reason?'<p role="alert">'+e(reason)+'</p>':'')
  +'<div class="eh-section-block"><h3>Семеен баланс</h3>'+balancesHtml+'</div>'
  +'<div class="eh-section-block"><h3>Предложени разплащания</h3>'+transfersHtml+'<p class="eh-muted">Предложенията не изпращат пари и се преизчисляват автоматично при всеки нов разход.</p></div>'
  +'<div class="eh-section-block"><h3>Аналитични разбивки</h3>'+barBreakdown('Разход по категории',c.categories,'category',labelCategory,true)+barBreakdown('Разход по дата на плащане / принос',c.days,'day',x=>x)+barBreakdown('Разход по хранене (аналитично разпределение)',c.meals,'meal',x=>x==='common'?'Общи продукти':x==='unassigned'?'Неразпределени':x)+'<p class="eh-muted">Покупките се разпределят по рецептурните количества от версията при покупка, не по доказана консумация.</p></div>'
  +'<div class="eh-section-block"><h3>Добави запис</h3><div class="eh-cards-grid">'+addForm(d,role,'expense')+addForm(d,role,'transfer')+'</div></div>'
  +(role==='admin'?'<div class="eh-section-block"><h3>Стойност на доставени приноси</h3>'+(creditForms(d)||'<p class="eh-muted">Няма допустими неоценени приноси.</p>')+'</div>':'')
  +'<div class="eh-section-block"><h3>История на транзакциите</h3>'+history(d,role)+'</div>'
  +'<details class="eh-sub-details"><summary>Покупки от общия регистър <span class="eh-badge eh-badge--neutral">'+d.purchases.length+'</span></summary>'+(d.purchases.length?'<ul class="eh-ing-list">'+d.purchases.map(x=>'<li><span>'+e(x.title)+' <small class="eh-muted">· '+e(x.date)+(x.voided?' · Анулирана':'')+'</small></span><strong>'+e(money(x.cents))+'</strong></li>').join('')+'</ul>':'<p class="eh-muted">Няма покупки.</p>')+'</details>';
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
