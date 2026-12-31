// Awesome Worlds. Reads the daily feed from GitHub on request, so a new day appears without publishing again.
const FEED = 'https://raw.githubusercontent.com/andrewsiah/awesome-worlds/main/';
const REPO = 'https://github.com/andrewsiah/awesome-worlds';
const CSS = '__CSS__';
const CLIENT = '__CLIENT__';
const FALLBACK = '__FALLBACK__';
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
    small: measured ? `${unit} today` : `${unit} a day since launch`,
    total: signals.map((s) => `${s.count.toLocaleString('en-US')} ${esc(s.unit.replace(' on X', ''))} on <a href="${esc(web(s.page))}">${esc(s.source)}</a>`).join(', '),
  };
}
const picture = (d, i) => (d.worlds[i].picture ? `/pic/${d.day}/${i}` : '');
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

function planet(d, i) {
  const w = d.worlds[i], src = picture(d, i);
  return `<a class="planet p${i + 1}" href="${esc(web(w.play))}" style="--hue:${hue(w.id)}">
<span class="globe" data-hue="${hue(w.id)}">${src ? `<img src="${src}" alt="">` : ''}</span>
<span class="name"><b>${i + 1}</b> <span>${esc(w.title)}</span></span></a>`;
}
function world(d, i) {
  const w = d.worlds[i], p = popularity(w), src = picture(d, i), url = esc(web(w.play));
  return `<li class="${i < 3 ? 'lead' : ''}"><a class="pic" href="${url}" tabindex="-1" aria-hidden="true" style="--hue:${hue(w.id)}">${src ? `<img src="${src}" alt="" loading="lazy">` : `<span>${esc(w.title)}</span>`}</a>
<div class="say"><h3><b>${i + 1}</b> <a href="${url}">${esc(w.title)}</a></h3>
${w.blurb ? `<p>${esc(w.blurb)}</p>` : ''}${w.note ? `<p class="note">${esc(w.note)}</p>` : ''}
<p class="meta"><strong>${p.big}</strong> ${p.small}<br>${p.total}${w.by ? `, by ${esc(w.by)}` : ''}</p></div></li>`;
}

export function page(d, { prev, next, isLatest, origin }) {
  const read = (d.sources ?? []).filter((s) => s.ok).map((s) => s.name);
  const missed = (d.sources ?? []).filter((s) => !s.ok).map((s) => s.name);
  const list = (a) => new Intl.ListFormat('en').format(a.map(esc));
  const about = `The 3D worlds people are visiting and voting for most, ${longDate(d.day)}.`;
  const share = d.worlds.findIndex((w) => w.picture);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Awesome Worlds${isLatest ? '' : `, ${fmt(d.day, { month: 'long', day: 'numeric' })}`}</title>
<meta name="description" content="${esc(about)}"><meta property="og:title" content="Awesome Worlds"><meta property="og:description" content="${esc(about)}">
${share >= 0 ? `<meta property="og:image" content="${esc(origin)}${picture(d, share)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='14' fill='%23ffd43b'/%3E%3Cpath d='M4 20q12 8 24-6' fill='none' stroke='%230b2350' stroke-width='4'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&display=swap">
<style>${CSS}</style></head><body>
<header class="hero"><div class="intro"><h1>Awesome Worlds</h1>
<p>The most popular 3D worlds people are building, for <time datetime="${d.day}">${longDate(d.day)}</time>. Pick a planet to go there.</p></div>
<nav class="sky" aria-label="Top three worlds">${d.worlds.slice(0, 3).map((_, i) => planet(d, i)).join('\n')}</nav></header>
<main><h2>All ${d.worlds.length} worlds</h2><ol>${d.worlds.map((_, i) => world(d, i)).join('\n')}</ol></main>
<footer><nav aria-label="Other days">${prev ? `<a href="/${prev}">${longDate(prev)}</a>` : ''}${next ? `<a href="/${next}">${longDate(next)}</a>` : ''}${isLatest ? '' : '<a href="/">Latest worlds</a>'}</nav>
<p>We look for worlds launched in the last month and rank them by how many people starred or upvoted them in a day. Worlds without a reading from the day before use their daily average since launch.</p>
<p>${read.length ? `Read for this page: ${list(read)}.` : ''}${missed.length ? ` Not available this time: ${list(missed)}.` : ''} Every world and picture belongs to its maker. <a href="${REPO}">See the code and data</a></p></footer>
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
export default {
  async fetch(request) {
    const { pathname, origin } = new URL(request.url);
    const pic = pathname.match(/^\/pic\/(\d{4}-\d{2}-\d{2})\/(\d{1,2})$/);
    if (pic) return image(pic[1], Number(pic[2]));
    const asked = pathname.slice(1);
    const newest = await latest();
    const d = pathname === '/' ? newest : DAY.test(asked) && !Number.isNaN(Date.parse(asked)) ? await readDay(asked) : null;
    if (!d?.worlds.length) return new Response('<!doctype html><title>Not found</title><p>There is no page here. <a href="/">See the latest worlds</a></p>', { status: 404, headers: HTML });
    const [before, after] = await Promise.all([readDay(shift(d.day, -1)), d.day < newest.day ? readDay(shift(d.day, 1)) : null]);
    return new Response(page(d, { prev: before?.day, next: after?.day, isLatest: d.day === newest.day, origin }), { headers: HTML });
  },
};
