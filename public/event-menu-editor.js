import {escapeHtml as e,partyApi} from './party-ui.js';
const labels={scale:'Мащаб на цялата рецепта (%)',quantity:'Количество на съставка',remove:'Премахване',copy:'Добавяне на копие към хранене','publish-recipe':'Публикуване на инструкции'};
const statusMap={pending:['Чака одобрение','warn'],accepted:['Одобрено','ok'],rejected:['Отхвърлено','danger']};
const opts=items=>items.map(([v,t])=>'<option value="'+e(v)+'">'+e(t)+'</option>').join('');
const review='<label class="event-shop-check"><input type="checkbox" name="reviewed" required> Проверих индивидуалните менюта и съставките. Това не е гаранция за хранителна безопасност.</label>';

export function recipeReview(recipe,role){
 const source=recipe.sourceReview;
 const publicText=recipe.reviewed&&recipe.instructions
  ?'<div class="eh-note-box"><h4>Приготвяне</h4><p>'+e(recipe.instructions)+'</p>'+(recipe.yield?'<p class="eh-yield-line"><strong>Добив:</strong> '+e(recipe.yield)+'</p>':'')+'</div>'
  :'<div class="eh-note-box eh-note-box--muted"><p>Инструкциите за тази рецепта чакат организаторски преглед.</p></div>';
 if(role!=='admin'||!source)return publicText;
 const rows=Object.entries({Приготвяне:source.instructions,Порции:source.portion,Добив:source.yield,Алергени:source.allergens,Оборудване:source.equipment,Време:source.time}).filter(([,v])=>v);
 return publicText+'<details class="eh-private-box"><summary>Частни рецептурни бележки</summary><div class="eh-kv-list">'+rows.map(([k,v])=>'<p><strong>'+e(k)+':</strong> '+e(v)+'</p>').join('')+'</div></details>';
}

export function recipeEditor(recipe,meals,role,revision){
 const prefix=role==='admin'?'Запази промяната':'Предложи промяна';
 const hidden='<input type="hidden" name="recipeId" value="'+e(recipe.id)+'"><input type="hidden" name="revision" value="'+e(revision)+'">';
 const form=(kind,fields,btnClass='')=>'<form class="event-menu-form" data-menu-action="'+(role==='admin'?'edit':'propose')+'">'+hidden+'<input type="hidden" name="kind" value="'+kind+'">'+fields+(role==='admin'?review:'')+'<div class="eh-form-actions"><button type="submit"'+(btnClass?' class="'+btnClass+'"':'')+'>'+prefix+'</button></div></form>';
 return '<details class="event-menu-editor"><summary>Редакции и предложения</summary><div class="eh-editor-grid">'
  +form('scale','<label>'+labels.scale+'<input name="percent" type="number" min="1" max="1000" value="100" required></label>','eh-btn--secondary')
  +form('quantity','<label>Съставка<select name="productId">'+opts(recipe.ingredients.map(i=>[i.productId,i.title+' · '+i.unit]))+'</select></label><label>Ново сборно количество в посочената единица<input type="number" name="quantity" min="1" max="100000000" required></label>','eh-btn--secondary')
  +form('copy','<label>Копирай рецептата в хранене<select name="slot">'+opts(meals.map(m=>[m.id,m.day+' · '+m.title]))+'</select></label>','eh-btn--secondary')
  +form('remove','<p class="eh-muted">Премахване на цялата рецепта от плана.</p>','eh-btn--danger')
  +(role==='admin'?form('publish-recipe','<label>Общи инструкции (без имена и лични данни)<textarea name="instructions" rows="4" maxlength="2000" required>'+e(recipe.instructions||'')+'</textarea></label><label>Добив / порции<input name="yield" maxlength="250" value="'+e(recipe.yield||'')+'"></label><label class="event-shop-check"><input type="checkbox" name="shareReviewed" required> Проверих текста; подходящ е за всички семейства.</label>'):'')
  +'</div></details>';
}

export function menuManagement(meta,preview,role,plan){
 if(!meta)return '<div class="eh-callout-row"><p>Искаш да провериш версиите на менюто или семейните предложения?</p><button type="button" class="eh-btn--secondary" data-hub-action="menu-meta">Зареди версии и предложения</button></div>';
 const reqs=(meta.requests||[]).map(r=>{
  const op=r.operation||{},recipe=plan?.recipes?.find(x=>x.id===op.recipeId);
  const detail=op.kind==='scale'?op.percent+'%':op.kind==='quantity'?(recipe?.ingredients.find(x=>x.productId===op.productId)?.title||op.productId)+' → '+op.quantity:op.kind==='copy'?op.slot:'';
  const [stLabel,stTone]=statusMap[r.status]||[r.status,'neutral'];
  return '<article class="eh-sub-card"><div class="eh-card-head"><strong>'+e(recipe?.title||op.recipeId)+'</strong><span class="eh-badge eh-badge--'+stTone+'">'+e(stLabel)+'</span></div><p class="eh-meta-line">'+e(r.family||'Вашето семейство')+' · '+e(labels[op.kind]||'Промяна')+(detail?' · '+e(detail):'')+' · ревизия '+e(r.revision)+'</p>'
   +(role==='admin'&&r.status==='pending'?'<div class="eh-inline-forms">'+['accept','reject'].map(d=>'<form class="event-menu-form" data-menu-action="resolve"><input type="hidden" name="id" value="'+e(r.id)+'"><input type="hidden" name="decision" value="'+d+'"><input type="hidden" name="revision" value="'+e(meta.revision)+'">'+(d==='accept'?review:'')+'<button type="submit" class="'+(d==='accept'?'':'eh-btn--danger')+'">'+(d==='accept'?'Одобри':'Отхвърли')+'</button></form>').join('')+'</div>':'')+'</article>';
 }).join('');
 if(role!=='admin')return '<div class="eh-section-block"><h3>Моите предложения</h3>'+(reqs||'<p class="eh-muted">Няма подадени предложения за промени.</p>')+'</div>';
 return '<div class="eh-section-block"><h3>Версии на плана</h3><form class="event-menu-form eh-filter-bar" data-menu-action="preview"><label>Версия<select name="version" required>'+opts((meta.versions||[]).map(v=>[v.id,'Версия '+v.id+' · '+v.created_at]))+'</select></label><button type="submit" class="eh-btn--secondary">Преглед</button></form>'
  +(preview?'<section class="eh-sub-card"><h3>Версия '+e(preview.id)+'</h3><p class="eh-meta-line">Рецепти: '+e(preview.plan?.recipes?.length||0)+' · бюджет: '+e(preview.calculated?.totalEUR||'За уточнение')+' €</p>'
   +(preview.plan?.meals||[]).map(m=>'<p><strong>'+e(m.title)+'</strong> · '+e(m.time||'—')+': '+e(m.recipeIds.map(id=>preview.plan.recipes.find(r=>r.id===id)?.title||'').join(', '))+'</p>').join('')
   +(preview.plan?.ownCoverage||[]).map(m=>'<details><summary>'+e(m.name)+'</summary>'+m.meals.map(x=>'<p>'+e(x.id)+' · '+e(x.description)+'</p>').join('')+'</details>').join('')
   +(preview.plan?.recipes||[]).map(r=>'<details><summary>'+e(r.title)+'</summary>'+recipeReview(r,'admin')+'</details>').join('')
   +(preview.warnings||[]).map(w=>'<p role="alert">'+e(w)+'</p>').join('')
   +((preview.warnings||[]).length?'':'<form class="event-menu-form" data-menu-action="activate"><input type="hidden" name="version" value="'+e(preview.id)+'"><input type="hidden" name="revision" value="'+e(meta.revision)+'">'+review+'<button type="submit">Активирай / възстанови версията</button></form>')+'</section>':'')
  +'<h3>Предложения за промени</h3>'+(reqs||'<p class="eh-muted">Няма чакащи предложения.</p>')+'</div>';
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
