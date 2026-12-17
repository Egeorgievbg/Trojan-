import {readFile, writeFile} from 'node:fs/promises';

const date = '17.12.2026';
const menuPath = 'public/menu/index.html';
const proofPath = 'public/menu/budget-proof.json';
const csvPath = 'public/menu/budget-estimate.csv';

const html = await readFile(menuPath, 'utf8');
const match = html.match(/(<script type="application\/json" id="plan-data">)([\s\S]*?)(<\/script>)/);
if (!match) throw new Error('plan-data is missing');
const data = JSON.parse(match[2]);

const notes = {
 '31-snack:fruit':'Измий плодовете, нарежи ги непосредствено преди сервиране и отдели костилките.',
 '31-dinner:chicken-skewers':'Мариновай пилето с олио и подправки; редувай го с лук и чушки на шишовете и изпечи докрай.',
 '31-dinner:pork-neck':'Общо 2 kg за двете вечери по заявка на организатора: по 1 kg за всяка скара. Нарежи, овкуси и изпечи.',
 '31-dinner:kebapche':'Поднеси кебапчетата като избор от смесената скара; общата грамажност е допълнение към пилето и свинския врат.',
 '31-dinner:snezhanka':'Отцеди краставичките, нарежи ситно и смеси с киселото мляко, орехите, чесъна и копъра. Охлади.',
 '31-dinner:ruska':'Свари и охлади картофите, морковите и яйцата; нарежи със сварената наденица и киселите краставички, добави граха и майонезата.',
 '31-dinner:grilled-veg':'Нарежи зеленчуците на едро, овкуси с олио и общата смес от подправки и изпечи на грил.',
 '31-dinner:potatoes':'Нарежи картофите на едро, разбъркай с олиото и подправките и печи до златисто.',
 '31-dinner:fruit':'Измий и поднеси като свеж избор след основното.',
 '31-dinner:lokum-banitsa':'Нареди корите с локум, намажи с олио и изпечи; сиропирай леко със захарта и вода.',
 '31-dinner:fortune-banitsa':'Разбий яйцата с киселото мляко и сиренето, постави плънката между корите, добави отделно опакованите късмети след печене.',
 '01-breakfast:pancakes':'Разбий яйцата с млякото, брашното и малко захар; изпържи тънки палачинки и поднеси с плод.',
 '01-breakfast:fruit':'Измий и поднеси сезонен плод към закуската.',
 '01-lunch:chicken-soup':'Свари пилето със зеленчуците; добави фидето към края и магданоза преди сервиране.',
 '01-snack-proposed:fruit':'Измий, нарежи и поднеси плод за следобедната закуска.',
 '01-snack-proposed:cookies':'Разбъркай брашното, захарта, маслото и яйцата; оформи около 28 малки сладки и изпечи.',
 '01-dinner:chicken-rice':'Задуши лука и моркова, добави ориза и пилето, налей бульон и печи до готовност.',
 '01-dinner:potatoes':'Нарежи картофите, овкуси с олио и подправки и изпечи като гарнитура.',
 '02-breakfast:cheese-banitsa':'Разбъркай яйцата, сиренето и киселото мляко; разпредели между корите и изпечи.',
 '02-lunch:pasta':'Свари пастата; задуши лука, добави доматения сос и овкуси с риган и чесън.',
 '02-lunch:grilled-veg':'Нарежи зеленчуците на едро, овкуси и изпечи на грил като гарнитура.',
 '02-snack-proposed:yogurt-fruit':'Разпредели киселото мляко и плодовете в купички непосредствено преди сервиране.',
 '02-dinner:kyufte':'Омеси каймата с лука, яйцето, галетата и магданоза; оформи кюфтета и изпечи на скара.',
 '02-dinner:chicken-skewers':'Мариновай пилето, редувай го с лук и чушки и изпечи докрай.',
 '02-dinner:potatoes':'Нарежи картофите, овкуси и изпечи като гарнитура към смесената скара.',
 '02-dinner:snezhanka':'Смеси охладеното кисело мляко с краставички, орехи, чесън и копър.',
 '03-breakfast:pancakes':'Разбий яйцата с млякото и брашното; изпържи втората партида за заминаването.',
 '31-snack:lyutenitsa':'Поднеси питката, луканката и сиренето като отделни хапки, с лютеница за намазване; не прави сандвичи със сирене.',
 '02-dinner:pork-neck':'По 1 kg свински врат за тази вечер; общо 2 kg за двете скари.',
 '01-breakfast:eggs':'Свари или изпържи яйцата и поднеси с хляб и масло като солен избор редом с палачинките.'
};
const ingredientSets = {
 '31-dinner:kebapche': [['Кайма',500,'g']],
 '31-dinner:snezhanka': [['Орехи',50,'g'],['Кисело мляко',1000,'g'],['Кисели краставички',250,'g'],['Чесън',20,'g'],['Копър',15,'g']],
 '31-dinner:ruska': [['Грах',250,'g'],['Картофи',900,'g'],['Майонеза',300,'g'],['Кисели краставички',300,'g'],['Моркови',200,'g'],['Варена наденица за руска салата',250,'g'],['Яйца',3,'бр']],
 '31-dinner:grilled-veg': [['Гъби',400,'g'],['Тиквички',400,'g'],['Олио',60,'ml'],['Чушки',600,'g']],
 '31-dinner:potatoes': [['Картофи',1800,'g'],['Олио',100,'ml']],
 '31-dinner:fortune-banitsa': [['Кори за баница',500,'g'],['Сирене',350,'g'],['Яйца',4,'бр'],['Кисело мляко',200,'g'],['Олио',50,'ml'],['Сода бикарбонат',5,'g']],
 '01-breakfast:pancakes': [['Яйца',7,'бр'],['Мляко',1667,'ml'],['Олио',60,'ml'],['Брашно',774,'g'],['Захар',100,'g']],
 '01-lunch:chicken-soup': [['Лук',298,'g'],['Пилешко месо',1190,'g'],['Картофи',1071,'g'],['Моркови',536,'g'],['Фиде',180,'g'],['Магданоз',20,'g']],
 '01-snack-proposed:fruit': [['Сезонни плодове',1400,'g']],
 '01-snack-proposed:cookies': [['Брашно',400,'g'],['Захар',150,'g'],['Масло',200,'g'],['Яйца',2,'бр']],
 '01-dinner:chicken-rice': [['Моркови',200,'g'],['Ориз',600,'g'],['Пилешко месо',1360,'g'],['Лук',150,'g'],['Олио',50,'ml']],
 '01-dinner:potatoes': [['Картофи',1600,'g'],['Олио',90,'ml']],
 '02-breakfast:cheese-banitsa': [['Яйца',6,'бр'],['Олио',143,'ml'],['Кисело мляко',595,'g'],['Сирене',714,'g'],['Кори за баница',952,'g']],
 '02-lunch:pasta': [['Доматен сос',1785,'g'],['Паста',1190,'g'],['Лук',150,'g'],['Олио',40,'ml']],
 '02-lunch:grilled-veg': [['Гъби',400,'g'],['Тиквички',400,'g'],['Олио',60,'ml'],['Чушки',600,'g']],
 '02-snack-proposed:yogurt-fruit': [['Кисело мляко',1400,'g'],['Сезонни плодове',700,'g']],
 '02-dinner:kyufte': [['Кайма',1400,'g'],['Лук',250,'g'],['Галета',100,'g'],['Яйца',1,'бр'],['Магданоз',20,'g']],
 '02-dinner:potatoes': [['Картофи',1800,'g'],['Олио',100,'ml']],
 '03-breakfast:pancakes': [['Яйца',7,'бр'],['Мляко',1667,'ml'],['Олио',60,'ml'],['Брашно',774,'g'],['Захар',100,'g']],
 '31-snack:lyutenitsa': [['Хляб / питка',1200,'g'],['Луканка',700,'g'],['Лютеница',500,'g'],['Сирене',400,'g']],
 '02-dinner:pork-neck': [['Свински врат',1000,'g'],['Олио',40,'ml']],
 '01-breakfast:eggs': [['Яйца',14,'бр'],['Хляб',700,'g'],['Масло',200,'g']]
};
for (const dish of data.dishes) {
  dish.portionPending = false;
  dish.portionText = 'Работна рецептурна партида за 14 гости; сервира се като част от общото меню.';
  if (notes[dish.id]) dish.cookingNote = notes[dish.id];
  else dish.cookingNote = 'Приготви по домашен начин. Количествата са за една партида за 14 души и вече са обединени веднъж в общия списък.';
  if (ingredientSets[dish.id]) {
    dish.ingredients = ingredientSets[dish.id].map(([title,quantity,unit])=>({title,quantity,unit}));
  }
}
const proposalText = {
 '31-dinner:fortune-banitsa': 'Редакторско предложение за новогодишната трапеза; рецептата е класическа баница със сирене и късмети, не отчетен глас.',
 '01-snack-proposed:fruit': 'Следобедно предложение: сезонен плод за разнообразие на детските и общите закуски.',
 '01-snack-proposed:cookies': 'Редакторско предложение; домашни сладки са получили 3 от 4 гласа в категорията десерти.',
 '02-snack-proposed:yogurt-fruit': 'Редакторско предложение за лека следобедна закуска; има 1 от 4 гласа за кисело мляко с плодове.',
 '02-dinner:kyufte': 'Гласуван избор: кюфтета на скара са подкрепени от 3 от 4 семейства.',
 '31-snack:lyutenitsa': 'Редакторско предложение за добре дошли според предпочитанието на организатора: питка, луканка, сирене и лютеница се сервират отделно като плато, не като сандвичи. Съобразено със сродните гласове за луканка и сирена (3/4) и лютеница с хляб (1/4).',
 '01-breakfast:eggs': 'Гласуван избор: яйца за закуска са подкрепени от 3 от 4 семейства; поднасят се като солена алтернатива на палачинките.'
};
for (const dish of data.dishes) if (proposalText[dish.id]) dish.description = proposalText[dish.id];
const welcomeDish=data.dishes.find(dish=>dish.id==='31-snack:lyutenitsa');
if (welcomeDish) welcomeDish.title='Балканско плато: питка, луканка, сирене и лютеница';

for (const meal of data.meals) {
  meal.portionPending = false;
  meal.portions = 14;
  meal.serviceType = 'Общо хранене';
  meal.portionText = 'Общо сервиране за 14 гости: 8 възрастни и 6 деца.';
}

const aliases = {
 'Свински врат':'Свински врат на скара',
 'Кайма':'Кайма / кебапчета',
 'Мляко':'Прясно мляко',
 'Хляб / питка':'Хляб',
 'Луканка':'Мезе / луканка / пастърма'
};
const customCatalog = {
 'Лютеница': {unit:'kg',pack:0.68,price:279,category:'Храна',note:'Планова цена за буркан 680 g; няма активна съответстваща оферта.'},
 'Варена наденица за руска салата': {unit:'kg',pack:0.3,price:299,category:'Храна',note:'Планова цена за 300 g; няма активна съответстваща оферта.'},
 'Фиде': {unit:'kg',pack:0.4,price:89,category:'Храна',note:'Планова цена за пакет 400 g; няма активна съответстваща оферта.'},
 'Галета': {unit:'kg',pack:0.4,price:89,category:'Храна',note:'Планова цена за пакет 400 g; няма активна съответстваща оферта.'},
 'Магданоз': {unit:'kg',pack:0.05,price:79,category:'Храна',note:'Планова цена за една връзка; няма активна съответстваща оферта.'},
 'Копър': {unit:'kg',pack:0.03,price:79,category:'Храна',note:'Планова цена за една връзка; няма активна съответстваща оферта.'},
 'Чесън': {unit:'kg',pack:0.15,price:129,category:'Храна',note:'Планова цена за пакет/няколко глави; няма активна съответстваща оферта.'},
 'Сода бикарбонат': {unit:'kg',pack:0.1,price:79,category:'Храна',note:'Планова цена за пакет 100 g; няма активна съответстваща оферта.'}
};
const offerText = await readFile('public/offers.js','utf8');
const productLiteral = offerText.match(/const products=(.*?);\nconst \$=/s);
if (!productLiteral) throw new Error('Product catalogue in offers.js could not be read');
const products = new Function('return ('+productLiteral[1]+')')();
const productByName = new Map(products.map(row=>[row[0],row]));

function asProductUnit(quantity, sourceUnit, targetUnit) {
  if (sourceUnit===targetUnit) return quantity;
  if (sourceUnit==='g' && targetUnit==='kg') return quantity/1000;
  if (sourceUnit==='ml' && targetUnit==='l') return quantity/1000;
  if ((sourceUnit==='бр'||sourceUnit==='бр.') && (targetUnit==='бр'||targetUnit==='бр.')) return quantity;
  throw new Error('Unit mismatch: '+quantity+' '+sourceUnit+' cannot be measured in '+targetUnit);
}
function rangeDates(text) {
  const m=String(text).match(/^(\d+)–(\d+)\.(\d+)$/);
  if (!m) return null;
  return {start:20261200+Number(m[1]),end:20261200+Number(m[2]),display:text+'.2026'};
}
function choosePrice(product, need) {
  const unit=product[2];
  const options=[];
  const seen=new Set();
  for (const offer of product.slice(6).filter(Boolean)) {
    const [store,size,cents,dates,url,page,note]=offer;
    const dateRange=rangeDates(dates);
    if (!dateRange || !(dateRange.start<=20261217 && 20261217<=dateRange.end)) continue;
    const key=[store,size,cents,dates,url].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    let count=0,purchaseQuantity=0,total=0;
    if (Number(size)>0) {
      count=Math.ceil(need/Number(size)-1e-9);
      purchaseQuantity=count*Number(size);
      total=count*Number(cents);
    } else {
      purchaseQuantity=unit==='бр.'?Math.ceil(need):Math.ceil(need*10-1e-9)/10;
      total=Math.round(purchaseQuantity*Number(cents));
    }
    options.push({type:'offer',store,packageCount:count||null,packageSize:Number(size)||null,purchaseQuantity,priceCents:total,url,page,validity:dateRange.display,conditions:note||'Цена от брошурата; провери наличност и условия.'});
  }
  if (options.length) return options.sort((a,b)=>a.priceCents-b.priceCents||a.validity.localeCompare(b.validity))[0];
  const packSize=Number(product[1]),packPrice=Number(product[3]);
  const count=Math.ceil(need/packSize-1e-9);
  return {type:'plan',store:'Планова цена · референтен каталог',packageCount:count,packageSize:packSize,purchaseQuantity:count*packSize,priceCents:count*packPrice,url:'/offers.html#flyers',page:'Планова цена',validity:'Няма активна оферта',conditions:'Няма съответстваща активна оферта. Планова каталожна цена, проверена '+date+'; цената за Нова година не е потвърдена.'};
}
function customPrice(name, need, unit) {
  const spec=customCatalog[name];
  if (!spec) throw new Error('Missing plan price for '+name);
  const packSize=spec.pack;
  const count=Math.ceil(need/packSize-1e-9);
  return {type:'plan',store:'Планова цена · референтен каталог',packageCount:count,packageSize:packSize,purchaseQuantity:count*packSize,priceCents:count*spec.price,url:'/offers.html#flyers',page:'Планова цена',validity:'Няма активна оферта',conditions:spec.note+' Проверено '+date+'; цената за Нова година не е потвърдена.'};
}
function catalogFor(name) {
  const key=aliases[name]||name;
  if (customCatalog[key]) return {custom:customCatalog[key],catalogKey:key};
  const row=productByName.get(key);
  if (row) return {product:row,catalogKey:key};
  throw new Error('No price match for ingredient '+name+' ('+key+')');
}
const grouped=new Map();
for (const dish of data.dishes) {
  for (const ingredient of dish.ingredients||[]) {
    if (!Number.isFinite(ingredient.quantity) || !ingredient.unit) throw new Error('Unquantified recipe ingredient: '+dish.id+' / '+ingredient.title);
    const display=aliases[ingredient.title]||ingredient.title;
    const key=display+'|'+ingredient.unit;
    if (!grouped.has(key)) grouped.set(key,{name:display,sourceName:ingredient.title,unit:ingredient.unit,quantity:0,recipeIds:[],uses:[]});
    const group=grouped.get(key);
    group.quantity+=ingredient.quantity;
    if (!group.recipeIds.includes(dish.id)) group.recipeIds.push(dish.id);
    if (!group.uses.includes(dish.title)) group.uses.push(dish.title);
  }
}
function itemFromGroup(group) {
  const spec=catalogFor(group.sourceName);
  const unit=spec.product?spec.product[2]:spec.custom.unit;
  const needed=asProductUnit(group.quantity,group.unit,unit);
  const chosen=spec.product?choosePrice(spec.product,needed):customPrice(group.name,needed,unit);
  const category=spec.product?spec.product[5]:spec.custom.category;
  const remaining=Math.max(0,chosen.purchaseQuantity-needed);
  const useNote='Включено в рецептите: '+group.uses.join(', ')+'.';
  return {name:group.name,category,requiredQuantity:Number(group.quantity.toFixed(3)),requiredUnit:group.unit,purchaseQuantity:Number(chosen.purchaseQuantity.toFixed(3)),purchaseUnit:unit,packageCount:chosen.packageCount,packageSize:chosen.packageSize,priceCents:chosen.priceCents,priceType:chosen.type,store:chosen.store,checkedAt:date,validity:chosen.validity,url:chosen.url,page:chosen.page,conditions:[chosen.conditions,useNote,chosen.type==='offer'?'Проверено '+date+'; офертата не е гарантирана за новогодишните дати.':''].filter(Boolean).join(' '),remainingQuantity:Number(remaining.toFixed(3)),recipeIds:group.recipeIds};
}
const recipeItems=[...grouped.values()].map(itemFromGroup);

function standalone(name,category,requiredQuantity,requiredUnit,packageSize,purchaseUnit,priceCents,details={}) {
  const packageCount=Math.ceil(requiredQuantity/packageSize-1e-9);
  const purchaseQuantity=packageCount*packageSize;
  return {name,category,requiredQuantity,requiredUnit,purchaseQuantity,purchaseUnit,packageCount,packageSize,priceCents:packageCount*priceCents,priceType:details.priceType||'plan',store:details.store||'Планова цена · референтен каталог',checkedAt:date,validity:details.validity||'Няма активна оферта',url:details.url||'/offers.html#flyers',page:details.page||'Планова цена',conditions:(details.conditions||'Планова цена, проверена '+date+'; не е оферта за Нова година.')+(details.note?' '+details.note:''),remainingQuantity:Number(Math.max(0,purchaseQuantity-requiredQuantity).toFixed(3)),recipeIds:details.recipeIds||[]};
}
const extraItems = [
  itemFromGroup({name:'Питейна вода',sourceName:'Питейна вода',unit:'l',quantity:84,recipeIds:[],uses:['Напитки за събирането']}),
  itemFromGroup({name:'Плодов сок',sourceName:'Сок',unit:'l',quantity:12,recipeIds:[],uses:['Напитки за събирането']}),
  itemFromGroup({name:'Безалкохолни напитки',sourceName:'Безалкохолни напитки',unit:'l',quantity:8,recipeIds:[],uses:['Напитки за събирането']}),
  itemFromGroup({name:'Кафе',sourceName:'Кафе',unit:'kg',quantity:0.5,recipeIds:[],uses:['Напитки за събирането']}),
  standalone('Пенлив сок за наздравица','Напитки',2,'бутилка × 0,75 l',1,'бутилка × 0,75 l',199,{conditions:'Редакторско предложение, съобразено с 1 от 4 гласа; две бутилки за наздравицата, подходящи за деца.'}),
  standalone('Чай','Напитки',1,'кутия',1,'кутия',249,{conditions:'Планова цена за кутия чай; няма активна съответстваща оферта.'}),
  standalone('Какао','Напитки',0.5,'kg',0.5,'kg',329,{conditions:'Планова цена за пакет какао 500 g; няма активна съответстваща оферта.'}),
  standalone('Сол, подправки, чесън, оцет и подправки за печене','Общи консумативи',1,'набор',1,'набор',1200,{conditions:'Планов общ набор за сол, черен пипер, червен пипер, кимион, риган, сода, ванилия и оцет; проверено '+date+'.'}),
  standalone('Салфетки, торби, фолио и препарат','Общи консумативи',1,'набор',1,'набор',1500,{conditions:'Планов комплект за общата къща; проверено '+date+'.'})
];
// Individual preference choices for adults only; never included in the shared-food subtotal.
const alcoholItems = [
 {name:'Бира · само за възрастни',category:'Алкохол по избор',requiredQuantity:12,requiredUnit:'кен × 0,5 l',purchaseQuantity:12,purchaseUnit:'кен × 0,5 l',packageCount:1,packageSize:12,priceCents:649,priceType:'offer',store:'BILLA',checkedAt:date,validity:'17–22.12.2026',url:'https://view.publitas.com/billa-bulgaria/bg_weekly_digital_leaflet_17-12-22-12-2026_cw51_web/page/1',page:'Стр. 1',conditions:'Пакет 12 кена × 500 ml. Само за възрастни; офертата изтича преди Нова година.',remainingQuantity:0,recipeIds:[],optional:true},
 {name:'Бяло вино · само за възрастни',category:'Алкохол по избор',requiredQuantity:4,requiredUnit:'бутилка × 0,75 l',purchaseQuantity:4,purchaseUnit:'бутилка × 0,75 l',packageCount:4,packageSize:1,priceCents:1996,priceType:'offer',store:'BILLA',checkedAt:date,validity:'17–22.12.2026',url:'https://view.publitas.com/billa-bulgaria/bg_weekly_digital_leaflet_17-12-22-12-2026_cw51_web/page/5',page:'Стр. 5',conditions:'4 бутилки × 750 ml. Само за възрастни; офертата изтича преди Нова година.',remainingQuantity:0,recipeIds:[],optional:true},
 {name:'Гроздова ракия · само за възрастни',category:'Алкохол по избор',requiredQuantity:1,requiredUnit:'l',purchaseQuantity:1, purchaseUnit:'l',packageCount:1,packageSize:1,priceCents:869,priceType:'offer',store:'BILLA',checkedAt:date,validity:'17–22.12.2026',url:'https://view.publitas.com/billa-bulgaria/bg_weekly_digital_leaflet_17-12-22-12-2026_cw51_web/page/3',page:'Стр. 3',conditions:'Бутилка 1 l. Само за възрастни; офертата изтича преди Нова година.',remainingQuantity:0,recipeIds:[],optional:true}
];
const allItems=[...recipeItems,...extraItems,...alcoholItems].sort((a,b)=>a.category.localeCompare(b.category,'bg')||a.name.localeCompare(b.name,'bg'));
const included=allItems.filter(item=>item.category!=='Алкохол по избор');
const sum=items=>items.reduce((acc,item)=>acc+item.priceCents,0);
const foodSubtotal=sum(included.filter(item=>['Храна','Празнична трапеза'].includes(item.category)));
const drinkSubtotal=sum(included.filter(item=>item.category==='Напитки'));
const supplySubtotal=sum(included.filter(item=>item.category==='Общи консумативи'));
const subtotalCents=sum(included);
const reserveCents=Math.ceil((subtotalCents+subtotalCents*0.1)/4)*4-subtotalCents;
const totalCents=subtotalCents+reserveCents;
const familyShare=totalCents/4;
data.items=allItems;
data.budget={...data.budget,status:'estimated',checkedAt:'2026-12-17',guests:14,adults:8,children:6,households:4,menuSlots:9,afternoonSnackIdeas:2,pendingDishIds:[],pendingDishCount:0,previousEstimateStatus:'withdrawn',previousEstimateReason:'Предишната сума покриваше само част от съставките. Тази сметка обединява всички рецепти, напитките и консумативите за 14 гости.',foodSubtotalCents:foodSubtotal,drinkSubtotalCents:drinkSubtotal,supplySubtotalCents:supplySubtotal,subtotalCents,reservePercent:10,reserveCents,totalCents,familyShareCents:familyShare,familySharesCents:[familyShare,familyShare,familyShare,familyShare],optionalAlcoholCents:sum(alcoholItems),noContributionsDeducted:true,priceBasis:'Планова сметка по цени проверени на 17.12.2026. Седмичните оферти са показани със срок и не са цени за 31.12.2026–03.01.2027.'};
data.scenarios=[{title:'Пилешки хапки за деца · по избор и като замяна',maximumKg:2.7,packageCount:3,packageSizeKg:1,priceCents:837,store:'Kaufland',validity:'14–20.12.2026',url:'https://assets.leaflets.schwarz/leaflets/pdfs/01a22d7d-3979-7c90-8abd-6d27f639c484/Kaufland-14-12-2026-20-12-2026-00.pdf#page=50',page:'Стр. 50',includedInSubtotal:false,note:'Максимум 6 деца × 150 g × 3 вечери = 2,7 kg; реалното количество се определя от индивидуалния избор. Ако се вземат хапки, те заместват детската порция от основното, не са допълнително ястие.'}];
data.pendingSections=[];
data.approvalStatus='approved';
data.approvalScope='Одобреното меню е изчислено за 14 гости: 8 възрастни и 6 деца. Включени са 9 общи сервирания и 2 следобедни закуски; алкохолът и пилешките хапки са отделни опции.';
data.itemsArePlanningEstimate=true;
let updatedHtml=html.slice(0,match.index+match[1].length)+JSON.stringify(data)+html.slice(match.index+match[1].length+match[2].length);
updatedHtml=updatedHtml.replace('Питка/хляб с луканка и лютеница','Балканско плато: питка, луканка, сирене и лютеница').replace('Редакторско предложение, порциите не са уточнени: Питка или хляб с луканка и лютеница','Редакторско плато за добре дошли: питка, луканка, сирене и лютеница');
updatedHtml=updatedHtml.replace('Менюто е одобрено за планиране. Деветте планирани сервирания — посрещането, закуските, обедите и вечерите — са общи. Броят гости и порциите се сверяват преди пазаруване. Гласовете са показани под ястията; редакторските предложения са обозначени.','Менюто е одобрено за 14 гости: 8 възрастни и 6 деца. Деветте планирани сервирания са общи; двете следобедни закуски са отделни предложения. Гласуваните избори, редакторските предложения и непотвърдените идеи са обозначени.');
updatedHtml=updatedHtml.replace('Броят гости и всички рецептурни количества се проверяват наново. Предишната сметка е изтеглена и не трябва да се ползва за покупка.','Рецептурите и порциите са изчислени за 14 гости. Съставките са обединени веднъж в общия списък; новогодишните цени на офертите не са потвърдени.');
updatedHtml=updatedHtml.replace('Идея · порциите не са уточнени','Непотвърдена идея · рецептура за 14').replace('Порциите и количествата не са уточнени','Рецептура за 14 · редакторско предложение').replace('Редакторско предложение · порциите не са уточнени','Редакторско предложение · рецептура за 14').replace('Рецептата и порциите не са уточнени','Гласуван избор · рецептура за 14');
const pendingLabels = [
 ['Порциите не са уточнени: Солена баница с късмети','Солена баница с късмети · рецептура за 14'],
 ['Предложение за плодове, порциите не са уточнени','Предложение за следобедно плато с плодове'],
 ['Непотвърдена идея за домашни сладки, порциите не са уточнени','Предложение за домашни сладки · около 28 броя'],
 ['Непотвърдена идея за кисело мляко с плодове, порциите не са уточнени','Предложение за кисело мляко с плодове'],
 ['Порциите не са уточнени: Кюфтета на скара','Кюфтета на скара · гласуван избор 3/4'],
 ['Предложение за яйца за закуска, порциите не са уточнени','Яйца за закуска · гласуван избор 3/4']
];
for (const [before,after] of pendingLabels) updatedHtml=updatedHtml.replace(before,after);
const shoppingMarkup = [
 '<section id="shopping" class="section wrap">',
 '<div class="section-header"><div><div class="eyebrow">05 / Списък за пазаруване</div><h2>Планова сметка.<br>Цялата кошница за 14.</h2></div><p>Обединени рецептурни количества за 14 гости: 8 възрастни и 6 деца, 9 общи сервирания и 2 следобедни закуски.</p></div>',
 '<div class="budget-metrics">',
 '<article><span>Храна и празнична трапеза</span><strong id="budget-food"></strong></article>',
 '<article><span>Безалкохолни напитки</span><strong id="budget-drinks"></strong></article>',
 '<article><span>Подправки и консумативи</span><strong id="budget-supplies"></strong></article>',
 '<article><span>Алкохол · по избор</span><strong id="budget-alcohol"></strong></article>',
 '<article><span>Основна сума · без алкохол</span><strong id="budget-subtotal"></strong></article>',
 '<article><span>Резерв · около 10%</span><strong id="budget-reserve"></strong></article>',
 '<article class="budget-metric-total"><span>Общо за основния план</span><strong id="budget-total"></strong></article>',
 '<article><span>Равен дял на семейство · 4 домакинства</span><strong id="family-total"></strong></article>',
 '</div>',
 '<p class="budget-explanation" id="family-detail"></p>',
 '<div class="approval-callout budget-recalculation"><strong>Цените са ориентир към 17.12.2026</strong><span>Всяка активна оферта показва магазина, валидността, условията и оригиналната страница. Тези седмични цени изтичат преди 31 декември и не са гарантирани за Нова година. Плановите цени са отбелязани отделно. Не са приспаднати непотвърдени приноси.</span></div>',
 '<div class="table-tools"><a class="outline-btn" id="download-shopping" href="/menu/budget-estimate.csv" download>Изтегли списъка CSV ↓</a><a class="outline-btn" href="/offers.html#flyers">Отвори брошурите Kaufland · Lidl · METRO · BILLA</a></div>',
 '<h3 class="shopping-heading">Храна, напитки и консумативи</h3><div class="shopping-items" id="shopping-items" aria-live="polite"></div>',
 '<h3 class="shopping-heading">Алкохол по избор · само за възрастни</h3><p class="budget-explanation">Отделно от основната сума и семейния дял.</p><div class="shopping-items" id="alcohol-shopping-items"></div>',
 '<h3 class="shopping-heading">Детски заместител · не е в основната сума</h3><div class="scenario-card" id="nugget-scenario"></div>',
 '<details class="shopping-details"><summary>Как да използваме тази сметка</summary><p>Общо 14 души: 8 възрастни и 6 деца. Менюто е смятано като обща маса; месата на скарата са избори, не по една пълна порция от всеки вид за всеки гост. Пилешките хапки са заместител на избраното детско основно и се купуват само според индивидуалния избор.</p><p>Основната сума включва храна, безалкохолни напитки, подправки и консумативи, плюс около 10% резерв. Алкохолът е опционален и отделен. Семейният дял е разделен поравно между четирите домакинства.</p></details>',
 '</section>'
].join('');
updatedHtml=updatedHtml.replace(/<section id="shopping"[\s\S]*?<\/section>/,shoppingMarkup);
await writeFile(menuPath,updatedHtml);

const proof={approvalStatus:'approved',budgetStatus:'estimated',checkedAt:'2026-12-17',guestCount:14,adultCount:8,childCount:6,households:4,menuSlots:9,afternoonSnackIdeas:2,quantifiedDishes:data.dishes.length,pendingDishCount:0,foodSubtotalCents:foodSubtotal,drinkSubtotalCents:drinkSubtotal,supplySubtotalCents:supplySubtotal,subtotalCents,reservePercent:10,reserveCents,totalCents,familySharesCents:data.budget.familySharesCents,optionalAlcoholCents:sum(alcoholItems),nuggetsScenarioCents:837,noContributionsDeducted:true,priceBasis:data.budget.priceBasis,previousEstimateStatus:'withdrawn',source:'Обобщени гласове от 4 семейства, рецептурни карти и Kaufland/Lidl/METRO/BILLA брошури.'};
await writeFile(proofPath,JSON.stringify(proof,null,2)+'\n');

const euro=cents=>(cents/100).toFixed(2).replace('.',',');
const csvQuote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
const rows=[['Статус','Категория','Продукт','Рецептурно необходимо','За покупка','Остава','Цена EUR','Източник','Проверено','Валидност','Условия / бележка','Брошура']];
for (const item of allItems) {
 const optional=item.category==='Алкохол по избор';
 const need=String(item.requiredQuantity).replace('.',',')+' '+item.requiredUnit;
 const buy=item.packageCount&&item.packageSize?item.packageCount+' × '+String(item.packageSize).replace('.',',')+' '+item.purchaseUnit+' = '+String(item.purchaseQuantity).replace('.',',')+' '+item.purchaseUnit:String(item.purchaseQuantity).replace('.',',')+' '+item.purchaseUnit+' · насипно/по мярка';
 const left=String(item.remainingQuantity).replace('.',',')+' '+item.purchaseUnit;
 rows.push([optional?'Опционално · алкохол':'Включено · основен план',item.category,item.name,need,buy,left,euro(item.priceCents),item.store,item.checkedAt,item.validity,item.conditions,item.url]);
}
rows.push(['Алтернатива · не е в сумата','Хапки','Пилешки хапки за деца · по избор','0–2,7 kg според индивидуалния избор','Максимум 3 × 1 kg','До 0,3 kg при максимума',euro(837),'Kaufland',date,'14–20.12.2026',data.scenarios[0].note,data.scenarios[0].url]);
rows.push(['Сводка','Храна','Храна и празнична трапеза','','','',''+euro(foodSubtotal),'','','','','']);
rows.push(['Сводка','Напитки','Безалкохолни напитки','','','',''+euro(drinkSubtotal),'','','','','']);
rows.push(['Сводка','Консумативи','Общи консумативи и подправки','','','',''+euro(supplySubtotal),'','','','','']);
rows.push(['Сводка','Основна сума','Храна + напитки + консумативи','','','',''+euro(subtotalCents),'','','','Без алкохол и детски хапки по избор.','']);
rows.push(['Сводка','Резерв','10% резерв, закръглен до 4 равни дяла','','','',''+euro(reserveCents),'','','','','']);
rows.push(['Сводка','Общо','4 равни семейни дяла','','','',''+euro(totalCents),'','','','Не са приспаднати непотвърдени приноси.','']);
rows.push(['Сводка','На семейство','14 гости · 4 семейства','','','',''+euro(familyShare),'','','','','']);
rows.push(['Сводка','Алкохол по избор','Само за възрастни · извън основната сума','','','',''+euro(sum(alcoholItems)),'','','','Опционално; не е включено в основната сума.','']);
rows.push(['Бележка','Цени','Планови цени проверени 17.12.2026','','','','','','','','Седмичните оферти изтичат преди новогодишните дати. Проверявай периода, картата и наличността.','']);
await writeFile(csvPath,'\uFEFF'+rows.map(row=>row.map(csvQuote).join(';')).join('\n')+'\n');

console.log(JSON.stringify({items:allItems.length,foodSubtotal,drinkSubtotal,supplySubtotal,subtotalCents,reserveCents,totalCents,familyShare,optionalAlcohol:sum(alcoholItems)}));
