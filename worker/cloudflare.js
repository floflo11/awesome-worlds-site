// The way in on Cloudflare. Anyone can look around. This works out who is signed in and tells the site.
// - People sign in with a link sent to their email, only to comment or vote. See signin.js.
// - The review page, and every preview, sit behind Cloudflare Access, which lets in only the people Andrew chose. Its signed pass is checked here too.
import site, { topToday } from '../dist/server/index.js';
import { askToJoin, confirm, join, sendDaily, stop } from './newsletter.js';
import { askLink, canSignIn, leave, member, openLink } from './signin.js';

const WHO = 'oai-authenticated-user-id'; // the header the site reads, named by its first host
const COOKIE = '__Host-in', DAYS = 60; // the reviewer's cookie
const OLD = ['www.awesomeworlds.com', 'awesome-worlds-site.andrew-4ad.workers.dev'], HOME = 'https://awesomeworlds.com';
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const cookie = (request, name) => request.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
const no = (words, status = 403) => new Response(words, { status, headers: { 'cache-control': 'no-store' } });
const go = (location, ...cookies) => new Response(null, { status: 303, headers: [['location', location], ['cache-control', 'no-store'], ...cookies.map((c) => ['set-cookie', c])] });
// Only a page on this site, never another website.
const local = (path, origin) => { try { const u = new URL(path || '/', origin); return u.origin === origin && !u.pathname.startsWith('/signin') ? u.pathname + u.search + u.hash : '/'; } catch { return '/'; } };

const known = new Map();
async function keyFor(url, kid) {
  const had = known.get(url) ?? { keys: new Map(), asked: 0 };
  // Keys change now and then, so look again when one is new to us, but at most once a minute.
  if (!had.keys.has(kid) && Date.now() - had.asked > 60_000) {
    const r = await fetch(url);
    if (!r.ok) return null;
    had.keys = new Map(await Promise.all((await r.json()).keys.map(async (k) => [k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])])));
    had.asked = Date.now(); known.set(url, had);
  }
  return had.keys.get(kid) ?? null;
}
// Who a signed pass is about, or nothing when any part of it is wrong.
export async function readPass(pass, { from, aud, keys }) {
  if (!pass || !aud) return null;
  try {
    const [head, body, sign] = pass.split('.'), { alg, kid } = json(head), said = json(body), now = Date.now() / 1000;
    if (alg !== 'RS256' || !from.includes(said.iss) || ![].concat(said.aud).includes(aud) || !(said.exp > now) || said.nbf > now + 60 || !said.sub) return null;
    const key = await keyFor(keys, kid);
    return key && await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(sign), new TextEncoder().encode(`${head}.${body}`)) ? said.sub : null;
  } catch { return null; }
}
async function start(db, user) {
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()).run();
  await db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(await hash(token), user, Date.now() + DAYS * 864e5).run();
  return `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; Secure; HttpOnly; SameSite=Lax`;
}
async function current(db, request) {
  const token = cookie(request, COOKIE);
  return /^[0-9a-f]{64}$/.test(token) ? (await db.prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?').bind(await hash(token), Date.now()).first())?.user_id ?? null : null;
}
const gone = (name) => `${name}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
async function answer(request, env, ctx) {
  const { pathname, origin, hostname, search, searchParams } = new URL(request.url), closed = env.PRIVATE === 'yes', post = request.method === 'POST';
  // One address for everyone. The feed can keep reading submissions from either.
  if (!closed && !post && OLD.includes(hostname) && pathname !== '/submissions.json') return new Response(null, { status: 301, headers: { location: `${HOME}${pathname}${search}` } });
  const guarded = closed || /^\/review(\/|$)/.test(pathname);
  if (post && env.LIMIT && !(await env.LIMIT.limit({ key: `${request.headers.get('cf-connecting-ip')}${pathname === '/traffic/visit' ? ' traffic' : /\/visit$/.test(pathname) ? ' visit' : ''}` })).success) return no('Too many at once. Wait a minute and try again.', 429);
  let user = null, fresh = null, owner = false; const on = canSignIn(env);
  if (guarded) {
    const who = await readPass(request.headers.get('cf-access-jwt-assertion'), { from: [env.ACCESS_TEAM], aud: env.ACCESS_AUD, keys: `${env.ACCESS_TEAM}/cdn-cgi/access/certs` });
    if (!who) return no('This page is private.');
    user = `access:${who}`;
    if (!closed) { // whoever Access lets onto the review page is the reviewer, on the rest of the site too
      await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('reviewer', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE value <> excluded.value").bind(user).run();
      if (await current(env.DB, request) !== user) fresh = await start(env.DB, user);
    }
  } else {
    const back = local(searchParams.get('return_to'), origin);
    if (/^\/signin(\/open)?$/.test(pathname)) {
      if (!on) return go(back);
      if (post) {
        if (request.headers.get('origin') !== origin) return no('Not allowed');
        const say = (what) => go(`/signin?${what}=1&return_to=${encodeURIComponent(back)}`);
        if (pathname === '/signin') return say(await askLink(env, request, { origin, back, hash }));
        const cookies = await openLink(env, origin, String((await request.formData()).get('token') ?? ''));
        return cookies ? go(`/handle?return_to=${encodeURIComponent(back)}`, ...cookies) : await member(env, origin, request) ? go(back) : say('old'); // already in, so an old link does no harm
      }
    }
    if (post && pathname === '/newsletter/stop') { await stop(env.DB, searchParams.get('id')); return go('/newsletter/stop?done=1'); } // mail apps press this for people, so it can come from anywhere
    if (post && /^\/newsletter(\/confirm)?$/.test(pathname)) {
      if (request.headers.get('origin') !== origin) return no('Not allowed');
      if (pathname === '/newsletter') return go(`/newsletter?${on ? await askToJoin(env, request, { origin, hash }) : 'down'}=1`);
      return go(`/newsletter?${await confirm(env.DB, (await request.formData()).get('token'), hash) ? 'joined' : 'old'}=1`);
    }
    if (pathname === '/signout') {
      if (!post || request.headers.get('origin') !== origin) return no('Not allowed');
      await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await hash(cookie(request, COOKIE))).run();
      return go(back, gone(COOKIE), ...(on ? await leave(env, origin, request) : []));
    }
    // Someone signed in with their email posts under that handle, even when they are also the reviewer.
    const [boss, mail] = await Promise.all([current(env.DB, request), member(env, origin, request)]).catch((e) => { console.error('session', String(e)); return []; });
    user = mail ?? boss ?? null;
    owner = Boolean(boss) && (await env.DB.prepare("SELECT value FROM settings WHERE key = 'reviewer'").bind().first())?.value === boss;
  }
  // Someone picking their handle can also ask for the daily email. Their sign-in link already proved the address.
  const news = post && pathname === '/handle' && on && (await request.clone().formData().catch(() => null))?.get('news') === '1' ? await member(env, origin, request, (u) => u.email) : null;
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.startsWith('oai-') || name.startsWith('cf-access-') || name === 'cookie') headers.delete(name);
  if (user) headers.set(WHO, user);
  const r = await site.fetch(new Request(request, { headers }), { ...env, OWNER: owner, SIGN_IN: canSignIn(env) || closed ? 'email' : 'off' }, ctx);
  if (news && r.status === 303) await join(env.DB, news).catch((e) => console.error('newsletter', String(e)));
  if (!fresh) return r;
  const out = new Response(r.body, r); out.headers.append('set-cookie', fresh); out.headers.set('cache-control', 'private, no-store');
  return out;
}
export default {
  async fetch(request, env, ctx) {
    const r = await answer(request, env, ctx), out = new Response(r.body, r);
    out.headers.set('content-security-policy', "frame-ancestors 'none'"); // no other website can put ours in a frame and trick people into pressing things
    out.headers.set('strict-transport-security', 'max-age=31536000');
    return out;
  },
  // Once a day, on the schedule in cloudflare.config.ts.
  async scheduled(event, env) { console.log('newsletter', await sendDaily(env, await topToday(), { origin: HOME, now: event.scheduledTime })); },
};
