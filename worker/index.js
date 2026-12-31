import { visitor, readComments, lastName, addComment, removeComment } from './comments.js';
import { isReviewer, claimReviewer, addSubmission, listSubmissions, oneSubmission, voted, vote, decide, submissionsFeed } from './submissions.js';
import { submitPage, claimPage, reviewPage } from './submit-pages.js';
// Awesome Worlds. Reads the daily feed from GitHub on request, so a new day appears without publishing again.
const FEED = 'https://raw.githubusercontent.com/andrewsiah/awesome-worlds/main/';
const REPO = 'https://github.com/andrewsiah/awesome-worlds';
const CSS = '__CSS__';
const CLIENT = '__CLIENT__';
const PORTALS = '__PORTALS__';
const FALLBACK = '__FALLBACK__';
const PRIVATE = { 'cache-control': 'private, no-store' };
const FRESH_MS = 5 * 60 * 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Text people type, without control characters or hidden direction marks.
export const tidy = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
// The feed carries links written by strangers, so only web addresses get through.
export const web = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
export const shift = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const fmt = (d, o) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${d}T00:00:00Z`));
const longDate = (d) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });

const memory = new Map(); // day -> { at, data }, data is null when that day has no feed
async function readDay(day) {
  const kept = memory.get(day);
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.data;
  try {
    const r = await fetch(`${FEED}data/days/${day}.json`, { signal: AbortSignal.timeout(6000) });
    if (r.status !== 404 && !r.ok) throw new Error(`feed ${r.status}`);
    const data = r.ok ? await r.json() : null;
    if (data && !Array.isArray(data.worlds)) throw new Error('unexpected feed');
    if (memory.size > 60) memory.clear();
    memory.set(day, { at: Date.now(), data });
    return data;
  } catch (e) {
    console.error(day, String(e));
    return kept?.data ?? (day === FALLBACK.day ? FALLBACK : null);
  }
}
async function latest() {
  const today = pacificDay();
  for (let i = 0; i < 7; i++) {
    const d = await readDay(shift(today, -i));
    if (d?.worlds.length) return d;
  }
  return FALLBACK;
}

function popularity(w) {
  const signals = w.signals ?? [];
  const measured = signals.every((s) => s.measured);
  const sum = signals.reduce((n, s) => n + s.today, 0);
  const unit = signals.length === 1 ? signals[0].unit.replace(' on X', '') : 'votes';
  return {
    big: `${measured ? '+' : ''}${sum.toLocaleString('en-US')}`,
    small: measured ? `${unit} today` : `${unit} a day`,
    total: signals.map((s) => `${s.count.toLocaleString('en-US')} ${esc(s.unit.replace(' on X', ''))} on <a href="${esc(web(s.page))}">${esc(s.source)}</a>`).join(', '),
  };
}
// The video from the maker's post, passed on by this site so a portal can draw it.
const film = (d, i) => (d.worlds[i].video ? `/clip/${d.day}/${i}` : '');
const picture = (d, i) => (d.worlds[i].pic ?? d.worlds[i].picture ? d.worlds[i].pic ?? `/pic/${d.day}/${i}` : '');
export const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const to = (d, w) => w.path ?? `/${d.day}/${slug(w.id)}`;
// A submitted world in the shape the pages use for worlds from the feed.
const sentIn = (s) => ({ id: `site:${s.id}`, path: `/new/${s.id}`, pic: s.image ? `/pic/new/${s.id}` : '', title: s.title, by: s.by, blurb: s.blurb, play: s.url, post: s.post, votes: s.votes, at: s.created_at, sid: s.id });
const count = (n) => `<b>${n}</b> ${n === 1 ? 'vote' : 'votes'}`;

const source = (w) => [...new Set((w.signals ?? []).map((x) => x.source))].join(' and ');
// The picture the maker chose. A world without one gets its name on a starry card instead.
const thumb = (d, i, { eager } = {}) => {
  const w = d.worlds[i], src = picture(d, i);
  return `<span class="thumb${src ? '' : ' bare'}"${film(d, i) ? ` data-video="${film(d, i)}"` : ''}>${src ? `<img src="${src}" alt=""${eager ? '' : ' loading="lazy"'}>` : `<span>${esc(w.title)}</span>`}</span>`;
};
const credit = (w, p) => `<p class="credit">${p.total}${w.by ? `, by ${esc(w.by)}` : ''}</p>`;
const floater = (d, i, n) => `<a class="float f${n + 1}" href="${to(d, d.worlds[i])}">${thumb(d, i, { eager: true })}<b>${esc(d.worlds[i].title)}</b></a>`;
function video(d, i) {
  const w = d.worlds[i], p = popularity(w);
  return `<li class="video"><a href="${to(d, w)}">${thumb(d, i)}</a><span class="rank">${i + 1}</span>
<div><h3><a href="${to(d, w)}">${esc(w.title)}</a></h3><p class="credit">${w.by ? `${esc(w.by)}, on ` : ''}${esc(source(w))}</p><p class="votes"><b>${p.big}</b> ${p.small}</p>${i ? '' : `<p class="blurb">${esc(w.blurb ?? '')}</p>`}</div></li>`;
}

export const head = ({ title, about, image }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23061a3d'/%3E%3Cpath d='M5 15h22l-6 9-5 4-5-4z' fill='%239cc4ff'/%3E%3Cpath d='M8 15a8 8 0 0 1 16 0z' fill='%23fff'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&display=swap">
<style>${CSS}</style></head><body>`;

const REFUSED = {
  name: 'Add a name of up to 40 characters, then post again.',
  body: 'Write a comment of up to 1,000 characters, then post again.',
  wait: 'You have posted five comments in ten minutes. Wait a few minutes, then post again.',
};
export const when = (ms) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' }).format(new Date(ms));
function talk(path, { comments, user, name, refused }) {
  if (!comments) return '<section class="talk" id="comments"><h2>Comments</h2><p class="note">Comments can\'t be loaded right now. Reload the page to try again.</p></section>';
  const form = user
    ? `<form method="post" action="${path}/comments">${REFUSED[refused] ? `<p class="refused" role="alert">${REFUSED[refused]}</p>` : ''}
<label>Name to show<input name="name" maxlength="40" required autocomplete="nickname" value="${esc(name)}"></label>
<label>Your comment<textarea name="body" maxlength="1000" rows="4" required></textarea></label><button class="btn">Post comment</button></form>`
    : `<p><a class="btn" target="_top" href="/signin-with-chatgpt?return_to=${encodeURIComponent(`${path}#comments`)}">Sign in with ChatGPT to comment</a></p>`;
  return `<section class="talk" id="comments"><div><h2>Comments${comments.length ? ` <span>${comments.length}</span>` : ''}</h2>${form}</div>
${comments.length ? `<ol>${comments.map((c) => `<li><p class="who"><b>${esc(c.name)}</b> <time datetime="${new Date(c.created_at).toISOString()}">${when(c.created_at)}</time></p><p class="body">${esc(c.body)}</p>${user && (user.owner || user.id === c.user_id) ? `<form method="post" action="${path}/comments/${esc(c.id)}/delete"><button class="quiet">Delete</button></form>` : ''}</li>`).join('')}</ol>` : '<p class="empty">No comments yet. Say what you found in this world.</p>'}</section>`;
}
// Plays the video behind a world's page, picking up where the portal left off.
const ROLL = `<script>(()=>{const v=document.querySelector('.sight video');if(matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)return;let t=0;try{t=Number(sessionStorage.getItem('from'))||0;sessionStorage.removeItem('from')}catch{}v.addEventListener('loadedmetadata',()=>{if(t<v.duration)v.currentTime=t},{once:true});v.addEventListener('playing',()=>v.classList.add('on'),{once:true});v.src=v.dataset.src;v.play().catch(()=>{});new IntersectionObserver(([e])=>e.isIntersecting?v.play().catch(()=>{}):v.pause()).observe(v)})()</script>`;
const voteButton = (w, path, user, on) => (user
  ? `<form method="post" action="${path}/vote"><input type="hidden" name="on" value="${on ? '' : '1'}"><button class="btn ghost">${on ? 'Take back your vote' : 'Vote for this world'}</button></form>`
  : `<a class="btn ghost" target="_top" href="/signin-with-chatgpt?return_to=${encodeURIComponent(path)}">Sign in with ChatGPT to vote</a>`);
export function worldPage(d, i, { origin, hasVoted, ...chat }) {
  const w = d.worlds[i], mine = Boolean(w.path), p = mine ? {} : popularity(w), src = picture(d, i), path = to(d, w), play = esc(web(w.play));
  const near = (n, word) => (d.worlds[n] ? `<li class="video"><a href="${to(d, d.worlds[n])}">${thumb(d, n)}</a>${mine ? '' : `<span class="rank">${n + 1}</span>`}<div><h3><a href="${to(d, d.worlds[n])}">${esc(d.worlds[n].title)}</a></h3><p class="credit">${word}</p></div></li>` : '');
  return `${head({ title: `${w.title}, Awesome Worlds`, about: w.blurb ?? '', image: src ? `${origin}${src}` : '' })}
<script>try{if(sessionStorage.getItem('through')===location.pathname)document.documentElement.classList.add('arriving');sessionStorage.removeItem('through')}catch{}</script>
<header class="place"><div class="sight${src ? '' : ' bare'}">${src ? `<img src="${src}" alt="">` : ''}${film(d, i) ? `<video data-src="${film(d, i)}" muted loop playsinline preload="none" aria-hidden="true"></video>${ROLL}` : ''}</div><nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="${mine ? '/#new' : `/${d.day}#worlds`}">${mine ? 'All new worlds' : `All ${d.worlds.length} portals`}</a></nav>
<div class="tell"><div><p class="spot-no">${mine ? `Submitted ${when(w.at)}` : `Number ${i + 1} on ${fmt(d.day, { month: 'long', day: 'numeric' })}`}</p><h1>${esc(w.title)}</h1>${w.blurb ? `<p class="blurb">${esc(w.blurb)}</p>` : ''}</div>
<div class="go">${mine ? `<p class="tally" id="vote">${count(w.votes)}</p>${w.by || w.post ? `<p class="credit">${w.by ? `By ${esc(w.by)}` : ''}${w.by && w.post ? ', ' : ''}${w.post ? `<a href="${esc(web(w.post))}" target="_blank" rel="noopener">${w.by ? 'see' : 'See'} their post</a>` : ''}</p>` : ''}` : `<p class="tally"><b>${p.big}</b> ${p.small}</p>${credit(w, p)}`}${play ? `<a class="btn" href="${play}" target="_blank" rel="noopener">Enter this world</a>` : ''}${mine ? voteButton(w, path, chat.user, hasVoted) : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}</div></div></header>
<main class="inside">
${talk(path, chat)}
${d.worlds.length > 1 ? `<section class="near"><h2>Nearby portals</h2><ul>${near(i - 1, mine ? 'Just submitted' : 'One place above')}${near(i + 1, mine ? 'Just submitted' : 'One place below')}</ul></section>` : ''}</main><script>${PORTALS}</script></body></html>`;
}

// Newest approved submissions. Voting happens on each world's own page.
const fresh = (rows) => { const d = { worlds: rows.map(sentIn) }; return `<section class="fresh" id="new"><div class="lead"><div><h2>Just submitted</h2><p>${rows.length ? 'Sent in by people who made or found them. Step in and vote for the ones you love.' : 'Made a world, or found a great one? Send it in, and people can vote for it here.'}</p></div><a class="btn" href="/submit">Submit a world</a></div>
${rows.length ? `<ol class="grid">${d.worlds.map((w, i) => `<li class="video"><a href="${w.path}">${thumb(d, i)}</a><div><h3><a href="${w.path}">${esc(w.title)}</a></h3>${w.by ? `<p class="credit">${esc(w.by)}</p>` : ''}<p class="votes">${count(w.votes)}</p></div></li>`).join('\n')}</ol>` : ''}</section>`; };
export function page(d, { prev, next, isLatest, origin, sent = [] }) {
  const read = (d.sources ?? []).filter((s) => s.ok).map((s) => s.name);
  const missed = (d.sources ?? []).filter((s) => !s.ok).map((s) => s.name);
  const list = (a) => new Intl.ListFormat('en').format(a.map(esc));
  const about = `The best 3D worlds the internet built, found daily. ${longDate(d.day)}.`;
  const share = d.worlds.findIndex((w) => w.picture);
  // Only worlds with a picture float on the first screen.
  const top = d.worlds.map((_, i) => i).filter((i) => picture(d, i)).slice(0, 4);
  return `${head({ title: isLatest ? 'Awesome Worlds' : `Awesome Worlds, ${fmt(d.day, { month: 'long', day: 'numeric' })}`, about, image: share >= 0 ? `${origin}${picture(d, share)}` : '' })}
<header class="hero"><canvas id="dust" aria-hidden="true"></canvas><canvas id="twinkle" aria-hidden="true"></canvas>
<nav class="bar"><a class="brand" href="/">Awesome Worlds</a>${prev ? `<a href="/${prev}">Day before</a>` : ''}${next ? `<a href="/${next}">Day after</a>` : ''}<a class="add" href="/submit">Submit a world</a><a id="surprise" href="#worlds">Surprise me</a></nav>
<div class="mid"><h1>Awesome Worlds</h1><p>The best 3D worlds the internet built, found daily.</p><a class="btn" href="#worlds">${isLatest ? `Explore today's ${d.worlds.length}` : `Explore all ${d.worlds.length}`}</a></div>
${top.map((i, n) => floater(d, i, n)).join('\n')}</header>
<main id="worlds"><h2>Top ${d.worlds.length} for <time datetime="${d.day}">${longDate(d.day)}</time></h2>
<ol class="grid">${d.worlds.map((_, i) => video(d, i)).join('\n')}</ol>${isLatest ? fresh(sent) : ''}</main>
<footer><nav aria-label="Other days">${prev ? `<a href="/${prev}">${longDate(prev)}</a>` : ''}${next ? `<a href="/${next}">${longDate(next)}</a>` : ''}${isLatest ? '' : '<a href="/">Latest worlds</a>'}</nav>
<p>We look for worlds launched in the last month and rank them by how many people starred or upvoted them in a day. Some sources count for more than others. Worlds without a reading from the day before use their daily average since launch.</p>
<p>${read.length ? `Read for this page: ${list(read)}.` : ''}${missed.length ? ` Not available this time: ${list(missed)}.` : ''} Every world and picture belongs to its maker. <a href="${REPO}">See the code and data</a></p></footer>
<script>${CLIENT}</script><script>${PORTALS}</script></body></html>`;
}

async function image(day, i) {
  const pic = (await readDay(day))?.worlds[i]?.picture;
  const url = pic && (web(pic) || new URL(pic, `${FEED}site/`).href);
  return relay(url);
}
async function relay(url, cache = 'public, max-age=3600') {
  if (!url) return new Response('Not found', { status: 404 });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  const type = r?.headers.get('content-type') ?? '';
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type) || Number(r.headers.get('content-length') ?? 0) > 8e6) return new Response('Not found', { status: 404 });
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
}

async function clip(request, day, i) {
  const src = (await readDay(day))?.worlds[i]?.video;
  const url = src && (web(src) || new URL(src, `${FEED}site/`).href), range = request.headers.get('range');
  const none = () => new Response('Not found', { status: 404 });
  if (!url) return none();
  // Phones ask for a video in pieces, so pass the piece they want along.
  const r = await fetch(url, { headers: range ? { range } : {} }).catch(() => null);
  const kind = r?.headers.get('content-type') ?? '', type = /^video\/(mp4|webm|quicktime)/.test(kind) ? kind : /octet-stream/.test(kind) && /\.(mp4|webm)(\?|$)/i.exec(url) ? `video/${/\.webm/i.test(url) ? 'webm' : 'mp4'}` : '';
  if (!r || ![200, 206].includes(r.status) || !type) return none();
  const headers = { 'content-type': type, 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' };
  for (const h of ['content-length', 'content-range']) if (r.headers.has(h)) headers[h] = r.headers.get(h);
  return new Response(r.body, { status: r.status, headers });
}

const HTML = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=120',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};
const missing = () => new Response('<!doctype html><title>Not found</title><p>There is no page here. <a href="/">See the latest worlds</a></p>', { status: 404, headers: HTML });
const ID = '[0-9a-f-]{36}';
const show = (html, more = PRIVATE) => new Response(html, { headers: { ...HTML, ...more } });
const go = (location) => new Response(null, { status: 303, headers: { location, ...PRIVATE } });
// Says no to forms sent from other websites, or far bigger than ours.
const badPost = (request, origin) => (request.headers.get('origin') !== origin ? new Response('Not allowed', { status: 403 })
  : Number(request.headers.get('content-length') ?? 0) > 20000 ? new Response('Too long', { status: 413 }) : null);
const signIn = (path) => `/signin-with-chatgpt?return_to=${encodeURIComponent(path)}`;

async function submit(request, env, { origin, searchParams }) {
  if (request.method !== 'POST') return show(submitPage({ sent: searchParams.has('sent') }));
  const bad = badPost(request, origin); if (bad) return bad;
  const form = await request.formData();
  const refused = env.DB ? await addSubmission(env.DB, form).catch((e) => { console.error('submit', String(e)); return 'down'; }) : 'down';
  return refused ? show(submitPage({ refused, was: Object.fromEntries(form) })) : go('/submit?sent');
}
async function review(request, env, { origin, pathname, searchParams }) {
  const user = visitor(request), code = searchParams.get('code');
  if (!env.DB) return missing();
  if (!user) return request.method === 'POST' ? new Response('Sign in first', { status: 401 }) : go(signIn(`/review${code ? `?code=${encodeURIComponent(code)}` : ''}`));
  const reviewer = await isReviewer(env.DB, user);
  if (request.method === 'POST') {
    const bad = badPost(request, origin); if (bad) return bad;
    if (pathname === '/review/claim') return (await claimReviewer(env.DB, user, (await request.formData()).get('code'))) ? go('/review') : missing();
    const [, id, what] = pathname.match(new RegExp(`^/review/(${ID})/(approve|decline)$`)) ?? [];
    const s = reviewer && id ? await oneSubmission(env.DB, id) : null;
    if (!s) return missing();
    await decide(env.DB, s, what === 'approve' ? 'approved' : 'declined');
    return go('/review');
  }
  if (pathname !== '/review') return missing();
  if (!reviewer) return code ? show(claimPage(code)) : missing();
  return show(reviewPage(...await Promise.all([listSubmissions(env.DB, 'waiting'), listSubmissions(env.DB, 'approved')])));
}
// Posting and deleting comments, for a world from the feed or a submitted one.
async function chatPost(request, env, { origin }, path, world, doomed) {
  if (request.method !== 'POST') return go(`${path}#comments`);
  const bad = badPost(request, origin); if (bad) return bad;
  const user = visitor(request);
  if (!user) return new Response('Sign in to comment', { status: 401 });
  if (!env.DB) return new Response('Comments are not available', { status: 503 });
  user.owner = await isReviewer(env.DB, user);
  const refused = doomed ? (await removeComment(env.DB, doomed, user), '') : await addComment(env.DB, world, user, await request.formData());
  return go(`${path}${refused ? `?refused=${refused}` : ''}#comments`);
}
async function talkOf(request, env, world, searchParams) {
  const user = visitor(request);
  const [comments, name, owner] = await Promise.all([readComments(env.DB, world), lastName(env.DB, user), isReviewer(env.DB, user)]);
  return { comments, name, user: user && { ...user, owner }, refused: searchParams.get('refused') };
}
async function submitted(request, env, at, id, rest) {
  const s = await oneSubmission(env.DB, id), path = `/new/${id}`;
  if (s?.status !== 'approved') return missing();
  if (rest === '/vote') {
    if (request.method !== 'POST') return go(path);
    const bad = badPost(request, at.origin); if (bad) return bad;
    const user = visitor(request);
    if (!user) return go(signIn(path));
    await vote(env.DB, id, user, (await request.formData()).get('on') === '1');
    return go(path);
  }
  if (rest) return chatPost(request, env, at, path, `site:${id}`, rest.match(new RegExp(`^/comments/(${ID})/delete$`))?.[1]);
  const all = await listSubmissions(env.DB, 'approved', { recent: true, limit: 24 });
  const rows = all.some((x) => x.id === id) ? all : [s];
  const chat = await talkOf(request, env, `site:${id}`, at.searchParams);
  return show(worldPage({ worlds: rows.map(sentIn) }, rows.findIndex((x) => x.id === id), { origin: at.origin, hasVoted: await voted(env.DB, id, chat.user), ...chat }));
}
export default {
  async fetch(request, env = {}) {
    const at = new URL(request.url), { pathname, origin, searchParams } = at;
    if (pathname === '/submissions.json') return submissionsFeed(request, env);
    if (pathname === '/submit') return submit(request, env, at);
    if (/^\/review(\/|$)/.test(pathname)) return review(request, env, at);
    const sent = pathname.match(new RegExp(`^/(pic/)?new/(${ID})(/vote|/comments(?:/${ID}/delete)?)?$`));
    if (sent?.[1]) {
      const s = await oneSubmission(env.DB, sent[2]);
      if (s?.status === 'approved') return relay(s.image);
      return s && await isReviewer(env.DB, visitor(request)) ? relay(s.image, 'private, no-store') : missing();
    }
    if (sent) return submitted(request, env, at, sent[2], sent[3]);
    const pic = pathname.match(/^\/pic\/(\d{4}-\d{2}-\d{2})\/(\d{1,2})$/);
    if (pic) return image(pic[1], Number(pic[2]));
    const reel = pathname.match(/^\/clip\/(\d{4}-\d{2}-\d{2})\/(\d{1,2})$/);
    if (reel) return clip(request, reel[1], Number(reel[2]));
    const place = pathname.match(/^\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]{1,120})(\/comments(?:\/([0-9a-f-]{36})\/delete)?)?$/);
    if (place) {
      const [, day, name, chat, doomed] = place;
      const d = Number.isNaN(Date.parse(day)) ? null : await readDay(day);
      const i = d ? d.worlds.findIndex((w) => slug(w.id) === name) : -1;
      if (i < 0) return missing();
      const world = d.worlds[i].id;
      if (chat) return chatPost(request, env, at, `/${day}/${name}`, world, doomed);
      return show(worldPage(d, i, { origin, ...await talkOf(request, env, world, searchParams) }));
    }
    const asked = pathname.slice(1);
    const newest = await latest();
    const d = pathname === '/' ? newest : DAY.test(asked) && !Number.isNaN(Date.parse(asked)) ? await readDay(asked) : null;
    if (!d?.worlds.length) return missing();
    const [before, after] = await Promise.all([readDay(shift(d.day, -1)), d.day < newest.day ? readDay(shift(d.day, 1)) : null]);
    return new Response(page(d, { prev: before?.day, next: after?.day, isLatest: d.day === newest.day, origin, sent: d.day === newest.day ? await listSubmissions(env.DB, 'approved', { recent: true, limit: 6 }) : [] }), { headers: { ...HTML, 'cache-control': 'public, max-age=0, must-revalidate' } });
  },
};
