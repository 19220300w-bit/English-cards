'use strict';
function openCategories(mode = 'browse', target = null) {
  categoryMode = mode;
  categoryTarget = target;
  $('categoriesTitle').textContent =
    mode === 'browse'
      ? 'Выбрать категорию'
      : mode === 'edit'
        ? 'Категории карточки'
        : 'Добавить в категории';
  $('categoriesHint').textContent =
    mode === 'browse'
      ? 'Выбери категорию для просмотра и повторения.'
      : 'Можно выбрать сразу несколько категорий.';
  $('categoryNameInput').value = '';
  renderCategories();
  $('categoriesDialog').showModal();
}
function renderCategories() {
  refreshParentOptions();
  const counts = categoryCounts();
  const list = $('categoriesList');
  list.replaceChildren();
  const target = catalog.byId.get(categoryTarget);
  const checkedIds = new Set(
    categoryMode === 'edit' ? editingCategories : cardCategories(target || {}),
  );
  const items =
    categoryMode === 'browse'
      ? [{ id: null, name: 'Все карточки' }, ...orderedCategories()]
      : orderedCategories();
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = 'Категорий ещё нет. Создай первую ниже.';
    list.append(p);
  }
  for (const c of items) {
    const row = document.createElement('div');
    row.className = 'category-row';
    if (categoryMode !== 'browse') {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'category-check';
      checkbox.checked = checkedIds.has(c.id);
      checkbox.setAttribute('aria-label', `Категория ${c.name}`);
      checkbox.onchange = () => toggleCategory(c.id, checkbox.checked);
      row.append(checkbox);
    }
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'category-label';
    label.textContent = (c.parentId ? '↳ ' : '') + c.name;
    const small = document.createElement('small');
    small.textContent = c.id
      ? `${counts.get(c.id) || 0} карточек`
      : `${cards.length} карточек`;
    label.append(small);
    label.onclick = () => {
      if (categoryMode === 'browse') {
        selectedCategory = c.id;
        review = null;
        resetOrder();
        render();
        $('categoriesDialog').close();
        if ($('listDialog').open) renderList();
      } else toggleCategory(c.id, !checkedIds.has(c.id));
    };
    row.append(label);
    if (c.id) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'category-remove';
      remove.textContent = 'Удалить';
      remove.setAttribute('aria-label', `Удалить категорию ${c.name}`);
      remove.onclick = async () => {
        if (
          !confirm(`Удалить категорию «${c.name}»? Сами карточки сохранятся.`)
        )
          return;
        const oldCats = categories,
          oldCards = cards;
        categories = categories
          .filter((x) => x.id !== c.id)
          .map((x) => (x.parentId === c.id ? { ...x, parentId: null } : x));
        cards = cards.map((x) => ({
          ...x,
          categoryIds: cardCategories(x).filter((id) => id !== c.id),
        }));
        if (!(await persist())) {
          categories = oldCats;
          cards = oldCards;
          return;
        }
        editingCategories = editingCategories.filter((id) => id !== c.id);
        if (selectedCategory === c.id) {
          selectedCategory = null;
          resetOrder();
        }
        renderEditorTags();
        renderCategories();
        render();
        if ($('listDialog').open) renderList();
        notify('Категория удалена');
      };
      row.append(remove);
    }
    list.append(row);
  }
}
async function toggleCategory(id, on) {
  if (categoryMode === 'edit') {
    editingCategories = on
      ? unique([...editingCategories, id])
      : editingCategories.filter((x) => x !== id);
    renderEditorTags();
  } else {
    const c = cards.find((x) => x.id === categoryTarget);
    if (!c) return;
    const old = cards;
    const categoryIds = on
      ? unique([...cardCategories(c), id])
      : cardCategories(c).filter((x) => x !== id);
    cards = cards.map((x) => (x === c ? { ...c, categoryIds } : x));
    if (!(await persist())) {
      cards = old;
      return;
    }
  }
  renderCategories();
  render();
  if ($('listDialog').open) renderList();
}
$('createCategoryBtn').onclick = async () => {
  const parentId = $('categoryParent').value || null;
  const name = $('categoryNameInput').value.trim();
  if (!name) {
    notify('Введи название');
    return;
  }
  if (
    categories.some(
      (c) =>
        (c.parentId || null) === parentId &&
        c.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  ) {
    notify('Такая категория уже есть');
    return;
  }
  const c = { id: uid(), name, parentId };
  const before = categories;
  categories = categories.concat(c);
  if (!(await persist())) {
    categories = before;
    return;
  }
  $('categoryNameInput').value = '';
  renderCategories();
  renderSidebar();
  notify('Категория создана');
};
$('categoryNameInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    $('createCategoryBtn').click();
  }
});
$('desktopCreateCategory').onclick = () => openCategories('browse');
$('collectionBtn').onclick = () => openCategories('browse');
$('categoryCurrentBtn').onclick = () => {
  if (currentCard()) openCategories('assign', currentCard().id);
};
$('closeCategories').onclick = () => $('categoriesDialog').close();
