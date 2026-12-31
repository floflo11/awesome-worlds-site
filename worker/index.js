import { visitor, readComments, threads, handleOf, takeHandle, addComment, removeComment } from './comments.js';
import { isReviewer, claimReviewer, addSubmission, listSubmissions, oneSubmission, voted, vote, decide, submissionsFeed } from './submissions.js';
import { submitPage, missedBox, claimPage, reviewPage, signInPage, openPage, handlePage, newsBox, newsletterPage } from './submit-pages.js';
import { visitsOf, addVisit, ARRIVE, TRAFFIC, trafficOf, recordTraffic } from './visits.js';
// Awesome Worlds. Reads the feed from GitHub on request, so new finds appear without publishing again.
const FEED = 'https://raw.githubusercontent.com/andrewsiah/awesome-worlds/main/';
const CSS = '__CSS__';
const CLIENT = '__CLIENT__';
const PORTALS = '__PORTALS__';
const FALLBACK = '__FALLBACK__';
const PRIVATE = { 'cache-control': 'private, no-store' };
const FRESH_MS = 5 * 60 * 1000;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Text people type, without control characters or hidden direction marks.
export const tidy = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
// The feed carries links written by strangers, so only web addresses get through.
export const web = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
export const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-');
// Older feeds and the bundled fallback used the same forum logo for these share cards.
const cover = (w) => w.picture?.trim() && !(w.pictureFrom === 'share card' && /^threejs:(99645|99298|98274|98650|99847)$/.test(w.id));
let kept = null; // { at, worlds }, kept for five minutes, and longer if GitHub doesn't answer
async function load() {
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.worlds;
  let list, stamp;
  try {
    const r = await fetch(`${FEED}data/worlds.json`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`feed ${r.status}`);
    ({ worlds: list, at: stamp } = await r.json());
    if (!Array.isArray(list) || !(list = list.filter((w) => w.kind !== 'all' && Object.hasOwn(KINDS, w.kind))).length) throw new Error('unexpected feed'); // a kind this site doesn't know yet stays out
  } catch (e) { console.error('feed', String(e)); list = kept?.raw ?? FALLBACK.worlds; stamp = kept?.stamp ?? FALLBACK.at; }
  kept = { at: Date.now(), raw: list, stamp, hot: list.some((w) => MIXED.includes(w.kind) && w.score?.hot > 0 && cover(w)), ideas: list.some((w) => w.kind === 'idea'), worlds: list.map((w) => { const name = slug(w.id); return { ...w, path: `/w/${name}`, pic: cover(w) ? `/pic/w/${name}` : '', clip: w.video ? `/clip/w/${name}` : '' }; }) };
  return kept.worlds;
}
// What the visitor picked: a period or the newest first, and worlds, videos or both.
const TOPS = { day: 'Today', hot: 'Hot now', week: 'Week', month: 'Month', latest: 'Latest' };
// The third kind: real things people built, shown working in a video. Change its name here, in the plural and the singular.
const IDEAS = ['Ideas', 'Idea'];
const KINDS = { all: 'Everything', world: 'Worlds', video: 'Videos', idea: IDEAS[0] };
const MIXED = ['world', 'video']; // what the list shows until someone picks a kind. Ideas can have far more likes, so they'd fill it.
const shown = (ideas, all = KINDS.all) => ({ all: ideas ? all : KINDS.all, world: KINDS.world, video: KINDS.video, ...(ideas && { idea: KINDS.idea }) });
// The homepage is always today's list. Offer Hot now only when it has results.
const pick = (q, { hot = false, ideas = false } = {}) => ({ hot, top: Object.hasOwn(TOPS, q.get('top')) && (hot || q.get('top') !== 'hot') ? q.get('top') : 'day', show: Object.hasOwn(shown(ideas), q.get('show')) ? q.get('show') : 'all' });
const query = ({ top, show }) => { const q = new URLSearchParams(); if (show !== 'all') q.set('show', show); if (top !== 'day') q.set('top', top); return q.size ? `?${q}` : ''; };
export function sorted(worlds, { top, show }) {
  const some = worlds.filter((w) => (show === 'all' ? MIXED.includes(w.kind) : w.kind === show));
  return top === 'latest' ? some.sort((a, b) => Date.parse(b.born) - Date.parse(a.born)) : some.filter((w) => w.score[top] > 0).sort((a, b) => b.score[top] - a.score[top] || (b.score.day ?? 0) - (a.score.day ?? 0));
}
// Search looks through everything, whatever the period. Every word has to match the start of a word.
const plain = (s) => ` ${String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const asked = (q) => tidy(q.get('q')).replace(/\s+/g, ' ').slice(0, 80);
export function found(worlds, words, show = 'all') {
  const terms = plain(words).trim().split(' ').filter(Boolean), has = (text, t) => text.includes(/[^\x00-\x7f]/.test(t) ? t : ` ${t}`);
  if (!terms.length) return [];
  return worlds.filter((w) => show === 'all' || (w.kind ?? 'world') === show).map((w) => {
    const name = plain(`${w.title} ${w.shortTitle ?? ''}`), all = `${name}${plain(`${w.by ?? ''} ${w.blurb ?? ''} ${(w.signals ?? []).map((s) => s.source).join(' ')} ${w.kind ?? 'world'}`)}`;
    return { w, hit: terms.every((t) => has(all, t)), named: terms.filter((t) => has(name, t)).length, score: w.score?.month ?? 0 };
  }).filter((x) => x.hit).sort((a, b) => b.named - a.named || b.score - a.score).map((x) => x.w);
}
const ICONS = {
  github: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12', reddit: 'M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z', x: 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z', hn: 'M0 24V0h24v24H0zM6.951 5.896l4.112 7.708v5.064h1.583v-4.972l4.148-7.799h-1.749l-2.457 4.875c-.372.745-.688 1.434-.688 1.434s-.297-.708-.651-1.434L8.831 5.896h-1.88z', three: 'M.38 0a.268.268 0 0 0-.256.332l2.894 11.716a.268.268 0 0 0 .01.04l2.89 11.708a.268.268 0 0 0 .447.128L23.802 7.15a.268.268 0 0 0-.112-.45l-5.784-1.667a.268.268 0 0 0-.123-.035L6.38 1.715a.268.268 0 0 0-.144-.04L.456.01A.268.268 0 0 0 .38 0zm.374.654L5.71 2.08 1.99 5.664zM6.61 2.34l4.864 1.4-3.65 3.515zm-.522.12l1.217 4.926-4.877-1.4zm6.28 1.538l4.878 1.404-3.662 3.53zm-.52.13l1.208 4.9-4.853-1.392zm6.3 1.534l4.947 1.424-3.715 3.574zm-.524.12l1.215 4.926-4.876-1.398zm-15.432.696l4.964 1.424-3.726 3.586zM8.047 8.15l4.877 1.4-3.66 3.527zm-.518.137l1.236 5.017-4.963-1.432zm6.274 1.535l4.965 1.425-3.73 3.586zm-.52.127l1.235 5.012-4.958-1.43zm-9.63 2.438l4.873 1.406-3.656 3.523zm5.854 1.687l4.863 1.403-3.648 3.51zm-.54.04l1.214 4.927-4.875-1.4zm-3.896 4.02l5.037 1.442-3.782 3.638z',
  star: 'M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.900l-6.400 3.500 1.400-7.100-5.300-5 7.200-.9z', up: 'M12 2.500 21.500 13H15.500v8.500h-7V13H2.500z', heart: 'M12 21.300 3.300 12.600a5.600 5.600 0 0 1 0-8 5.700 5.700 0 0 1 8 0l.7.7.7-.7a5.700 5.700 0 0 1 8 0 5.600 5.600 0 0 1 0 8z', play: 'M6 3.200v17.600a1 1 0 0 0 1.500.9l14.600-8.800a1 1 0 0 0 0-1.800L7.500 2.300A1 1 0 0 0 6 3.200z',
};
// Drawn as lines rather than filled shapes.
const LINES = { bulb: 'M9 18h6M10 21.500h4M8.700 15.200a6.500 6.500 0 1 1 6.600 0c-.500.400-.800 1-.800 1.600V18h-5v-1.200c0-.600-.300-1.200-.800-1.600z', globe: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM2.500 12h19M12 2.500c-5.300 5-5.300 14 0 19M12 2.500c5.300 5 5.300 14 0 19', search: 'M10.500 3.500a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15.700 15.700 21 21', eye: 'M1.500 12S5.300 5 12 5s10.500 7 10.500 7-3.800 7-10.500 7S1.500 12 1.500 12zM12 8.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z' };
const kindOf = (w) => (w.kind === 'idea' ? ['bulb', IDEAS[1]] : w.kind === 'video' ? ['play', 'Video'] : ['globe', 'World']);
const badge = (w, name = 'kind') => { const [i, word] = kindOf(w); return `<i class="${name}">${icon(i)}${word}</i>`; };
const seen = (w, always) => (w.visits || always ? `<span class="sig seen"${w.visits ? '' : ' hidden'}><b>${(w.visits ?? 0).toLocaleString('en-US')}</b>${icon('eye')}<span class="vh"> visits</span></span>` : '');
const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const LOGO = { GitHub: 'github', Reddit: 'reddit', X: 'x', 'Hacker News': 'hn', 'three.js forum': 'three' };
// The bottom of every page.
const CONTACT = 'theandrewsiah@gmail.com';
const FOOT = `<footer class="foot"><p>Follow us <a href="https://x.com/iris_y_meng" target="_blank" rel="noopener"><svg class="i" aria-hidden="true"><use href="#i-x"/></svg>@iris_y_meng<span class="vh"> on X</span></a> <a href="https://x.com/theandrewsiah" target="_blank" rel="noopener"><svg class="i" aria-hidden="true"><use href="#i-x"/></svg>@theandrewsiah<span class="vh"> on X</span></a></p>${CONTACT ? `<a class="btn ghost" href="mailto:${CONTACT}">Contact us</a>` : ''}</footer>${TRAFFIC}`;
// The one number people see: its points, with a star. Lists are sorted by it, so the order always makes sense.
const stars = (n) => `<span class="sig"><b>${n.toLocaleString('en-US')}</b>${icon('star')}<span class="vh"> ${n === 1 ? 'point' : 'points'}</span></span>`;
const points = (w, top) => stars(w.sent ? w.votes : w.score?.[top] ?? w.score?.month ?? 0);
// The logos of the places it was posted.
function places(w, linked) {
  const by = new Map((w.signals ?? []).map((s) => [s.source, s.page]));
  return by.size ? `<span class="places">${[...by].map(([name, page]) => {
    const logo = LOGO[name] ? icon(LOGO[name]) : esc(name);
    return linked && web(page) ? `<a href="${esc(web(page))}" target="_blank" rel="noopener" aria-label="See it on ${esc(name)}">${logo}</a>` : `<span>${logo}${LOGO[name] ? `<span class="vh">${esc(name)}</span>` : ''}</span>`;
  }).join('')}</span>` : '';
}
// A name short enough to show whole on a portal: the feed's short one, or the first sentence, or as many whole words as fit.
const LOOSE = /[\s,;:&+(\-–—]+$|\s+(?:a|an|the|and|or|of|in|on|to|with|for|from|by|at|into|using|that|this|so|is|was|are|be|my|i|it|your|his|her|their|now|just|than|make|full)$/i;
export function short(w) {
  if (w.shortTitle) return w.shortTitle;
  const whole = w.title.replace(/\s*(?:\.{3}|…)$/, ''), first = whole.match(/^.{12,64}?[.?!:](?=\s)/u)?.[0].replace(/[.:]$/, '');
  if (first) return first;
  if (whole.length <= 64 && whole === w.title) return whole;
  let name = whole.length <= 60 ? whole : whole.slice(0, 61).replace(/\s+\S*$/, '');
  if (name.lastIndexOf('(') > name.lastIndexOf(')')) name = name.slice(0, name.lastIndexOf('('));
  while (LOOSE.test(name)) name = name.replace(LOOSE, '');
  return name || w.title;
}
// A submitted world in the shape the pages use for worlds from the feed.
const sentIn = (s) => ({ sent: true, id: `site:${s.id}`, path: `/new/${s.id}`, pic: s.image ? `/pic/new/${s.id}` : '', title: s.title, visits: s.visits, by: s.by, blurb: s.blurb, play: s.url, post: s.post, votes: s.votes, at: s.created_at, sid: s.id, from: s.handle });

// The picture the maker chose. A world without one gets its name on a starry card instead.
const thumb = (d, i, { eager } = {}) => {
  const w = d.worlds[i], src = w.pic;
  return `<span class="thumb${src ? '' : ' bare'}"${w.clip ? ` data-video="${w.clip}"` : ''}>${src ? `<img src="${src}" alt=""${eager ? '' : ' loading="lazy"'}>` : `<span>${esc(short(w))}</span>`}${badge(w)}</span>`;
};
const floater = (d, i, n) => `<a class="float f${n + 1}" href="${d.worlds[i].path}${query(d.view)}">${thumb(d, i, { eager: true })}<b>${esc(short(d.worlds[i]))}<small>${points(d.worlds[i], d.view.top)} this week</small></b></a>`;
// The feed opens every link on each run and marks the ones that fail. They keep their place.
const BROKEN = '<span class="broken">Link broken</span>';
// The maker's own words when the feed has them, or what its link test found.
const NEEDS = { webgpu: 'Needs a desktop browser with WebGPU', 'sign-in': 'Needs a sign-in' };
const needs = (w) => w.note || (Object.hasOwn(NEEDS, w.needs) ? NEEDS[w.needs] : '');
const posted = (w) => `<time datetime="${esc(w.born)}">${when(Date.parse(w.born))}</time>`;
function tile(d, i, { big } = {}) {
  const w = d.worlds[i], href = `${w.path}${query(d.view)}`, latest = d.view.top === 'latest';
  return `<li class="video"><a href="${href}">${thumb(d, i)}</a>${latest ? '' : `<span class="rank">${i + 1}</span>`}
<div><h3><a href="${href}">${esc(short(w))}</a></h3>${w.by || latest ? `<p class="credit">${[w.by ? esc(w.by) : '', latest ? posted(w) : ''].filter(Boolean).join(', ')}</p>` : ''}<p class="points">${points(w, d.view.top)}${places(w)}${seen(w)}${w.broken ? BROKEN : ''}</p>${big && w.blurb ? `<p class="blurb">${esc(w.blurb)}</p>` : ''}</div></li>`;
}

const planet = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <defs><radialGradient id="sky" cx=".25" cy=".16" r=".88">
    <stop stop-color="#e7fcff"/><stop offset=".38" stop-color="#6ad7ff"/><stop offset=".78" stop-color="#4284ff"/><stop offset="1" stop-color="#3342c2"/>
  </radialGradient></defs>
  <rect width="32" height="32" rx="8" fill="#061633"/>
  <g transform="rotate(-27 16 16)">
    <ellipse cx="16" cy="16.5" rx="15" ry="4.3" fill="none" stroke="#b2dbff" stroke-width="1.8"/>
    <circle cx="16" cy="16.5" r="10" fill="url(#sky)"/>
    <path d="M1 16.5a15 4.3 0 0 0 30 0" fill="none" stroke="white" stroke-width="2.2"/>
  </g>
  <path d="m24.5 1.8 1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1Z" fill="#ffedae"/>
</svg>`);
export const head = ({ title, about, image }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${planet}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&display=swap">
<style>${CSS}</style></head><body><svg style="display:none">${Object.entries(ICONS).map(([k, p]) => `<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${p}"/></symbol>`).join('')}${Object.entries(LINES).map(([k, p]) => `<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${p}" fill="none" stroke="currentColor" stroke-width="2"/></symbol>`).join('')}</svg>`;

const REFUSED = {
  body: 'Write a comment of up to 1,000 characters, then post again.',
  wait: 'You have posted ten comments in ten minutes. Wait a few minutes, then post again.',
  gone: 'That comment was deleted, so it can\'t be replied to.',
};
export const when = (ms) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' }).format(new Date(ms));
function talk(path, { comments, user, refused, parent, signIns }) {
  if (!comments) return '<section class="talk" id="comments"><h2>Comments</h2><p class="note">Comments can\'t be loaded right now. Reload the page to try again.</p></section>';
  const why = REFUSED[refused] ? `<p class="refused" role="alert">${REFUSED[refused]}</p>` : '', can = user?.handle, here = `${path}#comments`;
  const box = (label, button, to = '') => `<form method="post" action="${path}/comments">${to === (parent ?? '') ? why : ''}${to ? `<input type="hidden" name="parent" value="${esc(to)}">` : ''}
<label>${label}<textarea name="body" maxlength="1000" rows="${to ? 3 : 4}" required></textarea></label><button class="btn">${button}</button></form>`;
  const form = can ? `<p class="note">You're posting as <b>${esc(user.handle)}</b>.</p>${box('Your comment', 'Post comment')}${signIns ? `<form method="post" action="/signout?return_to=${encodeURIComponent(here)}"><button class="quiet">Sign out</button></form>` : ''}`
    : user ? `<p><a class="btn" href="/handle?return_to=${encodeURIComponent(here)}">Pick a handle to comment</a></p>`
    : signIns === 'off' ? '<p class="note">Commenting opens soon.</p>' : `<p><a class="btn" target="_top" href="${signIn(here)}">Sign in to comment</a></p>`;
  const reply = (c) => (can ? `<details${parent === c.id ? ' open' : ''}><summary class="quiet">Reply</summary>${box(`Your reply to ${esc(c.name)}`, 'Post reply', c.id)}</details>`
    : signIns === 'off' ? '' : `<a class="quiet" target="_top" href="${user ? `/handle?return_to=${encodeURIComponent(`${path}#c-${c.id}`)}` : signIn(`${path}#c-${c.id}`)}">Reply</a>`);
  const row = (c, deep = 0) => `<li id="c-${esc(c.id)}">${c.user_id ? `<p class="who"><b>${esc(c.name)}</b> <time datetime="${new Date(c.created_at).toISOString()}">${when(c.created_at)}</time></p><p class="body">${esc(c.body)}</p><div class="do">${reply(c)}${user && (user.owner || user.id === c.user_id) ? `<form method="post" action="${path}/comments/${esc(c.id)}/delete"><button class="quiet">Delete</button></form>` : ''}</div>` : '<p class="empty">This comment was deleted.</p>'}${c.replies.length ? `<ol${deep > 4 ? ' class="flat"' : ''}>${c.replies.map((r) => row(r, deep + 1)).join('')}</ol>` : ''}</li>`;
  const live = comments.filter((c) => c.user_id).length;
  return `<section class="talk" id="comments"><div><h2>Comments${live ? ` <span>${live}</span>` : ''}</h2>${form}</div>
${comments.length ? `<ol>${threads(comments).map((c) => row(c)).join('')}</ol>` : '<p class="empty">No comments yet. Say what you found in this world.</p>'}</section>`;
}
// Plays the video behind a world's page, picking up where the portal left off.
const ROLL = `<script>(()=>{const v=document.querySelector('.sight video');if(matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)return;let t=0;try{t=Number(sessionStorage.getItem('from'))||0;sessionStorage.removeItem('from')}catch{}v.addEventListener('loadedmetadata',()=>{if(t<v.duration)v.currentTime=t},{once:true});v.addEventListener('playing',()=>v.classList.add('on'),{once:true});v.src=v.dataset.src;v.play().catch(()=>{});new IntersectionObserver(([e])=>e.isIntersecting?v.play().catch(()=>{}):v.pause()).observe(v)})()</script>`;
// Some internet providers block new websites, so a world can work for us and not for this visitor. This asks from their side.
// The maker's own post, played on our page, so they keep the credit and the views. Null when the site has no player we can use.
export function player(link) {
  let u; try { u = new URL(link); } catch { return null; }
  const x = /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/.test(u.hostname) && u.pathname.match(/^\/\w+\/status\/(\d+)/);
  if (x) return `https://platform.twitter.com/embed/Tweet.html?id=${x[1]}&theme=dark&dnt=true`;
  const r = /^(?:www\.|old\.)?reddit\.com$/.test(u.hostname) && u.pathname.match(/^\/r\/\w+\/comments\/\w+(?:\/[^/]*)?/);
  return r ? `https://embed.reddit.com${r[0]}/?embed=true&theme=dark&showmedia=true` : null;
}
// The link opens the post by itself. With scripts, it opens the player instead, which gets ready as soon as someone points at it.
const PLAYER = `<dialog id="player" aria-label="Video"><div class="frame"><p role="status">Opening the video</p></div><div class="under"><a target="_blank" rel="noopener">Open the original post</a><button class="btn" autofocus>Close</button></div></dialog>
<script>(()=>{const a=document.querySelector('#play'),d=document.querySelector('#player'),box=d.querySelector('.frame'),say=box.querySelector('p'),bg=document.querySelector('.sight video');if(!d.showModal)return;d.querySelector('a').href=a.href;let f,t,ok=false;
const ready=()=>{if(f)return;ok=false;f=document.createElement('iframe');f.title='The original post';f.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';f.referrerPolicy='strict-origin-when-cross-origin';f.src=a.dataset.player;box.append(f)};
const late=()=>{if(!ok&&d.open){f?.remove();f=null;say.textContent="The video didn't load here. You can watch it on the original post."}};
addEventListener('message',(e)=>{if(!f||e.source!==f.contentWindow||e.origin!==new URL(f.src).origin)return;let m=e.data;try{if(typeof m==='string')m=JSON.parse(m)}catch{return}const c=m?.['twttr.embed'],h=c?(c.method==='twttr.private.resize'?c.params?.[0]?.height:0):m?.type==='resize.embed'?m.data:0;if(h>0){ok=true;f.style.height=Math.min(Math.ceil(h),2000)+'px';f.classList.add('on')}});
a.addEventListener('pointerenter',ready);a.addEventListener('focus',ready);
a.addEventListener('click',(e)=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();say.textContent='Opening the video';ready();d.showModal();bg?.pause();clearTimeout(t);t=setTimeout(late,8000)});
d.querySelector('button').addEventListener('click',()=>d.close());d.addEventListener('click',(e)=>{if(e.target===d)d.close()});
d.addEventListener('close',()=>{clearTimeout(t);f?.remove();f=null;if(bg?.classList.contains('on'))bg.play().catch(()=>{})})})()</script>`;
const KNOCK = `<script>addEventListener('securitypolicyviolation',()=>{window.barred=1});fetch(document.querySelector('#enter').href,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)}).then((r)=>r.body?.cancel(),(e)=>{if(e.name==='TypeError'&&navigator.onLine)setTimeout(()=>{if(!window.barred)document.querySelector('#blocked').hidden=false},300)})</script>`;
const voteButton = (w, path, user, on, signIns) => (user
  ? `<form method="post" action="${path}/vote"><input type="hidden" name="on" value="${on ? '' : '1'}"><button class="btn ghost">${on ? 'Take back your vote' : 'Vote for this world'}</button></form>`
  : signIns === 'off' ? '' : `<a class="btn ghost" target="_top" href="${signIn(path)}">Sign in to vote</a>`);
const RANKED = { hot: 'right now', day: 'today', week: 'last week', month: 'last month' };
export function worldPage(d, i, { origin, hasVoted, ...chat }) {
  const w = d.worlds[i], src = w.pic, path = w.path, play = esc(web(w.play)), film = w.kind !== 'world' && !w.sent, name = /(…|\.\.\.)$/.test(w.title) ? short(w) : w.title, watch = film && !w.broken && player(w.play);
  const near = (n) => { const x = d.worlds[n]; return x ? (x.sent ? sentTile(d, n) : tile(d, n)) : ''; };
  const back = w.sent ? ['/#new', 'All new worlds'] : [`/${query(d.view)}#worlds`, 'All portals'];
  return `${head({ title: `${w.title}, Awesome Worlds`, about: w.blurb ?? '', image: src ? `${origin}${src}` : '' })}
<script>try{if(sessionStorage.getItem('through')===location.pathname)document.documentElement.classList.add('arriving');sessionStorage.removeItem('through')}catch{}</script>
<header class="place"><div class="sight${src ? '' : ' bare'}">${src ? `<img src="${src}" alt="">` : ''}${w.clip ? `<video data-src="${w.clip}" muted loop playsinline preload="none" aria-hidden="true"></video>${ROLL}` : ''}</div><nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="${back[0]}">${back[1]}</a>${chat.user?.handle ? `<span class="me">${esc(chat.user.handle)}</span>` : ''}</nav>${watch ? `<a class="play" id="play" href="${play}" data-player="${esc(watch)}" target="_blank" rel="noopener" aria-label="Play the video"><span>${icon('play')}</span></a>` : ''}
<div class="tell"><div><p class="spot-no">${badge(w, 'sort')}${w.sent ? `Submitted ${w.from ? `by ${esc(w.from)}, ` : ''}${when(w.at)}` : RANKED[d.view.top] ? `Number ${i + 1} ${RANKED[d.view.top]}` : `Posted ${posted(w)}`}</p><h1${name.length > 60 ? ' class="long"' : ''}>${esc(name)}</h1>${w.blurb ? `<p class="blurb">${esc(w.blurb)}</p>` : ''}</div>
<div class="go">${w.sent ? `<p class="tally" id="vote">${points(w)}${seen(w, true)}</p>` : `<p class="tally">${points(w, d.view.top)}${d.view.top === 'hot' ? 'in the last 3 hours' : RANKED[d.view.top] ?? ''}${places(w, true)}${seen(w, true)}</p>`}${w.by || w.post ? `<p class="credit">${w.by ? `By ${esc(w.by)}` : ''}${w.by && w.post ? ', ' : ''}${w.post ? `<a href="${esc(web(w.post))}" target="_blank" rel="noopener">${w.by ? 'see' : 'See'} their post</a>` : ''}</p>` : ''}${play && !watch ? `${w.broken ? `<p class="down">${BROKEN} This world didn't open when we last checked.</p>` : ''}<a class="btn${w.broken ? ' ghost' : ''}" id="enter" href="${play}" target="_blank" rel="noopener">${w.broken ? 'Try it anyway' : film ? 'Watch the video' : 'Enter this world'}</a>${film || w.broken ? '' : `<p class="note" id="blocked" hidden>If this doesn't open, your internet provider may be blocking it. Some block new websites by mistake. Try mobile data.</p>${KNOCK}`}` : ''}${w.sent ? voteButton(w, path, chat.user, hasVoted, chat.signIns) : ''}${needs(w) ? `<p class="note">${esc(needs(w))}</p>` : ''}</div></div></header>
<main class="inside">
${talk(path, chat)}
${d.worlds.length > 1 ? `<section class="near"><h2>Nearby portals</h2><ul>${near(i - 1)}${near(i + 1)}</ul></section>` : ''}</main>${FOOT}${watch ? PLAYER : ''}${ARRIVE}<script>${PORTALS}</script></body></html>`;
}

const sentTile = (d, i) => { const w = d.worlds[i]; return `<li class="video"><a href="${w.path}">${thumb(d, i)}</a><div><h3><a href="${w.path}">${esc(short(w))}</a></h3>${w.by ? `<p class="credit">${esc(w.by)}</p>` : ''}<p class="points">${points(w)}${seen(w)}</p></div></li>`; };
// Newest approved submissions. Voting happens on each world's own page.
const fresh = (rows) => { const d = { worlds: rows.map(sentIn) }; return `<section class="fresh" id="new"><div class="lead"><div><h2>Just submitted</h2><p>${rows.length ? 'Sent in by people who made or found them. Step in and vote for the ones you love.' : 'Made a world, or found a great one? Send it in, and people can vote for it here.'}</p></div><a class="btn" href="/submit">Submit a world</a></div>
${rows.length ? `<ol class="grid">${d.worlds.map((_, i) => sentTile(d, i)).join('\n')}</ol>` : ''}</section>`; };
const searchBox = (q, show) => `<form class="find" role="search" action="/#worlds">${show !== 'all' ? `<input type="hidden" name="show" value="${show}">` : ''}${icon('search')}<input id="search" type="search" name="q" value="${esc(q)}" maxlength="80" placeholder="Search everything" aria-label="Search worlds and videos" enterkeyhint="search"></form>`;
export function searchPage(worlds, q, show, { sent = [], ideas }) {
  const d = { worlds: found([...worlds, ...sent.map(sentIn)], q, show), view: { top: 'latest', show } }, n = d.worlds.length;
  const tabs = Object.entries(shown(ideas)).map(([k, word]) => `<a href="/?${new URLSearchParams({ ...(k !== 'all' && { show: k }), q })}"${show === k ? ' aria-current="true"' : ''}>${k === 'all' ? '' : icon(kindOf({ kind: k })[0])}${word}</a>`).join('');
  return `${head({ title: `${q}, Awesome Worlds`, about: 'Search the best 3D worlds and videos on the internet.', image: '' })}
<header><nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="/#worlds">All portals</a></nav></header>
<main id="worlds" class="results"><div class="pick"><h1>${n ? `${n} ${n === 1 ? 'result' : 'results'}` : 'Nothing found'} for “${esc(q)}”</h1>${searchBox(q, show)}<nav class="tabs" aria-label="Show">${tabs}</nav></div>
${n ? `<ol class="grid">${d.worlds.map((w, i) => (w.sent ? sentTile(d, i) : tile(d, i))).join('\n')}</ol>` : '<p class="none">Try a shorter word, or a maker’s name.</p>'}${missedBox()}</main>${FOOT}<script>${PORTALS}</script></body></html>`;
}
const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 6e4)); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 90 ? 'an hour ago' : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
export function page(worlds, view, { origin, sent = [], me = '', stamp, missed, news, ideas }) {
  const d = { worlds: sorted(worlds.filter((w) => w.pic), view), view }, latest = view.top === 'latest', kind = view.show === 'all' ? '' : ` ${KINDS[view.show].toLowerCase()}`;
  const ten = Math.min(10, d.worlds.length), rest = d.worlds.slice(10);
  const at = Date.parse(stamp), hot = view.top === 'hot', tops = Object.fromEntries(Object.entries(TOPS).filter(([k]) => k !== 'hot' || view.hot));
  const title = latest ? `Latest${kind}` : hot ? `Hot${kind} now` : `${{ day: 'Today’s', week: 'Last week’s', month: 'Last month’s' }[view.top]} top ${ten === 10 ? '10' : ''}${kind}`;
  // The portals up top are the best of the last seven days whatever the list shows, so someone who comes once a week sees them. The same thing posted twice goes in once.
  const best = { worlds: sorted(worlds, { top: 'week', show: 'all' }), view: { ...view, top: 'week', show: 'all' } }, names = new Set();
  const pictured = best.worlds.map((_, i) => i).filter((i) => { const w = best.worlds[i], name = short(w); return w.pic && !w.broken && !names.has(name) && names.add(name); });
  const tabs = (all, key, label) => `<nav class="tabs" aria-label="${label}">${Object.entries(all).map(([k, word]) => `<a href="/${query({ ...view, [key]: k })}#worlds"${view[key] === k ? ' aria-current="true"' : ''}>${key === 'show' && k !== 'all' ? icon(kindOf({ kind: k })[0]) : ''}${word}</a>`).join('')}</nav>`;
  return `${head({ title: 'Awesome Worlds', about: 'The best 3D worlds and videos on the internet.', image: pictured.length ? `${origin}${best.worlds[pictured[0]].pic}` : '' })}
<header class="hero"><canvas id="dust" aria-hidden="true"></canvas><canvas id="twinkle" aria-hidden="true"></canvas>
<nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a class="add" href="/submit">Submit a world</a><label class="look" for="search">${icon('search')}Search</label>${me ? `<span class="me">${esc(me)}</span>` : ''}<a id="surprise" href="#worlds">Surprise me</a></nav>
<div class="mid"><h1>Awesome Worlds</h1><p>The best 3D worlds and videos on the internet.</p><a class="btn" href="#worlds">${latest ? 'Explore the latest' : hot ? 'Explore what’s hot now' : `Explore ${title[0].toLowerCase()}${title.slice(1)}`}</a></div>
${pictured.slice(0, 4).map((i, n) => floater(best, i, n)).join('\n')}</header>
<main id="worlds"><div class="pick"><h2>${title}${at ? `<small>Updated <time id="ago" datetime="${new Date(at).toISOString()}">${ago(at)}</time></small>` : ''}</h2>${tabs(tops, 'top', 'Sort')}${tabs(shown(ideas, 'Featured'), 'show', 'Show')}${searchBox('', view.show)}</div>
${ten ? `<ol class="grid top">${d.worlds.slice(0, 10).map((_, i) => tile(d, i, { big: !i })).join('\n')}</ol>` : '<p class="none">Nothing here yet. Try a longer period.</p>'}
${fresh(sent)}
<div class="asks">${missedBox(missed)}${news ? newsBox() : ''}</div>
${rest.length ? `<section class="rest"><h2>${latest ? 'Earlier' : 'And everything else'}</h2><ol class="grid">${rest.map((_, i) => tile(d, i + 10)).join('\n')}</ol></section>` : ''}</main>${FOOT}
<script>${CLIENT}</script><script>${PORTALS}</script>${at ? `<script>{const ago=${ago},t=document.querySelector('#ago');setInterval(()=>{t.textContent=ago(Date.parse(t.dateTime))},6e4)}</script>` : ''}</body></html>`;
}

const file = (path) => path && (web(path) || new URL(path, `${FEED}site/`).href);
const named = async (name) => (await load()).find((w) => slug(w.id) === name);
async function image(name) {
  const url = file((await named(name))?.picture);
  return relay(url);
}
async function relay(url, cache = 'public, max-age=3600') {
  if (!url) return new Response('Not found', { status: 404 });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  const type = r?.headers.get('content-type') ?? '';
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type) || Number(r.headers.get('content-length') ?? 0) > 8e6) return new Response('Not found', { status: 404 });
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
}

async function clip(request, name) {
  const url = file((await named(name))?.video), range = request.headers.get('range');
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
const signIn = (path) => `/signin?return_to=${encodeURIComponent(path)}`;

// Only a page on this site, never another website.
const inside = (path, origin) => { try { const u = new URL(path || '/', origin); return u.origin === origin && !/^\/(handle|signin)/.test(u.pathname) ? u.pathname + u.search + u.hash : '/'; } catch { return '/'; } };
async function handle(request, env, { origin, searchParams }) {
  const user = visitor(request), back = inside(searchParams.get('return_to'), origin);
  if (!env.DB) return missing();
  if (!user) return go(signIn(back));
  if (await handleOf(env.DB, user)) return go(back);
  if (request.method !== 'POST') return show(handlePage({ back, mail: user.id.startsWith('mail:') }));
  const bad = badPost(request, origin); if (bad) return bad;
  const form = await request.formData(), was = form.get('handle'), refused = await takeHandle(env.DB, user, was);
  return refused ? show(handlePage({ back, refused, was, mail: user.id.startsWith('mail:'), news: form.has('news') })) : go(back);
}
async function submit(request, env, { origin, searchParams }) {
  const user = visitor(request), me = await handleOf(env.DB, user);
  if (request.method !== 'POST') return show(submitPage({ sent: searchParams.has('sent'), me }));
  const bad = badPost(request, origin); if (bad) return bad;
  const form = await request.formData(), quick = form.get('quick') === '1';
  if (quick) { // no need to look at something that's already here
    const same = (u) => { if (!web(u)) return ''; const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(utm_.*|ref|s|t|si|share_id)$/.test(k)) x.searchParams.delete(k); return `${x.hostname.replace(/^(www|mobile|old|m)\./, '').replace(/^twitter\.com$/, 'x.com')}${x.pathname.replace(/\/$/, '')}${x.search}`.toLowerCase(); }, url = same(String(form.get('url') ?? '').trim());
    const w = url ? (await load()).find((x) => [x.play, x.page, ...(x.signals ?? []).map((s) => s.page)].some((u) => u && same(u) === url)) : null;
    if (w) return go(`/?missed=have&w=${slug(w.id)}#missed`);
  }
  const refused = env.DB ? await addSubmission(env.DB, form, me ? user.id : '').catch((e) => { console.error('submit', String(e)); return 'down'; }) : 'down';
  if (quick) return go(`/?missed=${refused || 'sent'}#missed`);
  return refused ? show(submitPage({ refused, me, was: Object.fromEntries(form) })) : go('/submit?sent');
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
    await decide(env.DB, s, what === 'approve' ? 'approved' : 'declined', (await request.formData().catch(() => null))?.get('title') ?? '');
    return go('/review');
  }
  if (pathname !== '/review') return missing();
  if (!reviewer) return code ? show(claimPage(code)) : missing();
  return show(reviewPage(...await Promise.all([listSubmissions(env.DB, 'waiting'), listSubmissions(env.DB, 'approved'), trafficOf(env.DB)])));
}
// The reviewer keeps their powers while signed in with their email too.
const owns = async (env, user) => env.OWNER === true || isReviewer(env.DB, user);
// Posting and deleting comments, for a world from the feed or a submitted one.
async function chatPost(request, env, { origin }, path, world, doomed) {
  if (request.method !== 'POST') return go(`${path}#comments`);
  const bad = badPost(request, origin); if (bad) return bad;
  const user = visitor(request);
  if (!user) return new Response('Sign in to comment', { status: 401 });
  if (!env.DB) return new Response('Comments are not available', { status: 503 });
  [user.owner, user.handle] = await Promise.all([owns(env, user), handleOf(env.DB, user)]);
  if (doomed) { await removeComment(env.DB, doomed, user); return go(`${path}#comments`); }
  if (!user.handle) return go(`/handle?return_to=${encodeURIComponent(`${path}#comments`)}`);
  const form = await request.formData(), { id, refused } = await addComment(env.DB, world, user, form), to = String(form.get('parent') ?? '');
  if (id) return go(`${path}#c-${id}`);
  return go(`${path}?refused=${refused}${to && refused !== 'gone' ? `&to=${encodeURIComponent(to)}#c-${encodeURIComponent(to)}` : '#comments'}`);
}
// Counts someone opening a world's page, once we know the world exists.
async function visit(request, env, { origin }, path, world) {
  if (request.method !== 'POST') return go(path);
  const bad = badPost(request, origin); if (bad) return bad;
  if (!env.DB) return new Response('Not counted', { status: 503 });
  try { return Response.json({ visits: await addVisit(env.DB, world) }, { headers: PRIVATE }); }
  catch (e) { console.error('visit', String(e)); return new Response('Not counted', { status: 503 }); }
}
const withVisits = (list, visits) => list.map((w) => ({ ...w, visits: visits.get(w.id) ?? 0 }));
const sentVisits = (rows, visits) => rows.map((s) => ({ ...s, visits: visits.get(`site:${s.id}`) ?? 0 }));
async function talkOf(request, env, world, searchParams) {
  const user = visitor(request);
  const [comments, handle, owner] = await Promise.all([readComments(env.DB, world), handleOf(env.DB, user), owns(env, user)]);
  return { comments, parent: searchParams.get('to'), user: user && { ...user, handle, owner }, signIns: env.SIGN_IN, refused: searchParams.get('refused') };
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
  if (rest === '/visit') return visit(request, env, at, path, `site:${id}`);
  if (rest) return chatPost(request, env, at, path, `site:${id}`, rest.match(new RegExp(`^/comments/(${ID})/delete$`))?.[1]);
  const all = await listSubmissions(env.DB, 'approved', { recent: true, limit: 24 });
  const rows = sentVisits(all.some((x) => x.id === id) ? all.filter((x) => x.image || x.id === id) : [s], await visitsOf(env.DB));
  const chat = await talkOf(request, env, `site:${id}`, at.searchParams);
  return show(worldPage({ worlds: rows.map(sentIn), view: pick(new URLSearchParams()) }, rows.findIndex((x) => x.id === id), { origin: at.origin, hasVoted: await voted(env.DB, id, chat.user), ...chat }));
}
// What the daily email is made from.
export const topToday = async () => sorted(await load(), { top: 'day', show: 'all' }).filter((w) => w.pic && !w.broken);
export default {
  async fetch(request, env = {}) {
    const at = new URL(request.url), { pathname, origin, searchParams } = at;
    if (pathname === '/traffic/visit') {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
      return badPost(request, origin) ?? recordTraffic(env.DB, searchParams.get('event'));
    }
    if (pathname === '/submissions.json') return submissionsFeed(request, env);
    if (pathname === '/signin') return env.SIGN_IN ? show(signInPage(at.searchParams)) : go(`/signin-with-chatgpt${at.search}`);
    if (pathname === '/signin/open' && env.SIGN_IN) return show(openPage(at.searchParams));
    if (/^\/newsletter(\/confirm|\/stop)?$/.test(pathname) && env.SIGN_IN === 'email') return show(newsletterPage(pathname, searchParams));
    if (pathname === '/handle') return handle(request, env, at);
    if (pathname === '/submit') return submit(request, env, at);
    if (/^\/review(\/|$)/.test(pathname)) return review(request, env, at);
    const sent = pathname.match(new RegExp(`^/(pic/)?new/(${ID})(/vote|/visit|/comments(?:/${ID}/delete)?)?$`));
    if (sent?.[1]) {
      const s = await oneSubmission(env.DB, sent[2]);
      if (s?.status === 'approved') return relay(s.image);
      return s && await owns(env, visitor(request)) ? relay(s.image, 'private, no-store') : missing();
    }
    if (sent) return submitted(request, env, at, sent[2], sent[3]);
    const media = pathname.match(/^\/(pic|clip)\/w\/([a-z0-9-]{1,160})$/);
    if (media) return media[1] === 'pic' ? image(media[2]) : clip(request, media[2]);
    // Addresses from before everything was in one list.
    const old = pathname.match(/^\/\d{4}-\d{2}-\d{2}(\/[a-z0-9-]{1,160})?$/);
    if (old) return go(old[1] ? `/w${old[1]}` : '/');
    const place = pathname.match(new RegExp(`^/w/([a-z0-9-]{1,160})(/visit|/comments(?:/(${ID})/delete)?)?$`));
    if (place) {
      const [, name, chat, doomed] = place, worlds = chat ? await load() : withVisits(...await Promise.all([load(), visitsOf(env.DB)])), w = worlds.find((x) => slug(x.id) === name);
      if (!w) return missing();
      if (chat === '/visit') return visit(request, env, at, w.path, w.id);
      if (chat) return chatPost(request, env, at, w.path, w.id, doomed);
      // The list they came from, or the first one this is in.
      const featured = w.pic ? worlds.filter((x) => x.pic) : [w];
      const asked = pick(searchParams, kept), has = (v) => (w.pic || v.top === 'latest') && sorted(featured, v).includes(w);
      const view = [asked, ...[asked.top, ...Object.keys(TOPS).filter((k) => k !== 'hot' || kept.hot)].map((top) => ({ ...asked, top, show: w.kind === 'idea' ? 'idea' : 'all' }))].find(has), list = sorted(featured, view);
      return show(worldPage({ worlds: list, view }, list.indexOf(w), { origin, ...await talkOf(request, env, w.id, searchParams) }));
    }
    if (pathname !== '/') return missing();
    const q = asked(searchParams);
    if (q) {
      const [all, rows, seenBy] = await Promise.all([load(), listSubmissions(env.DB, 'approved', { limit: 200 }), visitsOf(env.DB)]);
      return new Response(searchPage(withVisits(all, seenBy), q, pick(searchParams, kept).show, { ideas: kept.ideas, sent: sentVisits(rows, seenBy) }), { headers: { ...HTML, 'cache-control': 'public, max-age=0, must-revalidate' } });
    }
    const [worlds, fresh, visits, me] = await Promise.all([load(), listSubmissions(env.DB, 'approved', { recent: true, covered: true, limit: 6 }), visitsOf(env.DB), handleOf(env.DB, visitor(request))]);
    return new Response(page(withVisits(worlds, visits), pick(searchParams, kept), { ideas: kept.ideas, news: env.SIGN_IN === 'email', origin, me, stamp: kept.stamp, missed: { said: searchParams.get('missed'), have: worlds.find((w) => slug(w.id) === searchParams.get('w')) }, sent: sentVisits(fresh, visits) }), { headers: { ...HTML, ...(me ? PRIVATE : { 'cache-control': 'public, max-age=0, must-revalidate' }) } });
  },
};
