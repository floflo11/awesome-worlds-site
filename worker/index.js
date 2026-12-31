import { visitor, readComments, lastName, addComment, removeComment } from './comments.js';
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
export const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const to = (d, w) => `/${d.day}/${slug(w.id)}`;

const source = (w) => [...new Set((w.signals ?? []).map((x) => x.source))].join(' and ');
// The picture the maker chose. A world without one gets its name on a starry card instead.
const thumb = (d, i, { eager } = {}) => {
  const w = d.worlds[i], src = picture(d, i);
  return `<span class="thumb${src ? '' : ' bare'}">${src ? `<img src="${src}" alt=""${eager ? '' : ' loading="lazy"'}>` : `<span>${esc(w.title)}</span>`}</span>`;
};
const credit = (w, p) => `<p class="credit">${p.total}${w.by ? `, by ${esc(w.by)}` : ''}</p>`;
const floater = (d, i, n) => `<a class="float f${n + 1}" href="${to(d, d.worlds[i])}">${thumb(d, i, { eager: true })}<b>${esc(d.worlds[i].title)}</b></a>`;
function video(d, i) {
  const w = d.worlds[i], p = popularity(w);
  return `<li class="video"><a href="${to(d, w)}">${thumb(d, i)}</a><span class="rank">${i + 1}</span>
<div><h3><a href="${to(d, w)}">${esc(w.title)}</a></h3><p class="credit">${w.by ? `${esc(w.by)}, on ` : ''}${esc(source(w))}</p><p class="votes"><b>${p.big}</b> ${p.small}</p>${i ? '' : `<p class="blurb">${esc(w.blurb ?? '')}</p>`}</div></li>`;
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
export function worldPage(d, i, { origin, ...chat }) {
  const w = d.worlds[i], p = popularity(w), src = picture(d, i), path = to(d, w), play = esc(web(w.play));
  const near = (n, word) => (d.worlds[n] ? `<li class="video"><a href="${to(d, d.worlds[n])}">${thumb(d, n)}</a><span class="rank">${n + 1}</span><div><h3><a href="${to(d, d.worlds[n])}">${esc(d.worlds[n].title)}</a></h3><p class="credit">${word}</p></div></li>` : '');
  return `${head({ title: `${w.title}, Awesome Worlds`, about: w.blurb ?? '', image: src ? `${origin}${src}` : '' })}
<script>try{if(sessionStorage.getItem('through')===location.pathname)document.documentElement.classList.add('arriving');sessionStorage.removeItem('through')}catch{}</script>
<header class="place"><div class="sight${src ? '' : ' bare'}">${src ? `<img src="${src}" alt="">` : ''}</div><nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="/${d.day}#worlds">All ${d.worlds.length} portals</a></nav>
<div class="tell"><div><p class="spot-no">Number ${i + 1} on ${fmt(d.day, { month: 'long', day: 'numeric' })}</p><h1>${esc(w.title)}</h1>${w.blurb ? `<p class="blurb">${esc(w.blurb)}</p>` : ''}</div>
<div class="go"><p class="tally"><b>${p.big}</b> ${p.small}</p>${credit(w, p)}${play ? `<a class="btn" href="${play}" target="_blank" rel="noopener">Enter this world</a>` : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}</div></div></header>
<main class="inside">
${talk(path, chat)}
<section class="near"><h2>Nearby portals</h2><ul>${near(i - 1, 'One place above')}${near(i + 1, 'One place below')}</ul></section></main><script>${PORTALS}</script></body></html>`;
}

export function page(d, { prev, next, isLatest, origin }) {
  const read = (d.sources ?? []).filter((s) => s.ok).map((s) => s.name);
  const missed = (d.sources ?? []).filter((s) => !s.ok).map((s) => s.name);
  const list = (a) => new Intl.ListFormat('en').format(a.map(esc));
  const about = `The best 3D worlds the internet built, found daily. ${longDate(d.day)}.`;
  const share = d.worlds.findIndex((w) => w.picture);
  // Only worlds with a picture float on the first screen.
  const top = d.worlds.map((_, i) => i).filter((i) => picture(d, i)).slice(0, 4);
  return `${head({ title: isLatest ? 'Awesome Worlds' : `Awesome Worlds, ${fmt(d.day, { month: 'long', day: 'numeric' })}`, about, image: share >= 0 ? `${origin}${picture(d, share)}` : '' })}
<header class="hero"><canvas id="dust" aria-hidden="true"></canvas><canvas id="twinkle" aria-hidden="true"></canvas>
<nav class="bar"><a class="brand" href="/">Awesome Worlds</a>${prev ? `<a href="/${prev}">Day before</a>` : ''}${next ? `<a href="/${next}">Day after</a>` : ''}<a id="surprise" href="#worlds">Surprise me</a></nav>
<div class="mid"><h1>Awesome Worlds</h1><p>The best 3D worlds the internet built, found daily.</p><a class="btn" href="#worlds">${isLatest ? `Explore today's ${d.worlds.length}` : `Explore all ${d.worlds.length}`}</a></div>
${top.map((i, n) => floater(d, i, n)).join('\n')}</header>
<main id="worlds"><h2>Top ${d.worlds.length} for <time datetime="${d.day}">${longDate(d.day)}</time></h2>
<ol class="grid">${d.worlds.map((_, i) => video(d, i)).join('\n')}</ol></main>
<footer><nav aria-label="Other days">${prev ? `<a href="/${prev}">${longDate(prev)}</a>` : ''}${next ? `<a href="/${next}">${longDate(next)}</a>` : ''}${isLatest ? '' : '<a href="/">Latest worlds</a>'}</nav>
<p>We look for worlds launched in the last month and rank them by how many people starred or upvoted them in a day. Some sources count for more than others. Worlds without a reading from the day before use their daily average since launch.</p>
<p>${read.length ? `Read for this page: ${list(read)}.` : ''}${missed.length ? ` Not available this time: ${list(missed)}.` : ''} Every world and picture belongs to its maker. <a href="${REPO}">See the code and data</a></p></footer>
<script>${CLIENT}</script><script>${PORTALS}</script></body></html>`;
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
      const [comments, last] = await Promise.all([readComments(env.DB, world), lastName(env.DB, user)]);
      return new Response(worldPage(d, i, { origin, comments, user, name: last, refused: searchParams.get('refused') }), { headers: { ...HTML, ...PRIVATE } });
    }
    const asked = pathname.slice(1);
    const newest = await latest();
    const d = pathname === '/' ? newest : DAY.test(asked) && !Number.isNaN(Date.parse(asked)) ? await readDay(asked) : null;
    if (!d?.worlds.length) return missing();
    const [before, after] = await Promise.all([readDay(shift(d.day, -1)), d.day < newest.day ? readDay(shift(d.day, 1)) : null]);
    return new Response(page(d, { prev: before?.day, next: after?.day, isLatest: d.day === newest.day, origin }), { headers: HTML });
  },
};
