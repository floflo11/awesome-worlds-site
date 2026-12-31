import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the real home script with a clock we can advance by hand.
const stars = readFileSync(new URL('./worker/stars.js', import.meta.url), 'utf8');
function visit({ path = '/', type = 'navigate', reduced = false, saveData = false, storage = new Map() } = {}) {
  const events = new EventTarget(), document = new EventTarget(), motion = new EventTarget();
  const frames = [], animations = [];
  const context = new Proxy({}, { get: (o, k) => o[k] ?? (() => context) });
  const node = {
    clientWidth: 390, clientHeight: 740, getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 110 }),
    addEventListener() {}, animate() {
      const a = { cancel() { this.cancelled = true; } };
      animations.push(a); return a;
    },
  };
  document.querySelector = () => node; document.querySelectorAll = () => [node];
  motion.matches = reduced;
  class Observer { observe() {} }
  runInNewContext(stars, {
    document, devicePixelRatio: 1, scrollY: 0, matchMedia: () => motion, navigator: { connection: { saveData } },
    addEventListener: events.addEventListener.bind(events), ResizeObserver: Observer, IntersectionObserver: Observer,
    sessionStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    performance: { now: () => 0, getEntriesByType: () => [{ type }] },
    location: new URL(path, 'https://a.test'), URLSearchParams, AbortController,
    requestAnimationFrame: (fn) => frames.push(fn),
  });
  return { animations, events, frame: (ms) => frames.splice(0).forEach((fn) => fn(ms)) };
}
test('a fresh landing animates once, and pressing a key immediately settles the hero', () => {
  const storage = new Map(), first = visit({ path: '/?utm_source=x', storage });
  assert.ok(first.animations.length);
  first.frame(350);
  first.events.dispatchEvent(new Event('keydown'));
  assert.ok(first.animations.every((a) => a.cancelled));
  assert.equal(visit({ storage }).animations.length, 0);
});
test('the entrance skips motion preferences, restores, filters and anchored links', () => {
  for (const options of [{ reduced: true }, { saveData: true }, { type: 'back_forward' }, { type: 'reload' }, { path: '/#worlds' }, { path: '/?top=hot' }, { path: '/?show=world' }])
    assert.equal(visit(options).animations.length, 0);
});
