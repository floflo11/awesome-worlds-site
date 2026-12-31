import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { esc, web, shift, page } from './dist/server/index.js';

const world = { id: 'x:1', title: '<script>alert(1)</script>', play: 'javascript:alert(1)', signals: [{ source: 'X', page: 'https://x.com/1', count: 5, unit: 'likes on X', today: 5, measured: true }] };
const day = (d) => ({ day: d, sources: [{ name: 'X', ok: true }], worlds: [world] });

test('text from the feed is escaped and only web links survive', () => {
  const html = page(day('2026-12-30'), { isLatest: true, origin: '' });
  assert.ok(!html.includes('<script>alert') && !html.includes('javascript:'));
  assert.equal(esc('"'), '&#34;');
  assert.equal(web('data:text/html,x'), '');
  assert.match(html, /\+5<\/strong> likes today/);
});
test('days step across a year end', () => assert.equal(shift('2027-01-01', -1), '2026-12-31'));
test('serves the newest day in the repo, and the bundled day if GitHub is down', async (t) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  const newest = shift(today, -2);
  let up = false;
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u) => {
    if (!up) throw new Error('down');
    return String(u).includes(newest) ? Response.json(day(newest)) : new Response('', { status: 404 });
  });
  const get = async (p) => worker.fetch(new Request(`https://a.test${p}`));
  assert.equal((await get('/')).status, 200);
  up = true;
  assert.ok((await (await get('/')).text()).includes(`datetime="${newest}"`));
  assert.equal((await get('/2020-01-01')).status, 404);
  assert.equal((await get('/pic/2020-01-01/0')).status, 404);
});
