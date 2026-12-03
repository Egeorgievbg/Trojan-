import {escapeHtml as e,partyApi} from './party-ui.js';
const fmt=new Intl.NumberFormat('bg-BG',{maximumFractionDigits:3});
const q=(v,u)=>e(fmt.format(v))+' '+e({g:'г',ml:'мл',piece:'бр.'}[u]||u);
const eur=c=>e((c/100).toFixed(2))+' €';
const stageLabels={approved:'Одобрен',delivered:'Доставен',used:'Използван'};
const opts=xs=>xs.map(([id,label])=>'<option value="'+e(id)+'">'+e(label)+'</option>').join('');
const hidden=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v)+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const checkbox=label=>'<label class="event-shop-check"><input type="checkbox" name="separate" required> '+e(label)+'</label>';
const form=(action,body,label,btnClass='')=>'<form class="event-menu-form" data-shopping-action="'+action+'">'+body+'<button type="submit"'+(btnClass?' class="'+btnClass+'"':'')+'>'+e(label)+'</button></form>';
const household=(d,role)=>role==='admin'?field('Семейство','<select name="householdId" required>'+opts(d.households.map(h=>[h.id,h.title]))+'</select>'):'';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

function supplyForm(d,item,role,stockOnly){
 const base=hidden('revision',d.revision)+hidden('productId',item.id)+hidden('unit',item.unit)+household(d,role);
 return '<details class="eh-sub-details"><summary>Запиши '+(stockOnly?'наличност':'покупка / наличност')+'</summary>'+form('supply-add',base+(stockOnly?hidden('kind','stock'):field('Вид','<select name="kind"><option value="purchase">Покупка</option><option value="stock">Наличност от вкъщи</option></select>'))+field('Количество ('+item.unit+')','<input name="quantity" type="number" min="1" max="100000000" required>')+field('Общо платено (€); 0 за наличност','<input name="cost" type="number" step="0.01" min="0" max="1000000" value="0" required>')+field('Дата','<input name="date" type="date" required value="'+day()+'">')+field('Магазин (за покупка)','<input name="store" maxlength="100">')+field('Платец (за покупка)','<input name="payer" maxlength="100">')+field('Забележка','<input name="note" maxlength="250">')+checkbox('Това количество не е записано другаде като принос, наличност или покупка.'),'Запиши')+'</details>';
}

function claimForm(d,item,role){
 const base=hidden('revision',d.revision)+hidden('productId',item.id);
 if(!item.claim)return form('shopping-claim',base+hidden('action','claim')+household(d,role),'Поеми покупката','eh-btn--secondary');
 if(item.claim.mine||role==='admin')return form('shopping-claim',base+hidden('action','release'),'Освободи ангажимента','eh-btn--ghost');
 return '';
}

function history(d,tab,filter){
 const entries=d.entries.filter(x=>(tab!=='inventory'||x.kind==='stock')&&(!filter.store||x.store.toLowerCase().includes(filter.store.toLowerCase()))&&(!filter.date||x.date===filter.date));
 return '<div class="eh-section-block"><h3>История на '+(tab==='inventory'?'наличностите':'моите/достъпните записи')+' <span class="eh-badge eh-badge--neutral">'+entries.length+'</span></h3>'
  +(entries.length?'<div class="eh-cards-grid">'+entries.map(x=>{
    const typeBadge=x.voided?'<span class="eh-badge eh-badge--danger">Анулиран</span>':x.kind==='purchase'?'<span class="eh-badge eh-badge--ok">'+eur(x.costCents)+'</span>':'<span class="eh-badge eh-badge--info">Наличност</span>';
    const meta=[x.store,x.payer,x.note].filter(Boolean).join(' · ');
    return '<article class="eh-sub-card"><div class="eh-card-head"><strong>'+e(x.title)+'</strong>'+typeBadge+'</div><p class="eh-meta-line">'+e(x.family)+' · '+q(x.quantity,x.unit)+' · '+e(x.date)+'</p>'+(meta?'<p class="eh-muted">'+e(meta)+'</p>':'')+(x.voided?'<p class="eh-muted">Причина: '+e(x.voidReason)+'</p>':'<details class="eh-sub-details"><summary>Анулирай запис</summary>'+form('supply-void',hidden('id',x.id)+field('Причина за анулиране','<input name="reason" required maxlength="250">'),'Потвърди анулиране','eh-btn--danger')+'</details>')+'</article>';
  }).join('')+'</div>':'<p class="eh-muted">Няма записани доставки.</p>')+'</div>';
}

export function shoppingView(d,role,tab,filter){
 if(!d)return '<p>Зареди актуалните данни от общия регистър.</p><button type="button" data-hub-action="shop-load">Зареди</button>';
 if(!d.active)return '<p class="event-hub-notice">Няма активен план. Публикуването му е отделна организаторска стъпка.</p>';
 const c=d.calculation;

 if(tab==='contributions'){
  const approvedCount=d.proposals.filter(p=>p.accepted).length;
  const mappedCount=d.proposals.filter(p=>p.mapping?.current).length;
  return '<div class="eh-profile-banner"><div><p>Одобряването на семейните предложения става в панела за анкети. Само проверени съпоставяния към текущия план намаляват общия списък за пазаруване.</p></div><a class="event-hub-link" href="'+(role==='admin'?'/#admin':'/#survey')+'">Към анкетите и приносите →</a></div>'
   +'<div class="event-hub-metrics eh-metrics-3"><div><strong>'+e(d.proposals.length)+'</strong><span>Предложени приноси</span></div><div><strong>'+e(approvedCount)+'</strong><span>Одобрени от организатор</span></div><div><strong>'+e(mappedCount)+'</strong><span>Съпоставени към плана</span></div></div>'
   +(d.proposals.length?'<div class="eh-cards-grid">'+d.proposals.map(p=>{
    const m=p.mapping,base=hidden('revision',d.revision)+hidden('householdId',p.householdId)+hidden('contributionId',p.id)+hidden('mappingRevision',m?.revision||0);
    const stage=field('Статус','<select name="stage">'+opts([['approved','Одобрен'],['delivered','Доставен'],['used','Използван']])+'</select>');
    const common=stage+field('Основание за преобразуване','<input name="note" required maxlength="250">')+checkbox('Не е отчетено и като покупка или наличност.');
    const product=form('contribution-map',base+hidden('targetKind','product')+field('Продукт','<select name="target" required>'+opts(c.items.map(i=>[i.id+'|'+i.unit,i.title+' · '+i.unit]))+'</select>')+field('Проверено количество в каноничната единица','<input name="amount" type="number" min="1" max="100000000" required>')+common,'Запази продуктово съпоставяне');
    const recipe=form('contribution-map',base+hidden('targetKind','recipe')+field('Готово ястие','<select name="target" required>'+opts(d.recipes.filter(r=>r.slot===p.mealId).map(r=>[r.id+'|bps',r.title]))+'</select>')+field('Проверена част от партидата (10000 = цялата)','<input name="amount" type="number" min="1" max="10000" required>')+common,'Запази рецептурно съпоставяне');
    const acceptBadge=p.accepted?'<span class="eh-badge eh-badge--ok">✓ Одобрен</span>':'<span class="eh-badge eh-badge--warn">⏳ Предложен</span>';
    const mapBadge=!m?'<span class="eh-badge eh-badge--neutral">Без проверено съпоставяне</span>':m.current?'<span class="eh-badge eh-badge--info">Съпоставен · '+e(stageLabels[m.stage]||m.stage)+' · '+e(m.amount)+' '+e(m.unit)+'</span>':'<span class="eh-badge eh-badge--danger">Остаряло съпоставяне — провери отново</span>';
    return '<article class="event-hub-card event-hub-meal eh-contrib-card"><div class="eh-card-head"><h3>'+e(p.label)+'</h3>'+acceptBadge+'</div><div class="eh-chip-row"><span class="eh-badge eh-badge--neutral">'+e(p.family)+'</span><span class="eh-badge eh-badge--neutral">'+e(p.quantity)+' '+e(p.unit)+'</span>'+mapBadge+'</div>'+(role==='admin'&&p.accepted?'<details class="eh-sub-details"><summary>Съпостави към план</summary><div class="eh-editor-grid">'+product+recipe+'</div></details>':'')+'</article>';
   }).join('')+'</div>':'<p class="eh-empty">Няма предложения за показване.</p>');
 }

 const cats=[...new Set(c.items.map(i=>i.category))];
 const totalCount=c.items.length;
 const fulfilledCount=c.items.filter(i=>i.remaining===0).length;
 const remainingCount=totalCount-fulfilledCount;
 const mineCount=c.items.filter(i=>i.claim?.mine).length;
 const pct=totalCount?Math.round(fulfilledCount*100/totalCount):0;
 const activeMode=filter.mode||'all';

 const progressHtml='<div class="eh-progress-card"><div class="eh-progress-head"><span>Напредък на осигуряването</span><strong>'+fulfilledCount+' / '+totalCount+' позиции ('+pct+'%)</strong></div><div class="eh-progress-track" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><div class="eh-progress-fill" style="width:'+pct+'%"></div></div></div>';

 const quickModes='<div class="eh-quick-pills" role="group" aria-label="Бърз филтър">'+
  '<button type="button" class="eh-pill" data-shop-mode="all" aria-pressed="'+(activeMode==='all')+'">Всички ('+totalCount+')</button>'+
  '<button type="button" class="eh-pill" data-shop-mode="remaining" aria-pressed="'+(activeMode==='remaining')+'">Оставащи ('+remainingCount+')</button>'+
  '<button type="button" class="eh-pill" data-shop-mode="mine" aria-pressed="'+(activeMode==='mine')+'">Поети от мен ('+mineCount+')</button>'+
 '</div>';

 const search='<form class="event-menu-form eh-filter-bar" data-shopping-action="filter">'
  +field('Търси продукт','<input name="query" type="search" placeholder="напр. месо, сирене…" value="'+e(filter.query||'')+'">')
  +field('Категория','<select name="category"><option value="">Всички категории</option>'+cats.map(x=>'<option '+(x===filter.category?'selected':'')+' value="'+e(x)+'">'+e(x)+'</option>').join('')+'</select>')
  +field('Покажи','<select name="mode">'+[['all','Всички'],['remaining','Оставащи'],['mine','Поети от мен']].map(([v,t])=>'<option '+(activeMode===v?'selected':'')+' value="'+v+'">'+t+'</option>').join('')+'</select>')
  +field('Магазин (история)','<input name="store" placeholder="по избор" value="'+e(filter.store||'')+'">')
  +field('Дата (история)','<input type="date" name="date" value="'+e(filter.date||'')+'">')
  +'<div class="eh-filter-submit"><button type="submit" class="eh-btn--secondary">Филтрирай</button></div></form>';

 const items=c.items.filter(i=>(!filter.query||i.title.toLowerCase().includes(filter.query.toLowerCase()))&&(!filter.category||i.category===filter.category)&&(activeMode!=='remaining'||i.remaining>0)&&(activeMode!=='mine'||i.claim?.mine));

 const grouped=new Map();
 for(const item of items){
  const list=grouped.get(item.category)||[];
  list.push(item);
  grouped.set(item.category,list);
 }

 const productsHtml=items.length?[...grouped.entries()].map(([cat,list])=>
  '<div class="eh-cat-group"><div class="eh-cat-heading"><span>'+e(cat)+'</span><span class="eh-badge eh-badge--neutral">'+list.length+' поз.</span></div><div class="eh-cards-grid">'
  +list.map(i=>{
   const covered=Math.max(0,i.gross-i.remaining);
   const itemPct=i.gross>0?Math.min(100,Math.round(covered*100/i.gross)):100;
   const statusBadge=i.remaining===0
    ?'<span class="eh-badge eh-badge--ok">✓ Осигурен</span>'
    :'<span class="eh-badge eh-badge--warn">Остава '+q(i.remaining,i.unit)+'</span>';
   const claimBadge='<span class="eh-badge '+(i.claim?'eh-badge--ok':'eh-badge--neutral')+'">Отговорник: '+e(i.claim?.family||'Свободно')+(i.claim?.archived?' (архивирано)':'')+'</span>';
   const recipeNames=i.recipeIds.map(id=>d.recipes.find(r=>r.id===id)?.title||id);
   return '<article class="event-hub-card event-shop-item eh-product-card">'
    +'<div class="eh-card-head"><h3>'+e(i.title)+'</h3>'+statusBadge+'</div>'
    +'<div class="eh-chip-row"><span class="eh-badge eh-badge--info">'+e(i.purchaseWindow)+'</span>'+claimBadge+'</div>'
    +'<div class="eh-mini-progress"><div class="eh-mini-fill" style="width:'+itemPct+'%"></div></div>'
    +'<div class="eh-stat-strip">'
     +'<div><span>Необходимо: </span><strong>'+q(i.gross,i.unit)+'</strong></div>'
     +'<div><span>Покрито: </span><strong>'+q(covered,i.unit)+'</strong></div>'
     +'<div><span>Остава </span><strong>'+q(i.remaining,i.unit)+'</strong><small>'+e(i.packs)+' оп. · '+e(i.estimatedRemainingEUR)+' €</small></div>'
    +'</div>'
    +'<p class="eh-meta-line">Наличност: '+q(i.stock,i.unit)+' · Купено: '+q(i.purchased,i.unit)+' · Принос: '+q(i.contributed,i.unit)+' (дост. '+q(i.delivered,i.unit)+')'+(i.prepared>0?' · Готово: '+q(i.prepared,i.unit):'')+'</p>'
    +'<p class="eh-muted">Опаковка: '+q(i.packQuantity,i.unit)+' · '+e(i.pricePerSourceUnit)+' €/'+e(i.sourceUnit)+(i.excess>0?' · Излишък: '+q(i.excess,i.unit):'')+'</p>'
    +(recipeNames.length?'<div class="eh-tag-row">'+recipeNames.map(r=>'<span class="eh-tag">'+e(r)+'</span>').join('')+'</div>':'')
    +'<div class="eh-card-actions">'+(tab==='shopping'?claimForm(d,i,role):'')+supplyForm(d,i,role,tab==='inventory')+'</div>'
    +'</article>';
  }).join('')+'</div></div>'
 ).join(''):'<p class="eh-empty">Няма продукти, отговарящи на зададените филтри.</p>';

 return progressHtml
  +'<div class="event-hub-metrics eh-metrics-3"><div><strong>'+e(fulfilledCount)+'/'+e(totalCount)+'</strong><span>Осигурени позиции (вкл. обещани)</span></div><div><strong>'+e(c.remainingEstimateEUR)+' €</strong><span>Оставаща прогнозна покупка, без резерв</span></div><div><strong>'+eur(c.actualCents)+'</strong><span>Записани действителни покупки</span></div></div>'
  +'<p class="event-hub-notice">Обещаните одобрени приноси намаляват планираните покупки, но не са физическа наличност. Обнови преди покупка.</p>'
  +(c.orphanedCount?'<p role="alert">Има '+e(c.orphanedCount)+' записа извън текущия каталог. Разходите им остават отчетени.</p>':'')
  +(c.warnings.length?'<p role="alert">Има излишък на готови ястия. Не е приспаднат повече от една партида.</p>':'')
  +quickModes+search+productsHtml+history(d,tab,filter);
}

export async function shoppingAction(role,form){
 const a=form.dataset.shoppingAction,f=Object.fromEntries(new FormData(form));
 if(a==='filter')return {filter:{query:f.query||'',category:f.category||'',mode:f.mode||'all',store:f.store||'',date:f.date||''}};
 const b={...f,revision:Number(f.revision),separate:form.elements.separate?.checked===true};
 if(a==='supply-add'){
  if(!form.dataset.entryId)form.dataset.entryId=crypto.randomUUID();
  b.id=form.dataset.entryId;b.quantity=Number(f.quantity);
  const raw=f.cost||'0';if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw))throw new Error('Въведи цена с до два десетични знака.');
  const [whole,fraction='']=raw.split('.');b.costCents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 }
 if(a==='contribution-map'){[b.targetId,b.unit]=(f.target||'').split('|');b.amount=Number(f.amount);b.mappingRevision=Number(f.mappingRevision);}
 return partyApi(role+'/'+a,b);
}
