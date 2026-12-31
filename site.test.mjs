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
  assert.match(html, /\+5<\/b> likes today/);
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

test('a submitted world waits for the reviewer, then can be voted on once each and read by the feed', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs'), { readFileSync } = await import('node:fs');
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u) => (String(u) === 'https://world.example.com/' ? new Response('<meta property="og:image" content="/cover.jpg?a=1&amp;b=2">', { headers: { 'content-type': 'text/html' } }) : String(u).includes('/cover.jpg') ? new Response('x', { headers: { 'content-type': 'image/jpeg' } }) : new Response('', { status: 404 })));
  const env = { DB: localDb(), SUBMISSIONS_KEY: 'k' };
  const go = (path, { who, form, origin = 'https://a.test', auth } = {}) => worker.fetch(new Request(`https://a.test${path}`, {
    method: form ? 'POST' : 'GET', body: form && new URLSearchParams(form), headers: { ...(who && { 'oai-authenticated-user-id': who }), ...(form && { origin }), ...(auth && { authorization: auth }) } }), env);
  const text = async (...a) => (await go(...a)).text();
  const form = { url: 'https://world.example.com', title: '<i>Orb</i>', by: 'Ada' };
  assert.equal((await go('/submit', { form, origin: 'https://evil.test' })).status, 403);
  for (const url of ['http://world.example.com', 'https://127.0.0.1/', 'https://localhost/', 'javascript:alert(1)', 'https://[::1]/']) assert.match(await text('/submit', { form: { ...form, url } }), /role="alert"/, url);
  assert.equal((await go('/submit', { form })).headers.get('location'), '/submit?sent');
  assert.match(await text('/submit', { form }), /already sent in/);
  await go('/submit', { form: { ...form, url: 'https://bot.example.com', website: 'x' } });
  assert.ok(!(await text('/')).includes('Orb'));
  // The role goes to whoever has the code first, and to nobody after that.
  const code = process.env.REVIEW_CODE ?? (() => { try { return readFileSync(new URL('./outputs/review-code.txt', import.meta.url), 'utf8'); } catch { return ''; } })();
  assert.equal((await go('/review', { who: 'boss' })).status, 404);
  assert.equal((await go('/review/claim', { who: 'thief', form: { code: 'guess' } })).status, 404);
  if (code) {
    assert.equal((await go('/review/claim', { who: 'boss', form: { code } })).status, 303);
    assert.equal((await go('/review/claim', { who: 'thief', form: { code } })).status, 404);
  } else await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('reviewer', ?)").bind('boss').run();
  const list = await text('/review', { who: 'boss' });
  assert.ok(list.includes('&#60;i&#62;Orb') && !list.includes('bot.example.com'));
  const id = list.match(/review\/([0-9a-f-]{36})\/approve/)[1];
  assert.equal((await go(`/new/${id}`)).status, 404);
  assert.equal((await go(`/review/${id}/approve`, { who: 'thief', form: {} })).status, 404);
  await go(`/review/${id}/approve`, { who: 'boss', form: {} });
  assert.ok((await text('/')).includes(`/new/${id}`));
  const votes = async () => (await (await go('/submissions.json', { auth: 'Bearer k' })).json()).submissions;
  for (const who of ['a', 'a', 'b']) await go(`/new/${id}/vote`, { who, form: { on: '1' } });
  await go(`/new/${id}/vote`, { form: { on: '1' } });
  const [entry] = await votes();
  assert.equal(entry.votes, 2);
  assert.equal(entry.image, 'https://world.example.com/cover.jpg?a=1&b=2');
  assert.ok(entry.url && entry.title && entry.submittedAt && !('user_id' in entry));
  await go(`/new/${id}/vote`, { who: 'a', form: { on: '' } });
  assert.equal((await votes())[0].votes, 1);
  assert.equal((await go('/submissions.json')).status, 404);
  assert.equal((await go('/submissions.json', { auth: 'Bearer no' })).status, 404);
  // The reviewer can delete a stranger's comment.
  await go(`/new/${id}/comments`, { who: 'a', form: { name: 'Al', body: 'rude words' } });
  const doomed = (await text(`/new/${id}`, { who: 'boss' })).match(/comments\/([0-9a-f-]{36})\/delete/)[1];
  await go(`/new/${id}/comments/${doomed}/delete`, { who: 'boss', form: {} });
  assert.ok(!(await text(`/new/${id}`)).includes('rude words'));
  await go(`/review/${id}/decline`, { who: 'boss', form: {} });
  assert.equal((await go(`/new/${id}`)).status, 404);
  assert.equal((await votes()).length, 0);
});

test('a maker\'s video is passed on in pieces, and anything else is refused', async (t) => {
  let kind = 'video/mp4', asked;
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    if (String(u).includes('2026-12-21.json')) return Response.json({ ...day('2026-12-21'), worlds: [{ ...world, video: 'https://v.example.com/a.mp4' }, world] });
    if (!String(u).startsWith('https://v.example.com')) return new Response('', { status: 404 });
    asked = o.headers.range; return new Response('ab', { status: 206, headers: { 'content-type': kind, 'content-range': 'bytes 0-1/9' } });
  });
  const get = (p) => worker.fetch(new Request(`https://a.test${p}`, { headers: { range: 'bytes=0-1' } }));
  const r = await get('/clip/2026-12-21/0');
  assert.deepEqual([r.status, asked, r.headers.get('content-range')], [206, 'bytes=0-1', 'bytes 0-1/9']);
  kind = 'text/html'; assert.equal((await get('/clip/2026-12-21/0')).status, 404);
  assert.equal((await get('/clip/2026-12-21/1')).status, 404);
  assert.match(await (await get('/2026-12-21/x-1')).text(), /data-src="\/clip\/2026-12-21\/0"/);
});
