// How many people opened each world's page. Only a total is kept, never who. Each browser counts once.
export async function visitsOf(db) {
  if (!db) return new Map();
  try { return new Map((await db.prepare("SELECT world, count FROM visits WHERE world NOT GLOB '@traffic:*'").bind().all()).results.map((r) => [r.world, r.count])); }
  catch (e) { console.error('visits', String(e)); return new Map(); }
}
export const addVisit = async (db, world) => (await db.prepare('INSERT INTO visits (world, count) VALUES (?, 1) ON CONFLICT (world) DO UPDATE SET count = count + 1 RETURNING count').bind(world).first()).count;
// Runs on a world's page. Browsers count here and most bots don't, because they don't run scripts.
export const ARRIVE = `<script>(()=>{const k='visited:'+location.pathname;try{if(localStorage.getItem(k))return;localStorage.setItem(k,1)}catch{return}fetch(location.pathname+'/visit',{method:'POST'}).then((r)=>r.ok?r.json():Promise.reject()).then(({visits:n})=>{const e=document.querySelector('.go .seen');e.querySelector('b').textContent=n.toLocaleString('en-US');e.hidden=false}).catch(()=>{try{localStorage.removeItem(k)}catch{}})})()</script>`;

// A source is the first pageview of a visit. Subsequent views and outbound clicks
// each need just one counter too. Only these names and a server date reach D1.
const sources = { direct: 'Direct or unknown', x: 'X', reddit: 'Reddit', github: 'GitHub', search: 'Search', other: 'Other sites' };
const pacific = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });
const trafficKey = (today, daysAgo) => '@traffic:' + new Date(Date.parse(today) - daysAgo * 86400000).toISOString().slice(0, 10) + ':';

export async function recordTraffic(db, event) {
  if (event !== 'view' && event !== 'open' && !Object.hasOwn(sources, event)) return new Response(null, { status: 400 });
  if (!db) return new Response(null, { status: 503 });
  const today = pacific.format(Date.now());
  try {
    const count = await addVisit(db, trafficKey(today, 0) + event);
    if (count === 1) await db.prepare("DELETE FROM visits WHERE world >= '@traffic:' AND world < ?").bind(trafficKey(today, 29)).run();
    return new Response(null, { status: 204 });
  } catch (e) { console.error('traffic', String(e)); return new Response(null, { status: 503 }); }
}

export async function trafficOf(db) {
  const today = pacific.format(Date.now());
  try {
    const { results } = await db.prepare('SELECT world, count FROM visits WHERE world >= ? AND world < ?').bind(trafficKey(today, 29), trafficKey(today, -1)).all();
    const windows = [0, 6, 29].map(days => {
      const start = trafficKey(today, days), totals = { views: 0, visits: 0, open: 0 };
      for (const { world, count } of results) {
        if (world < start) continue;
        const event = world.split(':')[2];
        if (event === 'open') totals.open += count;
        else {
          totals.views += count;
          if (event !== 'view') { totals.visits += count; totals[event] = (totals[event] ?? 0) + count; }
        }
      }
      return totals;
    });
    const labels = { views: 'Pageviews', visits: 'Visits', open: 'Outbound clicks', ...sources };
    return Object.entries(labels).filter(([key]) => key in windows[2]).map(([key, label]) => [label, ...windows.map(w => w[key] ?? 0)]);
  } catch (e) { console.error('traffic', String(e)); return null; }
}

// Keep just a timestamp in the browser, shared between tabs. Never send a URL or a visitor ID.
export const TRAFFIC = String.raw`<script data-traffic>(()=>{
  if(navigator.globalPrivacyControl || navigator.doNotTrack==='1')return;
  const send=event=>fetch('/traffic/visit?event='+event,{method:'POST',credentials:'omit',referrerPolicy:'origin',keepalive:true}).catch(()=>{});
  function source(){
    if(!document.referrer)return 'direct';
    const u=new URL(document.referrer),h=u.hostname;
    if(u.origin===location.origin)return 'direct';
    if(/(^|\.)(x\.com|twitter\.com|t\.co)$/.test(h))return 'x';
    if(/(^|\.)(reddit\.com|redd\.it)$/.test(h))return 'reddit';
    if(/(^|\.)github\.com$/.test(h))return 'github';
    if(/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/.test(h))return 'search';
    return 'other';
  }
  let pending=true,restored=false;
  function view(){
    if(!pending || document.visibilityState!=='visible')return;
    pending=false;
    const key='aw:lastView',now=Date.now();
    let event='view';
    try{
      const last=Number(localStorage.getItem(key));
      localStorage.setItem(key,String(now));
      if(!last || now-last>=1800000 || now<last)event=restored?'direct':source();
    }catch{}
    send(event);
  }
  document.addEventListener('visibilitychange',view);
  addEventListener('pageshow',e=>{if(e.persisted){restored=true;pending=true;view()}});
  view();
  // Delegation includes the link inside the video dialog, parsed after this script.
  function outbound(e){
    if(!e.defaultPrevented && e.target.closest?.('a#enter,a#play,#player .under a'))send('open');
  }
  document.addEventListener('click',outbound);
  document.addEventListener('auxclick',e=>{if(e.button===1)outbound(e)});
})()</script>`;
