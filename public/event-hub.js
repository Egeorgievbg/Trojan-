import { escapeHtml as e, partyApi, partyInstance } from './party-ui.js';
import { icon } from './interface.js';
import {recipeEditor,recipeReview,menuManagement,menuAction} from './event-menu-editor.js';
import {shoppingView,shoppingAction} from './event-shopping.js';
import {financeView,financeAction} from './event-finance.js';
import {opsView,opsAction} from './event-ops.js';
import {deliveryView,deliveryAction} from './event-delivery.js';

const modules = [
  ['overview','Обзор','Нашият празник','grid','core','Общ преглед на плана и бърз достъп до всички модули'],
  ['menu','Меню','Меню по дни','table','food','Хранения по дни, часове, гости и кликаеми ястия'],
  ['recipes','Рецепти','Рецептурник','book','food','Точни съставки, количества, добив и инструкции'],
  ['shopping','Пазаруване','Пазаруване','basket','supply','Автоматичен списък от рецептите и отговорници'],
  ['contributions','Приноси','Приноси','gift','supply','Семейни продукти и готови ястия от вкъщи'],
  ['budget','Бюджет','Бюджет и разплащане','wallet','supply','Разходи, семейни баланси и предложения за преводи'],
  ['tasks','Задачи','Задачи','tasks','ops','Разпределени задачи, приоритети и крайни срокове'],
  ['timeline','Готвене','График за готвене','flame','ops','Хронологичен кухненски график и готовност'],
  ['inventory','Наличности','Хранителни наличности','box','supply','Продукти, които вече са налични от вкъщи'],
  ['equipment','Оборудване','Оборудване','wrench','ops','Посуда, скара и принадлежности във вилата'],
  ['program','Програма','Празнична програма','spark','ops','Хранения и празнични моменти по дни и часове'],
  ['chat','Обсъждания','Обсъждания','chat','comm','Общ разговор на компанията по теми и задачи'],
  ['inbox','Известия','Известия','bell','comm','Последни промени по плана, задачи и съобщения'],
  ['decisions','Решения','Организационни решения','scale','comm','Отворени въпроси, предложения и приети решения'],
  ['exports','Отчети','Отчети и експорт','download','meta','CSV таблици за Excel и готови бланки за печат / PDF'],
  ['family','Семейство','Моето семейство','people','meta','Статус на анкетата, индивидуално меню и задачи']
];
const tileGroups = [
  ['food','Храна и меню'],
  ['supply','Покупки, приноси и бюджет'],
  ['ops','Организация, кухня и програма'],
  ['comm','Комуникация и решения'],
  ['meta','Отчети и профил']
];
const next = 'Този модул предстои да бъде разработен. Няма записани или измислени данни.';
const empty = 'Все още няма публикуван организационен план. Организаторът ще го одобри след проверка.';
const fmt = new Intl.NumberFormat('bg-BG',{maximumFractionDigits:3});
const dateLabel = day => new Date(day+'T12:00:00Z').toLocaleDateString('bg-BG',{day:'numeric',month:'long',timeZone:'Europe/Sofia'});
const shortDay = day => new Date(day+'T12:00:00Z').toLocaleDateString('bg-BG',{day:'numeric',month:'short',timeZone:'Europe/Sofia'});
function qty(n,u) { return u==='g' && n>=1000?fmt.format(n/1000)+' кг':u==='ml' && n>=1000?fmt.format(n/1000)+' л':fmt.format(n)+' '+({g:'г',ml:'мл',piece:'бр.'}[u]||''); }
const card=(title,body,extraHead='')=>'<section class="event-hub-card"><div class="eh-page-head"><h2>'+e(title)+'</h2>'+extraHead+'</div>'+body+'</section>';
const notice=t=>'<p class="event-hub-notice">'+e(t)+'</p>';
function metric(n,label,ic=''){return '<div class="eh-kpi">'+(ic?'<span class="eh-kpi-icon">'+icon(ic)+'</span>':'')+'<strong>'+e(n)+'</strong><span>'+e(label)+'</span></div>';}

export function mountEventHub({app,onHome,role='guest',initialTab=''}) {
  const instance=partyInstance(app);
  const startTab=modules.some(([id])=>id===initialTab)?initialTab:'overview';
  let data=null, error=null, loading=true, tab=startTab, generation=0, selectedDay='', menuMeta=null, preview=null, menuMessage='', menuBusy=false, menuDirty=false, shopData=null, shopBusy=false, shopFilter={}, shopDirty=false, financeData=null, financeBusy=false, financeDirty=false, opsData=null, opsBusy=false, opsDirty=false, opsFilter={};
  let deliveryData=null,deliveryBusy=false,deliveryDirty=false,unread=null,inboxBusy=false;
  let recipeQuery='',recipeMeal='',focusedRecipeId='';
  const deliveryTabs=['inbox','decisions','chat','exports'];
  const opsTabs=['tasks','timeline','equipment','program','family'];
  const surveyUrl=role==='admin'?'/#admin':'/#survey';
  const modMeta=id=>modules.find(([m])=>m===id);

  function applyRecipeFilterDOM(){
    const cards=[...app.querySelectorAll('[data-recipe-card]')];
    if(!cards.length)return;
    const q=recipeQuery.trim().toLowerCase();
    let visible=0;
    for(const el of cards){
      const matchQ=!q||(el.dataset.recipeHaystack||'').includes(q);
      const matchM=!recipeMeal||el.dataset.recipeSlot===recipeMeal;
      const show=matchQ&&matchM;
      el.hidden=!show;
      if(show)visible++;
    }
    const counter=app.querySelector('[data-recipe-count]');
    if(counter)counter.textContent='Показани '+visible+' от '+cards.length+' рецепти';
    const emptyEl=app.querySelector('[data-recipe-empty]');
    if(emptyEl)emptyEl.hidden=visible>0;
  }

  function view(){
    const p=data.plan, recipes=new Map((p?.recipes||[]).map(r=>[r.id,r]));
    if(tab==='overview'){
      const revBadge=p
        ?'<span class="eh-badge eh-badge--ok">'+icon('check')+' Публикуван план · ревизия '+e(data.revision)+'</span>'
        :'<span class="eh-badge eh-badge--warn">Чака публикуване</span>';
      const groupsHtml=tileGroups.map(([gid,gTitle])=>{
        const items=modules.filter(([id,,, ,grp])=>id!=='overview'&&grp===gid);
        return '<div class="eh-tile-group"><h3 class="eh-group-title">'+e(gTitle)+'</h3><div class="event-hub-tiles">'+items.map(([id,shortLbl,fullTitle,ic,,desc])=>
          '<button type="button" class="eh-tile" data-hub-tab="'+id+'"><div class="eh-tile-top"><span class="eh-tile-icon">'+icon(ic)+'</span><strong>'+e(id==='family'&&role==='admin'?'Организаторски профил':fullTitle)+'</strong></div><span class="eh-tile-desc">'+e(desc)+'</span><span class="eh-tile-cta">Отвори →</span></button>'
        ).join('')+'</div></div>';
      }).join('');
      return card('Нашият празник',
        '<div class="event-hub-metrics">'+metric(data.stats.participants,'Участници','people')+metric(data.stats.families,'Семейства','cabin')+metric(data.meals.length,'Хранения','table')+metric(data.meals.reduce((a,m)=>a+m.confirmed,0),'Заявени хранения','check')+'</div>'
        +(!p?notice(empty):'<div class="eh-quick-strip"><button type="button" data-hub-tab="menu">'+icon('table')+' Меню по дни</button><button type="button" class="eh-btn--secondary" data-hub-tab="shopping">'+icon('basket')+' Списък за пазаруване</button><button type="button" class="eh-btn--secondary" data-hub-tab="budget">'+icon('wallet')+' Бюджет и разплащане</button></div>')
        +groupsHtml,
        revBadge
      );
    }
    if(tab==='menu'){
      const days=[...new Set(data.meals.map(m=>m.day))];if(!days.includes(selectedDay))selectedDay=days[0];
      const dayCounts=new Map(days.map(d=>[d,data.meals.filter(m=>m.day===d).length]));
      const dayMeals=data.meals.filter(m=>m.day===selectedDay);
      return card('Меню по дни',
        '<div class="event-hub-days" role="group" aria-label="Избор на ден">'+days.map(d=>'<button type="button" data-hub-day="'+e(d)+'" aria-pressed="'+(d===selectedDay)+'">'+e(dateLabel(d))+' <span class="eh-count-pill">'+dayCounts.get(d)+'</span></button>').join('')+'</div>'
        +(!p?notice(empty):'')
        +'<div class="eh-meals-grid">'+dayMeals.map(m=>{
          const planMeal=p?.meals.find(x=>x.id===m.id);
          const food=(planMeal?.recipeIds||[]).map(id=>recipes.get(id)).filter(Boolean);
          return '<article class="event-hub-meal eh-meal-card"><div class="eh-meal-head"><span class="eh-time-chip">'+icon('clock')+' '+e(planMeal?.time||'Час за уточнение')+'</span><div class="eh-meal-stats"><span class="eh-badge eh-badge--neutral">'+e(m.confirmed)+' заявени</span><span class="eh-badge eh-badge--info">'+e(m.children)+' деца</span></div></div><h3>'+e(m.title)+'</h3>'
            +(food.length?'<div class="eh-dish-list">'+food.map(r=>'<button type="button" class="eh-dish-chip" data-open-recipe="'+e(r.id)+'"><span class="eh-dish-name">'+e(r.title)+'</span><span class="eh-dish-meta">'+e(r.ingredients.length)+' съст. · Рецепта →</span></button>').join('')+'</div>':'<p class="eh-muted">Няма избрани рецепти за това хранене.</p>')
            +'</article>';
        }).join('')+'</div>'
        +notice('Кликни върху всяко ястие, за да отвориш точната му рецепта и количества. За редакции използвай „Рецепти“.')
        +menuManagement(menuMeta,preview,role,p),
        p?'<span class="eh-badge eh-badge--neutral">'+e(dateLabel(selectedDay))+' · '+dayMeals.length+' хранения</span>':''
      );
    }
    if(tab==='recipes'){
      if(!p)return card('Рецептурник',notice(empty));
      const mealMap=new Map(data.meals.map(m=>[m.id,shortDay(m.day)+' · '+m.title]));
      const q=recipeQuery.trim().toLowerCase();
      let shown=0;
      const cardsHtml=p.recipes.map(r=>{
        const slotLabel=mealMap.get(r.slot)||'';
        const hay=(r.title+' '+slotLabel+' '+r.ingredients.map(i=>i.title).join(' ')).toLowerCase();
        const hide=(q&&!hay.includes(q))||(recipeMeal&&r.slot!==recipeMeal);
        if(!hide)shown++;
        const isOpen=focusedRecipeId===r.id;
        const revStatus=r.reviewed&&r.instructions
          ?'<span class="eh-badge eh-badge--ok">✓ Прегледана</span>'
          :'<span class="eh-badge eh-badge--warn">Чака преглед</span>';
        return '<details class="eh-recipe-card" data-recipe-card data-recipe-id="'+e(r.id)+'" data-recipe-slot="'+e(r.slot||'')+'" data-recipe-haystack="'+e(hay)+'"'+(isOpen?' open':'')+(hide?' hidden':'')+'>'
          +'<summary class="eh-recipe-summary"><div class="eh-recipe-title-wrap"><strong>'+e(r.title)+'</strong>'+(slotLabel?'<span class="eh-recipe-slot">'+e(slotLabel)+'</span>':'')+'</div><div class="eh-recipe-badges"><span class="eh-badge eh-badge--neutral">'+e(r.ingredients.length)+' съст.</span>'+(r.yield?'<span class="eh-badge eh-badge--info">'+e(r.yield)+'</span>':'')+revStatus+'</div></summary>'
          +'<div class="eh-recipe-body"><div class="eh-recipe-ing"><h4>Съставки (цяла рецепта)</h4><ul class="eh-ing-list">'+r.ingredients.map(i=>'<li><span class="eh-ing-name">'+e(i.title)+'</span><strong class="eh-ing-qty">'+e(qty(i.quantity,i.unit))+'</strong></li>').join('')+'</ul></div><div class="eh-recipe-notes">'+recipeReview(r,role)+'</div></div>'
          +recipeEditor(r,data.meals,role,data.revision)
          +'</details>';
      }).join('');
      const toolbar='<div class="eh-filter-bar eh-recipe-toolbar"><label class="eh-search-field"><span>Търси рецепта или съставка</span><input type="search" data-recipe-search value="'+e(recipeQuery)+'" placeholder="напр. картофи, сарма, баница…"></label><label><span>Хранене</span><select data-recipe-meal><option value="">Всички хранения</option>'+data.meals.map(m=>'<option value="'+e(m.id)+'"'+(m.id===recipeMeal?' selected':'')+'>'+e(shortDay(m.day)+' · '+m.title)+'</option>').join('')+'</select></label><div class="eh-filter-meta"><span data-recipe-count>Показани '+shown+' от '+p.recipes.length+' рецепти</span>'+(recipeQuery||recipeMeal?'<button type="button" class="eh-btn--ghost" data-recipe-clear>Изчисти</button>':'')+'</div></div>';
      return card('Рецептурник',
        notice('Количествата са за цялата планирана рецепта (закръглени нагоре до цяла мерна единица). Индивидуалните режими се проверяват отделно.')
        +toolbar
        +'<p class="eh-empty" data-recipe-empty'+(shown>0?' hidden':'')+'>Няма рецепти, отговарящи на търсенето.</p>'
        +cardsHtml,
        '<span class="eh-badge eh-badge--neutral">'+e(p.recipes.length)+' рецепти</span>'
      );
    }
    if(['shopping','contributions','inventory'].includes(tab))return card(modMeta(tab)[2],shoppingView(shopData,role,tab,shopFilter));
    if(opsTabs.includes(tab)&&tab!=='family')return card(modMeta(tab)[2],opsView(opsData,role,tab,opsFilter));
    if(tab==='budget')return card('Бюджет и разплащане',financeView(financeData,role));
    if(deliveryTabs.includes(tab))return card(modMeta(tab)[2],deliveryView(deliveryData,role,tab));
    if(tab==='family'){
      const isAdmin=role==='admin';
      const statusBadge=isAdmin
        ?'<span class="eh-badge eh-badge--info">'+icon('shield')+' Организатор</span>'
        :data.family?.submitted
          ?'<span class="eh-badge eh-badge--ok">'+icon('check')+' Анкетата е потвърдена</span>'
          :'<span class="eh-badge eh-badge--warn">Анкетата чака потвърждение</span>';
      const coverageHtml=(p?.ownCoverage||[]).length
        ?'<div class="eh-section-block"><h3>Индивидуално меню по членове</h3><div class="eh-stack-list">'+p.ownCoverage.map(m=>'<details class="eh-sub-details"><summary>'+e(m.name)+' <span class="eh-badge eh-badge--neutral">'+m.meals.length+' хранения</span></summary><ul class="eh-ing-list">'+m.meals.map(x=>'<li><span class="eh-ing-name">'+e(data.meals.find(s=>s.id===x.id)?.title||x.id)+'</span><span class="eh-ing-desc">'+e(x.description)+'</span></li>').join('')+'</ul></details>').join('')+'</div></div>'
        :'';
      return card(isAdmin?'Организаторски профил':data.family?.title||'Моето семейство',
        '<div class="eh-profile-banner"><div><p>'+e(isAdmin?'Управляваш всички семейни анкети, одобрения и настройки в организаторския център.':data.family?.submitted?'Данните и предпочитанията на семейството са потвърдени и включени в плана.':'Анкетата все още не е потвърдена — завърши я, за да се включат вашите предпочитания.')+'</p></div><a class="event-hub-link" href="'+surveyUrl+'">'+(isAdmin?'Към Организатор →':'Преглед и редакция на анкетата →')+'</a></div>'
        +coverageHtml
        +opsView(opsData,role,tab,opsFilter),
        statusBadge
      );
    }
    return card(modMeta(tab)?.[2]||'Подготовка',notice(next));
  }

  function render(focus=false){
    if(!instance.alive())return;
    const body=loading?'<p role="status">Зарежда се…</p>':error?'<p role="alert">'+e(error.message)+'</p><div class="eh-form-actions"><button data-hub-action="reload" type="button">Опитай отново</button>'+ (error.status===401?'<a class="event-hub-link" href="'+(role==='admin'?'/api/auth/google':'/#survey')+'">'+(role==='admin'?'Вход с Google':'Към семейния вход')+'</a>':'')+'</div>':view();
    const inboxCount=unread===null?'':' ('+e(unread)+')';
    const navHtml=data&&!error?'<div class="event-hub-nav-wrap"><nav aria-label="Организационни модули" class="event-hub-nav">'+modules.map(([id,shortLbl,,ic])=>{
      const lbl=id==='family'&&role==='admin'?'Профил':shortLbl;
      const badge=id==='inbox'&&unread>0?'<span class="eh-tab-badge">'+e(unread)+'</span>':'';
      return '<button type="button" data-hub-tab="'+id+'" aria-pressed="'+(tab===id)+'">'+icon(ic)+'<span>'+e(lbl)+'</span>'+badge+'</button>';
    }).join('')+'</nav></div>':'';
    const toolsHtml=data&&!error?'<div class="event-hub-tools"><button type="button" data-hub-tab="inbox" data-inbox-bell aria-label="Известия'+(unread===null?'':', непрочетени '+unread)+'">'+icon('bell')+'<span>Известия'+inboxCount+'</span></button><button type="button" data-hub-action="reload">'+icon('refresh')+'<span>Обнови</span></button>'+(role==='guest'?'<button type="button" data-hub-action="logout">'+icon('logout')+'<span>Изход</span></button>':'')+'</div>':'';
    app.innerHTML='<main class="event-hub"><div class="event-hub-masthead"><header class="event-hub-top"><a class="event-hub-brand" href="/">'+icon('cabin')+'<span>Троян <b>2027</b></span></a><div class="event-hub-top-links"><a href="/#villa">Вилата</a><a href="/#program">Програма</a><a class="event-hub-top-cta" href="'+surveyUrl+'">'+(role==='admin'?'Организатор':'Анкета')+'</a></div></header><section class="event-hub-hero"><div class="event-hub-hero-copy"><p class="event-hub-kicker">'+icon('calendar')+' 31 дек – 3 яну · 3 нощувки · Троян</p><h1 tabindex="-1">Организация на <em>празника.</em></h1><p class="event-hub-sub">'+e(data?.family?.title||(role==='admin'?'Организаторски център':'Общ семеен център'))+'</p></div>'+toolsHtml+'</section></div>'+navHtml+'<section class="event-hub-body">'+(menuMessage?'<p role="status">'+e(menuMessage)+'</p>':'')+(data?.plan?.coverageReviewRequired?notice('Индивидуалните порции и режими изискват проверка. Ако анкетата или семейството са променени, старото индивидуално меню не се показва.'):'' )+(data?.plan?.unreviewedRecipes?notice('Рецепти с непубликувани инструкции: '+data.plan.unreviewedRecipes+'. Проверете съставките и хранителните режими.'):'' )+body+'</section></main>';
    if(focus)app.querySelector('.event-hub h1')?.focus({preventScroll:true});
    const activeTabBtn=app.querySelector('.event-hub-nav [aria-pressed="true"]');
    if(activeTabBtn&&typeof activeTabBtn.scrollIntoView==='function'){
      try{activeTabBtn.scrollIntoView({behavior:'auto',inline:'center',block:'nearest'});}catch{}
    }
    if(tab==='recipes'&&focusedRecipeId){
      const target=app.querySelector('[data-recipe-id="'+CSS.escape(focusedRecipeId)+'"]');
      if(target)try{target.scrollIntoView({behavior:'smooth',block:'center'});}catch{}
      focusedRecipeId='';
    }
  }

  function switchTab(nextTab,opts={}){
    if(!modules.some(([id])=>id===nextTab))return;
    if(shopBusy||financeBusy||opsBusy||menuBusy||deliveryBusy)return;
    if(menuDirty&&!confirm('Има незаписана редакция на менюто. Да сменя ли модула?'))return;
    menuDirty=false;
    if(deliveryDirty&&!confirm('Има незаписани данни. Да сменя ли модула?'))return;
    deliveryDirty=false;deliveryData=null;
    if(opsDirty&&!confirm('Има незаписани задачи. Да сменя ли модула?'))return;
    opsDirty=false;
    if(financeDirty&&!confirm('Има незаписани финансови данни. Да сменя ли модула?'))return;
    financeDirty=false;
    if(shopDirty&&!confirm('Има незаписани данни. Да сменя ли модула?'))return;
    shopDirty=false;
    tab=nextTab;
    if(opts.recipeId){recipeQuery='';recipeMeal='';focusedRecipeId=opts.recipeId;}
    render();
    if(['shopping','contributions','inventory'].includes(tab)&&!shopData)void loadShop();
    if(tab==='budget')void loadFinance();
    if(opsTabs.includes(tab))void loadOps();
    if(deliveryTabs.includes(tab))void loadDelivery();
    if(!opts.recipeId){
      const h2=app.querySelector('.event-hub-body h2');
      h2?.setAttribute('tabindex','-1');
      h2?.focus({preventScroll:true});
    }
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
  async function refreshInboxBadge(){if(inboxBusy||deliveryBusy||!instance.alive())return;inboxBusy=true;try{const result=await partyApi(role+'/inbox');if(!instance.alive())return;unread=result.unread;const bell=app.querySelector('[data-inbox-bell]');if(bell){bell.innerHTML=icon('bell')+'<span>Известия ('+e(unread)+')</span>';bell.setAttribute('aria-label','Известия, непрочетени '+unread);}const navInbox=app.querySelector('.event-hub-nav [data-hub-tab="inbox"]');if(navInbox){let b=navInbox.querySelector('.eh-tab-badge');if(unread>0){if(!b){b=document.createElement('span');b.className='eh-tab-badge';navInbox.append(b);}b.textContent=String(unread);}else b?.remove();}}catch{/* Other modules remain usable before migration 010. */}finally{inboxBusy=false;}}
  async function loadDelivery(){if(deliveryBusy||deliveryDirty||tab==='exports')return;const selected=tab;deliveryBusy=true;try{const result=await partyApi(role+'/'+({inbox:'inbox',decisions:'decisions',chat:'group-chat'}[selected]));if(instance.alive()&&tab===selected&&!deliveryDirty){deliveryData=result;if(selected==='inbox')unread=result.unread;menuMessage='';}}catch(problem){if(!deliveryDirty){deliveryData=null;menuMessage=problem.message;}}finally{deliveryBusy=false;if(instance.alive()&&tab===selected&&!deliveryDirty)render();}}

  instance.of(app,'click',async event=>{
    const openRec=event.target.closest('button[data-open-recipe]');
    if(openRec&&openRec.closest('.event-hub')){switchTab('recipes',{recipeId:openRec.dataset.openRecipe});return;}
    const recClear=event.target.closest('button[data-recipe-clear]');
    if(recClear&&recClear.closest('.event-hub')){recipeQuery='';recipeMeal='';render();return;}
    const shopQuick=event.target.closest('button[data-shop-mode]');
    if(shopQuick&&shopQuick.closest('.event-hub')){shopFilter={...shopFilter,mode:shopQuick.dataset.shopMode};render();return;}
    const b=event.target.closest('button[data-hub-tab],button[data-hub-day],button[data-hub-action]');
    if(!b||!b.closest('.event-hub'))return;
    if(b.dataset.hubTab&&modules.some(([id])=>id===b.dataset.hubTab)){switchTab(b.dataset.hubTab);return;}
    if(b.dataset.hubDay){if(menuBusy)return;if(menuDirty&&!confirm('Има незаписана редакция. Да сменя ли деня?'))return;menuDirty=false;selectedDay=b.dataset.hubDay;render();[...app.querySelectorAll('[data-hub-day]')].find(x=>x.dataset.hubDay===selectedDay)?.focus();return;}
    if(b.dataset.hubAction==='menu-meta'){if(menuBusy)return;if(menuDirty&&!confirm('Има незаписана редакция. Да обновя ли предложенията?'))return;menuDirty=false;menuBusy=true;try{menuMeta=await partyApi(role==='admin'?'admin/menu-versions':'guest/menu-requests');menuMessage='';}catch(problem){menuMessage=problem.message;}finally{menuBusy=false;render();}return;}
    if(b.dataset.hubAction==='shop-load')return loadShop();
    if(b.dataset.hubAction==='finance-load')return loadFinance();
    if(b.dataset.hubAction==='ops-load')return loadOps();
    if(b.dataset.hubAction==='delivery-load')return loadDelivery();
    if(b.dataset.hubAction==='reload'){if(financeBusy||opsBusy||menuBusy||shopBusy||deliveryBusy)return;if(menuDirty&&!confirm('Има незаписана редакция на менюто. Да обновя ли?'))return;menuDirty=false;if(deliveryDirty&&!confirm('Има незаписани данни. Да обновя ли?'))return;deliveryDirty=false;deliveryData=null;if(opsDirty&&!confirm('Има незаписани задачи. Да обновя ли?'))return;opsDirty=false;opsData=null;if(financeDirty&&!confirm('Има незаписани финансови данни. Да обновя ли?'))return;financeDirty=false;financeData=null;if(shopDirty&&!confirm('Има незаписани данни. Да обновя ли?'))return;shopDirty=false;menuMeta=null;preview=null;shopData=null;await load();if(['shopping','contributions','inventory'].includes(tab))return loadShop();if(tab==='budget')return loadFinance();if(opsTabs.includes(tab))return loadOps();if(deliveryTabs.includes(tab))return loadDelivery();return;}
    if(b.dataset.hubAction==='logout'&&role==='guest'){if(menuBusy||shopBusy||financeBusy||opsBusy||deliveryBusy)return;if((menuDirty||shopDirty||financeDirty||opsDirty||deliveryDirty)&&!confirm('Има незаписани данни. Да изляза ли?'))return;b.disabled=true;try{await partyApi('guest/leave',{});if(instance.alive())onHome();}catch(problem){if(instance.alive()){error=problem;data=null;render();}}}
  });

  instance.of(app,'input',event=>{
    if(event.target.matches('[data-recipe-search]')){recipeQuery=event.target.value;applyRecipeFilterDOM();return;}
    if(event.target.closest('form[data-menu-action]'))menuDirty=true;
    if(event.target.closest('form[data-finance-action]'))financeDirty=true;
    if(event.target.closest('form[data-ops-action]'))opsDirty=true;
    if(event.target.closest('form[data-delivery-action]'))deliveryDirty=true;
    if(event.target.closest('form[data-shopping-action]'))shopDirty=true;
  });
  instance.of(app,'change',event=>{
    if(event.target.matches('[data-recipe-meal]')){recipeMeal=event.target.value;applyRecipeFilterDOM();return;}
  });

  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-menu-action]');if(!form)return;event.preventDefault();if(menuBusy)return;menuBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await menuAction(role,form);if(!instance.alive())return;menuDirty=false;if(form.dataset.menuAction==='preview'){preview=result;menuMessage='Версията е заредена.';render();}else{menuMeta=null;preview=null;shopData=null;financeData=null;opsData=null;menuMessage='Промяната е записана.';await load();}}catch(problem){menuDirty=true;let msg=form.querySelector('[data-menu-error]');if(!msg){msg=document.createElement('p');msg.dataset.menuError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{menuBusy=false;button.disabled=false;}});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-shopping-action]');if(!form)return;event.preventDefault();if(shopBusy||menuBusy)return;shopBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await shoppingAction(role,form);if(!instance.alive())return;if(result.filter){shopFilter=result.filter;shopDirty=false;render();}else{shopData=await partyApi(role+'/shopping-center');shopDirty=false;menuMessage='Записано.';if(instance.alive())render();}}catch(problem){menuMessage=problem.message;let msg=form.querySelector('[data-shop-error]');if(!msg){msg=document.createElement('p');msg.dataset.shopError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{shopBusy=false;button.disabled=false;}});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-finance-action]');if(!form)return;event.preventDefault();if(financeBusy)return;financeBusy=true;const button=form.querySelector('button');button.disabled=true;try{await financeAction(role,form,financeData);if(!instance.alive())return;financeDirty=false;financeData=await partyApi(role+'/finance-center');menuMessage='Финансовият запис е запазен.';if(instance.alive())render();}catch(problem){let msg=form.querySelector('[data-finance-error]');if(!msg){msg=document.createElement('p');msg.dataset.financeError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{financeBusy=false;button.disabled=false;}});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-ops-action]');if(!form)return;event.preventDefault();if(opsBusy)return;opsBusy=true;const button=form.querySelector('button');button.disabled=true;try{const result=await opsAction(role,form,opsData);if(!instance.alive())return;if(result.filter)opsFilter=result.filter;else{opsData=await partyApi(role+'/ops-center');menuMessage='Запазено.';}opsDirty=false;render();}catch(problem){let msg=form.querySelector('[data-ops-error]');if(!msg){msg=document.createElement('p');msg.dataset.opsError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{opsBusy=false;button.disabled=false;}});
  instance.of(app,'submit',async event=>{const form=event.target.closest('form[data-delivery-action]');if(!form)return;event.preventDefault();if(deliveryBusy)return;deliveryBusy=true;const button=form.querySelector('button');button.disabled=true;try{await deliveryAction(role,form);if(!instance.alive())return;deliveryDirty=false;menuMessage='Запазено.';if(tab==='exports')render();else{deliveryBusy=false;await loadDelivery();}}catch(problem){let msg=form.querySelector('[data-delivery-error]');if(!msg){msg=document.createElement('p');msg.dataset.deliveryError='';msg.setAttribute('role','alert');form.append(msg);}msg.textContent=problem.message;}finally{deliveryBusy=false;button.disabled=false;}});

  // Never poll over a pending form or a hidden page. Explicit reload remains available.
  const refreshTimer=setInterval(()=>{if(!instance.alive())return;if(!document.hidden&&data&&!error&&!deliveryBusy)void refreshInboxBadge();const editing=app.querySelector('.event-shop-item details[open], .event-hub-meal details[open], form[data-shopping-action] :focus');if(!document.hidden&&['shopping','inventory','contributions'].includes(tab)&&!shopBusy&&!menuBusy&&!shopDirty&&!editing)void loadShop();},30000);
  const dispose=instance.dispose.bind(instance);instance.dispose=()=>{clearInterval(refreshTimer);dispose();};
  load();return instance;
}
