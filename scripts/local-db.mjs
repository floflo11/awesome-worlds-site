// A stand-in for the Sites database, for checking on this Mac only.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function localDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0000_comments.sql', import.meta.url), 'utf8'));
  return { prepare: (sql) => ({ bind: (...v) => ({
    all: async () => ({ results: db.prepare(sql).all(...v) }), first: async () => db.prepare(sql).get(...v) ?? null, run: async () => db.prepare(sql).run(...v),
  }) }) };
}
