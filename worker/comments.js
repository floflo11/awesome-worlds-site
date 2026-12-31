// Comments on a world, with replies under replies, and the one handle each person posts under.
// The database keeps the handle and the person's id for this site, never their email.
import { tidy } from './index.js';
const MAX = 1000, BURST = 10, WINDOW_MS = 10 * 60 * 1000;
const RESERVED = /^(admin|administrator|mod|moderator|reviewer|official|support|staff|help|system|deleted|anonymous|awesome[-_]?worlds?)$/i;
export function visitor(request) {
  const id = request.headers.get('oai-authenticated-user-id');
  return id ? { id } : null;
}
export const handleOf = async (db, user) => (db && user ? (await db.prepare('SELECT handle FROM handles WHERE user_id = ?').bind(user.id).first().catch(() => null))?.handle ?? '' : '');
// A handle is picked once and kept. Returns why it was refused, or nothing once it's theirs.
export async function takeHandle(db, user, wanted) {
  const handle = String(wanted ?? '').trim();
  if (!/^[a-z0-9_-]{3,20}$/i.test(handle)) return 'shape';
  if (RESERVED.test(handle)) return 'taken';
  await db.prepare('INSERT OR IGNORE INTO handles (user_id, handle, created_at) VALUES (?, ?, ?)').bind(user.id, handle, Date.now()).run();
  const mine = await handleOf(db, user);
  if (!mine) return 'taken'; // someone else has it, in any mix of capitals
  await db.prepare('UPDATE comments SET name = ? WHERE user_id = ?').bind(mine, user.id).run();
  return '';
}
export async function readComments(db, world) {
  if (!db) return null;
  try {
    return (await db.prepare('SELECT id, user_id, name, body, parent, created_at FROM comments WHERE world = ? ORDER BY created_at DESC LIMIT 500').bind(world).all()).results;
  } catch (e) { console.error('comments', String(e)); return null; }
}
// Newest conversations first, and the replies inside each in the order they were written.
export function threads(comments) {
  const all = new Map(comments.map((c) => [c.id, { ...c, replies: [] }])), top = [];
  for (const c of all.values()) (all.get(c.parent)?.replies ?? top).push(c);
  for (const c of all.values()) c.replies.reverse();
  return top;
}
// Returns the reason a comment was refused, or its id once it is saved.
export async function addComment(db, world, user, form) {
  const body = tidy(form.get('body')).replace(/\n{3,}/g, '\n\n'), parent = String(form.get('parent') ?? '');
  if (!body || body.length > MAX) return { refused: 'body' };
  if (parent && !await db.prepare("SELECT id FROM comments WHERE id = ? AND world = ? AND user_id <> ''").bind(parent, world).first()) return { refused: 'gone' };
  const now = Date.now(), id = crypto.randomUUID();
  const recent = await db.prepare('SELECT count(*) AS n FROM comments WHERE user_id = ? AND created_at > ?').bind(user.id, now - WINDOW_MS).first();
  if (recent.n >= BURST) return { refused: 'wait' };
  await db.prepare('INSERT INTO comments (id, world, user_id, name, body, parent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, world, user.id, user.handle, body, parent, now).run();
  return { id };
}
// A comment people replied to leaves an empty spot, so the replies still make sense.
export async function removeComment(db, id, user) {
  const c = await db.prepare('SELECT user_id FROM comments WHERE id = ?').bind(id).first();
  if (!c?.user_id || (!user.owner && c.user_id !== user.id)) return;
  await db.prepare("UPDATE comments SET user_id = '', name = '', body = '' WHERE id = ? AND EXISTS (SELECT 1 FROM comments r WHERE r.parent = ?)").bind(id, id).run();
  await db.prepare("DELETE FROM comments WHERE id = ? AND user_id <> ''").bind(id).run();
}
