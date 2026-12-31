// Comments on a world. Sites signs people in with ChatGPT and passes who they are in these headers.
// The database keeps the name a person typed and their Site-only id, never their email.
const MAX = 1000, NAME = 40, BURST = 5, WINDOW_MS = 10 * 60 * 1000;
export function visitor(request, env) {
  const id = request.headers.get('oai-authenticated-user-id');
  if (!id) return null;
  const email = request.headers.get('oai-authenticated-user-email')?.toLowerCase();
  return { id, owner: Boolean(env.OWNER_EMAIL && email === env.OWNER_EMAIL.toLowerCase()) };
}
export async function readComments(db, world) {
  if (!db) return null;
  try {
    return (await db.prepare('SELECT id, user_id, name, body, created_at FROM comments WHERE world = ? ORDER BY created_at DESC LIMIT 200').bind(world).all()).results;
  } catch (e) { console.error('comments', String(e)); return null; }
}
export const lastName = async (db, user) => (db && user ? (await db.prepare('SELECT name FROM comments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').bind(user.id).first().catch(() => null))?.name ?? '' : '');
// Returns the reason a comment was refused, or nothing once it is saved.
export async function addComment(db, world, user, form) {
  const tidy = (k) => String(form.get(k) ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
  const name = tidy('name').replace(/\s+/g, ' '), body = tidy('body').replace(/\n{3,}/g, '\n\n');
  if (!name || name.length > NAME) return 'name';
  if (!body || body.length > MAX) return 'body';
  const now = Date.now();
  const recent = await db.prepare('SELECT count(*) AS n FROM comments WHERE user_id = ? AND created_at > ?').bind(user.id, now - WINDOW_MS).first();
  if (recent.n >= BURST) return 'wait';
  await db.prepare('INSERT INTO comments (id, world, user_id, name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), world, user.id, name, body, now).run();
  return '';
}
export const removeComment = (db, id, user) => (user.owner
  ? db.prepare('DELETE FROM comments WHERE id = ?').bind(id)
  : db.prepare('DELETE FROM comments WHERE id = ? AND user_id = ?').bind(id, user.id)).run();
