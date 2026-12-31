// Worlds people send in. Nothing shows until the reviewer approves it.
import { web, tidy } from './index.js';
// The reviewer claims the role once, with a private link. Only the code's fingerprint is kept here.
const REVIEW_CODE = '6e5c59226ad9862950a9d572c1b6c0e28d895e5f9bbcb1beb9c0de6a9c247c8e';
const MONTH_MS = 30 * 864e5, WAITING = 200, HOURLY = 30;
const COLUMNS = 's.id, s.url, s.title, s.by, s.blurb, s.post, s.image, s.status, s.created_at, (SELECT count(*) FROM votes v WHERE v.submission = s.id) AS votes, (SELECT handle FROM handles h WHERE h.user_id = s.user_id) AS handle';

// Only plain https addresses with a real host name, never a machine's own address.
export const link = (u) => {
  const x = web(String(u ?? '').trim());
  if (!x) return '';
  const { protocol, hostname, username, port } = new URL(x);
  return protocol === 'https:' && !username && !port && /\.[a-z][a-z0-9-]*$/i.test(hostname) && !/\.(local|internal|localhost)$/i.test(hostname) && x.length <= 500 ? x : '';
};
export async function isReviewer(db, user) {
  if (!db || !user) return false;
  return (await db.prepare("SELECT value FROM settings WHERE key = 'reviewer'").bind().first().catch(() => null))?.value === user.id;
}
// Works once. After that the link does nothing for anyone else.
export async function claimReviewer(db, user, code) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code ?? ''))));
  if ([...sum].map((b) => b.toString(16).padStart(2, '0')).join('') !== REVIEW_CODE) return false;
  await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('reviewer', ?)").bind(user.id).run();
  return isReviewer(db, user);
}
// Returns the reason a submission was refused, or nothing once it is waiting for review.
// A post, a video or a page of code isn't something people can open and play.
const POSTS = /^(?:[\w-]+\.)*(?:x\.com|twitter\.com|reddit\.com|redd\.it|youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|instagram\.com|facebook\.com|threads\.(?:net|com)|linkedin\.com|bsky\.app|github\.com|news\.ycombinator\.com|discourse\.threejs\.org)$/;
export const isPost = (u) => { try { return POSTS.test(new URL(u).hostname); } catch { return false; } };
export async function addSubmission(db, form, from = '') {
  if (form.get('website')) return ''; // hidden from people, so only a bot fills it in
  const line = (k) => tidy(form.get(k)).replace(/\s+/g, ' ');
  const quick = form.get('quick') === '1', url = link(form.get('url')), title = quick ? '' : line('title'), // a quick one is only a link, and gets its name when it's approved
    by = line('by'), blurb = line('blurb');
  if (!url) return 'url';
  if (isPost(url)) return 'post';
  if ((!title && !quick) || title.length > 80) return 'title';
  if (by.length > 40 || blurb.length > 200) return 'long';
  const [post, image] = ['post', 'image'].map((k) => (tidy(form.get(k)) ? link(form.get(k)) || null : ''));
  if (post === null || image === null) return 'link';
  if (await db.prepare("SELECT id FROM submissions WHERE url = ? AND status <> 'declined'").bind(url).first()) return 'twice';
  const now = Date.now();
  const busy = await db.prepare("SELECT count(*) AS waiting, coalesce(sum(created_at > ?), 0) AS hour FROM submissions WHERE status = 'waiting'").bind(now - 36e5).first();
  if (busy.waiting >= WAITING || busy.hour >= HOURLY) return 'busy';
  await db.prepare("INSERT INTO submissions (id, url, title, by, blurb, post, image, status, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?)").bind(crypto.randomUUID(), url, title, by, blurb, post, image, now, from).run();
  return '';
}
export async function listSubmissions(db, status, { recent = false, covered = false, limit = 100 } = {}) {
  if (!db) return [];
  try {
    return (await db.prepare(`SELECT ${COLUMNS} FROM submissions s WHERE s.status = ? AND s.created_at > ?${covered ? " AND s.image <> ''" : ''} ORDER BY s.created_at DESC LIMIT ?`).bind(status, recent ? Date.now() - MONTH_MS : 0, limit).all()).results;
  } catch (e) { console.error('submissions', String(e)); return []; }
}
export const oneSubmission = (db, id) => (db ? db.prepare(`SELECT ${COLUMNS} FROM submissions s WHERE s.id = ?`).bind(id).first().catch(() => null) : null);
export const voted = async (db, id, user) => Boolean(user && await db.prepare('SELECT 1 AS n FROM votes WHERE submission = ? AND user_id = ?').bind(id, user.id).first());
export const vote = (db, id, user, on) => (on
  ? db.prepare('INSERT OR IGNORE INTO votes (submission, user_id, created_at) VALUES (?, ?, ?)').bind(id, user.id, Date.now())
  : db.prepare('DELETE FROM votes WHERE submission = ? AND user_id = ?').bind(id, user.id)).run();
// What to call a world nobody named yet.
export const nameless = (url) => { const u = new URL(url); return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`.slice(0, 80); };
// Approving also looks up the site's own name and share picture when none was sent.
export async function decide(db, s, status, named = '') {
  const its = status === 'approved' && !(s.image && (s.title || named)) ? await about(s.url) : {};
  const title = s.title || tidy(named).replace(/\s+/g, ' ').slice(0, 80) || its.title || (status === 'approved' ? nameless(s.url) : '');
  await db.prepare('UPDATE submissions SET status = ?, image = ?, title = ? WHERE id = ?').bind(status, s.image || its.image || '', title, s.id).run();
}
const unescape = (t) => t.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { try { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); } catch { return ''; } }).replace(/&(quot|apos|lt|gt|nbsp|amp);/g, (_, n) => ({ quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', amp: '&' })[n]);
async function about(url) {
  let title = '';
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: 'text/html' } });
    if (!r.ok || !/html/.test(r.headers.get('content-type') ?? '')) return {};
    const reader = r.body.getReader(), dec = new TextDecoder(); let html = '';
    while (html.length < 300000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); }
    reader.cancel().catch(() => {});
    const said = (tag) => { const m = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i); return m?.[1] ?? m?.[2] ?? ''; }, metas = [...html.matchAll(/<meta\b[^>]*>/gi)];
    title = tidy(unescape(said(metas.find(([t]) => /(?:property|name)\s*=\s*["']?(?:og:title|twitter:title)["'\s>]/i.test(t))?.[0] ?? '') || (html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? ''))).replace(/\s+/g, ' ').slice(0, 80);
    for (const [tag] of metas) {
      if (!/(?:property|name)\s*=\s*["']?(?:og:image|twitter:image)["'\s>]/i.test(tag)) continue;
      const src = said(tag);
      if (!src) continue;
      const pic = link(new URL(src.replaceAll('&amp;', '&'), r.url || url).href);
      const got = pic && await fetch(pic, { signal: AbortSignal.timeout(6000) }).catch(() => null);
      got?.body?.cancel().catch(() => {});
      if (got?.ok && /^image\/(jpeg|png|webp|gif|avif)/.test(got.headers.get('content-type') ?? '')) return { title, image: pic };
    }
  } catch (e) { console.error('share picture', String(e)); }
  return { title };
}
// What the daily feed reads. Only approved worlds are in it, and those already show on the site. With a key set, it needs the key.
export async function submissionsFeed(request, env) {
  if (env.SUBMISSIONS_KEY && request.headers.get('authorization') !== `Bearer ${env.SUBMISSIONS_KEY}`) return new Response('Not found', { status: 404 });
  const rows = await listSubmissions(env.DB, 'approved', { recent: true, limit: 200 });
  return Response.json({ submissions: rows.map(({ id, url, title, by, blurb, post, image, votes, created_at }) => ({ id, url, title, by, blurb, post, image, votes, submittedAt: new Date(created_at).toISOString() })) }, { headers: { 'cache-control': 'private, no-store' } });
}
