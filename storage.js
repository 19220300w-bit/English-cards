'use strict';

// A read/write IndexedDB transaction serializes updates across tabs.
const collectionStore = (() => {
  const databaseName = 'english-cards-collection';
  const table = 'collection';
  const key = 'current';
  let database;
  let base;
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  function conflict() {
    return new Error(
      'В другой вкладке изменилась коллекция. Скопируй нужные правки и открой приложение заново.',
    );
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(table);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  function transaction(mode, transform, readKey = key) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(table, mode);
      const store = tx.objectStore(table);
      const request = store.get(readKey);
      let result, failure;
      request.onsuccess = () => {
        try {
          result = transform(request.result, store);
          if (mode === 'readwrite' && result !== request.result)
            store.put(result, key);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(failure || tx.error || new Error('Запись прервана.'));
    });
  }

  function legacyList(key, validate) {
    const raw = localStorage.getItem(key);
    const items = raw === null ? [] : JSON.parse(raw);
    if (
      !Array.isArray(items) ||
      !items.every(validate) ||
      new Set(items.map((item) => item.id)).size !== items.length
    ) {
      throw new Error('Не удалось прочитать прежнюю коллекцию.');
    }
    return items;
  }

  async function start() {
    database = await open();
    base = await transaction(
      'readwrite',
      (existing) =>
        existing || {
          revision: 0,
          generation: 0,
          cards: legacyList(STORE, validCard),
          categories: legacyList(CAT_STORE, validCategory),
        },
    );
    return structuredClone(base);
  }

  function mergeCards(local, remote) {
    const originals = new Map(base.cards.map((card) => [card.id, card]));
    const merged = new Map(remote.map((card) => [card.id, card]));
    const apply = (id, previous, next) => {
      if (same(previous, next)) return;
      if (!same(previous, merged.get(id)) && !same(next, merged.get(id)))
        throw conflict();
      if (next === undefined) merged.delete(id);
      else merged.set(id, next);
    };
    for (const card of local) {
      apply(card.id, originals.get(card.id), card);
      originals.delete(card.id);
    }
    for (const [id, previous] of originals) apply(id, previous, undefined);
    return [...merged.values()];
  }

  async function save(cards, categories, replace, editorId) {
    const next = await transaction('readwrite', (current, store) => {
      if (!current || current.generation !== base.generation) throw conflict();
      if (current.revision !== base.revision) {
        // Structural edits and imports require the exact collection shown to the user.
        if (
          replace ||
          !same(categories, base.categories) ||
          !same(current.categories, base.categories)
        )
          throw conflict();
        if (
          editorId &&
          !same(
            base.cards.find((c) => c.id === editorId),
            current.cards.find((c) => c.id === editorId),
          )
        )
          throw conflict();
        cards = mergeCards(cards, current.cards);
      }
      // Commit the recovery point and the replacement together, or neither.
      if (replace) store.put(current, 'previous');
      return {
        cards,
        categories,
        revision: current.revision + 1,
        generation: current.generation + (replace ? 1 : 0),
      };
    });
    base = structuredClone(next);
    return next;
  }

  return {
    start,
    save,
    previous: () => transaction('readonly', (value) => value, 'previous'),
    latest: () => transaction('readonly', (current) => current),
  };
})();
