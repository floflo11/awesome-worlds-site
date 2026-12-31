// The arc of star dust behind the title, a few stars that twinkle, and pictures that lean with the pointer.
(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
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
  // Look across a valley towards a ringed planet. Keep the terrain in world
  // coordinates and move the camera, so the near ridges pass the distant ones.
  let eye = 0, lift = 0, aimX = 0, aimY = 0, flight;
  const ridges = Array.from({ length: 13 }, (_, j) => {
    const z = 42 * .86 ** j;
    return { z, points: Array.from({ length: 185 }, (_, i) => {
      const x = (i - 92) * z / 115, u = x / z;
      const slope = Math.min(1, Math.abs(u + .034 * Math.sin(z)) * 3.3);
      const peak = Math.sin(x * 1.7 + z) * .24 + Math.sin(4.3 * x - z) * .1 + Math.sin(i * 21 + j) * .065;
      const h = Math.max(0, slope * (.75 + .23 * Math.sin(x * .62 + z) + peak) - .035);
      return [x, h * (1.65 + .09 * z)];
    }) };
  });
  function valley(ms, approach) {
    const wide = W > 1000, cx = W * .5, horizon = H * (wide ? .79 : .75) + lift * 8;
    const camera = eye * 1.25 + .12 * Math.sin(ms * .00027), depth = approach * 6 + .26 * Math.cos(ms * .00032);
    const r = Math.min(W * .061, H * .062), sun = cx - camera * W / 60, y = horizon - r * .13;
    t.save();
    t.translate(sun, horizon); t.scale(1, .34);
    glow(t, 0, 0, Math.min(W * .65, H * .69), '55,132,255', .85);
    glow(t, 0, 0, r * 3.8, '255,146,98', .86);
    t.restore();
    t.save(); t.translate(sun, y); t.rotate(-.29);
    t.globalCompositeOperation = 'source-over';
    const band = (start) => {
      for (const [radius, width, color] of [[2.27, .025, '#d1edff99'], [1.98, .14, '#8fbdff88'], [1.84, .035, '#fff2da']]) {
        t.strokeStyle = color; t.lineWidth = Math.max(.55, r * width); t.beginPath();
        t.ellipse(0, 0, r * radius, r * radius * .18, 0, start, start + Math.PI); t.stroke();
      }
    };
    band(Math.PI);
    const sphere = t.createRadialGradient(-r * .34, -r * .54, 0, 0, 0, r);
    ['#f8fcff', '#8bc9ff', '#3061bd', '#193775', '#91cfff'].forEach((c, i) => sphere.addColorStop([0, .27, .65, .92, 1][i], c));
    t.fillStyle = sphere; t.beginPath(); t.arc(0, 0, r, 0, 7); t.fill();
    band(0); t.restore();
    t.save(); t.globalCompositeOperation = 'source-over';
    const sea = t.createLinearGradient(0, horizon, 0, H);
    sea.addColorStop(0, '#ffcfad'); sea.addColorStop(.12, '#509bdf'); sea.addColorStop(.48, '#163878'); sea.addColorStop(1, '#020a1a');
    t.fillStyle = sea; t.fillRect(0, horizon, W, H - horizon);
    for (let i = 1; i <= 90; i++) {
      const d = (i / 90) ** 1.7, x = Math.sin(i * 535) * r * (.45 + d);
      t.fillStyle = 'rgba(255,240,205,' + (.18 + .16 * Math.sin(ms * .0016 + i)) * (1 - d) + ')';
      t.fillRect(sun + x, horizon + d * (H - horizon), r * (.13 + d * .45), 1);
    }
    for (const { z, points } of ridges) {
      const dist = z + depth, fog = z / 42;
      t.beginPath();
      for (const [x, h] of points) t.lineTo(cx + W * (x - camera) / dist, horizon + H * (1.7 - h) / dist);
      t.strokeStyle = `rgba(144,212,255,${.15 + fog * .4})`; t.lineWidth = 1.25; t.stroke();
      t.lineTo(W * 1.5, H); t.lineTo(-W * .5, H); t.closePath();
      t.fillStyle = `rgb(${1 + fog ** 2 * 92},${7 + fog * 106},${24 + fog * 165})`; t.fill();
    }
    t.restore();
  }

  // Only the first unfiltered arrival in a tab flies in. Links work throughout.
  function enter() {
    const q = new URLSearchParams(location.search);
    if (motion.matches || navigator.connection?.saveData || location.hash || scrollY ||
        ['top','show','q','missed'].some((k) => q.has(k)) || (performance.getEntriesByType('navigation')[0]?.type ?? 'navigate') !== 'navigate') return;
    try {
      if (sessionStorage.getItem('aw:arrived')) return;
      sessionStorage.setItem('aw:arrived', '1');
    } catch { return; }
    const title = document.querySelector('.mid h1'), rect = title.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const animations = [], controller = new AbortController(), options = { signal: controller.signal };
    const settle = () => {
      flight = null; controller.abort(); animations.forEach((a) => a.cancel());
      if (motion.matches) draw(0);
    };
    const rise = (el, transform, duration, delay = 0) => animations.push(el.animate([
      { transform, opacity: .18 }, { transform: 'none', opacity: 1 },
    ], { duration, delay, easing: 'cubic-bezier(.16,.72,.18,1)', fill: 'backwards' }));
    rise(dust, 'scale(.64)', 1500);
    rise(title, 'scale(.86)', 950);
    document.querySelectorAll('.float').forEach((el, i) => {
      const b = el.getBoundingClientRect(), x = cx - b.left - b.width / 2, y = cy - b.top - b.height / 2;
      rise(el, W > 1000 ? `translate(${x * .43}px,${y * .43}px) scale(.44)` : 'translateY(24px) scale(.88)', 1120, 110 + i * 62);
    });
    for (const event of ['pointerdown', 'keydown', 'scroll', 'pagehide', 'resize']) addEventListener(event, settle, options);
    document.addEventListener('visibilitychange', settle, options);
    motion.addEventListener('change', settle, options);
    flight = { start: performance.now(), cx, cy, settle };
  }
  function streaks(p) {
    const { cx, cy } = flight, size = Math.max(W, H);
    const n = W > 1000 ? 140 : 66;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, dx = Math.cos(a), dy = Math.sin(a);
      const z = .16 + (i * .617 % 1) + 1.65 * (1 - p) ** 3, d = size * (.1 + .14 * (i * .347 % 1)) / z;
      const tail = d / (1 + .6 * (1 - p) ** 2 / z);
      t.strokeStyle = i % 8 ? '#9bd4ff' : '#ffe0b4'; t.lineWidth = .55 + .62 / z;
      t.globalAlpha = Math.min(1, p * 7, (1 - p) * 2.2) * (.33 + .52 * (i % 7) / 7);
      t.beginPath(); t.moveTo(cx + dx * tail, cy + dy * tail); t.lineTo(cx + dx * d, cy + dy * d); t.stroke();
    }
    t.globalAlpha = 1;
  }
  function draw(ms) {
    t.clearRect(0, 0, W, H);
    const p = flight ? Math.max(0, Math.min(1, (ms - flight.start) / 1550)) : 1;
    if (flight && p === 1) flight.settle();
    eye += (aimX - eye) * .1; lift += (aimY - lift) * .1;
    if (flight) streaks(p);
    for (const [x, y, s, col, p, v] of bright) {
      const a = .45 + .4 * Math.sin(ms / 1000 * v + p);
      const dx = x - eye * s * 9, dy = y - lift * s * 6;
      glow(t, dx, dy, s * 6, col, a * .8); t.fillStyle = `rgba(255,255,255,${a})`; t.beginPath(); t.arc(dx, dy, s * .8, 0, 7); t.fill();
    }
    valley(ms, (1 - p) ** 3);
  }
  paint(); new ResizeObserver(paint).observe(hero);
  hero.addEventListener('pointerleave', () => { aimX = aimY = 0; });
  // A remote image can disappear after the feed is built. Drop both copies,
  // then move the next covered card up so a broken link never takes a slot.
  function failed(img) {
    for (const other of document.querySelectorAll('.thumb img')) {
      if (other.src === img.src) other.closest('.float, li')?.remove();
    }
    const top = document.querySelector('.grid.top'), rest = document.querySelector('.rest .grid');
    while (top && top.children.length < 10 && rest?.firstElementChild) top.append(rest.firstElementChild);
    if (rest && !rest.children.length) rest.closest('.rest').remove();
    document.querySelectorAll('.grid .rank').forEach((rank, i) => { rank.textContent = i + 1; });
  }
  for (const img of document.querySelectorAll('.thumb img')) {
    if (img.complete && !img.naturalWidth) failed(img);
    else img.addEventListener('error', () => failed(img), { once: true });
  }
  document.querySelector('#surprise')?.addEventListener('click', (e) => {
    const links = document.querySelectorAll('.float, main h3 a'), link = links[Math.floor(Math.random() * links.length)];
    if (link) { e.preventDefault(); location.href = link.href; }
  });
  if (motion.matches || navigator.connection?.saveData) return;
  if (document.hidden) document.addEventListener('visibilitychange', enter, { once: true });
  else enter();
  let seen = true, last = 0;
  const loop = (ms) => { if (!seen) return; if ((flight || ms - last > 40) && !motion.matches) { last = ms; draw(ms); } requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) requestAnimationFrame(loop); }).observe(hero);
  requestAnimationFrame(loop);
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || motion.matches) return;
    aimX = e.clientX / W - .5; aimY = e.clientY / H - .5;
    hero.style.setProperty('--mx', aimX.toFixed(3)); hero.style.setProperty('--my', aimY.toFixed(3));
  });
})();
