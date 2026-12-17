'use strict';
(() => {
 const data=JSON.parse(document.getElementById('plan-data').textContent);
 const number=n=>new Intl.NumberFormat('bg-BG',{maximumFractionDigits:2}).format(n);
 const tabs=[...document.querySelectorAll('[data-day-button]')],panels=[...document.querySelectorAll('[data-day]')];
 document.getElementById('date-tabs').hidden=false;
 function selectDay(id){tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dayButton===id)));panels.forEach(p=>p.hidden=p.dataset.day!==id);}
 tabs.forEach(b=>b.addEventListener('click',()=>selectDay(b.dataset.dayButton)));
 const hashDay=()=>new URLSearchParams(location.hash.slice(1)).get('day');
 selectDay(tabs.some(b=>b.dataset.dayButton===hashDay())?hashDay():'31');
 window.addEventListener('hashchange',()=>{if(tabs.some(b=>b.dataset.dayButton===hashDay()))selectDay(hashDay());});
 const voteSummary=document.getElementById('vote-summary');
 const ballotForm=document.getElementById('menu-ballot-form');
 const ballotOptions=document.getElementById('ballot-options');
 const ballotStatus=document.getElementById('ballot-status');
 let currentVotes=null;

 function formatMoney(cents){return new Intl.NumberFormat('bg-BG',{style:'currency',currency:'EUR'}).format(cents/100);}
 function qtyText(value,unit){
  if(value===null||value===undefined)return 'не е изчислено';
  const amount=Number(value);
  if(unit==='g')return amount>=1000?`${number(amount/1000)} kg`:`${number(amount)} g`;
  if(unit==='ml')return amount>=1000?`${number(amount/1000)} l`:`${number(amount)} ml`;
  if(unit==='kg')return amount<1?`${number(amount*1000)} g`:`${number(amount)} kg`;
  if(unit==='l')return amount<1?`${number(amount*1000)} ml`:`${number(amount)} l`;
  if(unit==='бр.'||unit==='бр')return `${number(amount)} бр.`;
  return `${number(amount)} ${unit||''}`.trim();
 }
 function purchaseText(item){
  if(item.packageCount&&item.packageSize){
   return `${item.packageCount} × ${qtyText(item.packageSize,item.purchaseUnit)} = ${qtyText(item.purchaseQuantity,item.purchaseUnit)}${item.priceType==='plan'?' · ориентировъчни опаковки':''}`;
  }
  return `${qtyText(item.purchaseQuantity,item.purchaseUnit)} · насипно / по мярка`;
 }
 function needText(item){
  if(item.requiredUnit==='бр'||item.requiredUnit==='бр.')return `${Math.ceil(item.requiredQuantity)} бр. (рецептурно ${number(item.requiredQuantity)} бр.)`;
  return qtyText(item.requiredQuantity,item.requiredUnit);
 }
 function remainingText(item){
  if(item.remainingQuantity===null)return 'Неизвестно · проверете отцеденото тегло на етикета';
  if(item.remainingQuantity===0)return 'няма';
  return qtyText(item.remainingQuantity,item.purchaseUnit);
 }
 function appendAmount(parent,label,value){
  const box=element('div','shopping-amount');box.append(element('small','',label),element('strong','',value));parent.append(box);
 }
 function drawShoppingItems(){
  const host=document.getElementById('shopping-items'),alcoholHost=document.getElementById('alcohol-shopping-items');if(!host)return;
  host.replaceChildren();if(alcoholHost)alcoholHost.replaceChildren();
  for(const item of data.items||[]){
   const card=element('article','shopping-item');
   const head=element('div','shopping-item-head');head.append(element('h4','',item.name),element('strong','shopping-price',formatMoney(item.priceCents)));
   const category=element('small','shopping-category',item.category);
   const amounts=element('div','shopping-amounts');
   appendAmount(amounts,'За рецептите',needText(item));
   appendAmount(amounts,'Купуваме',purchaseText(item));
   appendAmount(amounts,'Ще остане',remainingText(item));
   const source=element('p','shopping-source');
   if(item.priceType==='offer')source.append(document.createTextNode(`${item.store} · проверено ${item.checkedAt} · валидна ${item.validity}. `));
   else source.append(document.createTextNode(`Планова цена · референтен каталог, без активна оферта · проверено ${item.checkedAt}. `));
   if(item.url){const link=document.createElement('a');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`${item.page||'Отвори брошурата'} · оригинална страница ↗`;source.append(link);}
   const note=element('p','shopping-note',item.conditions||'');
   card.append(category,head,amounts,source,note);
   const target=item.category==='Алкохол по избор'&&alcoholHost?alcoholHost:host;target.append(card);
  }
 }
 function drawPendingLists(){
  const dishesHost=document.getElementById('budget-pending-dishes');
  if(dishesHost){dishesHost.replaceChildren();for(const id of data.budget.pendingDishIds||[]){const dish=data.dishes.find(item=>item.id===id);if(!dish)continue;const card=element('article','pending-card');card.append(element('h4','',dish.title),element('p','',dish.portionText||'Рецептурата и количествата не са уточнени; не са включени в частичната сума.'));dishesHost.append(card);}}
  const categoriesHost=document.getElementById('budget-pending-categories');
  if(categoriesHost){categoriesHost.replaceChildren();for(const item of data.pendingSections||[]){const card=element('article','pending-card');card.append(element('h4','',item.category),element('p','',item.note));categoriesHost.append(card);}}
 }
 function drawNuggetScenario(){
  const host=document.getElementById('nugget-scenario');if(!host)return;
  host.replaceChildren();const scenario=(data.scenarios||[])[0];if(!scenario)return;
  const head=element('div','scenario-head');head.append(element('h4','',scenario.title),element('strong','',`${formatMoney(scenario.priceCents)} максимум`));
  const body=element('p','',`0–${number(scenario.maximumKg)} kg според индивидуалния избор. Максимумът е ${scenario.packageCount} × ${number(scenario.packageSizeKg)} kg от ${scenario.store}; не е включен в базовата сума. Офертата е валидна до ${scenario.validity}.`);
  const note=element('p','shopping-note',scenario.note);
  const link=document.createElement('a');link.href=scenario.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`${scenario.page} · оригинална брошура ↗`;
  host.append(head,body,note,link);
 }
 function renderBudget(){
  const budget=data.budget;if(!budget||budget.status!=='estimated')return;
  const set=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=value;};
  set('budget-food',formatMoney(budget.foodSubtotalCents));
  set('budget-drinks',formatMoney(budget.drinkSubtotalCents));
  set('budget-supplies',formatMoney(budget.supplySubtotalCents));
  set('budget-alcohol',formatMoney(budget.optionalAlcoholCents));
  set('budget-subtotal',formatMoney(budget.subtotalCents));
  set('budget-reserve',formatMoney(budget.reserveCents));
  set('budget-total',formatMoney(budget.totalCents));
  set('family-total',`${formatMoney(budget.familyShareCents)} / семейство`);
  set('family-detail',`План за ${budget.guests} гости · ${budget.adults} възрастни и ${budget.children} деца · ${budget.menuSlots} общи сервирания + ${budget.afternoonSnackIdeas} следобедни закуски. Основната сума включва храна, безалкохолни напитки, консумативи и резерв; алкохолът и пилешките хапки са отделни опции.`);
  drawShoppingItems();drawNuggetScenario();drawPendingLists();
 }

 const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
 function drawVoteBadges(data){
  const byId=new Map(data.votes.map(v=>[v.id,v]));
  document.querySelectorAll('[data-open-dish]').forEach(card=>{
   card.querySelector('.vote-chip')?.remove();
   const ids=(card.dataset.voteRecipes||card.dataset.openDish.split(':').pop()).split(',').map(x=>x.trim()).filter(Boolean);
   const matches=ids.map(id=>byId.get(id)).filter(Boolean);
   const chip=element('span','vote-chip');
   if(ids.length>1){
    chip.classList.add('vote-chip-related');
    chip.textContent='Сродни избори: '+(matches.length?matches.map(v=>`${v.title} · ${v.votes}/${data.householdCount} семейства`).join(' · '):'няма отчетени гласове')+'; комбинацията е редакторско предложение';
   }else{
    const vote=matches[0];
    const label=card.dataset.proposalKind==='idea'?'Непотвърдена идея · ':vote&&vote.votes?'Гласуван избор · ':'Редакторско предложение · ';
    chip.textContent=vote&&vote.votes?`${label}${vote.votes} от ${data.householdCount} семейства са избрали ${vote.title}`:`${label}няма отчетен избор за това ястие`;
   }
   card.append(chip);
  });
 }

 function drawVoteSummary(data){
  if(!voteSummary)return;
  voteSummary.replaceChildren();
  const stats=element('div','vote-stats');
  stats.append(element('strong','',`${data.votingHouseholds} / ${data.householdCount}`),element('span','',`семейства имат обобщен избор · ${data.menuOnlyBallots} меню-редакции`));
  voteSummary.append(stats);
  const intro=element('p','vote-denominator',`Едно семейство се брои най-много веднъж за едно ястие. Показваме изборите от потвърдените анкети и записаните меню-редакции; анкета с присъствие „не идва“ не се включва. Общо семейства: ${data.householdCount}.`);
  voteSummary.append(intro);
  for(const group of data.groups){
   const rows=data.votes.filter(v=>v.group===group.id).sort((a,b)=>b.votes-a.votes||a.title.localeCompare(b.title,'bg'));
   if(!rows.length)continue;
   const section=element('section','vote-group');section.append(element('h3','',group.title));
   const list=element('div','vote-list');
   for(const vote of rows){
    const row=element('div','vote-row');const label=element('div','vote-row-label');
    label.append(element('span','',vote.title),element('strong','',`${vote.votes}/${data.householdCount}`));
    const track=element('span','vote-track');const fill=element('span','vote-fill');fill.style.width=`${data.householdCount?Math.round(vote.votes/data.householdCount*100):0}%`;track.append(fill);
    row.append(label,track);list.append(row);
   }
   section.append(list);voteSummary.append(section);
  }
  if(!data.householdCount)voteSummary.append(element('p','helper','Няма активни семейства за гласуване.'));
  voteSummary.setAttribute('aria-busy','false');
 }

 function drawBallot(data){
  const family=document.getElementById('ballot-family'),submit=document.getElementById('ballot-submit');
  if(!family||!ballotOptions)return;
  family.replaceChildren();
  family.add(new Option('Избери семейство…','',true,true));
  for(let n=1;n<=data.householdCount;n++)family.add(new Option(`Семейство ${n}`,String(n)));
  ballotOptions.replaceChildren();
  for(const group of data.groups){
   const fieldset=element('fieldset','ballot-group');fieldset.dataset.ballotGroup=group.id;
   fieldset.append(element('legend','',group.title));
   fieldset.append(element('p','ballot-prompt',`${group.prompt} · до ${group.limit} избора`));
   const choices=element('div','ballot-choice-grid');
   for(const option of data.options.filter(row=>row.group===group.id)){
    const label=element('label','ballot-choice');const input=document.createElement('input');input.type='checkbox';input.name=group.id;input.value=option.id;
    label.append(input,element('span','',option.title));choices.append(label);
   }
   choices.addEventListener('change',event=>{
    if(event.target instanceof HTMLInputElement&&event.target.checked&&choices.querySelectorAll('input:checked').length>group.limit){
     event.target.checked=false;
     if(ballotStatus)ballotStatus.textContent=`Избери до ${group.limit} предложения в „${group.title}“.`;
    }
   });
   fieldset.append(choices);ballotOptions.append(fieldset);
  }
  if(submit)submit.disabled=false;
 }

 async function loadMenuVotes(){
  if(!voteSummary)return;
  try{
   const response=await fetch('/api/v2/menu/votes',{headers:{Accept:'application/json'},cache:'no-store'});
   const data=await response.json();if(!response.ok)throw new Error(data.message||'Обобщените гласове временно не са достъпни.');
   currentVotes=data;drawVoteSummary(data);drawBallot(data);drawVoteBadges(data);
  }catch(error){
   voteSummary.replaceChildren(element('p','vote-error',error.message||'Обобщените гласове временно не са достъпни.'));
   voteSummary.setAttribute('aria-busy','false');
   if(ballotOptions)ballotOptions.replaceChildren(element('p','vote-error','Формата за редакция ще се появи след зареждане на менюто.'));
  }
 }

 ballotForm?.addEventListener('submit',async event=>{
  event.preventDefault();if(!currentVotes)return;
  const submit=document.getElementById('ballot-submit');submit.disabled=true;ballotStatus.textContent='Записваме общия избор…';
  const selections={};
  for(const fieldset of ballotOptions.querySelectorAll('[data-ballot-group]')){
   selections[fieldset.dataset.ballotGroup]=[...fieldset.querySelectorAll('input:checked')].map(input=>input.value);
  }
  try{
   const response=await fetch('/api/v2/menu/votes/edit',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({familyNumber:Number(document.getElementById('ballot-family').value),pin:document.getElementById('ballot-pin').value,selections})});
   const data=await response.json();if(!response.ok)throw new Error(data.message||'Не успяхме да запишем избора.');
   currentVotes=data;drawVoteSummary(data);drawBallot(data);drawVoteBadges(data);document.getElementById('ballot-pin').value='';
   ballotStatus.textContent='Изборът е записан. На сайта се показват само общите бройки.';
  }catch(error){ballotStatus.textContent=error.message||'Не успяхме да запишем избора.';}
  finally{submit.disabled=false;}
 });

 renderBudget();
 document.querySelectorAll('[data-print]').forEach(b=>b.addEventListener('click',()=>window.print()));
 let printDetails=[];
 window.addEventListener('beforeprint',()=>{printDetails=[...document.querySelectorAll('details')].map(e=>[e,e.open]);printDetails.forEach(([e])=>e.open=true);});
 window.addEventListener('afterprint',()=>{printDetails.forEach(([e,open])=>e.open=open);});
 const dialog=document.getElementById('recipe-dialog');let lastTrigger;
 const closeDialog=()=>{dialog.close();lastTrigger?.focus();};document.getElementById('dialog-close').addEventListener('click',closeDialog);
 dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDialog();}});
 document.querySelectorAll('[data-open-meal],[data-open-dish]').forEach(button=>button.addEventListener('click',()=>{
  lastTrigger=button;const meal=button.dataset.openDish?data.dishes.find(m=>m.id===button.dataset.openDish):data.meals.find(m=>m.id===button.dataset.openMeal);document.getElementById('dialog-title').textContent=meal.title;
  const host=document.getElementById('dialog-content');host.replaceChildren();
  const paragraph=text=>{const p=document.createElement('p');p.textContent=text;host.append(p);};
  paragraph(meal.description);paragraph(meal.portionText||'За 8 възрастни и 6 деца. При избор на хапки те заместват детското основно, вместо да добавят второ пълно хранене.');
  if(meal.portionPending){
   paragraph('Порциите и количествата още не са потвърдени.');
   if(meal.ingredients?.length){const heading=document.createElement('h3');heading.textContent='Предложени съставки';host.append(heading);const ul=document.createElement('ul');ul.className='recipe-ingredients';meal.ingredients.forEach(i=>{const li=document.createElement('li');li.textContent=i.title;ul.append(li);});host.append(ul);}
  }else if(meal.ingredients?.length){
   const heading=document.createElement('h3');heading.textContent='Съставки за тази партида';host.append(heading);
   const ul=document.createElement('ul');ul.className='recipe-ingredients';
   meal.ingredients.forEach(i=>{const li=document.createElement('li'),title=document.createElement('span'),qty=document.createElement('strong');title.textContent=i.title;qty.textContent=number(i.quantity)+' '+i.unit;li.append(title,qty);ul.append(li);});host.append(ul);
  }else paragraph('Общата трапеза е описана по отделни ястия; точни общи съставки няма.');
  if(meal.nuggetPrimaryChildren)paragraph('Ако всичките 6 деца изберат хапки на това хранене: до 900 g продукт. Точното количество зависи от индивидуалния избор.');
  paragraph(meal.cookingNote);paragraph('Количествата са ориентир по съществуващите рецептурни карти. Действителният добив, етикетите и размерите на порциите се проверяват при покупката.');
  const evidence=document.createElement('a');evidence.className='solid-btn';evidence.textContent='Виж гласовете и обсъди';evidence.href='/together/#view=why&recipe='+encodeURIComponent(meal.id.split(':').pop());host.append(evidence);
  dialog.showModal();document.getElementById('dialog-close').focus();
 }));
 document.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;const note=document.createElement('p');note.className='helper';note.textContent=img.alt+' · изображението временно не е достъпно';img.insertAdjacentElement('afterend',note);},{once:true}));
 document.querySelectorAll('.day-part').forEach(part=>{
  const day=part.closest('[data-day]')?.dataset.day,heading=part.querySelector('h4')?.textContent.trim();
  if(heading!=='Вечер'||!['31','01','02'].includes(day))part.querySelector('.child-tag')?.remove();
 });
 loadMenuVotes();
})();
