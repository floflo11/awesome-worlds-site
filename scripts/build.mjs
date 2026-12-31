// Inlines the stylesheet, the browser script and a fallback day into one Worker file.
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
const out = new URL('../dist/', import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(new URL('server/', out), { recursive: true });
await mkdir(new URL('.openai/', out), { recursive: true });
const parts = {
  __CSS__: await read('worker/style.css'),
  __CLIENT__: await read('worker/stars.js'),
  __PORTALS__: await read('worker/portals.js'),
  __FALLBACK__: JSON.parse(await read('worker/fallback.json')),
};
let js = await read('worker/index.js');
for (const [k, v] of Object.entries(parts)) js = js.replace(`'${k}'`, () => JSON.stringify(v));
// One file only: the comments module goes in place of its import.
js = js.replace(/^import .*comments\.js';\n/m, '');
js = `${(await read('worker/comments.js')).replace(/^export /gm, '')}\n${js}`;
await writeFile(new URL('server/index.js', out), js);
await cp(new URL('../.openai/hosting.json', import.meta.url), new URL('.openai/hosting.json', out));
await cp(new URL('../drizzle/', import.meta.url), new URL('.openai/drizzle/', out), { recursive: true });
console.log('Built dist/');
