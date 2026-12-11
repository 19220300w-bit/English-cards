'use strict';
const listPageSize = 60;
let listResults = [],
  shownCount = 0,
  searchTimer;
$('listBtn').onclick = () => {
  renderList();
  $('listDialog').showModal();
};
$('closeList').onclick = () => $('listDialog').close();
$('listFilterBtn').onclick = () => openCategories('browse');
$('searchInput').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderList, 100);
};
$('listDialog').addEventListener('close', () => {
  clearTimeout(searchTimer);
  listResults = [];
  $('cardsList').replaceChildren();
});
$('listDialog').addEventListener('scroll', (e) => {
  const dialog = e.currentTarget;
  if (
    dialog.scrollTop + dialog.clientHeight >= dialog.scrollHeight - 240 &&
    shownCount < listResults.length
  )
    appendPage();
});
function renderList() {
  clearTimeout(searchTimer);
  const query = $('searchInput')
    .value.trim()
    .toLocaleLowerCase()
    .replace(/[‘’ʼ]/g, "'");
  $('listFilterLabel').textContent =
    catalog.byCategory.get(selectedCategory)?.name || 'Все категории';
  const ids = idsInCategory();
  listResults = query
    ? ids.filter((id) => catalog.search.get(id).includes(query))
    : ids;
  shownCount = 0;
  $('cardsList').replaceChildren();
  $('listDialog').scrollTop = 0;
  if (!listResults.length) {
    const p = document.createElement('p');
    p.className = 'empty-filter';
    p.textContent = query
      ? 'Ничего не найдено'
      : 'В этой категории ещё нет карточек';
    $('cardsList').append(p);
    return;
  }
  appendPage();
}
function appendPage() {
  const fragment = document.createDocumentFragment();
  $('moreCards')?.remove();
  const end = Math.min(listResults.length, shownCount + listPageSize);
  while (shownCount < end) {
    const card = catalog.byId.get(listResults[shownCount++]);
    if (card) fragment.append(listItem(card));
  }
  if (end < listResults.length) {
    const more = document.createElement('button');
    more.id = 'moreCards';
    more.className = 'secondary-btn';
    more.textContent = 'Показать ещё';
    more.onclick = appendPage;
    fragment.append(more);
  }
  $('cardsList').append(fragment);
}
function listItem(card) {
  const item = document.createElement('div');
  item.className = 'list-item';
  const txt = document.createElement('div');
  const a = document.createElement('strong'),
    b = document.createElement('span');
  a.textContent = card.front;
  b.textContent = card.back;
  txt.append(a, b);
  const names = cardCategories(card)
    .map((id) => catalog.byCategory.get(id)?.name)
    .filter(Boolean);
  if (names.length) {
    const tag = document.createElement('span');
    tag.className = 'list-category';
    tag.textContent = names.join(' · ');
    txt.append(tag);
  }
  const open = document.createElement('button');
  open.textContent = 'Открыть';
  open.onclick = () => {
    review = null;
    index = viewIds.indexOf(card.id);
    $('listDialog').close();
    render();
  };
  const assign = document.createElement('button');
  assign.textContent = '▤';
  assign.title = 'Категории';
  assign.setAttribute('aria-label', 'Добавить в категории');
  assign.onclick = () => openCategories('assign', card.id);
  const edit = document.createElement('button');
  edit.textContent = '✎';
  edit.setAttribute('aria-label', 'Редактировать');
  edit.onclick = () => {
    $('listDialog').close();
    openEditor(card.id);
  };
  item.append(txt, open, assign, edit);
  return item;
}
