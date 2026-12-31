// The daily email of top projects. Only people who asked for it, and showed the address is theirs, are on the list.
// Status is waiting (until they open the link), on, or off. The daily email goes out only while the Worker has a RESEND_KEY.
import { goodEmail, tooMany } from './signin.js';
const DAY = 864e5;
const random = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');

// For people whose address was just proven by a sign-in link.
export const join = (db, email) => db.prepare("INSERT INTO readers (email, id, status, asked_at, joined_at) VALUES (?, ?, 'on', ?, ?) ON CONFLICT (email) DO UPDATE SET status = 'on', confirm = '', joined_at = excluded.joined_at WHERE status <> 'on'").bind(email.toLowerCase(), random(), Date.now(), Date.now()).run();

// Says what happened, for the page to show: sent, bad, busy or down. It never says whether an address is already on the list.
export async function askToJoin(env, request, { origin, hash }) {
  const form = await request.formData(), email = String(form.get('email') ?? '').trim().toLowerCase();
  if (form.get('website')) return 'sent'; // hidden from people, so only a bot fills it in
  if (!goodEmail(email)) return 'bad';
  try {
    if (await tooMany(env, request, hash, email)) return 'busy';
    if ((await env.DB.prepare('SELECT status FROM readers WHERE email = ?').bind(email).first())?.status === 'on') return 'sent';
    const token = random(), link = `${origin}/newsletter/confirm?token=${token}`;
    await env.DB.prepare("INSERT INTO readers (email, id, status, confirm, asked_at) VALUES (?, ?, 'waiting', ?, ?) ON CONFLICT (email) DO UPDATE SET status = CASE status WHEN 'off' THEN 'off' ELSE 'waiting' END, confirm = excluded.confirm, asked_at = excluded.asked_at").bind(email, random(), await hash(token), Date.now()).run();
    await env.EMAIL.send({ to: email, from: { email: env.MAIL_FROM, name: 'Awesome Worlds' }, subject: 'Confirm your daily email from Awesome Worlds',
      text: `Open this link to get the day's top projects by email:\n\n${link}\n\nIt works for a day. If you didn't ask for it, ignore this email and you won't hear from us.`,
      html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#0b1430;max-width:460px"><h1 style="font-size:22px">One more step</h1><p><a href="${link}" style="display:inline-block;padding:12px 22px;border-radius:99px;background:#16399a;color:#fff;text-decoration:none">Send me the daily email</a></p><p>The link works for a day. If you didn't ask for it, ignore this email and you won't hear from us.</p></div>` });
    return 'sent';
  } catch (e) { console.error('newsletter', e?.code ?? '', String(e?.message ?? e).replace(/\S+@\S+/g, '(email)')); return 'down'; }
}
export async function confirm(db, token, hash) {
  const r = await db.prepare("UPDATE readers SET status = 'on', confirm = '', joined_at = ? WHERE confirm = ? AND confirm <> '' AND asked_at > ? RETURNING id").bind(Date.now(), await hash(String(token ?? '')), Date.now() - DAY).all();
  return r.results.length === 1;
}
// Works for good, as often as they press it.
export const stop = (db, id) => db.prepare("UPDATE readers SET status = 'off', confirm = '' WHERE id = ?").bind(String(id ?? '')).run();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Whole words only, up to about two lines, without links and hashtags.
export const short = (text) => {
  const t = String(text).replace(/&amp;/g, '&').replace(/https?:\/\/\S+|#[\p{L}\d_]+/gu, '').replace(/\s+/g, ' ').trim();
  if (t.length <= 140) return t;
  const cut = t.slice(0, 140), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 50 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.-]+$/, '')}…`;
};
// The daily email itself. `address` is the sender's postal address, which the law asks for. It's kept in the Worker's MAIL_ADDRESS secret, not here.
export function compose(worlds, { origin, id, address, day }) {
  const name = (w) => w.shortTitle ?? w.title, seen = new Set(), top = worlds.filter((w) => (w.kind === 'world' || w.kind === 'video') && !seen.has(name(w)) && seen.add(name(w))).slice(0, 10), // the same thing posted twice goes in once
    stopLink = `${origin}/newsletter/stop?id=${id}`;
  const date = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' }).format(day);
  const row = (w, i) => `<tr><td style="padding:0 0 28px"><a href="${origin}${w.path}" style="color:#0b1430;text-decoration:none">${w.pic ? `<img src="${origin}${w.pic}" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border-radius:14px;margin-bottom:12px">` : ''}<b style="font-size:${i ? 18 : 22}px">${i + 1}. ${esc(name(w))}</b></a><div style="color:#4b5d80;font-size:15px;margin-top:4px">${w.by ? `By ${esc(w.by)}, ` : ''}${Math.round(w.score.day).toLocaleString('en-US')} points today</div>${w.blurb ? `<div style="margin-top:6px">${esc(short(w.blurb))}</div>` : ''}</td></tr>`;
  return {
    subject: `${name(top[0])}, and ${top.length - 1} more`,
    headers: { 'List-Unsubscribe': `<${stopLink}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    text: `The top 3D worlds and videos for ${date}\n\n${top.map((w, i) => `${i + 1}. ${name(w)}${w.by ? `, by ${w.by}` : ''}\n${origin}${w.path}`).join('\n\n')}\n\nYou asked for this email at ${origin}. Unsubscribe: ${stopLink}\n${address}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#fff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font:16px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;color:#0b1430"><tr><td style="padding-bottom:26px"><a href="${origin}" style="color:#16399a;text-decoration:none;font-weight:600">Awesome Worlds</a><h1 style="font-size:28px;line-height:1.15;margin:10px 0 0">The top 3D worlds and videos for ${date}</h1></td></tr>${top.map(row).join('')}<tr><td style="padding:8px 0 28px"><a href="${origin}" style="display:inline-block;padding:13px 24px;border-radius:99px;background:#16399a;color:#fff;text-decoration:none">See everything</a></td></tr><tr><td style="border-top:1px solid #d6deec;padding-top:18px;color:#4b5d80;font-size:13px">You asked for this email at <a href="${origin}" style="color:#4b5d80">awesomeworlds.com</a>. <a href="${stopLink}" style="color:#4b5d80">Unsubscribe</a><br>${esc(address)}</td></tr></table></td></tr></table></body></html>`,
  };
}

// Sends the day's email once to each reader. Resend's free plan allows 100 emails a day for the whole account, so this stops a little short of that.
const MOST = 90;
export async function sendDaily(env, worlds, { origin, now = Date.now() }) {
  if (!env.RESEND_KEY || !env.MAIL_ADDRESS) return 'off';
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now);
  if (!worlds.length) return 'nothing to send';
  const { results: due } = await env.DB.prepare("SELECT id, email FROM readers WHERE status = 'on' AND sent_on <> ? ORDER BY joined_at LIMIT ?").bind(day, MOST + 1).all();
  const already = (await env.DB.prepare('SELECT COUNT(*) AS n FROM readers WHERE sent_on = ?').bind(day).first()).n, to = due.slice(0, Math.max(0, MOST - already));
  if (due.length > to.length) console.error('newsletter', `more readers than the ${MOST} emails a day this plan allows`);
  if (!to.length) return 'nobody left today';
  // Marked first, so nobody can get it twice. If Resend says no, the marks come off again.
  const mark = (id, on) => env.DB.prepare('UPDATE readers SET sent_on = ? WHERE id = ?').bind(on, id);
  await env.DB.batch(to.map((r) => mark(r.id, day)));
  const mails = to.map((r) => ({ from: 'Awesome Worlds <daily@news.awesomeworlds.com>', to: [r.email], ...compose(worlds, { origin, id: r.id, address: env.MAIL_ADDRESS, day: now }) }));
  const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_KEY}`, 'content-type': 'application/json', 'idempotency-key': `daily ${day} ${to[0].id.slice(0, 12)} ${to.length}` }, body: JSON.stringify(mails), signal: AbortSignal.timeout(30000) });
  if (r.ok) return `sent to ${to.length}`;
  await env.DB.batch(to.map((x) => mark(x.id, '')));
  throw new Error(`newsletter: Resend said ${r.status}`);
}
