// Event OS notifications, private decisions and exports. No external delivery.
const bad=m=>{throw Object.assign(new Error(m),{status:400});};
export const tabs=['menu','tasks','timeline','equipment','program','contributions','budget','chat','decisions'];
export const categories=['menu','tasks','announcements','messages','finance','decisions'];
export const decisionStates=['open','clarify','proposed','confirmed','cancelled'];
const str=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))bad('Невалиден текст.');return v.trim();};
export function decisionSources(payload){
 const rows=payload?.notes?.['Решения'];
 if(!Array.isArray(rows)||JSON.stringify(rows[0])!==JSON.stringify(['За кого','Въпрос','Решение/следваща стъпка','Срок']))return [];
 return rows.slice(1).map((r,i)=>({sourceKey:'decision:'+i,question:String(r[1]||'').slice(0,500),sourceNote:[r[0],r[2],r[3]].filter(Boolean).join(' · ').slice(0,1000)})).filter(r=>r.question.trim());
}
export function normalizeDecision(b,homes){
 if(!decisionStates.includes(b?.status)||!['private','household','shared'].includes(b.visibility))bad('Невалидно решение.');
 const householdId=b.householdId||null;
 if(householdId&&!homes.includes(householdId)||b.visibility==='household'&&!householdId||b.visibility==='shared'&&householdId)bad('Невалидна видимост.');
 if(b.visibility!=='private'&&b.shareReviewed!==true)bad('Провери текста преди споделяне.');
 const due=b.due||null;
 if(due&&(typeof due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due+'T00:00:00Z').toISOString().slice(0,10)!==due))bad('Невалиден срок.');
 const resolution=str(b.resolution||'',1000,b.status==='confirmed');
 return {question:str(b.question,500,true),category:str(b.category||'other',60,true),householdId,visibility:b.visibility,due,status:b.status,resolution,proposal:str(b.proposal||'',1000)};
}
export function visibleDecision(row,actor){
 return actor.role==='admin'||row.visibility==='shared'||row.visibility==='household'&&row.household_id===actor.householdId;
}
export function projectDecision(row,actor){
 if(!visibleDecision(row,actor))return null;
 const {source_note,source_key,...rest}=row;return actor.role==='admin'?row:rest;
}
export function visibleNotice(n,actor){
 return actor.role==='admin'?n.audience==='admin'||n.audience==='all':n.audience==='all'||n.audience===actor.householdId;
}
export function inbox(rows,read,preferences,actor){
 const seen=new Set(),out=[];
 for(const n of rows){
  if(!visibleNotice(n,actor)||!categories.includes(n.category)||!tabs.includes(n.tab)||seen.has(n.key)||preferences&&!preferences.includes(n.category))continue;
  seen.add(n.key);out.push({key:n.key,category:n.category,tab:n.tab,title:n.title,createdAt:n.created_at,read:read.includes(n.key)});
 }
 return out.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||a.key.localeCompare(b.key)).slice(0,200);
}
// Prefix formula-like strings even when whitespace or control characters precede the marker.
// Numbers from trusted computations remain numeric. Quote every cell.
export function csvCell(v){
 let s=v==null?'':String(v);
 if(typeof v!=='number'&&/^[\s\u0000-\u001f\u007f]*[=+\-@]/.test(s)||typeof v==='string'&&/^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function toCSV(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';}
export const exportKinds=['menu','recipes','shopping','remaining','purchases','contributions','timeline','equipment','tasks','program','budget','settlement','summary'];
export function reportRows(kind,{hub,shop,ops,finance,role='guest'}){
 if(!exportKinds.includes(kind))bad('Невалиден отчет.');
 const p=hub?.plan, c=shop?.calculation, f=finance?.calculation;
 const names=new Map((ops?.homes||finance?.households||[]).map(h=>[h.id,h.title]));
 const name=id=>names.get(id)||'';
 const meal=id=>hub?.meals?.find(m=>m.id===id)?.title||id||'';
 const rows={
 menu:()=>[['Дата','Хранене','Час','Участници','Ястия'],...(hub?.meals||[]).map(m=>{const x=p?.meals.find(q=>q.id===m.id);return [m.day,m.title,x?.time||'',m.confirmed,(x?.recipeIds||[]).map(id=>p.recipes.find(r=>r.id===id)?.title||'').join('; ')];})],
 recipes:()=>[['Рецепта','Хранене','Продукт','Количество','Единица'],...(p?.recipes||[]).flatMap(r=>r.ingredients.map(i=>[r.title,meal(r.slot),i.title,i.quantity,i.unit]))],
 shopping:()=>[['Продукт','Единица','Брутно','Готов принос','Суров принос','Наличност','Купено','Остава','Опаковки','Прогноза EUR','Отговорник'],...(c?.items||[]).map(i=>[i.title,i.unit,i.gross,i.prepared,i.contributed,i.stock,i.purchased,i.remaining,i.packs,i.estimatedRemainingEUR,i.claim?.family||''])],
 remaining:()=>{const r=rows.shopping();return [r[0],...r.slice(1).filter(x=>x[7]>0)];},
 purchases:()=>[['Семейство','Продукт','Вид','Количество','Единица','Платено евроцентове','Дата','Анулирано'],...(shop?.entries||[]).map(x=>[x.family,x.title,x.kind,x.quantity,x.unit,x.costCents,x.date,x.voided?'Да':'Не'])],
 contributions:()=>[['Семейство','Принос','Количество','Единица','Одобрен','Статус на съпоставяне'],...(shop?.proposals||[]).map(x=>[x.family,x.label,x.quantity,x.unit,x.accepted?'Да':'Не',x.mapping?.current?x.mapping.stage:'За проверка'])],
 timeline:()=>[['Дата','Начало','Край','Задача','Отговорник','Статус','Одобрена','Хранене'],...(ops?.tasks||[]).filter(t=>t.status!=='cancelled').map(t=>[t.day,t.start,t.end,t.title,name(t.owner),t.status,t.approved?'Да':'Не',meal(t.mealId)])],
 equipment:()=>[['Оборудване','Количество','Местоположение','Отговорник','Статус'],...(ops?.equipment||[]).map(x=>[x.title,x.quantity,x.location,name(x.responsible),x.status])],
 tasks:()=>[['Задача','Дата','Срок','Отговорник','Статус','Одобрена'],...(ops?.tasks||[]).filter(t=>role==='admin'||t.owner===ops?.ownHouseholdId&&t.owner!==null).map(t=>[t.title,t.day,[t.dueDay,t.dueTime].filter(Boolean).join(' '),name(t.owner),t.status,t.approved?'Да':'Не'])],
 program:()=>[['Дата','Час','Събитие','Статус'],...(ops?.meals||[]).map(m=>[m.day,m.time,m.title,'Меню']),...(ops?.program||[]).filter(x=>!x.mealId).map(x=>[x.day,x.start,x.title,x.approved?'Одобрено':'Предложение'])],
 budget:()=>[['Показател','Евроцентове'],...Object.entries({ 'Одобрен бюджет':f?.approvedBudgetCents,'Брутен план':f?.grossPlanCents,'Платени':f?.cashCents,'Непаричен принос':f?.creditCents,'Оставаща прогноза':f?.remainingCents,'Резерв':f?.reserveCents,'Прогноза с резерв':f?.forecastWithReserveCents,'Отклонение':f?.varianceCents,'Непотвърдени':f?.pendingCents}),...(f?.categories||[]).map(x=>[x.category,x.cents]),['Статус разплащане',f?.reason||''],['Приноси за проверка',f?.creditReviewCount??0]],
 settlement:()=>[['Статус разплащане',f?.reason||''],['Приноси за проверка',f?.creditReviewCount??0],['Семейство','Дял центове','Платено','Принос','Изпратено','Получено','Баланс'],...(f?.balances||[]).map(x=>[x.title,f.reason?null:x.shareCents,x.paidCents,x.creditCents,x.outgoingCents,x.incomingCents,x.balanceCents]),[],['От','Към','Предложен превод центове'],...(f?.suggestions||[]).map(x=>[name(x.from),name(x.to),x.cents])]
 };
 if(kind==='summary')return exportKinds.filter(k=>k!=='summary').flatMap(k=>[[k],...rows[k](),[]]);
 return rows[kind]();
}
