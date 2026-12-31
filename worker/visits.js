// How many people opened each world's page. Only a total is kept, never who. Each browser counts once.
export async function visitsOf(db) {
  if (!db) return new Map();
  try { return new Map((await db.prepare('SELECT world, count FROM visits').bind().all()).results.map((r) => [r.world, r.count])); }
  catch (e) { console.error('visits', String(e)); return new Map(); }
}
export const addVisit = async (db, world) => (await db.prepare('INSERT INTO visits (world, count) VALUES (?, 1) ON CONFLICT (world) DO UPDATE SET count = count + 1 RETURNING count').bind(world).first()).count;
// Runs on a world's page. Browsers count here and most bots don't, because they don't run scripts.
export const ARRIVE = `<script>(()=>{const k='visited:'+location.pathname;try{if(localStorage.getItem(k))return;localStorage.setItem(k,1)}catch{return}fetch(location.pathname+'/visit',{method:'POST'}).then((r)=>r.ok?r.json():Promise.reject()).then(({visits:n})=>{const e=document.querySelector('.go .seen');e.querySelector('b').textContent=n.toLocaleString('en-US');e.hidden=false}).catch(()=>{try{localStorage.removeItem(k)}catch{}})})()</script>`;
