// Runs the built Worker on localhost for checking. Add ?as=name once to be signed in as a made-up visitor.
import { createServer } from 'node:http';
import { localDb } from './local-db.mjs';
const { default: worker } = await import('../dist/server/index.js');
const env = { DB: localDb() };
let as = '';
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:4173');
  if (url.searchParams.has('as')) as = url.searchParams.get('as');
  const headers = new Headers(Object.entries(req.headers).filter(([k]) => !k.startsWith('oai-')));
  if (as) headers.set('oai-authenticated-user-id', as);
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env, {});
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
