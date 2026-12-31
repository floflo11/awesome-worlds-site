// Runs the built Worker on localhost for checking.
import { createServer } from 'node:http';
const { default: worker } = await import('../dist/server/index.js');
createServer(async (req, res) => {
  const r = await worker.fetch(new Request(`http://localhost:4173${req.url}`, { method: req.method }), {}, {});
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
