import { escapeHtml as e, partyApi, partyInstance } from './party-ui.js';
import { icon } from './interface.js';
import {recipeEditor,recipeReview,menuManagement,menuAction} from './event-menu-editor.js';
import {shoppingView,shoppingAction} from './event-shopping.js';
import {financeView,financeAction} from './event-finance.js';
import {opsView,opsAction} from './event-ops.js';
import {deliveryView,deliveryAction} from './event-delivery.js';

const modules = [
  ['overview','Обзор'],['menu','Меню'],['recipes','Рецепти'],['shopping','Пазаруване'],
  ['contributions','Приноси'],['budget','Бюджет'],['tasks','Задачи'],['timeline','Готвене'],
  ['inventory','Хранителни наличности'],['equipment','Оборудване'],['program','Програма'],['chat','Обсъждания'],['inbox','Известия'],['decisions','Решения'],['exports','Отчети'],['family','Моето семейство']
];
const next = 'Този модул предстои да бъде разработен. Няма записани или измислени данни.';
const empty = 'Все още няма публикуван организационен план. Организаторът ще го одобри след проверка.';
const fmt = new Intl.NumberFormat('bg-BG',{maximumFractionDigits:3});
const dateLabel = day => new Date(day+'T12:00:00Z').toLocaleDateString('bg-BG',{day:'numeric',month:'long',timeZone:'Europe/Sofia'});
function qty(n,u) { return u==='g' && n>=1000?fmt.format(n/1000)+' кг':u==='ml' && n>=1000?fmt.format(n/1000)+' л':fmt.format(n)+' '+({g:'г',ml:'мл',piece:'бр.'}[u]||''); }
const card=(title,body)=>'<section class="event-hub-card"><h2>'+e(title)+'</h2>'+body+'</section>';
const notice=t=>'<p class="event-hub-notice">'+e(t)+'</p>';
const lines=items=>'<ul class="event-hub-list">'+items.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
function metric(n,label){return '<div><strong>'+e(n)+'</strong><span>'+e(label)+'</span></div>';}

export function mountEventHub({app,onHome,role='guest',initialTab=''}) {
  const instance=partyInstance(app);
  const startTab=modules.some(([id])=>id===initialTab)?initialTab:'overview';
  let data=null, error=null, loading=true, tab=startTab, generation=0, selectedDay='', menuMeta=null, preview=null, menuMessage='', menuBusy=false, menuDirty=false, shopData=null, shopBusy=false, shopFilter={}, shopDirty=false, financeData=null, financeBusy=false, financeDirty=false, opsData=null, opsBusy=false, opsDirty=false, opsFilter={};
  let deliveryData=null,deliveryBusy=false,deliveryDirty=false,unread=null,inboxBusy=false;
  const deliveryTabs=['inbox','decisions','chat','exports'];
  const opsTabs=['tasks','timeline','equipment','program','family'];
  const surveyUrl=role==='admin'?'/#admin':'/#survey';
  function view(){
    const p=data.plan, recipes=new Map((p?.recipes||[]).map(r=>[r.id,r]));
    if(tab==='overview') return card('Нашият празник','<div class="event-hub-metrics">'+metric(data.stats.participants,'Участници')+metric(data.stats.families,'Семейства')+metric(data.meals.length,'Хранения')+metric(data.meals.reduce((a,m)=>a+m.confirmed,0),'Заявени хранения')+'</div>'+notice(p?'Публикуван план · ревизия '+data.revision:empty))
      +'<div class="event-hub-tiles">'+modules.filter(([id])=>id!=='overview').map(([id,label])=>'<button type="button" data-hub-tab="'+id+'">'+e(label)+'<span>Отвори →</span></button>').join('')+'</div>';
    if(tab==='menu'){
      const days=[...new Set(data.meals.map(m=>m.day))];if(!days.includes(selectedDay))selectedDay=days[0];
      return card(tab==='menu'?'Меню по дни':'Хранения и часове','<div class="event-hub-days">'+days.map(d=>'<button type="button" data-hub-day="'+e(d)+'" aria-pressed="'+(d===selectedDay)+'">'+e(dateLabel(d))+'</button>').join('')+'</div>'
        +(!p?notice(empty):'')+data.meals.filter(m=>m.day===selectedDay).map(m=>{
          const planMeal=p?.meals.find(x=>x.id===m.id);
          const food=(planMeal?.recipeIds||[]).map(id=>recipes.get(id)).filter(Boolean);
          return '<article class="event-hub-meal"><h3>'+e(m.title)+'</h3><p>'+e(planMeal?.time||'Час за уточнение')+' · '+e(m.confirmed)+' заявени · '+e(m.children)+' деца</p>'+(tab==='menu'&&food.length?lines(food.map(r=>e(r.title))):'')+'</article>';
        }).join('')+(tab==='program'?notice('Празничните занимания и редакциите на програмата предстоят.'):notice('Редакции на рецептите: отвори Рецепти.')+menuManagement(menuMeta,preview,role,p)));
    }
    if(tab==='recipes')return card('Рецептурник',p?notice('Съставките са за цялата планирана рецепта. Мащабирането закръгля нагоре до цяла мерна единица. Индивидуалните режими изискват проверка.')+p.recipes.map(r=>'<details><summary>'+e(r.title)+'</summary>'+lines(r.ingredients.map(i=>e(i.title)+' · '+e(qty(i.quantity,i.unit))))+recipeReview(r,role)+recipeEditor(r,data.meals,role,data.revision)+'</details>').join(''):notice(empty));
    if(['shopping','contributions','inventory'].includes(tab))return card(modules.find(([id])=>id===tab)[1],shoppingView(shopData,role,tab,shopFilter));
    if(opsTabs.includes(tab)&&tab!=='family')return card(modules.find(([id])=>id===tab)[1],opsView(opsData,role,tab,opsFilter));
    if(tab==='budget')return card('Бюджет и разплащане',financeView(financeData,role));
    if(deliveryTabs.includes(tab))return card(modules.find(([id])=>id===tab)[1],deliveryView(deliveryData,role,tab));
    if(tab==='family')return card(role==='admin'?'Организаторски профил':data.family?.title||'Моето семейство','<p>'+e(role==='admin'?'Управлявай анкетите в съществуващия панел.':data.family?.submitted?'Анкетата е потвърдена.':'Анкетата не е потвърдена.')+'</p><a class="event-hub-link" href="'+surveyUrl+'">'+(role==='admin'?'Организатор':'Преглед и редакция на анкетата')+'</a>'+((p?.ownCoverage||[]).length?'<h3>Индивидуално меню</h3>'+p.ownCoverage.map(m=>'<details><summary>'+e(m.name)+'</summary>'+lines(m.meals.map(x=>e(data.meals.find(s=>s.id===x.id)?.title||x.id)+' · '+e(x.description)))+'</details>').join(''):'')+opsView(opsData,role,tab,opsFilter));
    return card(modules.find(([id])=>id===tab)?.[1]||'Подготовка',notice(next));
  }
  function render(focus=false){
    if(!instance.alive())return;
    const body=loading?'<p role="status">Зарежда се…</p>':error?'<p role="alert">'+e(error.message)+'</p><button data-hub-action="reload" type="button">Опитай отново</button>'+ (error.status===401?'<a class="event-hub-link" href="'+(role==='admin'?'/api/auth/google':'/#survey')+'">'+(role==='admin'?'Вход с Google':'Към семейния вход')+'</a>':''):view();
    app.innerHTML='<main class="event-hub"><div class="event-hub-masthead"><header class="event-hub-top"><a class="event-hub-brand" href="/">'+icon('cabin')+'<span>Троян <b>2027</b></span></a><div class="event-hub-top-links"><a href="/#villa">Вилата</a><a href="/#program">Програма</a><a class="event-hub-top-cta" href="'+surveyUrl+'">'+(role==='admin'?'Организатор':'Анкета')+'</a></div></header><section class="event-hub-hero"><p class="event-hub-kicker">'+icon('calendar')+' 31 декември – 3 януари · 3 нощувки · Троян</p><h1 tabindex="-1">Организация на <em>празника.</em></h1><p class="event-hub-sub">'+e(data?.family?.title||(role==='admin'?'Организаторски център':'Общ семеен център'))+'</p></section>'+
      (data&&!error?'<nav aria-label="Организационни модули" class="event-hub-nav">'+modules.map(([id,label])=>'<button type="button" data-hub-tab="'+id+'" aria-pressed="'+(tab===id)+'">'+e(label)+'</button>').join('')+'</nav><div class="event-hub-tools"><button type="button" data-hub-tab="inbox" data-inbox-bell aria-label="Известия">🔔 Известия'+(unread===null?'':' ('+e(unread)+')')+'</button><button type="button" data-hub-action="reload">Обнови</button>'+(role==='guest'?'<button type="button" data-hub-action="logout">Изход от семейния профил</button>':'')+'</div>':'')+'</div><section class="event-hub-body">'+(menuMessage?'<p role="status">'+e(menuMessage)+'</p>':'')+(data?.plan?.coverageReviewRequired?notice('Индивидуалните порции и режими изискват проверка. Ако анкетата или семейството са променени, старото индивидуално меню не се показва.'):'' )+(data?.plan?.unreviewedRecipes?notice('Рецепти с непубликувани инструкции: '+data.plan.unreviewedRecipes+'. Проверете съставките и хранителните режими.'):'' )+body+'</section></main>';
    if(focus)app.querySelector('.event-hub h1')?.focus({preventScroll:true});
  }
  async function load(){
    const g=++generation;loading=true;error=null;data=null;render();
    try {const result=await partyApi(role+'/event-hub');if(!instance.alive()||g!==generation)return;data=result;}
    catch(problem){if(!instance.alive()||g!==generation)return;error=problem;}
    finally{if(instance.alive()&&g===generation){loading=false;render(true);if(data&&!error){void refreshInboxBadge();if(['shopping','contributions','inventory'].includes(tab)&&!shopData)void loadShop();if(tab==='budget'&&!financeData)void loadFinance();if(opsTabs.includes(tab)&&!opsData)void loadOps();if(deliveryTabs.includes(tab)&&!deliveryData)void loadDelivery();}}}
  }
  async function loadShop(){if(shopBusy||shopDirty)return;shopBusy=true;try{const result=await partyApi(role+'/shopping-center');if(!shopDirty&&instance.alive()){shopData=result;menuMessage='';}}catch(problem){if(!shopDirty){shopData=null;menuMessage=problem.message;}}finally{shopBusy=false;if(instance.alive()&&!shopDirty&&['shopping','inventory','contributions'].includes(tab))render();}}
  async function loadFinance(){if(financeBusy||financeDirty)return;financeBusy=true;try{const result=await partyApi(role+'/finance-center');if(instance.alive()&&!financeDirty){financeData=result;menuMessage='';}}catch(problem){if(!financeDirty){financeData=null;menuMessage=problem.message;}}finally{financeBusy=false;if(instance.alive()&&tab==='budget'&&!financeDirty)render();}}
  async function loadOps(){if(opsBusy||opsDirty)return;opsBusy=true;try{const result=await partyApi(role+'/ops-center');if(instance.alive()&&!opsDirty){opsData=result;menuMessage='';}}catch(problem){if(!opsDirty){opsData=null;menuMessage=problem.message;}}finally{opsBusy=false;if(instance.alive()&&opsTabs.includes(tab)&&!opsDirty)render();}}
  async function refreshInboxBadge(){if(inboxBusy||deliveryBusy||!instance.alive())return;inboxBusy=true;try{const result=await partyApi(role+'/inbox');if(!instance.alive())return;unread=result.unread;const bell=app.querySelector('[data-inbox-bell]');if(bell){bell.textContent='🔔 Известия ('+unread+')';bell.setAttribute('aria-label','Известия, непрочетени '+unread);}}catch{/* Other modules remain usable before migration 010. */}finally{inboxBusy=false;}}
  async function loadDelivery(){if(deliveryBusy||deliveryDirty||tab==='exports')return;const selected=tab;deliveryBusy=true;try{const result=await partyApi(role+'/'+({inbox:'inbox',decisions:'decisions',chat:'group-chat'}[selected]));if(instance.alive()&&tab===selected&&!deliveryDirty){deliveryData=result;if(selected==='inbox')unread=result.unread;menuMessage='';}}catch(problem){if(!deliveryDirty){deliveryData=null;menuMessage=problem.message;}}finally{deliveryBusy=false;if(instance.alive()&&tab===selected&&!deliveryDirty)render();}}
  instance.of(app,'click',async event=>{
    const b=event.target.closest('button[data-hub-tab],button[data-hub-day],button[data-hub-action]');
    if(!b||!b.closest('.event-hub'))return;
    if(b.dataset.hubTab&&modules.some(([id])=>id===b.dataset.hubTab)){if(shopBusy||financeBusy||opsBusy||menuBusy||deliveryBusy)return;if(menuDirty&&!confirm('Има незаписана редакция на менюто. Да сменя ли модула?'))return;menuDirty=false;if(deliveryDirty&&!confirm('Има незаписани данни. Да сменя ли модула?'))return;deliveryDirty=false;deliveryData=null;if(opsDirty&&!confirm('Има незаписани задачи. Да сменя ли модула?'))return;opsDirty=false;if(financeDirty&&!confirm('Има незаписани финансови данни. Да сменя ли модула?'))return;financeDirty=false;if(shopDirty&&!confirm('Има незаписани данни. Да сменя ли модула?'))return;shopDirty=false;tab=b.dataset.hubTab;render();if(['shopping','contributions','inventory'].includes(tab)&&!shopData)void loadShop();if(tab==='budget')void loadFinance();if(opsTabs.includes(tab))void loadOps();if(deliveryTabs.includes(tab))void loadDelivery();app.querySelector('.event-hub-body h2')?.setAttribute('tabindex','-1');app.querySelector('.event-hub-body h2')?.focus();return;}
    if(b.dataset.hubDay){if(menuBusy)return;if(menuDirty&&!confirm('Има незаписана редакция. Да сменя ли деня?'))return;menuDirty=false;selectedDay=b.dataset.hubDay;render();[...app.querySelectorAll('[data-hub-day]')].find(x=>x.dataset.hubDay===selectedDay)?.focus();return;}
    if(b.dataset.hubAction==='menu-meta'){if(menuBusy)return;if(menuDirty&&!confirm('Има незаписана редакция. Да обновя ли предложенията?'))return;menuDirty=false;menuBusy=true;try{menuMeta=await partyApi(role==='admin'?'admin/menu-versions':'guest/menu-requests');menuMessage='';}catch(problem){menuMessage=problem.message;}finally{menuBusy=false;render();}return;}
    if(b.dataset.hubAction==='shop-load')return loadShop();
    if(b.dataset.hubAction==='finance-load')return loadFinance();
    if(b.dataset.hubAction==='ops-load')return loadOps();
    if(b.dataset.hubAction==='delivery-load')return loadDelivery();
    if(b.dataset.hubAction==='reload'){if(financeBusy||opsBusy||menuBusy||shopBusy||deliveryBusy)return;if(menuDirty&&!confirm('Има незаписана редакция на менюто. Да обновя ли?'))return;menuDirty=false;if(deliveryDirty&&!confirm('Има незаписани данни. Да обновя ли?'))return;deliveryDirty=false;deliveryData=null;if(opsDirty&&!confirm('Има незаписани задачи. Да обновя ли?'))return;opsDirty=false;opsData=null;if(financeDirty&&!confirm('Има незаписани финансови данни. Да обновя ли?'))return;financeDirty=false;financeData=null;if(shopDirty&&!confirm('Има незаписани данни. Да обновя ли?'))return;shopDirty=false;menuMeta=null;preview=null;shopData=null;await load();if(['shopping','contributions','inventory'].includes(tab))return loadShop();if(tab==='budget')return loadFinance();if(opsTabs.includes(tab))return loadOps();if(deliveryTabs.includes(tab))return loadDelivery();return;}
    if(b.dataset.hubAction==='logout'&&role==='guest'){if(menuBusy||shopBusy||financeBusy||opsBusy||deliveryBusy)return;if((menuDirty||shopDirty||financeDirty||opsDirty||deliveryDirty)&&!confirm('Има незаписани данни. Да изляза ли?'))return;b.disabled=true;try{await partyApi('guest/leave',{});if(instance.alive())onHome();}catch(problem){if(instance.alive()){error=problem;data=null;render();}}}
  });
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-menu-action]');if(!form)return;event.preventDefault();if(menuBusy)return;menuBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await menuAction(role,form);if(!instance.alive())return;menuDirty=false;if(form.dataset.menuAction==='preview'){preview=result;menuMessage='Версията е заредена.';render();}else{menuMeta=null;preview=null;shopData=null;financeData=null;opsData=null;menuMessage='Промяната е записана.';await load();}}catch(problem){menuDirty=true;let msg=form.querySelector('[data-menu-error]');if(!msg){msg=document.createElement('p');msg.dataset.menuError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{menuBusy=false;button.disabled=false;}});
  instance.of(app,'input',event=>{if(event.target.closest('form[data-menu-action]'))menuDirty=true;});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-shopping-action]');if(!form)return;event.preventDefault();if(shopBusy||menuBusy)return;shopBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await shoppingAction(role,form);if(!instance.alive())return;if(result.filter){shopFilter=result.filter;shopDirty=false;render();}else{shopData=await partyApi(role+'/shopping-center');shopDirty=false;menuMessage='Записано.';if(instance.alive())render();}}catch(problem){menuMessage=problem.message;let msg=form.querySelector('[data-shop-error]');if(!msg){msg=document.createElement('p');msg.dataset.shopError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{shopBusy=false;button.disabled=false;}});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-finance-action]');if(!form)return;event.preventDefault();if(financeBusy)return;financeBusy=true;const button=form.querySelector('button');button.disabled=true;try{await financeAction(role,form,financeData);if(!instance.alive())return;financeDirty=false;financeData=await partyApi(role+'/finance-center');menuMessage='Финансовият запис е запазен.';if(instance.alive())render();}catch(problem){let msg=form.querySelector('[data-finance-error]');if(!msg){msg=document.createElement('p');msg.dataset.financeError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{financeBusy=false;button.disabled=false;}});
  instance.of(app,'input',event=>{if(event.target.closest('form[data-finance-action]'))financeDirty=true;});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-ops-action]');if(!form)return;event.preventDefault();if(opsBusy)return;opsBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await opsAction(role,form,opsData);if(!instance.alive())return;if(result.filter)opsFilter=result.filter;else{opsData=await partyApi(role+'/ops-center');menuMessage='Запазено.';}opsDirty=false;render();}catch(problem){let msg=form.querySelector('[data-ops-error]');if(!msg){msg=document.createElement('p');msg.dataset.opsError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{opsBusy=false;button.disabled=false;}});
  instance.of(app,'input',event=>{if(event.target.closest('form[data-ops-action]'))opsDirty=true;});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-delivery-action]');if(!form)return;event.preventDefault();if(deliveryBusy)return;deliveryBusy=true;const button=form.querySelector('button');button.disabled=true;try{await deliveryAction(role,form);if(!instance.alive())return;deliveryDirty=false;menuMessage='Запазено.';if(tab==='exports')render();else{deliveryBusy=false;await loadDelivery();}}catch(problem){let msg=form.querySelector('[data-delivery-error]');if(!msg){msg=document.createElement('p');msg.dataset.deliveryError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{deliveryBusy=false;button.disabled=false;}});
  instance.of(app,'input',event=>{if(event.target.closest('form[data-delivery-action]'))deliveryDirty=true;});
  // Never poll over a pending form or a hidden page. Explicit reload remains available.
  instance.of(app,'input',event=>{if(event.target.closest('form[data-shopping-action]'))shopDirty=true;});
  const refreshTimer=setInterval(()=>{if(!instance.alive())return;if(!document.hidden&&data&&!error&&!deliveryBusy)void refreshInboxBadge();const editing=app.querySelector('.event-shop-item details[open], .event-hub-meal details[open], form[data-shopping-action] :focus');if(!document.hidden&&['shopping','inventory','contributions'].includes(tab)&&!shopBusy&&!menuBusy&&!shopDirty&&!editing)void loadShop();},30000);
  const dispose=instance.dispose.bind(instance);instance.dispose=()=>{clearInterval(refreshTimer);dispose();};
  load();return instance;
}
