'use strict';
const STORE='english-cards-v1', CAT_STORE='english-cards-categories-v3';
const $=id=>document.getElementById(id);
let cards=[],categories=[],viewIds=[],index=0,editingId=null,editingCategories=[],shuffled=false,reversed=false,selectedCategory=null,categoryMode='browse',categoryTarget=null,review=null,toastTimer;
const unique=a=>[...new Set(a)];
const uid=()=>crypto.randomUUID?.()||`${Date.now()}-${Math.random()}`;
const validCard=c=>c&&typeof c.id==='string'&&typeof c.front==='string'&&typeof c.back==='string'&&!!c.front.trim()&&!!c.back.trim()&&c.front.length<=2000&&c.back.length<=2000;
const validCategory=c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&!!c.name.trim()&&c.name.length<=70;
const cardCategories=c=>Array.isArray(c.categoryIds)?unique(c.categoryIds.filter(id=>categories.some(x=>x.id===id))):[];
function notify(msg){const el=$('toast');el.textContent=msg;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2900)}
let saving = false;
let ready = false;
for (const type of ['click', 'submit', 'change', 'keydown', 'touchend', 'cancel']) {
  window.addEventListener(type, event => {
    if (ready && !saving) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, {capture: true, passive: false});
}
async function persist(replace = false) {
  saving = true;
  try {
    const edit = $('editorDialog').open ? editingId : null;
    const saved = await collectionStore.save(cards, categories, replace, edit);
    cards = saved.cards;
    categories = saved.categories;
    if (review) {
      const ids = new Set(cards.map(card => card.id));
      if (review.ids.some(id => !ids.has(id))) review = null;
    }
    return true;
  } catch (error) {
    alert(error.message.startsWith('В другой вкладке') ? error.message :
      'Сохранение прервано. Прежняя коллекция осталась на устройстве.');
    return false;
  } finally {
    saving = false;
  }
}
function orderedCategories() {
  return categories.filter(c => !c.parentId).flatMap(parent =>
    [parent, ...categories.filter(c => c.parentId === parent.id)]);
}
function categoryScope(id) {
  return new Set([id, ...categories.filter(c => c.parentId === id).map(c => c.id)]);
}
function matchesScope(card, scope) {
  return Array.isArray(card.categoryIds) && card.categoryIds.some(id => scope.has(id));
}
function categoryCounts() {
  const counts = new Map();
  const parents = new Map(categories.map(c => [c.id, c.parentId]));
  for (const card of cards) {
    const ids = new Set(Array.isArray(card.categoryIds) ? card.categoryIds : []);
    for (const id of [...ids]) if (parents.get(id)) ids.add(parents.get(id));
    for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
}
function refreshParentOptions() {
  const select = $('categoryParent');
  const previous = select.value;
  select.replaceChildren(new Option('Основная категория', ''));
  for (const c of categories.filter(c => !c.parentId)) select.add(new Option('Внутри «' + c.name + '»', c.id));
  if (categories.some(c => c.id === previous && !c.parentId)) select.value = previous;
}
function idsInCategory(){const scope=categoryScope(selectedCategory);return cards.filter(c=>!selectedCategory||matchesScope(c,scope)).map(c=>c.id)}
function makeOrder(){const valid=idsInCategory(),set=new Set(valid);viewIds=viewIds.filter(id=>set.has(id));for(const id of valid)if(!viewIds.includes(id))viewIds.push(id);if(!shuffled)viewIds=valid}
function currentCard(){return cards.find(c=>c.id=== (review?review.ids[review.at]:viewIds[index]))}
function resetOrder(){shuffled=false;viewIds=idsInCategory();index=0}
function randomizeOrder(){const prev=viewIds[index];makeOrder();for(let i=viewIds.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[viewIds[i],viewIds[j]]=[viewIds[j],viewIds[i]]}if(viewIds.length>1&&viewIds[0]===prev)[viewIds[0],viewIds[1]]=[viewIds[1],viewIds[0]];index=0;shuffled=true}
function plural(n){const r=n%10,h=n%100;return n+' '+(r===1&&h!==11?'карточка':r>=2&&r<=4&&(h<12||h>14)?'карточки':'карточек')}
// Отрисовка боковой панели с теми же категориями и данными, что и мобильный диалог.
function renderSidebar(){
 const nav=$('desktopCategoryList');
 if(!nav)return;
 nav.replaceChildren();
 const items=[{id:null,name:'Все карточки'},...orderedCategories()];
 const counts=categoryCounts();
 for(const cat of items){
  const button=document.createElement('button');
  button.type='button';
  button.className='sidebar-category';
  const active=selectedCategory===cat.id;
  button.classList.toggle('is-active',active);
  button.setAttribute('aria-pressed',String(active));
  button.title=cat.name;
  const symbol=document.createElement('span');
  symbol.className='category-symbol';
  symbol.textContent=cat.parentId?'↳':cat.id?'▤':'▦';
  symbol.setAttribute('aria-hidden','true');
  const name=document.createElement('span');
  name.className='category-name';
  name.textContent=cat.name;
  const count=document.createElement('span');
  count.className='category-number';
  count.textContent=cat.id?String(counts.get(cat.id)||0):String(cards.length);
  button.append(symbol,name,count);
  button.onclick=()=>{
   if(selectedCategory===cat.id)return;
   selectedCategory=cat.id;
   review=null;
   resetOrder();
   render();
  };
  nav.append(button);
 }
}
function render(){renderSidebar();makeOrder();index=Math.max(0,Math.min(index,Math.max(0,viewIds.length-1)));const has=review?review.ids.length>0:viewIds.length>0,card=currentCard();$('countText').textContent=plural(viewIds.length)+(selectedCategory?' в категории':'');$('collectionBtn').innerHTML='';$('collectionBtn').textContent='▤ '+(categories.find(c=>c.id===selectedCategory)?.name||'Все категории')+'  ⌄';$('studyView').classList.toggle('hidden',!has);$('emptyView').classList.toggle('hidden',has);$('flashcard').classList.remove('flipped');$('reviewBtn').textContent=review?'✕ Завершить повторение':'✓ Начать повторение';$('reviewBtn').classList.toggle('active',!!review);$('shuffleBtn').textContent=shuffled?'⇄ Обычный порядок':'⇄ Перемешать';$('shuffleBtn').setAttribute('aria-pressed',String(shuffled));$('reverseBtn').setAttribute('aria-pressed',String(reversed));$('reviewActions').classList.toggle('hidden',!review||review.finished);$('reviewResult').classList.toggle('hidden',!review?.finished);$('categoryCurrentBtn').disabled=!card;$('editCurrentBtn').disabled=!card;
 if(!has){$('emptyView').querySelector('h2').textContent=cards.length?'В этой категории пока нет слов':'Начнём с первого слова?';$('emptyView').querySelector('p').textContent=cards.length?'Добавь карточки в выбранную категорию или переключись на все карточки.':'Создай карточку: английское слово на одной стороне, перевод — на другой.';return}
 if(card){$('frontText').textContent=reversed?card.back:card.front;$('backText').textContent=reversed?card.front:card.back}else{$('frontText').textContent='Повторение завершено';$('backText').textContent=''}
 const pos=review?Math.min(review.at+1,review.ids.length):index+1,total=review?review.ids.length:viewIds.length;$('positionText').textContent=`${pos} / ${total}`;$('progress').replaceChildren();const bar=document.createElement('div');bar.style.width=`${total?pos/total*100:0}%`;$('progress').append(bar);$('prevBtn').disabled=!!review;$('nextBtn').disabled=!!review;$('shuffleBtn').disabled=!!review;$('reverseBtn').disabled=false;
 if(review?.finished){$('reviewResult').replaceChildren();const title=document.createElement('strong');title.textContent='Повторение завершено';const summary=document.createElement('div');summary.textContent=`Знаю: ${review.known} · Не знаю: ${review.missed.length}`;$('reviewResult').append(title,summary);if(review.missed.length){const retry=document.createElement('button');retry.textContent='Повторить ошибки';retry.onclick=()=>{review={ids:unique(review.missed),at:0,known:0,missed:[],finished:false};render()};$('reviewResult').append(retry)}const done=document.createElement('button');done.textContent='Закончить';done.onclick=()=>{review=null;render()};$('reviewResult').append(done)}
}
function flip(){if(review?.finished)return;$('flashcard').classList.toggle('flipped')}
function move(n){if(review)return;if(viewIds.length){index=(index+n+viewIds.length)%viewIds.length;render()}}
$('flashcard').addEventListener('click',flip);$('flashcard').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip()}if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)});
let touchStart=null;$('flashcard').addEventListener('touchstart',e=>{touchStart={x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY}},{passive:true});$('flashcard').addEventListener('touchend',e=>{if(!touchStart)return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.2){e.preventDefault();move(dx<0?1:-1)}touchStart=null},{passive:false});
$('nextBtn').onclick=()=>move(1);$('prevBtn').onclick=()=>move(-1);
$('shuffleBtn').onclick=()=>{if(shuffled)resetOrder();else randomizeOrder();render();notify(shuffled?'Карточки перемешаны':'Обычный порядок')};
$('reverseBtn').onclick=()=>{reversed=!reversed;render();notify(reversed?'Сначала перевод':'Сначала английский')};
$('reviewBtn').onclick=()=>{if(review){review=null;render();return}if(!viewIds.length)return;review={ids:[...viewIds],at:0,known:0,missed:[],finished:false};render();notify('Переверни карточку и выбери ответ')};
function answer(known){if(!review||review.finished)return;if(known)review.known++;else review.missed.push(review.ids[review.at]);review.at++;if(review.at>=review.ids.length)review.finished=true;render()}
$('knowBtn').onclick=()=>answer(true);$('dontKnowBtn').onclick=()=>answer(false);
let wasEditingFlippedCard = false;

function openEditor(id=null){
  wasEditingFlippedCard = id != null
    && currentCard()?.id === id
    && $('flashcard').classList.contains('flipped');
  editingId=id;const c=cards.find(x=>x.id===id);editingCategories=c?[...cardCategories(c)]:[];$('editorTitle').textContent=c?'Редактирование':'Новая карточка';$('frontInput').value=c?.front||'';$('backInput').value=c?.back||'';$('deleteCardBtn').classList.toggle('hidden',!c);renderEditorTags();$('editorDialog').showModal()}
function renderEditorTags(){$('editorCategoryTags').textContent=editingCategories.map(id=>categories.find(x=>x.id===id)?.name).filter(Boolean).join(' · ')||'Без категорий'}
$('addBtn').onclick=()=>openEditor();$('editCurrentBtn').onclick=()=>{if(currentCard())openEditor(currentCard().id)};
$('editorCategoryBtn').onclick=()=>openCategories('edit');

// English Cards v3.2.0
// Проверка дубликатов карточек

function normalizeCardWord(value) {
  return String(value)
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:a|an|the|to)\s+/, '')
    .trim();
}

// Поиск совпадений во всей коллекции

function findDuplicateCards(front, excludeId = null) {
  const key = normalizeCardWord(front);

  if (!key) return [];

  return cards.filter(card =>
    card.id !== excludeId &&
    normalizeCardWord(card.front) === key
  );
}

// Сохранение новой или изменённой карточки

async function saveCard(front, back) {
  const old = structuredClone(cards);
  let newCardId = null;

  if (editingId) {
    const i = cards.findIndex(c => c.id === editingId);

    if (i < 0) return;

    cards[i] = {
      ...cards[i],
      front,
      back,
      categoryIds: [...editingCategories]
    };
  } else {
    const categoryIds = unique([
      ...editingCategories,
      ...(selectedCategory ? [selectedCategory] : [])
    ]);

    const card = {
      id: uid(),
      front,
      back,
      categoryIds
    };

    cards.push(card);
    newCardId = card.id;
  }

  if (!await persist()) {
    cards = old;
    return;
  }

    $('editorDialog').close();

  if (newCardId) {
    review = null;
    makeOrder();
    index = viewIds.indexOf(newCardId);
  }

  render();

  if (wasEditingFlippedCard && currentCard()?.id === editingId) {
    $('flashcard').classList.add('flipped');
  }

  notify('Карточка сохранена');
}

// Окно предупреждения о дубликатах

function showDuplicateWarning(matches, front, back) {
  const dialog = document.createElement('dialog');

  dialog.className = 'sheet';
  dialog.id = 'duplicateDialog';
  dialog.setAttribute('aria-labelledby', 'duplicateTitle');

  dialog.innerHTML = `
    <div class="sheet-head">
      <h2 id="duplicateTitle">Такая карточка уже есть</h2>
      <button
        class="close-btn"
        id="closeDuplicate"
        type="button"
        aria-label="Закрыть"
      >×</button>
    </div>

    <p class="note" id="duplicateMessage"></p>

    <div class="cards-list" id="duplicateList"></div>

    <p class="note">
      Если у слова другое значение, можно создать
      отдельную карточку.
    </p>

    <button
      class="primary-btn"
      id="confirmDuplicate"
      type="button"
    >Всё равно добавить</button>

    <button
      class="secondary-btn"
      id="cancelDuplicate"
      type="button"
      autofocus
    >Вернуться назад</button>
  `;

  document.body.append(dialog);

  dialog.querySelector('#duplicateMessage').textContent =
    matches.length === 1
      ? 'В твоём словаре уже есть карточка с таким словом:'
      : `Найдено совпадений: ${matches.length}`;

  const list = dialog.querySelector('#duplicateList');

  for (const card of matches) {
    const item = document.createElement('div');

    item.className = 'list-item';
    item.style.flexDirection = 'column';
    item.style.alignItems = 'stretch';

    const content = document.createElement('div');
    const word = document.createElement('strong');
    const translation = document.createElement('span');

    word.textContent = card.front;
    translation.textContent = card.back;

    for (const element of [word, translation]) {
      element.style.whiteSpace = 'pre-wrap';
      element.style.overflowWrap = 'anywhere';
      element.style.overflow = 'visible';
      element.style.textOverflow = 'clip';
    }

    content.append(word, translation);

    const names = cardCategories(card)
      .map(id => categories.find(c => c.id === id)?.name)
      .filter(Boolean);

    const tags = document.createElement('span');
    tags.className = 'list-category';
    tags.textContent = names.join(' · ') || 'Без категорий';
    tags.style.whiteSpace = 'normal';

    content.append(tags);

    const editButton = document.createElement('button');

    editButton.type = 'button';
    editButton.textContent = 'Редактировать существующую';

    editButton.onclick = () => {
      dialog.close();
      $('editorDialog').close();
      openEditor(card.id);
    };

    const categoryButton = document.createElement('button');

    categoryButton.type = 'button';
    categoryButton.textContent = 'Добавить в категории';

    categoryButton.onclick = () => {
      dialog.close();
      $('editorDialog').close();
      openCategories('assign', card.id);
    };

    item.append(content, editButton, categoryButton);
    list.append(item);
  }

  const confirmButton =
    dialog.querySelector('#confirmDuplicate');

  confirmButton.textContent = editingId
    ? 'Всё равно сохранить'
    : 'Всё равно добавить';

  confirmButton.onclick = () => {
    dialog.close();
    saveCard(front, back);
  };

  dialog.querySelector('#cancelDuplicate').onclick =
    () => dialog.close();

  dialog.querySelector('#closeDuplicate').onclick =
    () => dialog.close();

  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
  }, { once: true });

  dialog.showModal();
}

// Проверка перед сохранением карточки

$('editorForm').addEventListener('submit', e => {
  e.preventDefault();

  const front = $('frontInput').value.trim();
  const back = $('backInput').value.trim();

  if (!front || !back) {
    notify('Заполни обе стороны');
    return;
  }

  const existingCard = cards.find(
    card => card.id === editingId
  );

  const wordChanged =
    !existingCard ||
    normalizeCardWord(existingCard.front) !==
    normalizeCardWord(front);

  if (wordChanged) {
    const matches = findDuplicateCards(front, editingId);

    if (matches.length > 0) {
      showDuplicateWarning(matches, front, back);
      return;
    }
  }

  saveCard(front, back);
});
$('deleteCardBtn').onclick=async()=>{if(!confirm('Удалить эту карточку?'))return;const old=cards;cards=cards.filter(c=>c.id!==editingId);if(!await persist()){cards=old;return}$('editorDialog').close();review=null;render();notify('Карточка удалена')};
$('closeEditor').onclick=()=>$('editorDialog').close();
function openCategories(mode='browse',target=null){categoryMode=mode;categoryTarget=target;$('categoriesTitle').textContent=mode==='browse'?'Выбрать категорию':mode==='edit'?'Категории карточки':'Добавить в категории';$('categoriesHint').textContent=mode==='browse'?'Выбери категорию для просмотра и повторения.':'Можно выбрать сразу несколько категорий.';$('categoryNameInput').value='';renderCategories();$('categoriesDialog').showModal()}
function renderCategories(){refreshParentOptions();const counts=categoryCounts();const list=$('categoriesList');list.replaceChildren();const items=categoryMode==='browse'?[{id:null,name:'Все карточки'},...orderedCategories()]:orderedCategories();if(!items.length){const p=document.createElement('p');p.className='note';p.textContent='Категорий ещё нет. Создай первую ниже.';list.append(p)}for(const c of items){const row=document.createElement('div');row.className='category-row';if(categoryMode!=='browse'){const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.className='category-check';checkbox.checked=(categoryMode==='edit'?editingCategories:cardCategories(cards.find(x=>x.id===categoryTarget)||{})).includes(c.id);checkbox.setAttribute('aria-label',`Категория ${c.name}`);checkbox.onchange=()=>toggleCategory(c.id,checkbox.checked);row.append(checkbox)}const label=document.createElement('button');label.type='button';label.className='category-label';label.textContent=(c.parentId?'↳ ':'')+c.name;const small=document.createElement('small');small.textContent=c.id?`${counts.get(c.id)||0} карточек`:`${cards.length} карточек`;label.append(small);label.onclick=()=>{if(categoryMode==='browse'){selectedCategory=c.id;review=null;resetOrder();render();$('categoriesDialog').close();if($('listDialog').open)renderList()}else toggleCategory(c.id,!(categoryMode==='edit'?editingCategories:cardCategories(cards.find(x=>x.id===categoryTarget)||{})).includes(c.id))};row.append(label);if(c.id){const remove=document.createElement('button');remove.type='button';remove.className='category-remove';remove.textContent='Удалить';remove.setAttribute('aria-label',`Удалить категорию ${c.name}`);remove.onclick=async()=>{if(!confirm(`Удалить категорию «${c.name}»? Сами карточки сохранятся.`))return;const oldCats=structuredClone(categories),oldCards=structuredClone(cards);categories=categories.filter(x=>x.id!==c.id).map(x=>x.parentId===c.id?{...x,parentId:null}:x);cards=cards.map(x=>({...x,categoryIds:cardCategories(x).filter(id=>id!==c.id)}));if(!await persist()){categories=oldCats;cards=oldCards;return}editingCategories=editingCategories.filter(id=>id!==c.id);if(selectedCategory===c.id){selectedCategory=null;resetOrder()}renderEditorTags();renderCategories();render();notify('Категория удалена')};row.append(remove)}list.append(row)}}
async function toggleCategory(id,on){if(categoryMode==='edit'){editingCategories=on?unique([...editingCategories,id]):editingCategories.filter(x=>x!==id);renderEditorTags()}else{const c=cards.find(x=>x.id===categoryTarget);if(!c)return;const old=structuredClone(cards);c.categoryIds=on?unique([...cardCategories(c),id]):cardCategories(c).filter(x=>x!==id);if(!await persist()){cards=old;return}}renderCategories();render();if($('listDialog').open)renderList()}
$('createCategoryBtn').onclick=async()=>{const parentId=$('categoryParent').value||null;const name=$('categoryNameInput').value.trim();if(!name){notify('Введи название');return}if(categories.some(c=>(c.parentId||null)===parentId&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase())){notify('Такая категория уже есть');return}const c={id:uid(),name,parentId};categories.push(c);if(!await persist()){categories.pop();return}$('categoryNameInput').value='';renderCategories();renderSidebar();notify('Категория создана')};
$('categoryNameInput').addEventListener('keydown',e=>{if(e.key==='Enter'){$('createCategoryBtn').click()}});
$('desktopCreateCategory').onclick=()=>openCategories('browse');$('collectionBtn').onclick=()=>openCategories('browse');$('categoryCurrentBtn').onclick=()=>{if(currentCard())openCategories('assign',currentCard().id)};$('closeCategories').onclick=()=>$('categoriesDialog').close();
$('listBtn').onclick=()=>{renderList();$('listDialog').showModal()};$('closeList').onclick=()=>$('listDialog').close();$('searchInput').oninput=renderList;$('listFilterBtn').onclick=()=>openCategories('browse');
function renderList(){const wrap=$('cardsList');wrap.replaceChildren();const q=$('searchInput').value.trim().toLocaleLowerCase();$('listFilterLabel').textContent=categories.find(c=>c.id===selectedCategory)?.name||'Все категории';const scope=categoryScope(selectedCategory);const filtered=cards.filter(c=>(!selectedCategory||matchesScope(c,scope))&&(!q||(c.front+' '+c.back).toLocaleLowerCase().includes(q)));if(!filtered.length){const p=document.createElement('p');p.className='empty-filter';p.textContent=q?'Ничего не найдено':'В этой категории ещё нет карточек';wrap.append(p);return}filtered.forEach(card=>{const item=document.createElement('div');item.className='list-item';const txt=document.createElement('div');const a=document.createElement('strong'),b=document.createElement('span');a.textContent=card.front;b.textContent=card.back;txt.append(a,b);const names=cardCategories(card).map(id=>categories.find(c=>c.id===id)?.name).filter(Boolean);if(names.length){const tag=document.createElement('span');tag.className='list-category';tag.textContent=names.join(' · ');txt.append(tag)}const open=document.createElement('button');open.textContent='Открыть';open.onclick=()=>{review=null;makeOrder();index=viewIds.indexOf(card.id);$('listDialog').close();render()};const assign=document.createElement('button');assign.textContent='▤';assign.title='Категории';assign.setAttribute('aria-label','Добавить в категории');assign.onclick=()=>openCategories('assign',card.id);const edit=document.createElement('button');edit.textContent='✎';edit.setAttribute('aria-label','Редактировать');edit.onclick=()=>{$('listDialog').close();openEditor(card.id)};item.append(txt,open,assign,edit);wrap.append(item)})}
$('settingsBtn').onclick=()=>$('settingsDialog').showModal();$('closeSettings').onclick=()=>$('settingsDialog').close();
$('exportBtn').onclick=async()=>{let snapshot;try{snapshot=await collectionStore.latest()}catch{notify('Не удалось прочитать сохранённую коллекцию');return}const blob=new Blob([JSON.stringify({format:'english-cards',version:4,exportedAt:new Date().toISOString(),cards:snapshot.cards,categories:snapshot.categories},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`kartochki-${new Date().toISOString().slice(0,10)}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);notify('Резервная копия готова')};
$('importBtn').onclick=()=>$('importFile').click();$('importFile').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(file.size>5_000_000){notify('Файл слишком большой');return}try{const data=JSON.parse(await file.text());if(data.format!=='english-cards'||![1,2,3,4].includes(data.version)||!Array.isArray(data.cards)||data.cards.length>10000||!data.cards.every(validCard)||new Set(data.cards.map(c=>c.id)).size!==data.cards.length)throw Error('Некорректная копия');const cats=data.version>=3?data.categories:[];if(!Array.isArray(cats)||cats.length>3000||!cats.every(validCategory)||!cats.every(c=>c.parentId==null||cats.some(p=>p.id===c.parentId&&!p.parentId))||new Set(cats.map(c=>c.id)).size!==cats.length)throw Error('Неверные категории');if(!confirm(`Восстановить ${data.cards.length} карточек и ${cats.length} категорий? Текущие данные будут заменены.`))return;const oldCards=cards,oldCats=categories;categories=cats;cards=data.cards.map(c=>({...c,categoryIds:Array.isArray(c.categoryIds)?unique(c.categoryIds.filter(id=>categories.some(x=>x.id===id))):[]}));if(!await persist(true)){cards=oldCards;categories=oldCats;return}selectedCategory=null;review=null;resetOrder();render();$('settingsDialog').close();notify('Резервная копия восстановлена')}catch{notify('Не удалось прочитать файл копии')}};
for(const dlg of document.querySelectorAll('dialog'))dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
function chooseStartingCard() {
  makeOrder();
  if (!viewIds.length) return;

  const storageKey = STORE + ':last-start-card';
  let previousId = null;

  try {
    previousId = localStorage.getItem(storageKey);
  } catch {
    // Случайный старт работает и без доступа к истории.
  }

  const candidates = viewIds.length > 1
    ? viewIds.filter(id => id !== previousId)
    : viewIds;

  const nextId = candidates[Math.floor(Math.random() * candidates.length)];
  index = viewIds.indexOf(nextId);

  try {
    localStorage.setItem(storageKey, nextId);
  } catch {
    // В этом случае при следующем запуске возможен повтор.
  }
}

async function startApp() {
  try {
    const data = await collectionStore.start();
    cards = data.cards;
    categories = data.categories;
    chooseStartingCard();
    render();
    ready = true;
  } catch {
    alert('Не удалось открыть словарь. Закрой и снова открой приложение. Данные на устройстве сохранены.');
  }
}
startApp();
if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));

// Индикатор фокуса виден при навигации с клавиатуры, но не при касаниях.
window.addEventListener('keydown', event => {
  if (event.key === 'Tab' || event.key.startsWith('Arrow')) document.documentElement.classList.add('keyboard-navigation');
}, true);
window.addEventListener('pointerdown', () => document.documentElement.classList.remove('keyboard-navigation'), true);
window.addEventListener('touchstart', () => document.documentElement.classList.remove('keyboard-navigation'), {passive:true, capture:true});
