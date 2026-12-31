// The way in on Cloudflare. Cloudflare Access asks people to sign in with Google, then sends a signed pass with each request.
// This checks the pass and tells the site who is there. Without a good pass nothing is shown, even if Access is ever switched off.
import site from '../dist/server/index.js';

const WHO = 'oai-authenticated-user-id'; // the header the site reads, named by its first host
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));
let keys = new Map(), asked = 0;
async function keyFor(team, kid) {
  // Cloudflare changes its keys now and then, so look again when one is new to us, but at most once a minute.
  if (!keys.has(kid) && Date.now() - asked > 60_000) {
    asked = Date.now();
    const r = await fetch(`${team}/cdn-cgi/access/certs`);
    if (!r.ok) { asked = 0; return null; }
    keys = new Map(await Promise.all((await r.json()).keys.map(async (k) => [k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])])));
  }
  return keys.get(kid) ?? null;
}
export async function whoIs(request, { ACCESS_TEAM: team, ACCESS_AUD: aud }) {
  const pass = request.headers.get('cf-access-jwt-assertion');
  if (!pass || !team || !aud) return null;
  try {
    const [head, body, sign] = pass.split('.'), { alg, kid } = json(head), said = json(body), now = Date.now() / 1000;
    if (alg !== 'RS256' || said.iss !== team || ![].concat(said.aud).includes(aud) || !(said.exp > now) || said.nbf > now + 60 || !said.sub) return null;
    const key = await keyFor(team, kid);
    return key && await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(sign), new TextEncoder().encode(`${head}.${body}`)) ? said.sub : null;
  } catch { return null; }
}
export default {
  async fetch(request, env, ctx) {
    const who = await whoIs(request, env);
    if (!who) return new Response('This site is private. Sign in to see it.', { status: 403, headers: { 'cache-control': 'no-store' } });
    const headers = new Headers(request.headers);
    for (const name of [...headers.keys()]) if (name.startsWith('oai-') || name.startsWith('cf-access-')) headers.delete(name);
    headers.set(WHO, `access:${who}`);
    return site.fetch(new Request(request, { headers }), env, ctx);
  },
};
