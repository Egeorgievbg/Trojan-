import {escapeHtml as e,partyApi} from './party-ui.js';
const labels={scale:'Мащаб на цялата рецепта (%)',quantity:'Количество на съставка',remove:'Премахване',copy:'Добавяне на копие към хранене','publish-recipe':'Публикуване на инструкции'};
const opts=items=>items.map(([v,t])=>'<option value="'+e(v)+'">'+e(t)+'</option>').join('');
const review='<label><input type="checkbox" name="reviewed" required> Проверих индивидуалните менюта и съставките. Това не е гаранция за хранителна безопасност.</label>';
export function recipeReview(recipe,role){
 const source=recipe.sourceReview;
 const publicText=recipe.reviewed&&recipe.instructions?'<p><strong>Приготвяне:</strong> '+e(recipe.instructions)+'</p>'+(recipe.yield?'<p><strong>Добив:</strong> '+e(recipe.yield)+'</p>':''):'<p>Инструкциите за тази рецепта чакат организаторски преглед.</p>';
 if(role!=='admin'||!source)return publicText;
 return publicText+'<details><summary>Частни рецептурни бележки</summary>'+Object.entries({Приготвяне:source.instructions,Порции:source.portion,Добив:source.yield,Алергени:source.allergens,Оборудване:source.equipment,Време:source.time}).filter(([,v])=>v).map(([k,v])=>'<p><strong>'+e(k)+':</strong> '+e(v)+'</p>').join('')+'</details>';
}
export function recipeEditor(recipe,meals,role,revision){
 const prefix=role==='admin'?'Запази промяната':'Предложи промяна';
 const hidden='<input type="hidden" name="recipeId" value="'+e(recipe.id)+'"><input type="hidden" name="revision" value="'+e(revision)+'">';
 const form=(kind,fields)=>'<form class="event-menu-form" data-menu-action="'+(role==='admin'?'edit':'propose')+'">'+hidden+'<input type="hidden" name="kind" value="'+kind+'">'+fields+(role==='admin'?review:'')+'<button type="submit">'+prefix+'</button></form>';
 return '<details class="event-menu-editor"><summary>Редакции и предложения</summary>'+form('scale','<label>'+labels.scale+'<input name="percent" type="number" min="1" max="1000" value="100" required></label>')+form('quantity','<label>Съставка<select name="productId">'+opts(recipe.ingredients.map(i=>[i.productId,i.title+' · '+i.unit]))+'</select></label><label>Ново сборно количество в посочената единица<input type="number" name="quantity" min="1" max="100000000" required></label>')+form('copy','<label>Копирай рецептата в хранене<select name="slot">'+opts(meals.map(m=>[m.id,m.day+' · '+m.title]))+'</select></label>')+form('remove','<p>Премахване на цялата рецепта.</p>')+(role==='admin'?form('publish-recipe','<label>Общи инструкции (без имена и лични данни)<textarea name="instructions" rows="4" maxlength="2000" required>'+e(recipe.instructions||'')+'</textarea></label><label>Добив / порции<input name="yield" maxlength="250" value="'+e(recipe.yield||'')+'"></label><label><input type="checkbox" name="shareReviewed" required> Проверих текста; подходящ е за всички семейства.</label>'):'')+'</details>';
}
export function menuManagement(meta,preview,role,plan){
 if(!meta)return '<p>Зареди версиите и предложенията.</p><button type="button" data-hub-action="menu-meta">Зареди</button>';
 const reqs=(meta.requests||[]).map(r=>{
  const op=r.operation||{},recipe=plan?.recipes?.find(x=>x.id===op.recipeId);
  const detail=op.kind==='scale'?op.percent+'%':op.kind==='quantity'?(recipe?.ingredients.find(x=>x.productId===op.productId)?.title||op.productId)+' → '+op.quantity:op.kind==='copy'?op.slot:'';
  return '<article class="event-hub-meal"><p>'+e(r.family||'Вашето семейство')+' · '+e(labels[op.kind]||'Промяна')+' · '+e(r.status)+'</p><p>'+e(recipe?.title||op.recipeId)+' · '+e(detail)+' · ревизия '+e(r.revision)+'</p>'+(role==='admin'&&r.status==='pending'?['accept','reject'].map(d=>'<form class="event-menu-form" data-menu-action="resolve"><input type="hidden" name="id" value="'+e(r.id)+'"><input type="hidden" name="decision" value="'+d+'"><input type="hidden" name="revision" value="'+e(meta.revision)+'">'+(d==='accept'?review:'')+'<button type="submit">'+(d==='accept'?'Одобри':'Отхвърли')+'</button></form>').join(''):'')+'</article>';
 }).join('');
 if(role!=='admin')return '<h3>Моите предложения</h3>'+(reqs||'<p>Няма предложения.</p>');
 return '<h3>Версии на плана</h3><form class="event-menu-form" data-menu-action="preview"><label>Версия<select name="version" required>'+opts((meta.versions||[]).map(v=>[v.id,'Версия '+v.id+' · '+v.created_at]))+'</select></label><button type="submit">Преглед</button></form>'+
 (preview?'<section><h3>Версия '+e(preview.id)+'</h3><p>Рецепти: '+e(preview.plan?.recipes?.length||0)+' · бюджет: '+e(preview.calculated?.totalEUR||'За уточнение')+' €</p>'+(preview.plan?.meals||[]).map(m=>'<p>'+e(m.title)+' · '+e(m.time||'—')+': '+e(m.recipeIds.map(id=>preview.plan.recipes.find(r=>r.id===id)?.title||'').join(', '))+'</p>').join('')+(preview.plan?.ownCoverage||[]).map(m=>'<details><summary>'+e(m.name)+'</summary>'+m.meals.map(x=>'<p>'+e(x.id)+' · '+e(x.description)+'</p>').join('')+'</details>').join('')+(preview.plan?.recipes||[]).map(r=>'<details><summary>'+e(r.title)+'</summary>'+recipeReview(r,'admin')+'</details>').join('')+(preview.warnings||[]).map(w=>'<p role="alert">'+e(w)+'</p>').join('')+((preview.warnings||[]).length?'':'<form class="event-menu-form" data-menu-action="activate"><input type="hidden" name="version" value="'+e(preview.id)+'"><input type="hidden" name="revision" value="'+e(meta.revision)+'">'+review+'<button type="submit">Активирай / възстанови версията</button></form>')+'</section>':'')+'<h3>Предложения за промени</h3>'+(reqs||'<p>Няма чакащи предложения.</p>');
}
export async function menuAction(role,form){
 const a=form.dataset.menuAction,fields=Object.fromEntries(new FormData(form)),reviewed=form.elements.reviewed?.checked===true;
 if(a==='preview')return partyApi('admin/menu-preview?id='+encodeURIComponent(fields.version));
 const body={revision:Number(fields.revision),reviewed};
 if(a==='edit'||a==='propose')body.operation={kind:fields.kind,recipeId:fields.recipeId,productId:fields.productId,quantity:Number(fields.quantity||0),percent:Number(fields.percent||0),slot:fields.slot};
 if(a==='edit'&&fields.kind==='publish-recipe')body.operation={kind:'publish-recipe',recipeId:fields.recipeId,instructions:fields.instructions,yield:fields.yield,shareReviewed:form.elements.shareReviewed?.checked===true};
 if(a==='propose'){if(!form.dataset.requestId)form.dataset.requestId=crypto.randomUUID();body.requestId=form.dataset.requestId;}
 if(a==='activate')body.version=fields.version;
 if(a==='resolve'){body.id=fields.id;body.decision=fields.decision;}
 return partyApi(role+'/menu-'+a,body);
}
