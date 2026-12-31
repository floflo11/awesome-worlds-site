import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { esc, web, shift, page, slug } from './dist/server/index.js';

const world = { id: 'x:1', title: '<script>alert(1)</script>', play: 'javascript:alert(1)', signals: [{ source: 'X', page: 'https://x.com/1', count: 5, unit: 'likes on X', today: 5, measured: true }] };
const day = (d) => ({ day: d, sources: [{ name: 'X', ok: true }], worlds: [world] });

test('text from the feed is escaped and only web links survive', () => {
  const html = page(day('2026-12-30'), { isLatest: true, origin: '' });
  assert.ok(!html.includes('<script>alert') && !html.includes('javascript:'));
  assert.equal(esc('"'), '&#34;');
  assert.equal(web('data:text/html,x'), '');
  assert.match(html, /\+5 likes today/);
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
  assert.equal((await get('/art/nothing-here.webp')).status, 404);
  assert.equal((await get('/art/github-3merillon-mote.webp')).headers.get('content-type'), 'image/webp');
});

test('world ids become safe file names', () => assert.equal(slug('github:A/b_c.d'), 'github-a-b-c-d'));

test('comments need a signed-in visitor, are escaped, and only their writer can delete them', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs');
  t.mock.method(globalThis, 'fetch', async (u) => (String(u).includes('2026-12-20') ? Response.json({ ...day('2026-12-20'), worlds: [{ ...world, title: 'One' }] }) : new Response('', { status: 404 })));
  const env = { DB: localDb() }, at = 'https://a.test/2026-12-20/x-1';
  const go = (path, { who, form, origin = 'https://a.test' } = {}) => worker.fetch(new Request(at + path, {
    method: form ? 'POST' : 'GET', body: form && new URLSearchParams(form), headers: { ...(who && { 'oai-authenticated-user-id': who }), ...(form && { origin }) } }), env);
  const form = { name: 'Ada', body: '<b>hi</b>' };
  assert.equal((await go('/comments', { form })).status, 401);
  assert.equal((await go('/comments', { form, who: 'a', origin: 'https://evil.test' })).status, 403);
  assert.equal((await go('/comments', { form, who: 'a' })).status, 303);
  assert.match((await go('/comments', { form: { name: 'Ada', body: 'x'.repeat(1001) }, who: 'a' })).headers.get('location'), /refused=body/);
  const seen = async (who) => (await go('', { who })).text();
  const mine = await seen('a');
  assert.ok(mine.includes('&#60;b&#62;hi') && !mine.includes('<b>hi</b>'));
  assert.ok(!(await seen('b')).includes('/delete') && (await seen()).includes('Sign in with ChatGPT'));
  const id = mine.match(/comments\/([0-9a-f-]{36})\/delete/)[1];
  await go(`/comments/${id}/delete`, { form: {}, who: 'b' });
  assert.ok((await seen('a')).includes('&#60;b&#62;hi'));
  await go(`/comments/${id}/delete`, { form: {}, who: 'a' });
  assert.ok(!(await seen('a')).includes('&#60;b&#62;hi'));
  for (let i = 0; i < 5; i++) await go('/comments', { form, who: 'c' });
  assert.match((await go('/comments', { form, who: 'c' })).headers.get('location'), /refused=wait/);
});
