const { test } = require('node:test');
const assert = require('node:assert/strict');
const backup = require('./backup.js');
const {
  build,
  shuffle,
  normalizeWord,
  reconcile,
  answer,
} = require('./collection.js');
const categories = [
  { id: 'p', name: 'Food' },
  { id: 's', name: 'Fruit', parentId: 'p' },
  { id: 't', name: 'Other' },
];
const cards = [
  { id: '1', front: 'An apple', back: 'Яблоко', categoryIds: ['s', 'p'] },
  { id: '2', front: 'Pear', back: 'Груша', categoryIds: ['s', 't'] },
];
test('parents include children once and preserve order', () => {
  const index = build(cards, categories);
  assert.deepEqual(index.ids('p'), ['1', '2']);
  assert.deepEqual(index.ids('t'), ['2']);
  assert.deepEqual(index.ids('s'), ['1', '2']);
  assert.equal(index.byWord.get('apple')[0].id, '1');
  assert.equal(index.search.get('2').includes('груша'), true);
});
test('duplicates ignore articles, spaces, case and typographic apostrophes', () => {
  assert.equal(normalizeWord('  TO  let’s    GO '), normalizeWord("let's go"));
  assert.equal(normalizeWord('An apple'), 'apple');
  assert.notEqual(normalizeWord('apple pie'), normalizeWord('apple'));
});
test('shuffled order survives edits, deletion and insertion', () => {
  const ids = ['a', 'b', 'c'];
  const shuffled = shuffle(ids, 'a');
  assert.notEqual(shuffled[0], 'a');
  assert.deepEqual(shuffled.slice().sort(), ids);
  assert.deepEqual(reconcile(['a', 'b', 'd'], ['b', 'c', 'a'], true), [
    'b',
    'a',
    'd',
  ]);
  assert.deepEqual(reconcile(ids, shuffled, false), ids);
});
test('review records missed IDs and stops after the last answer', () => {
  const r = { ids: ['a', 'b'], at: 0, known: 0, missed: [], finished: false };
  answer(r, false);
  answer(r, true);
  answer(r, true);
  assert.deepEqual([r.known, r.missed, r.finished, r.at], [1, ['a'], true, 2]);
});
test('round trip preserves category links and supports all file versions', () => {
  const payload = JSON.parse(backup.encode({ cards, categories }));
  assert.equal(payload.version, 4);
  for (const version of [1, 2, 3, 4]) {
    const restored = backup.decode({ ...payload, version });
    assert.deepEqual(restored.categories, version >= 3 ? categories : []);
    assert.deepEqual(
      restored.cards,
      version >= 3 ? cards : cards.map((c) => ({ ...c, categoryIds: [] })),
    );
  }
});
test('invalid data rejected before any replacement', () => {
  const source = { format: 'english-cards', version: 4, cards, categories };
  for (const diff of [
    { cards: [cards[0], cards[0]] },
    { categories: [...categories, categories[0]] },
    { cards: [{ ...cards[0], front: ' ' }] },
    { categories: categories.slice(1) },
    { cards: [{ ...cards[0], categoryIds: ['missing'] }] },
    { version: 5 },
  ]) {
    assert.throws(() => backup.decode({ ...source, ...diff }));
  }
});
test('large exports remain readable above previous size and count limits', () => {
  const large = Array.from({ length: 10001 }, (_, i) => ({
    ...cards[0],
    id: String(i),
    back: 'я'.repeat(260),
  }));
  const many = Array.from({ length: 3001 }, (_, i) => ({
    id: 'c' + i,
    name: 'Group ' + i,
  }));
  const json = backup.encode({
    cards: large,
    categories: [...categories, ...many],
  });
  assert.ok(Buffer.byteLength(json) > 5000000);
  assert.deepEqual(backup.decode(JSON.parse(json)), {
    cards: large,
    categories: [...categories, ...many],
  });
});
