const { chromium } = require(process.env.PW_MODULE || 'playwright-core');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname);
let serving = process.env.PREVIOUS_APP || root;
const server = http.createServer((req, res) => {
  let name =
    new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (
    !/^(icons\/)?[a-zA-Z0-9._-]+$/.test(name) ||
    !fs.statSync(path.join(serving, name), { throwIfNoEntry: false })?.isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  const mime = {
    js: 'application/javascript',
    html: 'text/html',
    css: 'text/css',
    svg: 'image/svg+xml',
    png: 'image/png',
    webmanifest: 'application/manifest+json',
  };
  res.setHeader('content-type', mime[name.split('.').pop()] || 'text/plain');
  res.setHeader('cache-control', 'no-store');
  res.end(fs.readFileSync(path.join(serving, name)));
});
const sample = {
  format: 'english-cards',
  version: 4,
  categories: [
    { id: 'p', name: 'Main' },
    { id: 's', name: 'Sub', parentId: 'p' },
  ],
  cards: Array.from({ length: 125 }, (_, i) => ({
    id: String(i),
    front: 'Word ' + i,
    back: 'Слово ' + i,
    categoryIds: i === 1 ? ['p', 's'] : ['s'],
  })),
};
async function run() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--host-resolver-rules=MAP localhost 127.0.0.1'],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 850 },
    });
    const page = await context.newPage();
    const errors = [],
      alerts = [];
    page.setDefaultTimeout(9000);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message, e.stack?.slice(0, 350));
    });
    page.on('response', (r) => {
      if (r.status() >= 400) console.error(r.status(), r.url());
    });
    page.on('dialog', async (d) => {
      if (d.type() === 'alert') {
        alerts.push(d.message());
      }
      await d.accept();
    });
    const click = (id) => page.click('#' + id);
    const start = async () => {
      await page.goto(url);
      await page.waitForFunction(
        () =>
          window.document.getElementById('countText') &&
          typeof ready !== 'undefined' &&
          ready,
      );
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    };
    const file = (data) => ({
      name: 'cards.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
    async function load(data) {
      await click('settingsBtn');
      await page.setInputFiles('#importFile', file(data));
      await page.waitForSelector('#settingsDialog', { state: 'hidden' });
    }
    const snapshot = () =>
      page.evaluate(async () => {
        const { cards, categories } = await collectionStore.latest();
        return { cards, categories };
      });
    await start();
    if (process.env.PREVIOUS_APP) {
      const { cards, categories } = JSON.parse(
        fs.readFileSync(process.env.TEST_COLLECTION),
      );
      await load({ format: 'english-cards', version: 3, cards, categories });
      assert.deepEqual(await snapshot(), { cards, categories });
      serving = root;
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const previous = reg.active;
        await reg.update();
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error('Worker activation timed out')),
            12000,
          );
          const check = () => {
            if (
              reg.active &&
              reg.active !== previous &&
              reg.active.state === 'activated' &&
              navigator.serviceWorker.controller === reg.active
            ) {
              clearTimeout(timeout);
              resolve();
            } else setTimeout(check, 50);
          };
          check();
        });
      });
      await page.waitForFunction(
        async () =>
          (await caches.keys()).includes('english-cards-static-v3-6-0') &&
          !(await caches.keys()).includes('english-cards-static-v3-5-0'),
      );
      await page.reload();
      await page.waitForFunction(() => typeof catalog !== 'undefined' && ready);
      assert.deepEqual(await snapshot(), { cards, categories });
      console.log('Upgrade verified', cards.length, categories.length);
    }
    await load(sample);
    assert.deepEqual(await snapshot(), {
      cards: sample.cards,
      categories: sample.categories,
    });
    await page.click('#desktopCategoryList button:nth-child(2)');
    assert.match(await page.textContent('#countText'), /^125 /);
    await page.evaluate(() => {
      window.originalSidebar = document.querySelector(
        '#desktopCategoryList button',
      );
      window.originalOrder = viewIds;
    });
    await click('nextBtn');
    assert.equal(
      await page.evaluate(
        () =>
          originalSidebar ===
            document.querySelector('#desktopCategoryList button') &&
          originalOrder === viewIds,
      ),
      true,
    );
    await click('listBtn');
    assert.equal(await page.locator('#cardsList .list-item').count(), 60);
    await page.evaluate(() => {
      const el = document.querySelector('#listDialog');
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForFunction(
      () => document.querySelectorAll('#cardsList .list-item').length >= 120,
    );
    await page.fill('#searchInput', 'слово 124');
    await page.waitForFunction(
      () => document.querySelectorAll('#cardsList .list-item').length === 1,
    );
    await page.click('#cardsList .list-item button');
    assert.equal(await page.textContent('#frontText'), 'Word 124');
    await click('flashcard');
    await click('editCurrentBtn');
    await page.fill('#backInput', 'Изменено');
    await click('saveCardBtn');
    await page.waitForSelector('#editorDialog', { state: 'hidden' });
    assert.equal((await snapshot()).cards[124].back, 'Изменено');
    assert.equal(
      await page.evaluate(() =>
        document.querySelector('#flashcard').classList.contains('flipped'),
      ),
      true,
    );
    await click('addBtn');
    await page.fill('#frontInput', 'The word 124');
    await page.fill('#backInput', 'Другое');
    await click('saveCardBtn');
    await click('cancelDuplicate');
    await click('closeEditor');
    await click('shuffleBtn');
    await click('reviewBtn');
    await click('dontKnowBtn');
    await click('knowBtn');
    assert.deepEqual(
      await page.evaluate(() => [
        review.at,
        review.missed.length,
        review.known,
      ]),
      [2, 1, 1],
    );
    await click('reviewBtn');
    const edited = await snapshot();
    await click('settingsBtn');
    const download = page.waitForEvent('download');
    await click('exportBtn');
    const exported = JSON.parse(fs.readFileSync(await (await download).path()));
    assert.deepEqual(exported.cards, edited.cards);
    await page.setInputFiles(
      '#importFile',
      file({ ...sample, cards: [sample.cards[0], sample.cards[0]] }),
    );
    await page.waitForFunction(
      () => document.querySelector('#importFile').value === '',
    );
    for (let tick = 0; tick < 100 && !alerts.length; tick++)
      await page.waitForTimeout(25);
    assert.equal(alerts.length, 1);
    assert.deepEqual(await snapshot(), edited);
    await click('closeSettings');
    await load({ ...sample, cards: sample.cards.slice(0, 2) });
    await start();
    await click('settingsBtn');
    await click('restorePreviousBtn');
    await page.waitForSelector('#settingsDialog', { state: 'hidden' });
    assert.deepEqual(await snapshot(), edited);
    const big = {
      ...sample,
      cards: Array.from({ length: 1700 }, (_, i) => ({
        ...sample.cards[0],
        id: String(i),
        back: 'я'.repeat(1500),
      })),
    };
    await load(big);
    await click('settingsBtn');
    const bigDownload = page.waitForEvent('download');
    await click('exportBtn');
    const saved = await (await bigDownload).path();
    assert.ok(fs.statSync(saved).size > 5000000);
    await page.setInputFiles('#importFile', saved);
    await page.waitForSelector('#settingsDialog', { state: 'hidden' });
    assert.deepEqual(await snapshot(), {
      cards: big.cards,
      categories: big.categories,
    });
    await load(exported);
    // A stale tab must never overwrite a restored collection.
    const other = await context.newPage();
    await other.goto(url);
    await other.waitForFunction(() => typeof ready !== 'undefined' && ready);
    await load({ ...sample, cards: sample.cards.slice(0, 1) });
    assert.equal(
      await other.evaluate(async () => {
        try {
          await collectionStore.save(cards, categories, false, null);
          return false;
        } catch (e) {
          return e.message.startsWith('В другой вкладке');
        }
      }),
      true,
    );
    await other.close();
    await click('settingsBtn');
    await click('restorePreviousBtn');
    await page.waitForSelector('#settingsDialog', { state: 'hidden' });
    assert.deepEqual(await snapshot(), edited);
    // A failed transaction must leave both snapshots intact.
    assert.equal(
      await page.evaluate(async () => {
        const before = JSON.stringify([
          await collectionStore.latest(),
          await collectionStore.previous(),
        ]);
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, key) {
          if (key === 'current') throw new Error('test failure');
          return put.call(this, value, key);
        };
        try {
          await collectionStore.save([], [], true, null);
          return false;
        } catch {
          return (
            JSON.stringify([
              await collectionStore.latest(),
              await collectionStore.previous(),
            ]) === before
          );
        } finally {
          IDBObjectStore.prototype.put = put;
        }
      }),
      true,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof ready !== 'undefined' && ready);
    assert.deepEqual(await snapshot(), edited);
    await click('collectionBtn');
    await page.click('#categoriesList .category-row:nth-child(3) button');
    assert.match(await page.textContent('#countText'), /^125 /);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    assert.equal(alerts.length, 1);
    console.log(
      'PASS: navigation, search, categories, edit, duplicate, review, export, invalid file, undo, >5 MB, offline mobile layout',
    );
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e.message.slice(0, 800), e.stack?.split('\n').slice(-4));
    process.exitCode = 1;
  })
  .finally(() => server.close());
