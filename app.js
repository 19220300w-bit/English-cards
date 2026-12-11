'use strict';
const STORE = 'english-cards-v1',
  CAT_STORE = 'english-cards-categories-v3';
const $ = (id) => document.getElementById(id);
let cards = [],
  categories = [],
  viewIds = [],
  index = 0,
  editingId = null,
  editingCategories = [],
  shuffled = false,
  reversed = false,
  selectedCategory = null,
  categoryMode = 'browse',
  categoryTarget = null,
  review = null,
  toastTimer;
const unique = (a) => [...new Set(a)];
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
const { validCard, validCategory } = backup;
let catalog = collection.build([], []),
  sidebarDirty = true;
const cardCategories = (c) =>
  Array.isArray(c.categoryIds)
    ? unique(c.categoryIds.filter((id) => catalog.byCategory.has(id)))
    : [];
function rebuild() {
  catalog = collection.build(cards, categories);
  viewIds = collection.reconcile(idsInCategory(), viewIds, shuffled);
  sidebarDirty = true;
}
function notify(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 2900);
}
let saving = false;
let ready = false;
for (const type of [
  'click',
  'submit',
  'change',
  'keydown',
  'touchend',
  'cancel',
]) {
  window.addEventListener(
    type,
    (event) => {
      if (ready && !saving) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true, passive: false },
  );
}
async function persist(replace = false) {
  saving = true;
  try {
    const edit = $('editorDialog').open ? editingId : null;
    const saved = await collectionStore.save(cards, categories, replace, edit);
    cards = saved.cards;
    categories = saved.categories;
    rebuild();
    if (review) {
      const ids = new Set(cards.map((card) => card.id));
      if (review.ids.some((id) => !ids.has(id))) review = null;
    }
    return true;
  } catch (error) {
    alert(
      error.message.startsWith('В другой вкладке')
        ? error.message
        : 'Сохранение прервано. Прежняя коллекция осталась на устройстве.',
    );
    return false;
  } finally {
    saving = false;
  }
}
function orderedCategories() {
  return catalog.ordered;
}
function categoryCounts() {
  return new Map(categories.map((c) => [c.id, catalog.ids(c.id).length]));
}
function refreshParentOptions() {
  const select = $('categoryParent');
  const previous = select.value;
  select.replaceChildren(new Option('Основная категория', ''));
  for (const c of categories.filter((c) => !c.parentId))
    select.add(new Option('Внутри «' + c.name + '»', c.id));
  if (categories.some((c) => c.id === previous && !c.parentId))
    select.value = previous;
}
function idsInCategory() {
  return catalog.ids(selectedCategory);
}
function currentCard() {
  return catalog.byId.get(review ? review.ids[review.at] : viewIds[index]);
}
function resetOrder() {
  shuffled = false;
  viewIds = idsInCategory().slice();
  index = 0;
  sidebarDirty = true;
}
function randomizeOrder() {
  viewIds = collection.shuffle(viewIds, viewIds[index]);
  index = 0;
  shuffled = true;
}
function plural(n) {
  const r = n % 10,
    h = n % 100;
  return (
    n +
    ' ' +
    (r === 1 && h !== 11
      ? 'карточка'
      : r >= 2 && r <= 4 && (h < 12 || h > 14)
        ? 'карточки'
        : 'карточек')
  );
}
// Отрисовка боковой панели с теми же категориями и данными, что и мобильный диалог.
const desktop = window.matchMedia('(min-width:1024px)');
desktop.addEventListener('change', () => {
  sidebarDirty = true;
  renderSidebar();
});
function renderSidebar() {
  const nav = $('desktopCategoryList');
  if (!nav || !sidebarDirty || !desktop.matches) return;
  sidebarDirty = false;
  nav.replaceChildren();
  const items = [{ id: null, name: 'Все карточки' }, ...orderedCategories()];
  const counts = categoryCounts();
  for (const cat of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sidebar-category';
    const active = selectedCategory === cat.id;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
    button.title = cat.name;
    const symbol = document.createElement('span');
    symbol.className = 'category-symbol';
    symbol.textContent = cat.parentId ? '↳' : cat.id ? '▤' : '▦';
    symbol.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'category-name';
    name.textContent = cat.name;
    const count = document.createElement('span');
    count.className = 'category-number';
    count.textContent = cat.id
      ? String(counts.get(cat.id) || 0)
      : String(cards.length);
    button.append(symbol, name, count);
    button.onclick = () => {
      if (selectedCategory === cat.id) return;
      selectedCategory = cat.id;
      review = null;
      resetOrder();
      render();
    };
    nav.append(button);
  }
}
function render() {
  renderSidebar();
  index = Math.max(0, Math.min(index, Math.max(0, viewIds.length - 1)));
  const has = review ? review.ids.length > 0 : viewIds.length > 0,
    card = currentCard();
  $('countText').textContent =
    plural(viewIds.length) + (selectedCategory ? ' в категории' : '');
  $('collectionBtn').innerHTML = '';
  $('collectionBtn').textContent =
    '▤ ' +
    (catalog.byCategory.get(selectedCategory)?.name || 'Все категории') +
    '  ⌄';
  $('studyView').classList.toggle('hidden', !has);
  $('emptyView').classList.toggle('hidden', has);
  $('flashcard').classList.remove('flipped');
  $('reviewBtn').textContent = review
    ? '✕ Завершить повторение'
    : '✓ Начать повторение';
  $('reviewBtn').classList.toggle('active', !!review);
  $('shuffleBtn').textContent = shuffled ? '⇄ Обычный порядок' : '⇄ Перемешать';
  $('shuffleBtn').setAttribute('aria-pressed', String(shuffled));
  $('reverseBtn').setAttribute('aria-pressed', String(reversed));
  $('reviewActions').classList.toggle('hidden', !review || review.finished);
  $('reviewResult').classList.toggle('hidden', !review?.finished);
  $('categoryCurrentBtn').disabled = !card;
  $('editCurrentBtn').disabled = !card;
  if (!has) {
    $('emptyView').querySelector('h2').textContent = cards.length
      ? 'В этой категории пока нет слов'
      : 'Начнём с первого слова?';
    $('emptyView').querySelector('p').textContent = cards.length
      ? 'Добавь карточки в выбранную категорию или переключись на все карточки.'
      : 'Создай карточку: английское слово на одной стороне, перевод — на другой.';
    return;
  }
  if (card) {
    $('frontText').textContent = reversed ? card.back : card.front;
    $('backText').textContent = reversed ? card.front : card.back;
  } else {
    $('frontText').textContent = 'Повторение завершено';
    $('backText').textContent = '';
  }
  const pos = review ? Math.min(review.at + 1, review.ids.length) : index + 1,
    total = review ? review.ids.length : viewIds.length;
  $('positionText').textContent = `${pos} / ${total}`;
  $('progress').replaceChildren();
  const bar = document.createElement('div');
  bar.style.width = `${total ? (pos / total) * 100 : 0}%`;
  $('progress').append(bar);
  $('prevBtn').disabled = !!review;
  $('nextBtn').disabled = !!review;
  $('shuffleBtn').disabled = !!review;
  $('reverseBtn').disabled = false;
  if (review?.finished) {
    $('reviewResult').replaceChildren();
    const title = document.createElement('strong');
    title.textContent = 'Повторение завершено';
    const summary = document.createElement('div');
    summary.textContent = `Знаю: ${review.known} · Не знаю: ${review.missed.length}`;
    $('reviewResult').append(title, summary);
    if (review.missed.length) {
      const retry = document.createElement('button');
      retry.textContent = 'Повторить ошибки';
      retry.onclick = () => {
        review = {
          ids: unique(review.missed),
          at: 0,
          known: 0,
          missed: [],
          finished: false,
        };
        render();
      };
      $('reviewResult').append(retry);
    }
    const done = document.createElement('button');
    done.textContent = 'Закончить';
    done.onclick = () => {
      review = null;
      render();
    };
    $('reviewResult').append(done);
  }
}
function flip() {
  if (review?.finished) return;
  $('flashcard').classList.toggle('flipped');
}
function move(n) {
  if (review) return;
  if (viewIds.length) {
    index = (index + n + viewIds.length) % viewIds.length;
    render();
  }
}
$('flashcard').addEventListener('click', flip);
$('flashcard').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    flip();
  }
  if (e.key === 'ArrowLeft') move(-1);
  if (e.key === 'ArrowRight') move(1);
});
let touchStart = null;
$('flashcard').addEventListener(
  'touchstart',
  (e) => {
    touchStart = {
      x: e.changedTouches[0].clientX,
      y: e.changedTouches[0].clientY,
    };
  },
  { passive: true },
);
$('flashcard').addEventListener(
  'touchend',
  (e) => {
    if (!touchStart) return;
    const dx = e.changedTouches[0].clientX - touchStart.x,
      dy = e.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      e.preventDefault();
      move(dx < 0 ? 1 : -1);
    }
    touchStart = null;
  },
  { passive: false },
);
$('nextBtn').onclick = () => move(1);
$('prevBtn').onclick = () => move(-1);
$('shuffleBtn').onclick = () => {
  if (shuffled) resetOrder();
  else randomizeOrder();
  render();
  notify(shuffled ? 'Карточки перемешаны' : 'Обычный порядок');
};
$('reverseBtn').onclick = () => {
  reversed = !reversed;
  render();
  notify(reversed ? 'Сначала перевод' : 'Сначала английский');
};
$('reviewBtn').onclick = () => {
  if (review) {
    review = null;
    render();
    return;
  }
  if (!viewIds.length) return;
  review = { ids: [...viewIds], at: 0, known: 0, missed: [], finished: false };
  render();
  notify('Переверни карточку и выбери ответ');
};
function answer(known) {
  if (!review || review.finished) return;
  collection.answer(review, known);
  render();
}
$('knowBtn').onclick = () => answer(true);
$('dontKnowBtn').onclick = () => answer(false);
let wasEditingFlippedCard = false;

function openEditor(id = null) {
  wasEditingFlippedCard =
    id != null &&
    currentCard()?.id === id &&
    $('flashcard').classList.contains('flipped');
  editingId = id;
  const c = cards.find((x) => x.id === id);
  editingCategories = c ? [...cardCategories(c)] : [];
  $('editorTitle').textContent = c ? 'Редактирование' : 'Новая карточка';
  $('frontInput').value = c?.front || '';
  $('backInput').value = c?.back || '';
  $('deleteCardBtn').classList.toggle('hidden', !c);
  renderEditorTags();
  $('editorDialog').showModal();
}
function renderEditorTags() {
  $('editorCategoryTags').textContent =
    editingCategories
      .map((id) => categories.find((x) => x.id === id)?.name)
      .filter(Boolean)
      .join(' · ') || 'Без категорий';
}
$('addBtn').onclick = () => openEditor();
$('editCurrentBtn').onclick = () => {
  if (currentCard()) openEditor(currentCard().id);
};
$('editorCategoryBtn').onclick = () => openCategories('edit');

const normalizeCardWord = collection.normalizeWord;
function findDuplicateCards(front, excludeId = null) {
  const key = normalizeCardWord(front);
  return key
    ? (catalog.byWord.get(key) || []).filter((card) => card.id !== excludeId)
    : [];
}
// Сохранение новой или изменённой карточки

async function saveCard(front, back) {
  const old = cards;
  let newCardId = null;

  if (editingId) {
    const i = cards.findIndex((c) => c.id === editingId);

    if (i < 0) return;

    cards = cards.slice();
    cards[i] = {
      ...cards[i],
      front,
      back,
      categoryIds: [...editingCategories],
    };
  } else {
    const categoryIds = unique([
      ...editingCategories,
      ...(selectedCategory ? [selectedCategory] : []),
    ]);

    const card = {
      id: uid(),
      front,
      back,
      categoryIds,
    };

    cards = cards.concat(card);
    newCardId = card.id;
  }

  if (!(await persist())) {
    cards = old;
    return;
  }

  $('editorDialog').close();

  if (newCardId) {
    review = null;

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
      .map((id) => categories.find((c) => c.id === id)?.name)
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

  const confirmButton = dialog.querySelector('#confirmDuplicate');

  confirmButton.textContent = editingId
    ? 'Всё равно сохранить'
    : 'Всё равно добавить';

  confirmButton.onclick = () => {
    dialog.close();
    saveCard(front, back);
  };

  dialog.querySelector('#cancelDuplicate').onclick = () => dialog.close();

  dialog.querySelector('#closeDuplicate').onclick = () => dialog.close();

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener(
    'close',
    () => {
      dialog.remove();
    },
    { once: true },
  );

  dialog.showModal();
}

// Проверка перед сохранением карточки

$('editorForm').addEventListener('submit', (e) => {
  e.preventDefault();

  const front = $('frontInput').value.trim();
  const back = $('backInput').value.trim();

  if (!front || !back) {
    notify('Заполни обе стороны');
    return;
  }

  const existingCard = cards.find((card) => card.id === editingId);

  const wordChanged =
    !existingCard ||
    normalizeCardWord(existingCard.front) !== normalizeCardWord(front);

  if (wordChanged) {
    const matches = findDuplicateCards(front, editingId);

    if (matches.length > 0) {
      showDuplicateWarning(matches, front, back);
      return;
    }
  }

  saveCard(front, back);
});
$('deleteCardBtn').onclick = async () => {
  if (!confirm('Удалить эту карточку?')) return;
  const old = cards;
  cards = cards.filter((c) => c.id !== editingId);
  if (!(await persist())) {
    cards = old;
    return;
  }
  $('editorDialog').close();
  review = null;
  render();
  notify('Карточка удалена');
};
$('closeEditor').onclick = () => $('editorDialog').close();
for (const dlg of document.querySelectorAll('dialog'))
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
function chooseStartingCard() {
  if (!viewIds.length) return;

  const storageKey = STORE + ':last-start-card';
  let previousId = null;

  try {
    previousId = localStorage.getItem(storageKey);
  } catch {
    // Случайный старт работает и без доступа к истории.
  }

  const candidates =
    viewIds.length > 1 ? viewIds.filter((id) => id !== previousId) : viewIds;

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
    rebuild();
    chooseStartingCard();
    render();
    ready = true;
  } catch {
    alert(
      'Не удалось открыть словарь. Закрой и снова открой приложение. Данные на устройстве сохранены.',
    );
  }
}
startApp();
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost')
)
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('./sw.js').catch(() => {}),
  );

// Индикатор фокуса виден при навигации с клавиатуры, но не при касаниях.
window.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow'))
      document.documentElement.classList.add('keyboard-navigation');
  },
  true,
);
window.addEventListener(
  'pointerdown',
  () => document.documentElement.classList.remove('keyboard-navigation'),
  true,
);
window.addEventListener(
  'touchstart',
  () => document.documentElement.classList.remove('keyboard-navigation'),
  { passive: true, capture: true },
);
