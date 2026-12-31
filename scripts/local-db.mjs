// A stand-in for the Sites database, for checking on this Mac only.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
export function localDb() {
  const db = new DatabaseSync(':memory:');
  const dir = new URL('../drizzle/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const ask = (sql, v = []) => ({
    all: async () => { const q = db.prepare(sql); if (q.columns().length) return { success: true, results: q.all(...v), meta: { changes: 0 } }; const r = q.run(...v); return { success: true, results: [], meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; },
    first: async () => db.prepare(sql).get(...v) ?? null, run: async () => db.prepare(sql).run(...v),
  });
  return { dump: () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => db.prepare(`SELECT * FROM "${name}"`).all()), exec: async (sql) => db.exec(sql), batch: async (list) => Promise.all(list.map((q) => q.all())), prepare: (sql) => ({ ...ask(sql), bind: (...v) => ask(sql, v) }) };
}
