import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import worker from './dist/server/index.js';
import { localDb } from './scripts/local-db.mjs';
import { addVisit, visitsOf } from './worker/visits.js';

const origin = 'https://a.test';
const get = (path, DB, who) => worker.fetch(new Request(origin + path, { headers: who ? { 'oai-authenticated-user-id': who } : {} }), { DB });
const send = (DB, event, from = origin) => worker.fetch(new Request(origin + '/traffic/visit?event=' + event, { method: 'POST', headers: { origin: from } }), { DB });

test('traffic accepts only fixed events from our own pages and never affects world counts', async () => {
  const db = localDb();
  assert.equal((await get('/traffic/visit', db)).status, 405);
  assert.equal((await send(db, 'view', 'https://elsewhere.test')).status, 403);
  for (const event of ['', 'someone.test', 'constructor', 'x:1', '2026-01-01']) assert.equal((await send(db, event)).status, 400);
  assert.equal((await send(undefined, 'view')).status, 503);
  await addVisit(db, 'x:1');
  for (const event of ['view', 'x', 'x', 'open']) assert.equal((await send(db, event)).status, 204);
  assert.deepEqual(await visitsOf(db), new Map([['x:1', 1]]));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM visits').first()).n, 4);
});

test('only the reviewer sees Pacific calendar totals, including today, with 30 days of counters', async (t) => {
  const db = localDb();
  await db.exec("INSERT INTO settings (key, value) VALUES ('reviewer', 'boss')");
  const today = Date.parse('2026-03-10T07:01:00Z'); // Just after midnight, after the DST change
  let now;
  t.mock.method(Date, 'now', () => now);
  for (const [age, event] of [[30, 'other'], [29, 'direct'], [7, 'reddit'], [6, 'x'], [1, 'view'], [0, 'github'], [0, 'view'], [0, 'open']]) {
    now = today - age * 86400000 + (age ? 3600000 * 3 : 0);
    await send(db, event);
  }
  const response = await get('/review', db, 'boss'), html = await response.text();
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.ok(html.includes('Site traffic') && !html.includes('data-traffic'));
  for (const [label, counts] of [['Pageviews', [2, 4, 6]], ['Visits', [1, 2, 4]], ['Outbound clicks', [1, 1, 1]], ['X', [0, 1, 1]], ['GitHub', [1, 1, 1]]]) {
    assert.ok(html.includes(label + '</th>' + counts.map(n => '<td>' + n + '</td>').join('')), label);
  }
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM visits').first()).n, 7);
  for (const [path, who] of [['/review'], ['/review', 'other'], ['/review?code=bad', 'other'], ['/submit', 'boss']]) {
    assert.ok(!(await (await get(path, db, who)).text()).includes('Site traffic'));
  }
});

test('public pages count once when visible, separate visits after 30 minutes, and send no raw referrers', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ worlds: [{ id: 'x:1', title: 'One', kind: 'world', score: { day: 1 }, signals: [], born: '2026-01-01', play: 'https://one.example.com' }] }));
  const db = localDb();
  let script;
  for (const path of ['/', '/?q=one', '/submit', '/submit?sent', '/w/x-1']) {
    const html = await (await get(path, db)).text();
    assert.equal(html.split('<script data-traffic>').length, 2, path);
    script = html.split('<script data-traffic>')[1].split('</script>')[0];
  }
  const calls = [], listeners = {}, addEventListener = (key, fn) => listeners[key] = fn;
  const document = { referrer: 'https://t.co/private?q=secret', visibilityState: 'hidden', addEventListener, querySelector: () => ({ addEventListener }) };
  const fetch = async (url, options) => { calls.push([url, options]); return { ok: true }; };
  let now = Date.now(), saved;
  const localStorage = { getItem: () => saved, setItem: (_, value) => saved = value };
  const render = (navigator = {}) => runInNewContext(script, { document, addEventListener, localStorage, URL, location: new URL(origin), navigator, Date: { now: () => now }, fetch });
  render();
  assert.equal(calls.length, 0);
  document.visibilityState = 'visible';
  listeners.visibilitychange();
  listeners.pageshow({ persisted: false });
  listeners.visibilitychange();
  now += 29 * 60000;
  listeners.pageshow({ persisted: true });
  now += 30 * 60000;
  document.referrer = 'https://old.reddit.com/r/secret';
  render();
  const target = { closest: (selectors) => selectors.includes('#enter') };
  listeners.click({ button: 0, target });
  listeners.auxclick({ button: 2, target });
  listeners.auxclick({ button: 1, target });
  listeners.click({ target: { closest: (selectors) => selectors.includes('#player') } });
  listeners.click({ target, defaultPrevented: true });
  listeners.click({ target: { closest: () => null } });
  now += 31 * 60000;
  listeners.pageshow({ persisted: true });
  render({ globalPrivacyControl: true });
  render({ doNotTrack: '1' });
  localStorage.getItem = () => { throw Error('blocked'); };
  render();
  assert.deepEqual(calls.map(([url]) => url), ['x', 'view', 'reddit', 'open', 'open', 'open', 'direct', 'view'].map(e => '/traffic/visit?event=' + e));
  for (const [, options] of calls) {
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
    assert.equal(options.body, undefined);
  }
});
