// Turns each thumbnail into a portal: the picture seen through a rippling ring of light in the world's own colors.
// Pressing one flies you through it. If the maker posted a video, it plays inside: on hover, or on phones for the portal nearest the middle.
// One hidden WebGL canvas draws every portal and copies each into place.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PAD = 1.42, FLY_MS = 1150;
  const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img, clip; uniform vec2 pic2, off2; uniform float play; uniform vec2 size, mid, hole, pic, off, eye; uniform float t, hot, fly, dpr, seed; out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec2 clamp2(vec2 v, float m){ return clamp(v, m, 1. - m); }
vec2 turn(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
void main(){
  vec2 px = gl_FragCoord.xy / dpr; px.y = size.y - px.y; vec2 v = px - mid, q = v / hole;
  float a = atan(q.y, q.x), T = t + seed; vec2 dir = vec2(cos(a), sin(a));
  float r = pow(pow(abs(q.x), 3.3) + pow(abs(q.y), 3.3), 1. / 3.3);
  r += (fbm(dir * 1.7 + T * .22) - .47) * (.13 + .07 * hot) + sin(a * 5. + T * 1.1) * .006;
  float mid01 = sin(3.1416 * fly), k = smoothstep(.83, 1., r);
  vec2 w = turn(v, k * k * (.32 + .25 * hot) + mid01 * .5 * (1. - smoothstep(0., 1.4, length(q))));
  w *= 1. - .06 * k - .06 * hot * (1. - fly) - .22 * mid01;
  vec2 uv = (w - off + eye * 7. * (1. - fly)) / (2. * pic) + .5;
  vec2 uv2 = (w - off2 + eye * 7. * (1. - fly)) / (2. * pic2) + .5;
  vec3 seen = mix(textureLod(img, clamp(uv, .002, .998), mid01 * 1.5).rgb, textureLod(clip, clamp2(uv2, .002), 0.).rgb, play);
  vec3 tint = mix(textureLod(img, clamp(uv, .05, .95), 6.).rgb, textureLod(clip, clamp2(uv2, .05), 6.).rgb, play); tint = mix(vec3(dot(tint, vec3(.33))), tint, 1.7);
  vec3 light = max(tint, 0.) * .9 + vec3(.16, .36, .85);
  float inside = 1. - smoothstep(.93, .975, r), out1 = max(r - .95, 0.);
  float flow = fbm(turn(dir, T * .35 + r * 1.6) * 2.6 + vec2(0., r * 5. - T * .5));
  float rim = exp(-pow((r - .955) / (.022 + .012 * hot), 2.)), haze = exp(-out1 * 8.5) * step(.95, r) * smoothstep(.25, .8, flow) * 1.5;
  vec2 cell = vec2((a / 6.2832 + .5) * 70. + T * (1.1 + 2. * hash(vec2(floor(r * 24.), 3.))), r * 24.); float h = hash(floor(cell) + seed);
  float spark = step(.86, h) * smoothstep(.42, .0, length(fract(cell) - .5)) * exp(-out1 * 5.) * smoothstep(.9, .98, r) * (.5 + .5 * sin(T * 3. + h * 60.));
  vec2 lane = vec2(floor((atan(v.y, v.x) / 6.2832 + .5) * 260.), 0.); float lx = abs(fract((atan(v.y, v.x) / 6.2832 + .5) * 260.) - .5) * 2.; float lh = hash(lane + 9.);
  float comet = fract(log(length(v) + 1.) * .9 - T * (1.6 + lh * 2.) + lh * 9.);
  float streak = step(.62, lh) * smoothstep(.5, .96, comet) * smoothstep(1., .96, comet) * pow(max(1. - lx, 0.), 1.6) * mid01 * smoothstep(60., 420., length(v));
  vec2 b = min(px, size - px); float edge = fly > 0. ? 1. : smoothstep(0., 26., min(b.x, b.y));
  vec3 lit = light * (rim * (1.05 + .7 * hot) + haze * (.75 + .6 * hot)) + vec3(.85, .93, 1.) * (spark * 1.3 + streak * .8) + vec3(1.) * rim * .35;
  lit *= mix(1., edge, step(.93, r));
  vec3 col = seen * inside * (1. - .35 * k * inside) + lit; float al = clamp(max(inside, max(lit.r, max(lit.g, lit.b))), 0., 1.);
  float dark = smoothstep(0., .35, fly) * (1. - inside); al = max(al, dark);
  col += vec3(.008, .04, .1) * dark;
  o = vec4(min(col, 1.), al);
}`;
  const gl = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) return;
  const prog = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Portals are off:', gl.getProgramInfoLog(prog)); return; }
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['size', 'mid', 'hole', 'pic', 'off', 'eye', 't', 'hot', 'fly', 'dpr', 'seed', 'clip', 'pic2', 'off2', 'play'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  gl.uniform1i(U.clip, 1);

  // A world without a picture opens onto a small painted nebula.
  const nebula = () => { const c = Object.assign(document.createElement('canvas'), { width: 600, height: 315 }), x = c.getContext('2d'); const g = x.createRadialGradient(300, 330, 10, 300, 250, 420); g.addColorStop(0, '#3f86ff'); g.addColorStop(.5, '#0d2f6b'); g.addColorStop(1, '#050f2a'); x.fillStyle = g; x.fillRect(0, 0, 600, 315); for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(220,232,255,${Math.random()})`; x.fillRect(Math.random() * 600, Math.random() * 315, 1.4, 1.4); } return c; };
  const load = (src) => { const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return tex; };
  // How a picture sits when it covers a box, matching object-fit: cover with object-position: 50% 40%.
  const cover = (ia, w, h) => { const pw = Math.max(w, h * ia), ph = pw / ia; return { pic: [pw / 2, ph / 2], off: [0, (ph - h) * .1] }; };
  function draw(ctx, tex, w, h, dpr, u, clip = tex) {
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr), g = gl.canvas;
    if (g.width < cw || g.height < ch) { g.width = Math.max(g.width, cw); g.height = Math.max(g.height, ch); }
    gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, clip); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of Object.entries({ size: [w, h], dpr, ...u })) Array.isArray(v) ? gl.uniform2f(U[k], ...v) : gl.uniform1f(U[k], v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (ctx.canvas.width !== cw || ctx.canvas.height !== ch) { ctx.canvas.width = cw; ctx.canvas.height = ch; }
    ctx.clearRect(0, 0, cw, ch); ctx.drawImage(g, 0, g.height - ch, cw, ch, 0, 0, cw, ch);
  }

  const portals = []; let eye = [0, 0], flight = null;
  const seenBy = new IntersectionObserver((es) => es.forEach((e) => { const p = portals.find((x) => x.el === e.target); if (!p) return; p.near = e.isIntersecting; if (p.near) p.open(); else if (!flight) p.shut(); }), { rootMargin: '160px' });
  const onScreen = new IntersectionObserver((es) => es.forEach((e) => { const p = portals.find((x) => x.el === e.target); if (p) p.shown = e.isIntersecting; }), { threshold: .2 });
  document.querySelectorAll('a .thumb').forEach((el, i) => {
    const img = el.querySelector('img'), p = { el, img, link: el.closest('a'), hot: 0, want: 0, play: 0, seed: i * 7.3, near: false, shown: false };
    const ready = () => {
      p.ia = img ? img.naturalWidth / img.naturalHeight : 600 / 315;
      try { p.tex = load(img || nebula()); } catch { return; }
      p.ctx = el.appendChild(Object.assign(document.createElement('canvas'), { ariaHidden: 'true' })).getContext('2d'); el.classList.add('live'); paint(p, performance.now());
    };
    // Only portals on or near the screen are kept, so a long page stays light.
    p.open = () => { if (p.tex) return; if (!img || (img.complete && img.naturalWidth)) ready(); else { img.loading = 'eager'; img.addEventListener('load', () => { if (p.near && !p.tex) ready(); }, { once: true }); } };
    p.shut = () => {
      if (!p.tex) return;
      gl.deleteTexture(p.tex); if (p.clip) gl.deleteTexture(p.clip);
      if (p.film) { p.film.pause(); p.film.removeAttribute('src'); p.film.load(); }
      p.ctx.canvas.remove(); el.classList.remove('live'); Object.assign(p, { tex: null, clip: null, film: null, ctx: null, play: 0, at: -1 });
    };
    const group = el.closest('li') || p.link;
    group.addEventListener('pointerenter', () => { p.want = 1; }); group.addEventListener('pointerleave', () => { p.want = 0; });
    p.link.addEventListener('focus', () => { p.want = 1; }); p.link.addEventListener('blur', () => { p.want = 0; });
    group.querySelectorAll('a').forEach((a) => a.pathname === p.link.pathname && a.addEventListener('click', (e) => {
      if (still || !p.tex || flight || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); travel(p, a.href);
    }));
    portals.push(p); seenBy.observe(el); onScreen.observe(el);
  });
  // Videos, always muted. Every one on the screen plays by itself and stops once it leaves. It starts after a short pause, so scrolling past loads nothing.
  const thrifty = navigator.connection?.saveData, touch = matchMedia('(hover: none)');
  function watch(p, on, ms) {
    if (!p.el.dataset.video || still || thrifty || p.broken) return;
    p.since = on ? p.since || ms : 0;
    if (on && !p.film && ms - p.since > 250) {
      const v = p.film = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: p.el.dataset.video });
      v.addEventListener('error', () => { if (p.film !== v) return; p.broken = true; p.film = null; p.play = 0; });
      v.play().catch(() => {});
    }
    const v = p.film; if (!v) return;
    if (on && v.paused && ms - p.since > 250) v.play().catch(() => {});
    const rolling = on && !v.paused && v.readyState >= 2 && v.currentTime > 0;
    p.play += ((rolling ? 1 : 0) - p.play) * .16;
    if (!on && p.play < .02) { p.play = 0; if (!v.paused) v.pause(); }
    frame(p);
  }
  function frame(p) {
    const v = p.film; if (!v || v.readyState < 2 || v.currentTime === p.at) return;
    p.at = v.currentTime; p.ib = v.videoWidth / v.videoHeight;
    if (!p.clip) { p.clip = load(v); return; }
    gl.bindTexture(gl.TEXTURE_2D, p.clip); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); gl.generateMipmap(gl.TEXTURE_2D);
  }
  function second(p, w, h) { const c = cover(p.ib || p.ia, w, h); return { pic2: c.pic, off2: c.off, play: p.clip ? p.play : 0 }; }
  const fromMiddle = (p) => { const r = p.el.getBoundingClientRect(); return Math.abs(r.y + r.height / 2 - innerHeight / 2); };
  // A device that can't keep up plays fewer at once, down to one, and keeps those nearest the middle of the screen.
  let most = 9, slow = 0, tick = 0;
  function pace(ms, playing) {
    const gap = ms - tick; tick = ms;
    if (gap > 250) return; // the tab was in the background
    slow += ((gap > 40 ? 1 : 0) - slow) * .03;
    if (slow > .4 && playing > 1) { most = playing - 1; slow = 0; }
  }
  function playing() {
    const all = portals.filter((p) => p.shown && p.tex && p.el.dataset.video && !p.broken);
    return new Set(all.length <= most ? all : all.map((p) => [p.want ? -1 : fromMiddle(p), p]).sort((a, b) => a[0] - b[0]).slice(0, most).map((x) => x[1]));
  }
  // On a phone there is nothing to hover with, so the portal nearest the middle of the screen glows.
  function middle() {
    let best = null, far = innerHeight * .32;
    for (const p of portals) if (p.near) { const d = fromMiddle(p); if (d < far - 1) { far = d; best = p; } }
    return best;
  }
  function paint(p, ms) {
    const w = p.el.offsetWidth, h = p.el.offsetHeight; if (!w || !p.ctx) return;
    draw(p.ctx, p.tex, w * PAD, h * PAD, Math.min(devicePixelRatio, w > 500 ? 1.1 : 1.4), { mid: [w * PAD / 2, h * PAD / 2], hole: [w * .55, h * .57], ...cover(p.ia, w, h), eye, t: ms / 1000, hot: p.hot, fly: 0, seed: p.seed, ...second(p, w, h) }, p.clip);
  }
  function travel(p, href) {
    const c = document.body.appendChild(Object.assign(document.createElement('canvas'), { className: 'journey' })), ctx = c.getContext('2d');
    const r = p.el.getBoundingClientRect(), W = innerWidth, H = innerHeight, a = { ...cover(p.ia, r.width, r.height), ...second(p, r.width, r.height) }, b = { ...cover(p.ia, W, H), ...second(p, W, H) }, t0 = performance.now();
    const mix = (x, y, k) => (Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * k) : x + (y - x) * k);
    flight = { c }; p.el.classList.add('gone'); document.documentElement.classList.add('leaving');
    try { sessionStorage.setItem('through', new URL(href).pathname); } catch { /* arrives without the effect */ }
    const step = (ms) => {
      const k = Math.min(1, (ms - t0) / FLY_MS), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      frame(p);
      draw(ctx, p.tex, W, H, Math.min(devicePixelRatio, 1.25), { mid: mix([r.x + r.width / 2, r.y + r.height / 2], [W / 2, H / 2], e), hole: mix([r.width * .55, r.height * .57], [W * .92, H * .92], e ** 1.4), pic: mix(a.pic, b.pic, e), off: mix(a.off, b.off, e), eye, t: ms / 1000, hot: p.hot, fly: Math.max(.0001, k), seed: p.seed, pic2: mix(a.pic2, b.pic2, e), off2: mix(a.off2, b.off2, e), play: a.play }, p.clip);
      if (k < 1) requestAnimationFrame(step); else { try { sessionStorage.setItem('from', p.film && p.play > .5 ? p.film.currentTime : ''); } catch { /* starts from the beginning */ } location.href = href; }
    };
    requestAnimationFrame(step);
  }
  addEventListener('pageshow', (e) => { if (!e.persisted) return; flight?.c.remove(); flight = null; document.documentElement.classList.remove('leaving', 'arriving'); portals.forEach((p) => p.el.classList.remove('gone')); });
  if (still) return;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') eye = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; });
  let last = 0;
  (function loop(ms) {
    const now = playing(); pace(ms, now.size);
    if (!flight && ms - last > 30) { last = ms; const mid = touch.matches ? middle() : null; for (const p of portals) if (p.tex && (p.near || p.film)) { watch(p, now.has(p), ms); p.hot += ((p === mid ? .6 : p.want) - p.hot) * .14; paint(p, ms); } }
    requestAnimationFrame(loop);
  })(performance.now());
})();
