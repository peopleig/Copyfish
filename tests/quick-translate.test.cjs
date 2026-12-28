/* Personal fork tests, 2026-12-28. Run: node --test tests/*.test.cjs */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { googleURL, popupBounds, createController } = require('../scripts/quick-translate.js');

function fixture(capture = async () => 'data:image/png;base64,fixture', persisted = {}) {
  const local = {}, session = persisted, windows = new Map(), tabs = new Map(), notices = [];
  let nextId = 1;
  const storage = data => ({
    get: async keys => typeof keys === 'string' ? { [keys]: data[keys] } : { ...keys, ...data },
    set: async values => Object.assign(data, values),
    remove: async key => { delete data[key]; }
  });
  const api = {
    runtime: { id: 'personal', getURL: path => 'chrome-extension://personal/' + path },
    storage: { local: storage(local), session: storage(session) },
    action: { setBadgeText: async () => {} },
    notifications: { create: async n => notices.push(n) },
    system: { display: { getInfo: async () => [{ isPrimary: true, workArea: { left: 0, top: 0, width: 1366, height: 728 } }] } },
    windows: {
      get: async id => { if (!windows.has(id)) throw Error('closed'); return windows.get(id); },
      create: async opts => {
        const id = nextId++, tabId = nextId++;
        const win = { id, state: 'normal', ...opts, tabs: [{ id: tabId }] };
        windows.set(id, win); tabs.set(tabId, { id: tabId, windowId: id, url: opts.url });
        return win;
      },
      update: async (id, opts) => { if (!windows.has(id)) throw Error('closed'); return Object.assign(windows.get(id), opts); }
    },
    tabs: {
      get: async id => { if (!tabs.has(id)) throw Error('closed'); return tabs.get(id); },
      update: async (id, opts) => { if (!tabs.has(id)) throw Error('closed'); return Object.assign(tabs.get(id), opts); }
    }
  };
  const controller = createController(api, capture);
  const current = () => {
    const tab = [...tabs.values()].at(-1);
    return { id: api.runtime.id, url: tab.url, tab };
  };
  const message = (evt, extra = {}, sender = current()) => controller.message({ evt, jobId: new URL(sender.url).searchParams.get('job'), ...extra }, sender);
  return { api, controller, local, session, windows, tabs, notices, current, message };
}

test('Unicode and punctuation round-trip exactly; empty/long inputs rejected', () => {
  for (const text of ['हिन्दी क्ष ज्ञ श्र', 'कर्मण्येवाधिकारस्ते', 'a + b & c # ? % "quotes"\nnext 🙂', '<img src=x>']) {
    const url = new URL(googleURL('  ' + text + '\n', 'hi'));
    assert.equal(url.origin, 'https://translate.google.com');
    assert.equal(url.searchParams.get('text'), text);
    assert.equal(url.searchParams.get('sl'), 'auto');
    assert.equal(url.searchParams.get('tl'), 'hi');
  }
  assert.throws(() => googleURL(' \n'));
  assert.throws(() => googleURL('a'.repeat(4001)), /shorter/);
  assert.equal(new URL(googleURL('a'.repeat(4000))).searchParams.get('text').length, 4000);
  assert.equal(new URL(googleURL('text', 'invalid')).searchParams.get('tl'), 'en');
});

test('bottom-right defaults, saved bounds and off-screen bounds are clamped', () => {
  const area = { left: 0, top: 0, width: 1366, height: 728 };
  assert.deepEqual(popupBounds(area), { width: 480, height: 500, left: 870, top: 212 });
  assert.deepEqual(popupBounds(area, { width: 600, height: 400, left: 12, top: 14 }), { width: 600, height: 400, left: 12, top: 14 });
  assert.deepEqual(popupBounds({ left: 0, top: 0, width: 400, height: 280 }, { width: 900, height: 900, left: 4000, top: -10 }), { width: 400, height: 280, left: 0, top: 0 });
});

test('ten jobs reuse one popup, remember bounds and use persistent target', async () => {
  const f = fixture();
  for (let i = 0; i < 10; i++) {
    await f.controller.start();
    assert.equal((await f.message('quick-ready')).image, 'data:image/png;base64,fixture');
    if (i === 5) f.local.quickTranslateTarget = 'hi';
    assert.deepEqual(await f.message('quick-success', { text: 'नमस्ते ' + i }), { ok: true });
    const url = new URL(f.current().url);
    assert.equal(url.searchParams.get('tl'), i < 5 ? 'en' : 'hi');
    assert.equal(f.tabs.size, 1); assert.equal(f.windows.size, 1);
  }
  const win = [...f.windows.values()][0];
  await f.controller.remember({ ...win, left: 21, top: 22, width: 520, height: 420 });
  assert.equal(f.local.quickTranslateBounds.width, 520);
  await f.controller.reset();
  assert.equal(win.width, 480); assert.equal(win.left, 870);
});

test('busy trigger does not start a second native selection; cancel preserves result', async () => {
  let resolve, count = 0, cancelled = false;
  const f = fixture(async () => {
    count++;
    if (cancelled) throw 'cancelled';
    return new Promise(r => { resolve = r; });
  });
  const pending = f.controller.start();
  while (!resolve) await new Promise(r => setImmediate(r));
  await f.controller.start();
  assert.equal(count, 1); assert.equal(f.notices.length, 1);
  resolve('image'); await pending;
  await f.message('quick-ready'); await f.message('quick-success', { text: 'previous' });
  const previous = f.current().url;
  cancelled = true;
  await f.controller.start();
  assert.equal(f.current().url, previous);
  assert.equal([...f.windows.values()][0].state, 'normal');
  const first = fixture(async () => { throw 'cancelled'; });
  await first.controller.start(); assert.equal(first.windows.size, 0);
});

test('closed/stale popup recovers, late result and restarted job are rejected', async () => {
  const f = fixture();
  await f.controller.start(); await f.message('quick-ready');
  const sender = f.current(), jobId = new URL(sender.url).searchParams.get('job');
  await f.controller.removed(sender.tab.windowId);
  f.windows.clear(); f.tabs.clear();
  assert.ok((await f.controller.message({ evt: 'quick-success', jobId, text: 'late' }, sender)).error);
  assert.equal(f.windows.size, 0);
  await f.controller.start(); assert.equal(f.windows.size, 1);
  const old = f.current();
  const restarted = createController(f.api, async () => 'new image');
  assert.ok((await restarted.message({ evt: 'quick-ready', jobId: new URL(old.url).searchParams.get('job') }, old)).error);
  await restarted.start(); assert.equal(f.windows.size, 1);
  f.tabs.clear(); f.windows.clear();
  const stale = createController(f.api, async () => 'new image');
  await stale.start(); assert.equal(f.windows.size, 1);
});

test('errors/empty text/cancel never navigate to Google; ownership is checked', async () => {
  const f = fixture();
  await f.controller.start();
  const jobId = new URL(f.current().url).searchParams.get('job');
  assert.ok((await f.controller.message({ evt: 'quick-success', jobId, text: 'bad' }, { ...f.current(), url: 'https://example.org' })).error);
  await f.message('quick-ready');
  assert.ok(await f.controller.allowsOCR({ quickJobId: jobId }, f.current()));
  assert.ok((await f.message('quick-success', { text: ' \n' })).error);
  assert.equal(new URL(f.current().url).protocol, 'chrome-extension:');
  assert.equal(await f.controller.allowsOCR({ quickJobId: jobId }, f.current()), false);
  await f.controller.start(); await f.message('quick-ready');
  await f.message('quick-cancel');
  assert.ok((await f.message('quick-success', { text: 'late' })).error);
  const broken = fixture(async () => { throw Error('native host forbidden'); });
  await broken.controller.start();
  const result = await broken.message('quick-ready');
  assert.match(result.error, /forbidden/); assert.equal(result.image, null);
});
