'use strict';
(() => {
 const data=JSON.parse(document.getElementById('plan-data').textContent);
 const euro=c=>new Intl.NumberFormat('bg-BG',{style:'currency',currency:'EUR'}).format(c/100);
 const number=n=>new Intl.NumberFormat('bg-BG',{maximumFractionDigits:2}).format(n);
 const amount=(item,small,alcohol)=>({qty:item.id==='nuggets'&&small?3.6:item.qty,cents:item.category==='Алкохол по избор'&&!alcohol?0:Math.round((item.id==='nuggets'&&small?3.6:item.qty)*item.rate*100)});
 const tabs=[...document.querySelectorAll('[data-day-button]')],panels=[...document.querySelectorAll('[data-day]')];
 document.getElementById('date-tabs').hidden=false;
 function selectDay(id){tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dayButton===id)));panels.forEach(p=>p.hidden=p.dataset.day!==id);}
 tabs.forEach(b=>b.addEventListener('click',()=>selectDay(b.dataset.dayButton)));
 const hashDay=()=>new URLSearchParams(location.hash.slice(1)).get('day');
 selectDay(tabs.some(b=>b.dataset.dayButton===hashDay())?hashDay():'31');
 window.addEventListener('hashchange',()=>{if(tabs.some(b=>b.dataset.dayButton===hashDay()))selectDay(hashDay());});
 let currentItems=[];
 function calculate(){
  const small=document.getElementById('nugget-scenario').value==='baseline';
  const alcohol=document.getElementById('include-alcohol').checked;
  currentItems=data.items.map(i=>({...i,...amount(i,small,alcohol)}));
  const subtotal=currentItems.reduce((sum,i)=>sum+i.cents,0),reserve=Math.round(subtotal*.1),total=subtotal+reserve;
  const low=Math.floor(total/4),extra=total%4;
  document.querySelectorAll('[data-budget-total]').forEach(n=>n.textContent=euro(total));
  document.getElementById('family-total').textContent=extra?euro(low)+' – '+euro(low+1):euro(low);
  document.getElementById('family-detail').textContent=extra?`${extra} ${extra===1?'семейство':'семейства'} × ${euro(low+1)} + ${4-extra} × ${euro(low)}. Всеки евроцент е разпределен.`:`4 равни дяла × ${euro(low)}.`;
  document.getElementById('budget-subtotal').textContent=euro(subtotal);document.getElementById('budget-reserve').textContent=euro(reserve);
  document.getElementById('planning-range').textContent=euro(Math.round(total*.85))+' – '+euro(Math.round(total*1.15));
  for(const category of data.categories){const n=document.querySelector('[data-category-total="'+category+'"]');if(n)n.textContent=euro(currentItems.filter(i=>i.category===category).reduce((s,i)=>s+i.cents,0));}
  document.getElementById('scenario-explanation').textContent=small?'3.6 kg = 18 планирани + 6 резервни порции. Нужен е план за допълване, ако резервът се използва.':'10.2 kg продукт покриват до 66 заменящи порции × 150 g. Приготвяме на партиди; неизползваното остава във фризера.';
  document.querySelectorAll('[data-item-id]').forEach(row=>{const i=currentItems.find(x=>x.id===row.dataset.itemId);row.querySelector('[data-item-qty]').textContent=number(i.qty)+' '+i.unit;row.querySelector('[data-item-cost]').textContent=i.cents?euro(i.cents):'Изключено';});
  filterShopping();
 }
 function filterShopping(){const q=document.getElementById('shopping-search').value.trim().toLocaleLowerCase('bg');let count=0;document.querySelectorAll('[data-item-id]').forEach(row=>{const hit=!q||row.textContent.toLocaleLowerCase('bg').includes(q);row.hidden=!hit;if(hit)count++;});document.getElementById('shopping-empty').hidden=count>0;document.getElementById('shopping-count').textContent=count+' позиции';}
 document.getElementById('nugget-scenario').addEventListener('change',calculate);document.getElementById('include-alcohol').addEventListener('change',calculate);document.getElementById('shopping-search').addEventListener('input',filterShopping);
 document.getElementById('download-shopping').addEventListener('click',()=>{
  const cell=v=>'"'+String(v).replaceAll('"','""')+'"';
  const rows=[['Продукт','Количество','Единица','Планова цена за единица EUR','Планова сума EUR','Основание'],...currentItems.map(i=>[i.name,i.qty,i.unit,i.rate,(i.cents/100).toFixed(2),i.basis])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='TROJAN-2027-orientirovachni-pokupki.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 });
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
  const heading=document.createElement('h3');heading.textContent='Съставки за тази партида';host.append(heading);
  const ul=document.createElement('ul');ul.className='recipe-ingredients';
  meal.ingredients.forEach(i=>{const li=document.createElement('li'),title=document.createElement('span'),qty=document.createElement('strong');title.textContent=i.title;qty.textContent=number(i.quantity)+' '+i.unit;li.append(title,qty);ul.append(li);});host.append(ul);
  if(meal.nuggetPrimaryChildren)paragraph('Хапки за това хранене: 6 × 150 g = 900 g продукт.');
  paragraph(meal.cookingNote);paragraph('Количествата са ориентир по съществуващите рецептурни карти. Действителният добив, етикетите и размерите на порциите се проверяват при покупката.');
  const evidence=document.createElement('a');evidence.className='solid-btn';evidence.textContent='Виж гласовете и обсъди';evidence.href='/together/#view=why&recipe='+encodeURIComponent(meal.id.split(':').pop());host.append(evidence);
  dialog.showModal();document.getElementById('dialog-close').focus();
 }));
 document.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;const note=document.createElement('p');note.className='helper';note.textContent=img.alt+' · изображението временно не е достъпно';img.insertAdjacentElement('afterend',note);},{once:true}));
 calculate();
})();
