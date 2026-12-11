'use strict';
// Pure collection operations shared by the app and the tests.
const collection = (() => {
  function normalizeWord(value) {
    return value
      .normalize('NFKC')
      .toLocaleLowerCase('en-US')
      .replace(/[‘’ʼ]/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:a|an|the|to)\s+/, '')
      .trim();
  }
  function build(cards, categories) {
    const byId = new Map(),
      byWord = new Map(),
      byCategory = new Map();
    const children = new Map(),
      members = new Map(),
      search = new Map();
    for (const cat of categories) {
      byCategory.set(cat.id, cat);
      const parent = cat.parentId || null;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(cat);
      members.set(cat.id, []);
    }
    const ordered = (children.get(null) || []).flatMap((parent) => [
      parent,
      ...(children.get(parent.id) || []),
    ]);
    for (const card of cards) {
      byId.set(card.id, card);
      const word = normalizeWord(card.front);
      if (!byWord.has(word)) byWord.set(word, []);
      byWord.get(word).push(card);
      search.set(
        card.id,
        (card.front + ' ' + card.back)
          .toLocaleLowerCase()
          .replace(/[‘’ʼ]/g, "'"),
      );
      const topics = new Set(
        Array.isArray(card.categoryIds) ? card.categoryIds : [],
      );
      for (const id of [...topics]) {
        const parent = byCategory.get(id)?.parentId;
        if (parent) topics.add(parent);
      }
      for (const id of topics) members.get(id)?.push(card.id);
    }
    const all = [...byId.keys()];
    return {
      byId,
      byCategory,
      ordered,
      byWord,
      search,
      ids: (id) => (id ? members.get(id) || [] : all),
    };
  }
  function reconcile(valid, previous, shuffled) {
    if (!shuffled) return valid.slice();
    const remaining = new Set(valid);
    const kept = previous.filter((id) => remaining.delete(id));
    return kept.concat([...remaining]);
  }
  function shuffle(ids, previous) {
    const result = ids.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    if (result.length > 1 && result[0] === previous)
      [result[0], result[1]] = [result[1], result[0]];
    return result;
  }
  function answer(review, known) {
    if (!review || review.finished) return;
    if (known) review.known++;
    else review.missed.push(review.ids[review.at]);
    review.at++;
    review.finished = review.at >= review.ids.length;
  }
  return { build, normalizeWord, reconcile, shuffle, answer };
})();
if (typeof module !== 'undefined') module.exports = collection;
