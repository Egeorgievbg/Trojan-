import { partyApi, escapeHtml as e, stamp } from '../party-ui.js';
import { recipeImageMarkup, recoverRecipeImage } from '../community-media.js';

const $=id=>document.getElementById(id);
const state={data:null,plan:[],role:'guest',view:'votes',layout:'food',recipe:'',chatRecipe:'',topic:'general',busy:false,refreshing:false,timer:null,pending:null,lastMessages:''};
const recipeLabel=id=>id==='nuggets'?'Пилешки хапки':state.data?.recipes.find(r=>r.id===id)?.label || state.plan.find(r=>r.recipeId===id)?.title || 'Ястие';
const familyTitle=id=>state.data.families.find(f=>f.id===id)?.title || '';
const eligible=()=>state.data.people.filter(p=>p.confirmed && p.attendance==='yes');
const voters=(id,people=eligible())=>people.filter(p=>p.selected.includes(id));
const groupTitle=id=>state.data.groups.find(g=>g.id===id)?.label || 'Друг избор';
const chips=people=>people.map(p=>`<span class="voter-chip" title="${e(familyTitle(p.familyId))}">${e(p.name)}${p.child?' · дете':''}</span>`).join('');
const empty=text=>`<p class="empty-results">${e(text)}</p>`;
const dayLabels={'31':'31 декември','01':'1 януари','02':'2 януари','03':'3 януари'};

function showError(message=''){$('global-error').textContent=message;$('global-error').hidden=!message;}
function fillOptions(id,items,first){
  const field=$(id),value=field.value;
  field.innerHTML=`<option value="">${e(first)}</option>`+items.map(x=>`<option value="${e(x.id)}">${e(x.label)}</option>`).join('');
  if(items.some(x=>x.id===value))field.value=value;
}
function fillPeople(){
  fillOptions('person-filter',state.data.people.filter(p=>!$('family-filter').value||p.familyId===$('family-filter').value).map(p=>({id:p.id,label:p.name})), 'Всички хора');
}
function renderSummary(){
  const d=state.data,confirmed=d.families.filter(f=>f.confirmed).length,people=eligible();
  $('summary').innerHTML=[
    [confirmed+' / '+d.families.length,'потвърдени семейства'],[people.length,'идващи участници'],
    [people.filter(p=>p.child).length,'деца'],[people.filter(p=>p.selected.length).length,'с отбелязан избор']
  ].map(([value,label])=>`<div class="community-stat"><strong>${e(value)}</strong><span>${e(label)}</span></div>`).join('');
  const planned=new Set(state.plan.map(item=>item.recipeId));
  const selected=new Set(people.flatMap(person=>person.selected));
  $('community-brief').textContent=`${confirmed} от ${d.families.length} семейства са потвърдили участие. ${planned.size} ястия са в работното меню, а ${selected.size} имат поне един отбелязан избор. Менюто остава предложение за общо обсъждане.`;
  $('family-status').innerHTML=d.families.map(f=>`<div class="family-state"><strong>${e(f.title)}</strong><small>${f.confirmed?'Потвърдена · '+e(stamp(f.submittedAt)):'Очакваме потвърждение'}</small></div>`).join('');
  for(const [index,family] of d.families.entries()){
    const row=$('family-status').children[index];
    const info=document.createElement('span');info.className='helper';
    info.textContent=[family.tasks.length?'Предложена помощ: '+family.tasks.map(t=>t.label).join(', '):'',family.proposedContributions?`${family.proposedContributions} предложени приноса; изискват отделно одобрение и проверка на количествата.`:''].filter(Boolean).join(' · ');
    if(info.textContent)row.append(info);
  }
  fillOptions('family-filter',d.families.map(f=>({id:f.id,label:f.title})),'Всички семейства');
  fillOptions('group-filter',d.groups,'Всички категории');fillPeople();
  $('chat-author').textContent=d.viewer.role==='admin'?'Организатори':familyTitle(d.viewer.familyId);
}
function filteredPeople(){return eligible().filter(p=>(!$('family-filter').value||p.familyId===$('family-filter').value)
  &&(!$('person-filter').value||p.id===$('person-filter').value)
  &&(!$('age-filter').value||p.child===($('age-filter').value==='child')));}
function renderVotes(){
  const people=filteredPeople(),group=$('group-filter').value,search=$('vote-search').value.trim().toLocaleLowerCase('bg');
  const choices=state.data.recipes.filter(r=>(!group||r.group===group)&&r.label.toLocaleLowerCase('bg').includes(search));
  const scored=choices.map(r=>({...r,people:voters(r.id,people)})).filter(r=>r.people.length).sort((a,b)=>b.people.length-a.people.length||a.label.localeCompare(b.label,'bg'));
  const active=[
    $('family-filter').value?`семейство: ${$('family-filter').selectedOptions[0].text}`:'',
    $('person-filter').value?`човек: ${$('person-filter').selectedOptions[0].text}`:'',
    $('group-filter').value?`категория: ${$('group-filter').selectedOptions[0].text}`:'',
    $('age-filter').value?`участници: ${$('age-filter').selectedOptions[0].text}`:'',
    search?`търсене: „${search}“`:''
  ].filter(Boolean);
  $('filter-summary').textContent=`${people.length} потвърдени идващи участници · ${scored.length} избрани ястия и напитки${active.length?` · Филтри: ${active.join(' · ')}`:''}`;
  if(state.layout==='people'){
    const ids=new Set(choices.map(r=>r.id));
    $('vote-results').innerHTML=people.map(p=>{
      const selected=p.selected.filter(id=>ids.has(id));
      return `<article class="person-card"><p class="small-caps">${e(familyTitle(p.familyId))} · ${p.child?'Дете':'Възрастен'}</p><h3>${e(p.name)}</h3>${selected.length?`<ul>${selected.map(id=>`<li>${e(recipeLabel(id))}</li>`).join('')}</ul>`:'<p class="helper">Няма отбелязан избор в този филтър.</p>'}</article>`;
    }).join('') || empty('Няма участници за избраните филтри. Изчисти ги, за да видиш всички.');
    return;
  }
  $('vote-results').innerHTML=scored.map(r=>{
    const percent=Math.round(100*r.people.length/Math.max(1,people.length));
    return `<article class="vote-card">${recipeImageMarkup(r.id,r.label)}<div class="vote-card-content"><p class="small-caps">${e(groupTitle(r.group))}</p><h3>${e(r.label)}</h3><div class="vote-meta"><strong>${r.people.length} ${r.people.length===1?'избор':'избора'}</strong><span>${percent}% от ${people.length}</span></div><div class="vote-bar" role="img" aria-label="${r.people.length} от ${people.length} участници"><span style="width:${percent}%"></span></div><details><summary>Виж кой е избрал (${r.people.length})</summary><div class="voters">${chips(r.people)}</div></details><button type="button" class="text-action" data-reason="${e(r.id)}">Как се вписва в менюто?</button></div></article>`;
  }).join('') || empty('Няма отбелязани избори в този филтър. Липсата на избор не означава отрицателен глас.');
}
function renderReasons(){
  const ids=[...new Set([...state.plan.map(p=>p.recipeId),'nuggets'])];
  if(state.recipe && !ids.includes(state.recipe) && state.data.recipes.some(r=>r.id===state.recipe))ids.push(state.recipe);
  fillOptions('why-filter',ids.map(id=>({id,label:recipeLabel(id)})).sort((a,b)=>a.label.localeCompare(b.label,'bg')),'Цялото предложено меню');
  $('why-filter').value=state.recipe;
  const selected=$('why-filter').value;
  // A selected survey choice may be absent from the working menu; keep its actual provenance visible.
  if(selected && !ids.includes(selected))ids.push(selected);
  const show=state.recipe && !ids.includes(state.recipe)?[state.recipe]:ids.filter(id=>!selected||id===selected);
  $('menu-reasons').innerHTML=show.map(id=>{
    const traditions=state.data.families.filter(f=>f.confirmed&&f.traditions.includes(id));
    const supporters=voters(id),links=id==='nuggets'?[...new Map(state.plan.map(p=>[p.mealId,p])).values()]:state.plan.filter(p=>p.recipeId===id),children=supporters.filter(p=>p.child).length;
    return `<article class="reason-card" id="recipe-${e(id)}">${recipeImageMarkup(id,recipeLabel(id))}<p class="small-caps">${id==='nuggets'?'ОРГАНИЗАТОРСКО РЕШЕНИЕ':links.length?'В РАБОТНОТО МЕНЮ':'ОЩЕ НЕ Е В МЕНЮТО'}</p><h3>${e(recipeLabel(id))}</h3><p>${id==='nuggets'?'Заместващ вариант за всичките 6 деца. Не е резултат от гласуване.':`${supporters.length} от ${eligible().length} идващи участници са го избрали лично${children?`, включително ${children} ${children===1?'дете':'деца'}`:''}. ${supporters.length?'Това е предпочитание, а не потвърден брой порции.':traditions.length?'Има отделен семеен избор за традицията, показан по-долу.':'Добавено е като предложение за разнообразие или организация; няма отбелязани гласове.'}`}</p>${supporters.length?`<div class="voters">${chips(supporters)}</div>`:''}${traditions.length?`<p class="helper">Семеен избор за традицията: ${traditions.map(f=>e(f.title)).join("; ")}. Семействата не се броят като индивидуални гласове.</p>`:""}${links.length?`<ul>${links.map(l=>`<li><a href="/menu/#day=${e(l.day)}">${e(dayLabels[l.day])} · ${e(l.mealTitle)}</a></li>`).join('')}</ul>`:'<p class="helper">Няма планирано хранене с това ястие. Предложи включване в общия разговор.</p>'}<button type="button" class="text-action" data-discuss="${e(id)}">Обсъди това ястие</button></article>`;
  }).join('');
}
const topicLabels={general:'Общ разговор',menu:'Меню и ястия',shopping:'Покупки и бюджет',organization:'Организация и задачи'};
function setView(view,updateHash=true){
  state.view=['votes','why','chat'].includes(view)?view:'votes';
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));
  document.querySelectorAll('[data-panel]').forEach(p=>{p.id=`${p.dataset.panel}-panel`;p.hidden=p.dataset.panel!==state.view;});
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-controls',`${b.dataset.view}-panel`));
  if(updateHash)history.replaceState(null,'','#'+new URLSearchParams({view:state.view,...(state.recipe?{recipe:state.recipe}:{}),...(state.view==='chat'?{topic:$('chat-topic').value}: {})}));
  clearTimeout(state.timer);state.timer=null;
  if(state.view==='chat')void refreshChat();
}
function selectReason(id){
  state.recipe=id;setView('why');$('why-filter').value=id;renderReasons();
  $('why-title').scrollIntoView({block:'start'});
}
function showContext(id){
  state.chatRecipe=id;state.pending=null;
  const box=$('message-context');box.hidden=!id;
  box.innerHTML=id?`За ястието: <strong>${e(recipeLabel(id))}</strong><button type="button" class="text-action" id="clear-context">Премахни връзката</button>`:'';
}
function discuss(id){
  showContext(id);$('chat-topic').value='menu';state.topic='menu';setView('chat');$('message-body').focus();
}
async function loadResults(){
  let data;
  try{data=await partyApi('guest/community');state.role='guest';}
  catch(err){if(err.status!==401)throw err;data=await partyApi('admin/community');state.role='admin';}
  state.data=data;
  renderSummary();renderVotes();renderReasons();
}
async function start(){
  $('retry-access').hidden=true;$('access-state').textContent='Зареждам потвърдените резултати…';
  try{
    if(!state.plan.length){const response=await fetch('/together/menu-links.json',{cache:'no-store'});if(!response.ok)throw Error('Планът временно не е достъпен.');state.plan=await response.json();}
    await loadResults();$('access-state').hidden=true;$('shared-app').hidden=false;
    const hash=new URLSearchParams(location.hash.slice(1));state.recipe=hash.get('recipe')||'';
    if(state.recipe && state.recipe!=='nuggets' && !state.data.recipes.some(r=>r.id===state.recipe) && !state.plan.some(r=>r.recipeId===state.recipe))state.recipe='';
    if(state.recipe){$('why-filter').value=state.recipe;renderReasons();}
    setView(hash.get('view')||(state.recipe?'why':'votes'),false);
  }catch(err){
    $('access-state').hidden=false;
    if(err.status===401){$('access-state').innerHTML='Резултатите и общият разговор са само за нашите семейства. Отвори личната си покана от Viber, после се върни тук. <a href="/#survey">Към семейния вход</a>.';}
    else $('access-state').textContent=err.message;
    $('retry-access').hidden=false;
  }
}
function renderMessages(messages){
  const signature=JSON.stringify(messages);if(signature===state.lastMessages)return;
  state.lastMessages=signature;
  const list=$('messages'),atBottom=list.scrollHeight-list.clientHeight-list.scrollTop<80;
  list.innerHTML=messages.map(m=>`<article class="shared-message ${m.role===state.data.viewer.role && (m.role==='admin'||m.familyId===state.data.viewer.familyId)?'is-mine':''}"><header><strong>${e(m.author)}</strong><time datetime="${e(m.createdAt)}">${e(stamp(m.createdAt))}</time></header>${m.recipeId?`<a href="#view=why&recipe=${encodeURIComponent(m.recipeId)}" class="context-link" data-reason="${e(m.recipeId)}">${e(recipeLabel(m.recipeId))}</a>`:''}<p>${e(m.body)}</p></article>`).join('') || '<p class="empty-results">Още няма съобщения по тази тема. Започни разговора с предложение или въпрос.</p>';
  if(atBottom)list.scrollTop=list.scrollHeight;
}
async function refreshChat(){
  clearTimeout(state.timer);state.timer=null;
  if(state.refreshing || state.view!=='chat' || document.hidden)return;
  state.refreshing=true;const topic=$('chat-topic').value;
  $('refresh-chat').disabled=true;$('messages').setAttribute('aria-busy','true');$('chat-state').textContent=`Зареждам ${topicLabels[topic]||'разговора'}…`;
  try{
    const data=await partyApi(state.role+'/group/messages?topic='+encodeURIComponent(topic));
    if(topic!==$('chat-topic').value)return;
    renderMessages(data.messages);$('chat-state').textContent=`${data.messages.length} ${data.messages.length===1?'съобщение':'съобщения'} · обновено ${stamp(new Date())}`;
  }catch(err){$('chat-state').textContent=`Не успях да обновя ${topicLabels[topic]||'разговора'}. ${err.message||'Опитай отново.'}`;}
  finally{state.refreshing=false;$('refresh-chat').disabled=false;$('messages').setAttribute('aria-busy','false');if(state.view==='chat'&&!document.hidden)state.timer=setTimeout(refreshChat,topic===$('chat-topic').value?30000:0);}
}
function updateCompose(){const text=$('message-body').value;$('message-count').textContent=text.length+' / 1200';$('send-message').disabled=state.busy||!text.trim();}
$('message-form').addEventListener('submit',async event=>{
  event.preventDefault();if(state.busy||!$('message-body').value.trim())return;
  const body=$('message-body').value.trim(),topic=$('chat-topic').value,recipeId=state.chatRecipe;
  const key=JSON.stringify({body,topic,recipeId});
  if(state.pending?.key!==key)state.pending={key,clientId:crypto.randomUUID()};
  state.busy=true;updateCompose();$('send-state').textContent='Запазвам съобщението…';
  try{
    await partyApi(state.role+'/group/message',{body,topic,recipeId,clientId:state.pending.clientId});
    if($('message-body').value.trim()===body)$('message-body').value='';
    state.pending=null;$('send-state').textContent='Съобщението е запазено и видимо за всички семейства.';
    await refreshChat();
  }catch(err){$('send-state').textContent=err.message+' Текстът е запазен на този екран; опитай отново.';}
  finally{state.busy=false;updateCompose();}
});
$('message-body').addEventListener('input',updateCompose);
$('chat-topic').addEventListener('change',()=>{state.lastMessages='';$('messages').innerHTML='';history.replaceState(null,'','#'+new URLSearchParams({view:'chat',topic:$('chat-topic').value}));void refreshChat();});
$('refresh-chat').addEventListener('click',refreshChat);
$('retry-access').addEventListener('click',start);
$('refresh-votes').addEventListener('click',async()=>{const b=$('refresh-votes');b.disabled=true;showError();try{await loadResults();}catch(err){showError(err.message);}finally{b.disabled=false;}});
$('family-filter').addEventListener('change',()=>{fillPeople();renderVotes();});
for(const id of ['person-filter','group-filter','age-filter'])$(id).addEventListener('change',renderVotes);
$('vote-search').addEventListener('input',renderVotes);
$('reset-filters').addEventListener('click',()=>{for(const id of ['family-filter','person-filter','group-filter','age-filter','vote-search'])$(id).value='';fillPeople();renderVotes();});
$('why-filter').addEventListener('change',()=>{state.recipe=$('why-filter').value;renderReasons();setView('why');});
document.addEventListener('click',event=>{
  const button=event.target.closest('button,a');if(!button)return;
  if(button.dataset.view){setView(button.dataset.view);}
  if(button.dataset.layout){state.layout=button.dataset.layout;document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));renderVotes();}
  if(button.dataset.reason){event.preventDefault();selectReason(button.dataset.reason);}
  if(button.dataset.discuss)discuss(button.dataset.discuss);
  if(button.id==='clear-context')showContext('');
});
document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement)recoverRecipeImage(event.target);},true);
document.addEventListener('visibilitychange',()=>{clearTimeout(state.timer);if(!document.hidden&&state.view==='chat')void refreshChat();});
window.addEventListener('pagehide',()=>clearTimeout(state.timer));
window.addEventListener('hashchange',()=>{if(!state.data)return;const hash=new URLSearchParams(location.hash.slice(1));if(hash.get('topic')&&topicLabels[hash.get('topic')])$('chat-topic').value=hash.get('topic');if(hash.get('recipe'))selectReason(hash.get('recipe'));else setView(hash.get('view')||'votes',false);});
void start();
