import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { esc, web, sorted, page, slug, short, found, player, topToday } from './dist/server/index.js';

const world = { id: 'x:1', picture: 'img/x-1.jpg', kind: 'world', title: '<script>alert(1)</script>', play: 'javascript:alert(1)', born: '2026-12-20T00:00:00Z', score: { day: 5, week: 5, month: 5 }, signals: [{ source: 'X', page: 'https://x.com/1', count: 9, unit: 'likes on X', today: 5, week: 7, month: 9 }] };
const feed = (...worlds) => Response.json({ worlds });
let clock = Date.now(); // each test starts after the last one's copy of the feed is out of date
beforeEach((t) => { clock += 36e5; t.mock.method(Date, 'now', () => clock); });

test('text from the feed is escaped and only web links survive', () => {
  const html = page([{ ...world, path: '/w/x-1', pic: '/pic/w/x-1' }], { top: 'day', show: 'all' }, { origin: '' });
  assert.ok(!html.includes('<script>alert') && !html.includes('javascript:'));
  assert.equal(esc('"'), '&#34;');
  assert.equal(web('data:text/html,x'), '');
  assert.match(html, /class="points"><span class="sig"><b>5<\/b><svg.*?<\/svg><span class="vh"> points/);
  assert.ok(!html.includes('likes') && html.includes('#i-x'));
});
test('sorts by period or newest, and by kind', () => {
  const w = (id, kind, born, day, month) => ({ id, kind, born, score: { day, week: 0, month } });
  const all = [w('a', 'world', '2026-12-01', 0, 9), w('b', 'video', '2026-12-30', 3, 3), w('c', 'world', '2026-12-29', 5, 5)];
  const ids = (top, show = 'all') => sorted(all, { top, show }).map((x) => x.id).join('');
  assert.deepEqual([ids('day'), ids('week'), ids('month'), ids('latest'), ids('month', 'world'), ids('latest', 'video')], ['cb', '', 'acb', 'bca', 'ac', 'b']);
  assert.equal(all.map((x) => x.id).join(''), 'abc');
});
test('a pasted link needs nothing else, waits for the reviewer, and gets its name when approved', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs'), env = { DB: localDb() };
  t.mock.method(globalThis, 'fetch', async (u) => (String(u).endsWith('worlds.json') ? feed({ ...world, title: 'Known', play: 'https://known.example.com/play', signals: [{ source: 'X', count: 5, page: 'https://x.com/a/status/9' }, { source: 'YouTube', count: 1, page: 'https://www.youtube.com/watch?v=abc' }] })
    : String(u).endsWith('.png') ? new Response('x', { headers: { 'content-type': 'image/png' } })
    : new Response('<title>Plain</title><meta property="og:title" content="Tom &amp; the &lt;Orb&gt;"><meta property="og:image" content="/c.png">', { headers: { 'content-type': 'text/html' } })));
  clock += 36e5;
  const hit = (p, form, who) => worker.fetch(new Request(`https://a.test${p}`, { method: form ? 'POST' : 'GET', body: form && new URLSearchParams(form), headers: { origin: 'https://a.test', ...(who && { 'oai-authenticated-user-id': who }) } }), env);
  const send = async (url, more) => (await hit('/submit', { quick: '1', url, ...more })).headers.get('location');
  assert.equal(await send('https://new.example.com/orb'), '/?missed=sent#missed');
  assert.equal(await send('https://new.example.com/orb'), '/?missed=twice#missed');
  assert.equal(await send('http://plain.example.com'), '/?missed=url#missed');
  assert.equal(await send('javascript:alert(1)'), '/?missed=url#missed');
  assert.equal(await send('https://www.known.example.com/play/?ref=1'), '/?missed=have&w=x-1#missed');
  assert.match(await send('https://twitter.com/A/status/9?s=20'), /missed=have/);
  assert.match(await send('https://www.youtube.com/watch?v=other'), /missed=sent/);
  assert.match(await (await hit('/?missed=have&w=x-1')).text(), /We already have that one\. <a href="\/w\/x-1">/);
  await send('https://bot.example.com/', { website: 'spam' });
  assert.ok(!(await (await hit('/')).text()).includes('new.example.com'));
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('reviewer', ?)").bind('boss').run();
  const list = await (await hit('/review', null, 'boss')).text(); assert.ok(list.includes('new.example.com/orb') && !list.includes('bot.example.com'));
  const id = list.slice(list.indexOf('new.example.com/orb')).match(/review\/([0-9a-f-]{36})\/approve/)[1];
  await hit(`/review/${id}/approve`, {}, 'boss');
  const [got] = (await (await hit('/submissions.json')).json()).submissions;
  assert.deepEqual([got.title, got.image], ['Tom & the <Orb>', 'https://new.example.com/c.png']);
  assert.ok((await (await hit(`/new/${id}`)).text()).includes('Tom &#38; the &#60;Orb&#62;'));
});
test('the daily email lists each project once, says how to stop, and escapes what strangers wrote', async () => {
  const { compose, short } = await import('./worker/newsletter.js');
  const w = (title, day, kind = 'world') => ({ kind, title, by: 'a<b', blurb: '<script>x</script>', path: '/w/x', pic: '/pic/w/x', score: { day } });
  const m = compose([w('Zero', 99, 'idea'), w('One', 9), w('One', 8), w('Two', 1200)], { origin: 'https://a.test', id: 'k9', address: '1 Main St', day: Date.UTC(2026, 11, 31, 5) });
  assert.equal(m.subject, 'One, and 1 more'); assert.ok(m.html.includes('December 30') && m.html.includes('1 Main St') && m.html.includes('1,200 points') && m.html.includes('src="https://a.test/pic/w/x"') && !m.html.includes('<script>'));
  assert.equal(m.headers['List-Unsubscribe'], '<https://a.test/newsletter/stop?id=k9>'); assert.ok(m.html.includes('/newsletter/stop?id=k9') && m.text.includes('/newsletter/stop?id=k9'));
  assert.equal(short('PC &amp; phone https://t.co/x #indie'), 'PC & phone'); assert.match(short('word '.repeat(60)), /word…$/);
});
test('ideas have their own filter, stay out of the mixed list, and unknown kinds stay out of everything', async (t) => {
  let more = [];
  const w = (id, title, kind, day) => ({ ...world, id, title, kind, score: { day, week: day, month: day } });
  t.mock.method(globalThis, 'fetch', async () => feed(w('x:1', 'Plain world', 'world', 5), ...more));
  const text = async (p) => { clock += 36e5; return (await worker.fetch(new Request(`https://a.test${p}`))).text(); };
  const none = await text('/?show=idea'); assert.ok(!none.includes('show=idea') && none.includes('Everything') && none.includes('Plain world'));
  more = [{ ...w('x:2', 'Paper piano', 'idea', 90000), score: { hot: 50, day: 90000, week: 90000, month: 90000 } }, w('x:3', 'Mystery thing', 'hologram', 99999)];
  const main = await text('/'); assert.ok(main.includes('href="/?show=idea#worlds"') && main.includes('Plain world') && !main.includes('Paper piano') && !main.includes('Mystery thing') && !main.includes('Hot now'));
  for (const top of ['week', 'month', 'latest']) assert.ok(!(await text(`/?top=${top}`)).includes('Paper piano'), top);
  const ideas = (await text('/?show=idea')).split('<main')[1]; assert.ok(ideas.includes('Paper piano') && !ideas.includes('Plain world') && ideas.includes('</svg>Idea</i>'));
  assert.match(await text('/w/x-2'), /Number 1 today/);
  const hits = await text('/?q=paper'); assert.ok(hits.includes('Paper piano')); assert.ok(!(await text('/?q=mystery')).includes('Mystery thing'));
});
test('the daily email goes once a day to people on the list, and to nobody without a key', async (t) => {
  const { sendDaily } = await import('./worker/newsletter.js'), { localDb } = await import('./scripts/local-db.mjs'), DB = localDb(), out = []; let ok = true;
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u, o) => { out.push([u, o]); return new Response('{}', { status: ok ? 200 : 500 }); });
  const add = (n, status) => DB.prepare('INSERT INTO readers (email, id, status, asked_at, joined_at) VALUES (?, ?, ?, 1, ?)').bind(`${n}@a.test`, `id${n}`, status, n).run();
  await add(1, 'on'); await add(2, 'waiting'); await add(3, 'off'); await add(4, 'on');
  const worlds = [{ kind: 'world', title: 'One', path: '/w/x', score: { day: 3 } }], env = { DB, MAIL_ADDRESS: '1 Main St' }, at = { origin: 'https://a.test', now: Date.UTC(2027, 0, 5, 15) };
  assert.equal(await sendDaily(env, worlds, at), 'off'); assert.equal(out.length, 0);
  env.RESEND_KEY = 'k'; ok = false; await assert.rejects(sendDaily(env, worlds, at)); ok = true; out.length = 0;
  assert.equal(await sendDaily(env, worlds, at), 'sent to 2');
  const mails = JSON.parse(out[0][1].body); assert.deepEqual(mails.map((m) => m.to), [['1@a.test'], ['4@a.test']]); assert.ok(mails[1].html.includes('stop?id=id4') && !mails[1].html.includes('id1') && mails[0].headers['List-Unsubscribe'].includes('id1'));
  assert.equal(await sendDaily(env, worlds, at), 'nobody left today'); assert.equal(out.length, 1);
  assert.equal(await sendDaily(env, worlds, { ...at, now: at.now + 864e5 }), 'sent to 2');
  for (let n = 10; n < 130; n++) await add(n, 'on');
  assert.equal(await sendDaily(env, worlds, { ...at, now: at.now + 2 * 864e5 }), 'sent to 90'); assert.equal(await sendDaily(env, worlds, { ...at, now: at.now + 2 * 864e5 }), 'nobody left today');
});
test('the portals up top are the best of the last seven days, whatever the list shows', async (t) => {
  const w = (id, title, day, week, more) => ({ ...world, id, title, picture: 'https://a.test/p.jpg', score: { day, week, month: week }, ...more });
  t.mock.method(globalThis, 'fetch', async () => feed(w('x:1', 'Today only', 90, 90), w('x:2', 'Great week', 0, 5000), w('x:3', 'Great week', 0, 4000), w('x:4', 'Gone', 0, 9000, { broken: true })));
  const top = async (p) => { clock += 36e5; const html = await (await worker.fetch(new Request(`https://a.test${p}`))).text(); return [html.slice(0, html.indexOf('<main')).split('class="float').slice(1), html.slice(html.indexOf('<main'))]; };
  for (const p of ['/', '/?top=latest', '/?show=video']) { const [up] = await top(p); assert.equal(up.length, 2, p); assert.ok(up[0].includes('Great week') && up[0].includes('<b>5,000</b>') && up[0].includes('this week') && up[1].includes('Today only')); }
  const [up, list] = await top('/'); assert.ok(up[0].includes('href="/w/x-2?top=week"') && !list.includes('Great week'));
});
test('Today stays first when Hot now has its own points', async (t) => {
  let hot = false;
  const w = (id, title, day, h) => ({ ...world, id, title, score: { day, week: day, month: day, ...(hot && { hot: h }) } });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ at: new Date(clock - 12 * 6e4).toISOString(), worlds: [w('x:1', 'Big all day', 900, 3), w('x:2', 'Rising fast', 40, 31), w('x:3', 'Quiet', 7, 0), ...Array.from({ length: 8 }, (_, i) => w('x:' + (i + 4), 'Daily ' + i, 1, 0))] }));
  const text = async (p) => { clock += 36e5; return (await worker.fetch(new Request(`https://a.test${p}`))).text(); };
  const today = await text('/'); assert.ok(!today.includes('Hot now') && today.indexOf('Big all day') < today.indexOf('Rising fast') && today.includes('12 minutes ago'));
  assert.ok((await text('/?top=hot')).includes('Today’s top'));
  hot = true;
  const home = await text('/');
  assert.ok(home.includes('Explore today’s top 10') && home.includes('<h2>Today’s top 10'));
  assert.ok(home.includes('href="/#worlds" aria-current="true">Today') && home.includes('href="/?top=hot#worlds">Hot now'));
  const ten = home.split('<ol class="grid top">')[1].split('</ol>')[0];
  assert.equal(ten.split('<li').length - 1, 10);
  assert.ok(ten.indexOf('Big all day') < ten.indexOf('Rising fast') && ten.includes('Quiet'));
  assert.ok((await text('/?top=unknown')).includes('Explore today’s top 10'));
  const now = await text('/?top=hot'), list = now.slice(now.indexOf('<main'));
  assert.ok(now.includes('Explore what’s hot now') && list.indexOf('Rising fast') < list.indexOf('Big all day') && !list.includes('Quiet') && list.includes('<b>31</b>') && now.includes('href="/#worlds">Today'));
  assert.ok((await text('/?top=day')).includes('Quiet'));
  assert.match(await text('/w/x-2'), /Number 2 today/);
  assert.match(await text('/w/x-2?top=hot'), /Number 1 right now[\s\S]*in the last 3 hours/);
  assert.match(await text('/w/x-3'), /Number 3 today/);
});
test('only projects with their own cover can take a featured spot or a rank', async (t) => {
  const cards = [
    { ...world, id: 'x:none', picture: null, title: 'Missing cover' },
    { ...world, id: 'threejs:99298', title: 'Forum logo', picture: 'img/threejs-99298.jpg', pictureFrom: 'share card' },
    ...Array.from({ length: 11 }, (_, i) => ({ ...world, id: 'x:' + i, title: 'Covered ' + i, picture: 'img/' + i + '.jpg' })),
  ];
  t.mock.method(globalThis, 'fetch', async () => feed(...cards));
  const read = async (p) => (await worker.fetch(new Request('https://a.test' + p))).text();
  for (const path of ['/', '/?top=week', '/?top=latest']) {
    const html = await read(path);
    assert.ok(!html.includes('Missing cover') && !html.includes('Forum logo'));
    assert.ok(html.split('<ol class="grid top">')[1].split('</ol>')[0].includes('Covered 9'));
  }
  assert.equal((await topToday()).length, 11);
  assert.ok((await read('/w/x-0')).includes('Number 1 today'));
  const bare = await read('/w/x-none');
  assert.ok(bare.includes('Missing cover') && !bare.includes('Number 1 today'));
  assert.ok((await read('/?q=Missing')).includes('Missing cover'));
});
test('serves the feed, the bundled copy if GitHub is down, and sends old addresses on', async (t) => {
  let up = false;
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async () => { if (!up) throw new Error('down'); return feed({ ...world, title: 'Fresh find' }); });
  const get = async (p) => worker.fetch(new Request(`https://a.test${p}`));
  assert.equal((await get('/')).status, 200);
  clock += 36e5; up = true;
  for (const p of ['/', '/?top=month&show=world', '/?top=latest', '/?top=nonsense', '/w/x-1', '/w/x-1?top=week']) assert.ok((await (await get(p)).text()).includes('Fresh find'), p);
  assert.ok(!(await (await get('/?show=video')).text()).split('<main')[1].includes('Fresh find'));
  assert.equal((await get('/2026-12-30/x-1')).headers.get('location'), '/w/x-1');
  for (const p of ['/w/nope', '/pic/w/nope', '/clip/w/nope', '/nope']) assert.equal((await get(p)).status, 404, p);
});

test('world ids become safe file names', () => assert.equal(slug('github:A/b_c.d'), 'github-a-b-c-d'));

test('comments need a signed-in visitor, are escaped, and only their writer can delete them', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs');
  t.mock.method(globalThis, 'fetch', async (u) => (String(u).endsWith('worlds.json') ? feed({ ...world, title: 'One' }) : new Response('', { status: 404 })));
  const env = { DB: localDb() }, at = 'https://a.test/w/x-1';
  const go = (path, { who, form, origin = 'https://a.test' } = {}) => worker.fetch(new Request(at + path, {
    method: form ? 'POST' : 'GET', body: form && new URLSearchParams(form), headers: { ...(who && { 'oai-authenticated-user-id': who }), ...(form && { origin }) } }), env);
  const form = { name: 'Ada', body: '<b>hi</b>' };
  assert.equal((await go('/comments', { form })).status, 401);
  assert.equal((await go('/comments', { form, who: 'a', origin: 'https://evil.test' })).status, 403);
  // Everyone picks one handle first. It's unique in any mix of capitals, and can't be changed.
  const pick = async (who, handle) => (await worker.fetch(new Request('https://a.test/handle?return_to=/w/x-1', { method: 'POST', body: new URLSearchParams({ handle }), headers: { origin: 'https://a.test', 'oai-authenticated-user-id': who } }), env));
  assert.match((await go('/comments', { form, who: 'a' })).headers.get('location'), /^\/handle/);
  for (const no of ['ab', 'has space', 'x'.repeat(21), 'Admin', '<b>']) assert.equal((await pick('a', no)).status, 200);
  assert.equal((await pick('a', 'Ada_1')).headers.get('location'), '/w/x-1');
  assert.match(await (await pick('b', 'ADA_1')).text(), /taken/);
  await pick('a', 'Other'); await pick('b', 'Bob'); await pick('c', 'Cy-9');
  assert.match((await go('/comments', { form, who: 'a' })).headers.get('location'), /#c-/);
  assert.match((await go('/comments', { form: { name: 'Ada', body: 'x'.repeat(1001) }, who: 'a' })).headers.get('location'), /refused=body/);
  const seen = async (who) => (await go('', { who })).text();
  const mine = await seen('a');
  assert.ok(mine.includes('&#60;b&#62;hi') && !mine.includes('<b>hi</b>'));
  assert.ok(!(await seen('b')).includes('/delete') && (await seen()).includes('Sign in to comment'));
  const id = mine.match(/comments\/([0-9a-f-]{36})\/delete/)[1];
  await go(`/comments/${id}/delete`, { form: {}, who: 'b' });
  assert.ok((await seen('a')).includes('&#60;b&#62;hi'));
  assert.ok(mine.includes('<b>Ada_1</b>') && !mine.includes('Other'));
  // Replies sit under the comment they answer, however deep, and survive it being deleted.
  const say = async (who, body, parent) => (await go('/comments', { who, form: { body, parent } })).headers.get('location');
  const r1 = (await say('b', 'first reply', id)).split('#c-')[1], r2 = (await say('a', 'reply to the reply', r1)).split('#c-')[1];
  await say('b', 'second reply', id);
  const tree = await seen(), at1 = (w) => tree.indexOf(w);
  assert.ok(at1('first reply') < at1('reply to the reply') && at1('reply to the reply') < at1('second reply'));
  assert.ok(tree.indexOf(`id="c-${r2}"`) > tree.indexOf('<ol>', tree.indexOf(`id="c-${r1}"`)));
  assert.match(await say('b', 'lost', '00000000-0000-0000-0000-000000000000'), /refused=gone/);
  assert.match(await say('b', '', id), new RegExp(`refused=body&to=${id}#c-${id}`));
  await go(`/comments/${id}/delete`, { form: {}, who: 'a' });
  const after = await seen('a');
  assert.ok(!after.includes('&#60;b&#62;hi') && after.includes('This comment was deleted') && after.includes('first reply'));
  assert.match(await say('b', 'too late', id), /refused=gone/);
  for (let i = 0; i < 10; i++) await go('/comments', { form, who: 'c' });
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
  await go('/handle', { who: 'a', form: { handle: 'Al_1' } });
  await go(`/new/${id}/comments`, { who: 'a', form: { body: 'rude words' } });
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
    if (String(u).endsWith('worlds.json')) return feed({ ...world, video: 'https://v.example.com/a.mp4' }, { ...world, id: 'x:2' });
    if (!String(u).startsWith('https://v.example.com')) return new Response('', { status: 404 });
    asked = o.headers.range; return new Response('ab', { status: 206, headers: { 'content-type': kind, 'content-range': 'bytes 0-1/9' } });
  });
  const get = (p) => worker.fetch(new Request(`https://a.test${p}`, { headers: { range: 'bytes=0-1' } }));
  const r = await get('/clip/w/x-1');
  assert.deepEqual([r.status, asked, r.headers.get('content-range')], [206, 'bytes=0-1', 'bytes 0-1/9']);
  kind = 'text/html'; assert.equal((await get('/clip/w/x-1')).status, 404);
  assert.equal((await get('/clip/w/x-2')).status, 404);
  assert.match(await (await get('/w/x-1')).text(), /data-src="\/clip\/w\/x-1"/);
});

test('a world whose link is broken keeps its place and says so', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => feed({ ...world, title: 'Gone', play: 'https://gone.example.com', broken: true, score: { day: 9, week: 9, month: 9 } }, { ...world, id: 'x:2', title: 'Fine', play: 'https://fine.example.com' }));
  const get = async (p) => (await worker.fetch(new Request(`https://a.test${p}`))).text();
  const home = (await get('/')).split('id="worlds"')[1];
  assert.ok(home.indexOf('Gone') < home.indexOf('Fine'));
  assert.equal(home.split('Link broken').length, 2);
  assert.match(await get('/w/x-1'), /Try it anyway/);
  assert.ok(!(await get('/w/x-2')).includes('Try it anyway'));
});

test('a world page says what it needs, and prefers the note', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => feed({ ...world, needs: 'sign-in' }, { ...world, id: 'x:2', needs: 'webgpu', note: 'Desktop only' }, { ...world, id: 'x:3', needs: 'constructor' }));
  const get = async (p) => (await worker.fetch(new Request(`https://a.test${p}`))).text();
  assert.match(await get('/w/x-1'), /class="note">Needs a sign-in</);
  const both = await get('/w/x-2');
  assert.ok(both.includes('Desktop only') && !both.includes('with WebGPU'));
  assert.ok(!(await get('/w/x-3')).includes('native code'));
});

test('visits are counted per world, only from our own pages and only for real worlds', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs');
  t.mock.method(globalThis, 'fetch', async () => feed({ ...world, play: 'https://one.example.com' }, { ...world, id: 'x:2', kind: 'video' }));
  const env = { DB: localDb() };
  const post = (p, origin = 'https://a.test') => worker.fetch(new Request(`https://a.test${p}`, { method: 'POST', headers: { origin } }), env);
  assert.equal((await post('/w/x-1/visit', 'https://evil.test')).status, 403);
  assert.equal((await post('/w/nope/visit')).status, 404);
  assert.deepEqual([await (await post('/w/x-1/visit')).json(), await (await post('/w/x-1/visit')).json()], [{ visits: 1 }, { visits: 2 }]);
  const get = async (p, e = env) => (await worker.fetch(new Request(`https://a.test${p}`), e)).text();
  const home = await get('/');
  assert.equal(home.match(/class="sig seen"/g).length, 1);
  assert.match(home, /<b>2<\/b><svg.*?<\/svg><span class="vh"> visits/);
  assert.ok(/<\/svg>Video<\/i>/.test(home) && /<\/svg>World<\/i>/.test(home));
  assert.match(await get('/w/x-1'), /id="enter"[^>]*target="_blank"/);
  assert.ok(!(await get('/', {})).includes('class="sig seen"'));
});

test('long titles are shortened at a sentence or a word, never with dots', () => {
  const name = (title, more) => short({ title, ...more });
  assert.equal(name('Mote'), 'Mote');
  assert.equal(name('Anything at all, however long it happens to be, and then some more words', { shortTitle: 'Short' }), 'Short');
  assert.equal(name('Rick and Morty is my favourite TV show. So I spent 2 days with GPT-6.3 Astra,...'), 'Rick and Morty is my favourite TV show');
  assert.equal(name('What if GTA was set in Mexico City? I built a 3D open world with 65,907...'), 'What if GTA was set in Mexico City?');
  const cut = name('I turned an anime video into an in-game 3D cutscene using individual Gaussian splats as animation frames');
  assert.ok(cut.length <= 60 && !/\.\.|…| using$/.test(cut));
});

test('search looks through everything by word, and shows what was typed safely', async (t) => {
  const w = (id, title, more) => ({ id, kind: 'world', title, score: { day: 0, week: 0, month: 1 }, ...more });
  const all = [w('a', 'Indicate'), w('b', 'My cat in 3D', { kind: 'video' }), w('c', 'Fence', { blurb: 'A cat walks' }), w('d', 'Café Three.js', { by: 'Ada' }), w('e', '战双世界地图')];
  const ids = (q, show) => found(all, q, show).map((x) => x.id).join('');
  assert.deepEqual([ids('CAT'), ids('cat', 'world'), ids('cafe three.js ada'), ids('世界'), ids('dog'), ids('  .')], ['bc', 'c', 'd', 'e', '', '']);
  t.mock.method(globalThis, 'fetch', async () => feed({ ...world, title: 'Old find', score: { day: 0, week: 0, month: 0 } }));
  const get = async (p) => (await worker.fetch(new Request(`https://a.test${p}`))).text();
  assert.match(await get('/?q=old'), /1 result for[^]*Old find/);
  const odd = await get(`/?q=${encodeURIComponent('"><script>alert(2)</script>')}`);
  assert.ok(odd.includes('Nothing found') && !odd.includes('<script>alert(2)'));
});

test('only posts from X and Reddit play on our page, and other videos keep their link', async (t) => {
  assert.match(player('https://x.com/ada/status/123?s=20'), /^https:\/\/platform\.twitter\.com\/embed\/Tweet\.html\?id=123&/);
  assert.match(player('https://www.reddit.com/r/threejs/comments/1ab/hello/'), /^https:\/\/embed\.reddit\.com\/r\/threejs\/comments\/1ab\/hello\/\?/);
  for (const bad of ['https://x.com.evil.test/a/status/1', 'https://example.com/v', 'javascript:alert(1)', '']) assert.equal(player(bad), null);
});

test('on Cloudflare, anyone can look, people sign in by email to comment, and only the reviewer sees reviews', async (t) => {
  const { default: gate } = await import('./worker/cloudflare.js'), { localDb } = await import('./scripts/local-db.mjs');
  const team = 'https://team.test', b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const mail = [], env = { DB: localDb(), ACCESS_TEAM: team, ACCESS_AUD: 'ours', AUTH_SECRET: 's'.repeat(40), MAIL_FROM: 'signin@a.test', EMAIL: { send: async (m) => { mail.push(m); } } };
  const pair = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const [good, other] = [await pair(), await pair()], jwk = { ...await crypto.subtle.exportKey('jwk', good.publicKey), kid: 'k1' };
  const pass = async (more = {}, key = good, head = {}) => { const s = `${b64({ alg: 'RS256', kid: 'k1', ...head })}.${b64({ iss: team, aud: ['ours'], sub: 'andrew', exp: clock / 1000 + 60, ...more })}`; return `${s}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, Buffer.from(s))).toString('base64url')}`; };
  t.mock.method(globalThis, 'fetch', async (u) => (/certs$/.test(u) ? Response.json({ keys: [jwk] }) : feed(world)));
  const hit = (path, { headers = {}, form, e = env } = {}) => gate.fetch(new Request(`https://a.test${path}`, { headers: { origin: 'https://a.test', ...headers }, ...(form && { method: 'POST', body: new URLSearchParams(form) }) }), e, {});
  // Looking around needs nothing, and headers a visitor makes up do nothing.
  const open = await hit('/w/x-1', { headers: { 'oai-authenticated-user-id': 'access:andrew', 'cf-access-jwt-assertion': await pass() } });
  assert.equal(open.status, 200); assert.match(await open.text(), /Sign in to comment/); assert.match(open.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal((await hit('/w/x-1/comments', { form: { name: 'A', body: 'hi' } })).status, 401);
  // Reviews and closed previews need a good Access pass.
  const bad = [await pass({ aud: ['theirs'] }), await pass({ exp: 1 }), await pass({ iss: 'https://evil.test' }), await pass({ sub: '' }), await pass({}, other), await pass({}, good, { alg: 'none' }), 'a.b.c', ''];
  for (const p of bad) for (const [path, e] of [['/review', env], ['/', { ...env, PRIVATE: 'yes' }]]) assert.equal((await hit(path, { e, headers: { 'cf-access-jwt-assertion': p } })).status, 403);
  // A link goes to the email, works once, and only from the button on our page.
  const ask = (email, more = {}) => hit('/signin?return_to=%2Fw%2Fx-1%23comments', { form: { email }, ...more }), open1 = (token) => hit('/signin/open?return_to=%2Fw%2Fx-1%23comments', { form: { token } });
  assert.match((await ask('Ada@a.test')).headers.get('location'), /sent=1/);
  assert.equal(mail[0].to, 'ada@a.test'); assert.ok(!JSON.stringify(env.DB.dump()).includes(mail[0].text.match(/token=([^&]+)/)[1]));
  const token = decodeURIComponent(mail[0].text.match(/token=([^&]+)/)[1]);
  assert.match(await (await hit(`/signin/open?token=${token}`)).text(), /Signing you in/);
  assert.match((await open1('made-up')).headers.get('location'), /old=1/);
  const inn = await open1(token); assert.equal(inn.headers.get('location'), `/handle?return_to=${encodeURIComponent('/w/x-1#comments')}`);
  assert.match((await open1(token)).headers.get('location'), /old=1/);
  const me = inn.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.match((await ask('not an email')).headers.get('location'), /bad=1/);
  assert.equal((await ask('b@a.test', { headers: { origin: 'https://evil.test' } })).status, 403);
  await ask('ada@a.test'); await ask('ada@a.test'); assert.match((await ask('ada@a.test')).headers.get('location'), /busy=1/);
  for (let n = 0; n < 7; n++) await ask(`p${n}@a.test`); assert.match((await ask('q@a.test')).headers.get('location'), /busy=1/); assert.equal(mail.length, 10);
  assert.equal((await hit('/handle?return_to=%2Fw%2Fx-1%23comments', { headers: { cookie: me }, form: { handle: 'Ada' } })).headers.get('location'), '/w/x-1#comments');
  assert.match((await hit('/w/x-1/comments', { headers: { cookie: me }, form: { body: 'lovely' } })).headers.get('location'), /#c-/);
  const mine = await (await hit('/w/x-1', { headers: { cookie: me } })).text(); assert.ok(mine.includes('lovely') && mine.includes('/delete') && mine.includes('Sign out'));
  assert.equal((await hit('/review', { headers: { cookie: me } })).status, 403);
  // The reviewer stays signed in elsewhere, and can delete anyone's comment.
  const rev = await hit('/review', { headers: { 'cf-access-jwt-assertion': await pass() } }); assert.equal(rev.status, 200);
  const boss = rev.headers.getSetCookie()[0].split(';')[0]; assert.ok((await (await hit('/w/x-1', { headers: { cookie: boss } })).text()).includes('/delete'));
  // The daily email: only by asking, only after opening the link, and one press stops it.
  mail.length = 0; clock += 864e5 + 1e3; const readers = async () => (await env.DB.prepare('SELECT email, status, id FROM readers ORDER BY email').all()).results;
  assert.equal((await readers()).length, 0);
  const want = (email, more) => hit('/newsletter', { form: { email, ...more } }).then((r) => r.headers.get('location'));
  assert.match(await want('Fan@a.test'), /sent=1/); assert.match(await want('nope'), /bad=1/); await want('bot@a.test', { website: 'x' });
  assert.deepEqual((await readers()).map((r) => [r.email, r.status]), [['fan@a.test', 'waiting']]); assert.equal(mail.length, 1);
  const seal = mail[0].text.match(/token=(\w+)/)[1]; assert.ok(!JSON.stringify(env.DB.dump()).includes(seal));
  assert.match((await hit('/newsletter/confirm', { form: { token: 'made-up' } })).headers.get('location'), /old=1/);
  assert.match((await hit('/newsletter/confirm', { form: { token: '' } })).headers.get('location'), /old=1/);
  assert.match((await hit('/newsletter/confirm', { form: { token: seal } })).headers.get('location'), /joined=1/);
  const [fan] = await readers(); assert.equal(fan.status, 'on'); await want('fan@a.test'); assert.equal(mail.length, 1);
  await hit(`/newsletter/stop?id=${fan.id}`, { headers: { origin: 'https://mail.test' }, form: { 'List-Unsubscribe': 'One-Click' } }); assert.equal((await readers())[0].status, 'off');
  assert.match(await (await hit('/newsletter/stop?done=1')).text(), /unsubscribed/);
  await ask('new@a.test'); const nu = (await open1(decodeURIComponent(mail.at(-1).text.match(/token=([^&]+)/)[1]))).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.match(await (await hit('/handle', { headers: { cookie: nu } })).text(), /name="news" value="1">/); // not ticked for them
  assert.match(await (await hit('/handle', { headers: { cookie: nu }, form: { handle: 'ADA', news: '1' } })).text(), /name="news" value="1" checked>/); assert.equal((await readers()).length, 1);
  await hit('/handle', { headers: { cookie: nu }, form: { handle: 'Nu_1', news: '1' } }); assert.deepEqual((await readers()).map((r) => r.status), ['off', 'on']);
  // Signed in both ways, the reviewer posts under their own handle and can still delete.
  const both = await (await hit('/w/x-1', { headers: { cookie: `${me}; ${boss}` } })).text(); assert.ok(both.includes('posting as <b>Ada</b>') && both.includes('/delete'));
  // Signing out ends it, and sign-in never sends people to another website.
  await hit('/signout', { headers: { cookie: me }, form: {} }); assert.equal((await hit('/w/x-1/comments', { headers: { cookie: me }, form: { name: 'A', body: 'x' } })).status, 401);
  for (const to of ['//evil.test', 'https://evil.test', '/\\evil.test']) assert.equal((await hit(`/signin?return_to=${encodeURIComponent(to)}`, { e: { ...env, AUTH_SECRET: '' } })).headers.get('location'), '/');
  assert.ok((await (await hit('/w/x-1', { e: { ...env, AUTH_SECRET: '' } })).text()).includes('Commenting opens soon'));
  assert.equal((await hit('/submit', { form: {}, e: { ...env, LIMIT: { limit: async () => ({ success: false }) } } })).status, 429);
});

test('the shared page header points at the planet icon', async () => {
  const html = page([], { top: 'day', show: 'all' }, { origin: '' });
  const href = html.match(/<link rel="icon"[^>]+href="([^"]+)"/)[1];
  assert.match(decodeURIComponent(href), /<ellipse/);
});

test('unpictured submissions keep direct links without crowding out covered recommendations', async (t) => {
  const { localDb } = await import('./scripts/local-db.mjs');
  const DB = localDb();
  t.mock.method(globalThis, 'fetch', async () => feed(world));
  const read = async (p) => (await worker.fetch(new Request('https://a.test' + p), { DB })).text();
  const id = (i) => '12345678-abcd-4321-9876-00000000000' + i;
  for (let i = 0; i < 8; i++) {
    await DB.prepare("INSERT INTO submissions (id,url,title,by,blurb,post,image,status,created_at) VALUES (?,?,?,'','','',?,'approved',?)")
      .bind(id(i), 'https://maker.example/' + i, i ? 'Waiting for art ' + i : 'A real cover', i ? '' : 'https://maker.example/image.jpg', Date.now() - 10 + i).run();
  }
  const home = await read('/');
  assert.ok(home.includes('A real cover') && !home.includes('Waiting for art'));
  assert.ok(!(await read('/new/' + id(0))).includes('Waiting for art'));
  assert.ok((await read('/new/' + id(7))).includes('Waiting for art 7'));
});
