'use strict';
async function openDataSettings() {
  const button = $('restorePreviousBtn');
  button.hidden = true;
  $('settingsDialog').showModal();
  try {
    const previous = await collectionStore.previous();
    if (previous) {
      button.textContent =
        'Вернуть предыдущую коллекцию (' + plural(previous.cards.length) + ')';
      button.hidden = false;
    }
  } catch {
    alert('Не удалось проверить предыдущую копию.');
  }
}
$('settingsBtn').onclick = openDataSettings;
$('closeSettings').onclick = () => $('settingsDialog').close();
$('exportBtn').onclick = async () => {
  try {
    const json = backup.encode(await collectionStore.latest());
    const url = URL.createObjectURL(
      new Blob([json], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kartochki-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Резервная копия готова');
  } catch (error) {
    alert('Не удалось подготовить копию. ' + error.message);
  }
};

async function restore(data, undo = false) {
  const action = undo
    ? 'Вернуть предыдущую коллекцию'
    : 'Восстановить из файла';
  if (
    !confirm(
      action +
        ' (' +
        plural(data.cards.length) +
        ', категорий — ' +
        data.categories.length +
        ')? Текущая коллекция заменится и останется доступна в «Моих данных» до следующего восстановления.',
    )
  )
    return;
  const oldCards = cards,
    oldCategories = categories;
  cards = data.cards;
  categories = data.categories;
  if (!(await persist(true))) {
    cards = oldCards;
    categories = oldCategories;
    return;
  }
  selectedCategory = null;
  review = null;
  resetOrder();
  render();
  $('settingsDialog').close();
  notify('Коллекция восстановлена');
}
$('restorePreviousBtn').onclick = async () => {
  try {
    const previous = await collectionStore.previous();
    if (!previous) throw new Error('Предыдущая копия отсутствует.');
    await restore(previous, true);
  } catch (error) {
    alert(error.message);
  }
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  // Warn before large allocations without making a valid export unrestorable.
  if (
    file.size > 25000000 &&
    !confirm(
      'Большая копия может потребовать много памяти. Продолжить загрузку?',
    )
  )
    return;
  try {
    const data = backup.decode(
      JSON.parse((await file.text()).replace(/^\uFEFF/, '')),
    );
    await restore(data);
  } catch (error) {
    alert(
      error instanceof SyntaxError
        ? 'Не удалось прочитать JSON. Проверь файл.'
        : error.message,
    );
  }
};
