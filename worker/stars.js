// The arc of star dust behind the title, a few stars that twinkle, and islands that lean with the pointer.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = document.querySelector('.hero'), dust = document.querySelector('#dust'), twinkle = document.querySelector('#twinkle');
  let seed, bright = [], W = 0, H = 0;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const G = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
  const glow = (c, x, y, r, col, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.3, `rgba(${col},${a * .35})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const fit = (el) => {
    const d = Math.min(devicePixelRatio, 2); el.width = W * d; el.height = H * d;
    const c = el.getContext('2d'); c.scale(d, d); c.globalCompositeOperation = 'lighter'; return c;
  };
  let t;
  function paint() {
    if (hero.clientWidth === W && hero.clientHeight === H) return;
    W = hero.clientWidth; H = hero.clientHeight; seed = 7; bright = [];
    const c = fit(dust); t = fit(twinkle);
    const narrow = W <= 1000, cx = W / 2, cy = narrow ? 470 : H * .93, rx = narrow ? W * .62 : Math.min(W * .47, 860), ry = narrow ? 370 : H * .72;
    for (let i = 0; i < W * H / 3200; i++) { c.fillStyle = `rgba(200,220,255,${R() * .5})`; c.fillRect(R() * W, R() * H, 1, 1); }
    for (let i = 0; i < 48; i++) { const a = Math.PI * (1.06 + .88 * i / 47); glow(c, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, narrow ? 70 : 130, '70,132,255', .17 * -Math.sin(a)); }
    for (let i = 0, n = narrow ? 5000 : 17000; i < n; i++) {
      const a = Math.PI * (1 + R()), k = Math.abs(G()), out = R() < .26, r = out ? 1 + k * .045 : 1 - k * .16, up = -Math.sin(a);
      const x = cx + Math.cos(a) * rx * r + G() * 5, y = cy + Math.sin(a) * ry * r + G() * 5;
      const col = R() < .14 ? '255,214,170' : R() < .5 ? '120,180,255' : '205,228,255';
      const s = R() < .012 ? 1.5 + R() * 1.5 : .4 + R() * .8, al = (.25 + .75 * R()) * (1 - Math.min(.85, k * .42)) * (.3 + .7 * up);
      if (s > 1.4) bright.push([x, y, s, col, R() * 7, .5 + R()]);
      else { c.fillStyle = `rgba(${col},${al})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
    }
    draw(0);
  }
  function draw(ms) {
    t.clearRect(0, 0, W, H);
    for (const [x, y, s, col, p, v] of bright) {
      const a = .45 + .4 * Math.sin(ms / 1000 * v + p);
      glow(t, x, y, s * 6, col, a * .8); t.fillStyle = `rgba(255,255,255,${a})`; t.beginPath(); t.arc(x, y, s * .8, 0, 7); t.fill();
    }
  }
  paint(); new ResizeObserver(paint).observe(hero);
  const go = document.querySelector('#surprise'), links = [...document.querySelectorAll('.island')].concat([...document.querySelectorAll('main h3 a')]);
  go?.addEventListener('click', (e) => { const l = links[Math.floor(Math.random() * links.length)]; if (l) { e.preventDefault(); location.href = l.href; } });
  // A dotted path that joins the islands from fourth place down.
  const trail = document.querySelector('.trail');
  if (trail) {
    const NS = 'http://www.w3.org/2000/svg', path = document.createElementNS(NS, 'path'), svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true'); svg.append(path);
    const holder = document.createElement('li'); holder.setAttribute('role', 'presentation'); holder.style.cssText = 'position:absolute;inset:0;pointer-events:none'; holder.append(svg); trail.append(holder);
    const join = () => {
      const o = trail.getBoundingClientRect();
      const p = [...trail.querySelectorAll('.spot')].map((e) => { const r = e.getBoundingClientRect(); return [r.x - o.x + r.width / 2, r.y - o.y + r.height / 2]; });
      path.setAttribute('d', p.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = p[i - 1], m = (b + y) / 2; return `C${a} ${m} ${x} ${m} ${x} ${y}`; }).join(''));
    };
    join(); new ResizeObserver(join).observe(trail);
  }
  if (still) return;
  let seen = true, last = 0;
  const loop = (ms) => { if (!seen) return; if (ms - last > 40) { last = ms; draw(ms); } requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) requestAnimationFrame(loop); }).observe(hero);
  requestAnimationFrame(loop);
  hero.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; hero.style.setProperty('--mx', (e.clientX / W - .5).toFixed(3)); hero.style.setProperty('--my', (e.clientY / H - .5).toFixed(3)); });
})();
