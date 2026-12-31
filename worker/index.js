import { visitor, readComments, lastName, addComment, removeComment } from './comments.js';
// Awesome Worlds. Reads the daily feed from GitHub on request, so a new day appears without publishing again.
const FEED = 'https://raw.githubusercontent.com/andrewsiah/awesome-worlds/main/';
const REPO = 'https://github.com/andrewsiah/awesome-worlds';
const CSS = '__CSS__';
const CLIENT = '__CLIENT__';
const FALLBACK = '__FALLBACK__';
const ART = '__ART__'; // island pictures published with the site, by world: { slug: base64 webp }
const PRIVATE = { 'cache-control': 'private, no-store' };
const FRESH_MS = 5 * 60 * 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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
const picture = (d, i) => (d.worlds[i].picture ? `/pic/${d.day}/${i}` : '');
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
export const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const to = (d, w) => `/${d.day}/${slug(w.id)}`;

// Islands drawn after the site was published live in the feed's repo under art/.
const drawn = new Map(); // slug -> { at, ok }
async function hasArt(name) {
  if (ART[name]) return true;
  const kept = drawn.get(name);
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.ok;
  const r = await fetch(`${FEED}art/${name}.webp`, { method: 'HEAD', signal: AbortSignal.timeout(4000) }).catch(() => null);
  const ok = r ? r.ok : (kept?.ok ?? false);
  if (drawn.size > 300) drawn.clear();
  drawn.set(name, { at: Date.now(), ok });
  return ok;
}
async function art(name) {
  const headers = { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' };
  if (ART[name]) return new Response(Uint8Array.from(atob(ART[name]), (c) => c.charCodeAt(0)), { headers });
  const r = await fetch(`${FEED}art/${name}.webp`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  return r?.ok ? new Response(r.body, { headers }) : new Response('Not found', { status: 404 });
}

function island(d, i, arts) {
  const w = d.worlds[i], p = popularity(w), src = picture(d, i);
  const look = arts[i] ? `<img src="/art/${slug(w.id)}.webp" alt="">` : src ? `<img class="photo" src="${src}" alt="">` : `<span class="orb" style="--hue:${hue(w.id)}"></span>`;
  return `<a class="island i${i + 1}" href="${to(d, w)}">${look}<b>${esc(w.title)}</b><small>${p.big} ${p.small}</small></a>`;
}
const picked = (d, i, arts) => {
  const w = d.worlds[i], src = picture(d, i);
  return { photo: src && `<img class="photo" src="${src}" alt="" loading="lazy">`, isle: arts[i] && `<img class="isle" src="/art/${slug(w.id)}.webp" alt="" loading="lazy">`, orb: `<span class="orb" style="--hue:${hue(w.id)}"></span>` };
};
const credit = (w, p) => `<p class="credit">${p.total}${w.by ? `, by ${esc(w.by)}` : ''}</p>`;
// The first three get a large window onto the world itself. The rest are a trail of islands.
function lead(d, i, arts) {
  const w = d.worlds[i], p = popularity(w), url = to(d, w), k = picked(d, i, arts);
  return `<li class="lead"><a class="window${k.photo ? '' : ' space'}" href="${url}" tabindex="-1" aria-hidden="true">${k.photo || k.isle || k.orb}</a>
<div class="say"><span class="rank">${i + 1}</span><div><h3><a href="${url}">${esc(w.title)}</a></h3>${w.blurb ? `<p>${esc(w.blurb)}</p>` : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}${credit(w, p)}</div>
<p class="votes"><b>${p.big}</b>${p.small}</p></div></li>`;
}
function stop(d, i, arts) {
  const w = d.worlds[i], p = popularity(w), url = to(d, w), k = picked(d, i, arts);
  return `<li class="stop"><a class="spot" href="${url}" tabindex="-1" aria-hidden="true">${k.isle || k.photo || k.orb}</a><span class="rank">${i + 1}</span>
<div><h3><a href="${url}">${esc(w.title)}</a></h3>${w.blurb ? `<p>${esc(w.blurb)}</p>` : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}${credit(w, p)}</div>
<p class="votes"><b>${p.big}</b>${p.small}</p></li>`;
}

const head = ({ title, about, image }) => `<!doctype html>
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
const when = (ms) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' }).format(new Date(ms));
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
export function worldPage(d, i, { origin, hasIsle, ...chat }) {
  const w = d.worlds[i], p = popularity(w), src = picture(d, i), path = to(d, w), play = esc(web(w.play));
  const isle = hasIsle ? `<img src="/art/${slug(w.id)}.webp" alt="">` : src ? `<img class="photo" src="${src}" alt="">` : `<span class="orb" style="--hue:${hue(w.id)}"></span>`;
  const near = (n, word) => (d.worlds[n] ? `<a href="${to(d, d.worlds[n])}"><small>${word}</small>${n + 1}. ${esc(d.worlds[n].title)}</a>` : '<span></span>');
  return `${head({ title: `${w.title}, Awesome Worlds`, about: w.blurb ?? '', image: hasIsle ? `${origin}/art/${slug(w.id)}.webp` : src ? `${origin}${src}` : '' })}
<header class="place"><nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="/${d.day}#worlds">Top ${d.worlds.length}</a></nav>
<div class="land"><div class="big">${isle}</div>
<div class="tell"><p class="spot-no">Number ${i + 1} on ${fmt(d.day, { month: 'long', day: 'numeric' })}</p><h1>${esc(w.title)}</h1>${w.blurb ? `<p class="blurb">${esc(w.blurb)}</p>` : ''}
<p class="tally"><b>${p.big}</b> ${p.small}</p>${credit(w, p)}
${play ? `<a class="btn" href="${play}" target="_blank" rel="noopener">Enter this world</a>` : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}</div></div></header>
<main class="inside">${src && hasIsle ? `<a class="window" href="${play}" target="_blank" rel="noopener"><img src="${src}" alt="A view inside ${esc(w.title)}"></a>` : ''}
${talk(path, chat)}
<nav class="near" aria-label="Other worlds">${near(i - 1, 'Before')}${near(i + 1, 'Next')}</nav></main></body></html>`;
}

export function page(d, { prev, next, isLatest, origin, arts = [] }) {
  const read = (d.sources ?? []).filter((s) => s.ok).map((s) => s.name);
  const missed = (d.sources ?? []).filter((s) => !s.ok).map((s) => s.name);
  const list = (a) => new Intl.ListFormat('en').format(a.map(esc));
  const about = `The best 3D worlds the internet built, found daily. ${longDate(d.day)}.`;
  const share = d.worlds.findIndex((w) => w.picture);
  const top = d.worlds.slice(0, 4);
  return `${head({ title: isLatest ? 'Awesome Worlds' : `Awesome Worlds, ${fmt(d.day, { month: 'long', day: 'numeric' })}`, about, image: share >= 0 ? `${origin}${picture(d, share)}` : '' })}
<header class="hero"><canvas id="dust" aria-hidden="true"></canvas><canvas id="twinkle" aria-hidden="true"></canvas>
<nav class="bar"><a class="brand" href="/">Awesome Worlds</a>${prev ? `<a href="/${prev}">Day before</a>` : ''}${next ? `<a href="/${next}">Day after</a>` : ''}<a id="surprise" href="#worlds">Surprise me</a></nav>
<div class="mid"><h1>Awesome Worlds</h1><p>The best 3D worlds the internet built, found daily.</p><a class="btn" href="#worlds">${isLatest ? `Explore today's ${d.worlds.length}` : `Explore all ${d.worlds.length}`}</a></div>
${top.map((_, i) => island(d, i, arts)).join('\n')}</header>
<main id="worlds"><h2>Top ${d.worlds.length} for <time datetime="${d.day}">${longDate(d.day)}</time></h2>
<ol class="leads">${d.worlds.slice(0, 3).map((_, i) => lead(d, i, arts)).join('\n')}</ol>
${d.worlds.length > 3 ? `<ol class="trail" start="4">${d.worlds.slice(3).map((_, i) => stop(d, i + 3, arts)).join('\n')}</ol>` : ''}</main>
<footer><nav aria-label="Other days">${prev ? `<a href="/${prev}">${longDate(prev)}</a>` : ''}${next ? `<a href="/${next}">${longDate(next)}</a>` : ''}${isLatest ? '' : '<a href="/">Latest worlds</a>'}</nav>
<p>We look for worlds launched in the last month and rank them by how many people starred or upvoted them in a day. Some sources count for more than others. Worlds without a reading from the day before use their daily average since launch.</p>
<p>${read.length ? `Read for this page: ${list(read)}.` : ''}${missed.length ? ` Not available this time: ${list(missed)}.` : ''} Every world and photo belongs to its maker. The floating islands are our own drawings of them, made with AI. <a href="${REPO}">See the code and data</a></p></footer>
<script>${CLIENT}</script></body></html>`;
}

async function image(day, i) {
  const pic = (await readDay(day))?.worlds[i]?.picture;
  const url = pic && (web(pic) || new URL(pic, `${FEED}site/`).href);
  if (!url) return new Response('Not found', { status: 404 });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  const type = r?.headers.get('content-type') ?? '';
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type)) return new Response('Not found', { status: 404 });
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' } });
}

const HTML = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=120',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};
const missing = () => new Response('<!doctype html><title>Not found</title><p>There is no page here. <a href="/">See the latest worlds</a></p>', { status: 404, headers: HTML });
export default {
  async fetch(request, env = {}) {
    const { pathname, origin, searchParams } = new URL(request.url);
    const pic = pathname.match(/^\/pic\/(\d{4}-\d{2}-\d{2})\/(\d{1,2})$/);
    if (pic) return image(pic[1], Number(pic[2]));
    const isle = pathname.match(/^\/art\/([a-z0-9-]{1,120})\.webp$/);
    if (isle) return art(isle[1]);
    const place = pathname.match(/^\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]{1,120})(\/comments(?:\/([0-9a-f-]{36})\/delete)?)?$/);
    if (place) {
      const [, day, name, chat, doomed] = place;
      const d = Number.isNaN(Date.parse(day)) ? null : await readDay(day);
      const i = d ? d.worlds.findIndex((w) => slug(w.id) === name) : -1;
      if (i < 0) return missing();
      const user = visitor(request, env), world = d.worlds[i].id;
      if (chat) {
        if (request.method !== 'POST') return Response.redirect(`${origin}/${day}/${name}#comments`, 303);
        if (request.headers.get('origin') !== origin) return new Response('Not allowed', { status: 403 });
        if (!user) return new Response('Sign in to comment', { status: 401 });
        if (!env.DB) return new Response('Comments are not available', { status: 503 });
        if (Number(request.headers.get('content-length') ?? 0) > 20000) return new Response('Too long', { status: 413 });
        const refused = doomed ? (await removeComment(env.DB, doomed, user), '') : await addComment(env.DB, world, user, await request.formData());
        return new Response(null, { status: 303, headers: { location: `/${day}/${name}${refused ? `?refused=${refused}` : ''}#comments`, ...PRIVATE } });
      }
      const [comments, last, hasIsle] = await Promise.all([readComments(env.DB, world), lastName(env.DB, user), hasArt(name)]);
      return new Response(worldPage(d, i, { origin, hasIsle, comments, user, name: last, refused: searchParams.get('refused') }), { headers: { ...HTML, ...PRIVATE } });
    }
    const asked = pathname.slice(1);
    const newest = await latest();
    const d = pathname === '/' ? newest : DAY.test(asked) && !Number.isNaN(Date.parse(asked)) ? await readDay(asked) : null;
    if (!d?.worlds.length) return missing();
    const [before, after] = await Promise.all([readDay(shift(d.day, -1)), d.day < newest.day ? readDay(shift(d.day, 1)) : null]);
    const arts = await Promise.all(d.worlds.map((w) => hasArt(slug(w.id))));
    return new Response(page(d, { arts, prev: before?.day, next: after?.day, isLatest: d.day === newest.day, origin }), { headers: HTML });
  },
};
