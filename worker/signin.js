// Sign-in by email link, for commenting and voting. Better Auth makes the links and the sessions, and Cloudflare sends the email.
import { betterAuth } from 'better-auth';
import { magicLink } from 'better-auth/plugins/magic-link';

const MINUTE = 60_000, KEEP = 24 * 60 * MINUTE;
// How many links can be asked for: by one email address, from one connection, and by everyone together.
const CAPS = { mail: [3, 15 * MINUTE], from: [10, 60 * MINUTE], all: [300, KEEP] };
const text = (link) => `Open this link to sign in to Awesome Worlds:\n\n${link}\n\nIt works once, for 15 minutes. If you didn't ask for it, you can ignore this email.`;
const html = (link) => `<div style="font:16px/1.5 system-ui,sans-serif;color:#0b1430;max-width:460px"><h1 style="font-size:22px">Sign in to Awesome Worlds</h1><p><a href="${link}" style="display:inline-block;padding:12px 22px;border-radius:99px;background:#16399a;color:#fff;text-decoration:none">Sign in</a></p><p>The link works once, for 15 minutes. If you didn't ask for it, you can ignore this email.</p></div>`;

// The email opens a page of ours with a button, because some mail apps open every link by themselves and would use it up.
const auth = (env, origin, back = '/') => betterAuth({
  database: env.DB, secret: env.AUTH_SECRET, baseURL: origin, telemetry: { enabled: false }, logger: { level: 'error' },
  user: { modelName: 'people' }, account: { modelName: 'people_accounts' }, verification: { modelName: 'people_links' },
  session: { modelName: 'people_sessions', expiresIn: 60 * 86400, disableSessionRefresh: true },
  advanced: { ipAddress: { disableIpTracking: true } },
  plugins: [magicLink({ expiresIn: 15 * 60, storeToken: 'hashed', sendMagicLink: async ({ email, token }) => {
    const link = `${origin}/signin/open?token=${encodeURIComponent(token)}&return_to=${encodeURIComponent(back)}`;
    await env.EMAIL.send({ to: email, from: { email: env.MAIL_FROM, name: 'Awesome Worlds' }, subject: 'Sign in to Awesome Worlds', text: text(link), html: html(link) });
  } })],
});
export const canSignIn = (env) => Boolean(env.EMAIL && env.AUTH_SECRET);

export const goodEmail = (email) => email.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z0-9-]{2,}$/.test(email);
// Only fingerprints are kept here.
export async function tooMany(env, request, hash, email) {
  const db = env.DB, now = Date.now();
  const asks = [['mail', await hash(`mail ${env.AUTH_SECRET} ${email}`)], ['from', await hash(`from ${env.AUTH_SECRET} ${request.headers.get('cf-connecting-ip')}`)], ['all', 'all']];
  await db.prepare('DELETE FROM link_asks WHERE at < ?').bind(now - KEEP).run();
  for (const [kind, who] of asks) {
    const [most, span] = CAPS[kind];
    if ((await db.prepare('SELECT count(*) AS n FROM link_asks WHERE who = ? AND at > ?').bind(who, now - span).first()).n >= most) return true;
  }
  for (const [, who] of asks) await db.prepare('INSERT INTO link_asks (who, at) VALUES (?, ?)').bind(who, now).run();
  return false;
}
// Says what happened, for the page to show: sent, bad, busy or down.
export async function askLink(env, request, { origin, back, hash }) {
  const email = String((await request.formData()).get('email') ?? '').trim().toLowerCase();
  if (!goodEmail(email)) return 'bad';
  try {
    if (await tooMany(env, request, hash, email)) return 'busy';
    await auth(env, origin, back).api.signInMagicLink({ body: { email }, headers: new Headers({ origin }) });
    return 'sent';
  } catch (e) { console.error('sign-in email', e?.code ?? '', String(e?.message ?? e).replace(/\S+@\S+/g, '(email)')); return 'down'; }
}
// Uses up the link. Gives back the cookies to set, or nothing when the link is old or already used.
export async function openLink(env, origin, token) {
  const r = await auth(env, origin).handler(new Request(`${origin}/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=%2F&errorCallbackURL=%2Fsignin`));
  const cookies = r.headers.getSetCookie();
  return cookies.some((c) => /session_token=[^;]/.test(c)) ? cookies : null;
}
export async function member(env, origin, request, what = (u) => `mail:${u.id}`) {
  if (!canSignIn(env) || !/better-auth\.session_token=/.test(request.headers.get('cookie') ?? '')) return null;
  const s = await auth(env, origin).api.getSession({ headers: new Headers({ cookie: request.headers.get('cookie') }) });
  return s ? what(s.user) : null;
}
export async function leave(env, origin, request) {
  const r = await auth(env, origin).api.signOut({ headers: new Headers({ cookie: request.headers.get('cookie') ?? '', origin }), asResponse: true });
  return r.headers.getSetCookie();
}
