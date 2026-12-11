'use strict';
const backup = (() => {
  const hasId = (item) => typeof item?.id === 'string' && !!item.id.trim();
  const validText = (value, limit) =>
    typeof value === 'string' && !!value.trim() && value.length <= limit;
  const validCard = (c) =>
    hasId(c) && validText(c.front, 2000) && validText(c.back, 2000);
  const validCategory = (c) => hasId(c) && validText(c.name, 70);

  function validate(items, valid, message) {
    if (
      !Array.isArray(items) ||
      !items.every(valid) ||
      new Set(items.map((item) => item.id)).size !== items.length
    )
      throw new Error(message);
  }

  function decode(data) {
    if (
      data?.format !== 'english-cards' ||
      ![1, 2, 3, 4].includes(data.version)
    )
      throw new Error('Неизвестный формат или версия файла.');
    validate(
      data.cards,
      validCard,
      'Проверь текст карточек и их идентификаторы.',
    );
    const categories = data.version >= 3 ? data.categories : [];
    validate(
      categories,
      validCategory,
      'Проверь названия и идентификаторы категорий.',
    );
    const byId = new Map(categories.map((c) => [c.id, c]));
    for (const c of categories) {
      if (c.parentId == null) continue;
      const parent = byId.get(c.parentId);
      if (!parent || parent.parentId != null)
        throw new Error('Неверная вложенность категорий.');
    }
    const cards = data.cards.map((c) => {
      const ids = data.version < 3 ? [] : (c.categoryIds ?? []);
      if (!Array.isArray(ids) || !ids.every((id) => byId.has(id)))
        throw new Error(
          'В файле есть неверные ссылки на категории. Коллекция не изменена.',
        );
      return { ...c, categoryIds: [...new Set(ids)] };
    });
    return { cards, categories };
  }
  function encode({ cards, categories }) {
    const json = JSON.stringify({
      format: 'english-cards',
      version: 4,
      exportedAt: new Date().toISOString(),
      cards,
      categories,
    });
    // Verify the exact bytes that the restore button will read.
    decode(JSON.parse(json));
    return json;
  }
  return { validCard, validCategory, decode, encode };
})();
if (typeof module !== 'undefined') module.exports = backup;
