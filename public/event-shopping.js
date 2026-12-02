import {escapeHtml as e,partyApi} from './party-ui.js';
const fmt=new Intl.NumberFormat('bg-BG',{maximumFractionDigits:3});
const q=(v,u)=>e(fmt.format(v))+' '+e({g:'г',ml:'мл',piece:'бр.'}[u]||u);
const eur=c=>e((c/100).toFixed(2))+' €';
const opts=xs=>xs.map(([id,label])=>'<option value="'+e(id)+'">'+e(label)+'</option>').join('');
const hidden=(n,v)=>'<input type="hidden" name="'+n+'" value="'+e(v)+'">';
const field=(label,content)=>'<label>'+e(label)+content+'</label>';
const checkbox=label=>'<label class="event-shop-check"><input type="checkbox" name="separate" required> '+e(label)+'</label>';
const form=(action,body,label)=>'<form class="event-menu-form" data-shopping-action="'+action+'">'+body+'<button type="submit">'+e(label)+'</button></form>';
const household=(d,role)=>role==='admin'?field('Семейство','<select name="householdId" required>'+opts(d.households.map(h=>[h.id,h.title]))+'</select>'):'';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function supplyForm(d,item,role,stockOnly){
 const base=hidden('revision',d.revision)+hidden('productId',item.id)+hidden('unit',item.unit)+household(d,role);
 return '<details><summary>Запиши '+(stockOnly?'наличност':'покупка / наличност')+'</summary>'+form('supply-add',base+(stockOnly?hidden('kind','stock'):field('Вид','<select name="kind"><option value="purchase">Покупка</option><option value="stock">Наличност от вкъщи</option></select>'))+field('Количество ('+item.unit+')','<input name="quantity" type="number" min="1" max="100000000" required>')+field('Общо платено (€); 0 за наличност','<input name="cost" type="number" step="0.01" min="0" max="1000000" value="0" required>')+field('Дата','<input name="date" type="date" required value="'+day()+'">')+field('Магазин (за покупка)','<input name="store" maxlength="100">')+field('Платец (за покупка)','<input name="payer" maxlength="100">')+field('Забележка','<input name="note" maxlength="250">')+checkbox('Това количество не е записано другаде като принос, наличност или покупка.'),'Запиши')+'</details>';
}
function claimForm(d,item,role){
 const base=hidden('revision',d.revision)+hidden('productId',item.id);
 if(!item.claim)return form('shopping-claim',base+hidden('action','claim')+household(d,role),'Поеми покупката');
 if(item.claim.mine||role==='admin')return form('shopping-claim',base+hidden('action','release'),'Освободи ангажимента');
 return '';
}
function history(d,tab,filter){
 const entries=d.entries.filter(x=>(tab!=='inventory'||x.kind==='stock')&&(!filter.store||x.store.toLowerCase().includes(filter.store.toLowerCase()))&&(!filter.date||x.date===filter.date));
 return '<h3>История на '+(tab==='inventory'?'наличностите':'моите/достъпните записи')+'</h3>'+(entries.length?entries.map(x=>'<article class="event-hub-meal"><strong>'+e(x.title)+'</strong><p>'+e(x.family)+' · '+q(x.quantity,x.unit)+' · '+(x.kind==='purchase'?eur(x.costCents):'Наличност')+' · '+e(x.date)+'</p><p>'+e(x.store)+' '+e(x.payer)+' '+e(x.note)+'</p>'+(x.voided?'<p>Анулиран: '+e(x.voidReason)+'</p>':form('supply-void',hidden('id',x.id)+field('Причина за анулиране','<input name="reason" required maxlength="250">'),'Анулирай запис'))+'</article>').join(''):'<p>Няма записани доставки.</p>');
}
export function shoppingView(d,role,tab,filter){
 if(!d)return '<p>Зареди актуалните данни от общия регистър.</p><button type="button" data-hub-action="shop-load">Зареди</button>';
 if(!d.active)return '<p>Няма активен план. Публикуването му е отделна организаторска стъпка.</p>';
 const c=d.calculation;
 if(tab==='contributions'){
  return '<p>Одобряването на предложенията остава в съществуващия организаторски панел. Само проверени съпоставяния към текущия план намаляват покупките.</p><a href="'+(role==='admin'?'/#admin':'/#survey')+'">Към анкетите и приносите</a>'+
   (d.proposals.map(p=>{
    const m=p.mapping,base=hidden('revision',d.revision)+hidden('householdId',p.householdId)+hidden('contributionId',p.id)+hidden('mappingRevision',m?.revision||0);
    const stage=field('Статус','<select name="stage">'+opts([['approved','Одобрен'],['delivered','Доставен'],['used','Използван']])+'</select>');
    const common=stage+field('Основание за преобразуване','<input name="note" required maxlength="250">')+checkbox('Не е отчетено и като покупка или наличност.');
    const product=form('contribution-map',base+hidden('targetKind','product')+field('Продукт','<select name="target" required>'+opts(c.items.map(i=>[i.id+'|'+i.unit,i.title+' · '+i.unit]))+'</select>')+field('Проверено количество в каноничната единица','<input name="amount" type="number" min="1" max="100000000" required>')+common,'Запази продуктово съпоставяне');
    const recipe=form('contribution-map',base+hidden('targetKind','recipe')+field('Готово ястие','<select name="target" required>'+opts(d.recipes.filter(r=>r.slot===p.mealId).map(r=>[r.id+'|bps',r.title]))+'</select>')+field('Проверена част от партидата (10000 = цялата)','<input name="amount" type="number" min="1" max="10000" required>')+common,'Запази рецептурно съпоставяне');
    return '<article class="event-hub-meal"><h3>'+e(p.label)+'</h3><p>'+e(p.family)+' · '+e(p.quantity)+' '+e(p.unit)+' · '+(p.accepted?'Одобрен':'Предложен')+'</p><p>'+(!m?'Без проверено съпоставяне':m.current?'Съпоставен · '+e(m.stage)+' · '+e(m.amount)+' '+e(m.unit):'Остаряло съпоставяне — провери отново')+'</p>'+(role==='admin'&&p.accepted?'<details><summary>Съпостави към план</summary>'+product+recipe+'</details>':'')+'</article>';
   }).join('')||'<p>Няма предложения за показване.</p>');
 }
 const cats=[...new Set(c.items.map(i=>i.category))];
 const search='<form class="event-menu-form" data-shopping-action="filter">'+field('Търси продукт','<input name="query" value="'+e(filter.query||'')+'">')+field('Категория','<select name="category"><option value="">Всички</option>'+cats.map(x=>'<option '+(x===filter.category?'selected':'')+' value="'+e(x)+'">'+e(x)+'</option>').join('')+'</select>')+field('Покажи','<select name="mode">'+[['all','Всички'],['remaining','Оставащи'],['mine','Поети от мен']].map(([v,t])=>'<option '+(filter.mode===v?'selected':'')+' value="'+v+'">'+t+'</option>').join('')+'</select>') +field('Магазин (история)','<input name="store" value="'+e(filter.store||'')+'">')+field('Дата (история)','<input type="date" name="date" value="'+e(filter.date||'')+'">')+'<button type="submit">Филтрирай</button></form>';
 const items=c.items.filter(i=>(!filter.query||i.title.toLowerCase().includes(filter.query.toLowerCase()))&&(!filter.category||i.category===filter.category)&&(filter.mode!=='remaining'||i.remaining>0)&&(filter.mode!=='mine'||i.claim?.mine));
 return '<div class="event-hub-metrics"><div><strong>'+e(c.items.filter(i=>i.remaining===0).length)+'/'+e(c.items.length)+'</strong><span>Осигурени позиции (вкл. обещани)</span></div><div><strong>'+e(c.remainingEstimateEUR)+' €</strong><span>Оставаща прогнозна покупка, без резерв</span></div><div><strong>'+eur(c.actualCents)+'</strong><span>Записани действителни покупки</span></div></div><p>Обещаните одобрени приноси намаляват планираните покупки, но не са физическа наличност. Обнови преди покупка.</p>'+
 (c.orphanedCount?'<p role="alert">Има '+e(c.orphanedCount)+' записа извън текущия каталог. Разходите им остават отчетени.</p>':'')+(c.warnings.length?'<p role="alert">Има излишък на готови ястия. Не е приспаднат повече от една партида.</p>':'')+search+
 items.map(i=>'<article class="event-hub-card event-shop-item"><h3>'+e(i.title)+'</h3><p>'+e(i.category)+' · '+e(i.purchaseWindow)+'</p><p>Необходимо: '+q(i.gross,i.unit)+' · готов принос (спестени съставки): '+q(i.prepared,i.unit)+'</p><p>Продуктов принос: '+q(i.contributed,i.unit)+' (доставен/използван: '+q(i.delivered,i.unit)+') · наличност: '+q(i.stock,i.unit)+' · купено: '+q(i.purchased,i.unit)+'</p><p><strong>Остава '+q(i.remaining,i.unit)+'</strong> · '+e(i.packs)+' опаковки · '+e(i.estimatedRemainingEUR)+' € прогнозно</p><p>Опаковка: '+q(i.packQuantity,i.unit)+' · '+e(i.pricePerSourceUnit)+' €/'+e(i.sourceUnit)+' · излишък: '+q(i.excess,i.unit)+'</p><p>Рецепти: '+e(i.recipeIds.map(id=>d.recipes.find(r=>r.id===id)?.title||id).join(', '))+'</p><p>Отговорник: '+e(i.claim?.family||'Свободно')+(i.claim?.archived?' (архивирано семейство)':'')+'</p>'+(tab==='shopping'?claimForm(d,i,role):'')+supplyForm(d,i,role,tab==='inventory')+'</article>').join('')+history(d,tab,filter);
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
