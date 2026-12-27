// Opens every stop's map in a browser and reports labels that touch each other, the highlighted place or the panels on the map.
//   npm run build && node scripts/human/check-labels.mjs [--width 375] [--only stop-id,stop-id] [--shots folder]
// It reads what is really painted (it listens to the canvas), not what the engine thinks it placed. Needs Playwright, which
// is not a dependency of this repo: `npm i --no-save playwright` if `require('playwright')` fails.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('only')?.split(',');
const shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const SCREENS = [[1440, 900, 1], [1024, 768, 1], [375, 812, 2]].filter(([w]) => (arg('width') ? w === Number(arg('width')) : w !== 1024));

const index = JSON.parse(readFileSync(join(ROOT, 'public/data/human/index.json')));
const stops = index.chapters.flatMap((c) => {
  let map = c.map;
  return JSON.parse(readFileSync(join(ROOT, `public/data/human/chapters/${c.id}.json`))).stops.map((s) => { map = s.map ?? map; return { id: s.id, chapter: c.id, chart: s.kind === 'chart', map }; });
}).filter((s) => !s.chart && (!only || only.includes(s.id)));

/** Runs in the page: remembers the text and rings of the frame being drawn. A frame starts by filling the whole canvas. */
function listen() {
  const P = CanvasRenderingContext2D.prototype, seen = (window.__map = { text: [], rings: [] });
  const wrap = (name, f) => { const o = P[name]; P[name] = function (...a) { if (this.canvas.closest?.('.hs-map')) f.call(this, a); return o.apply(this, a); }; };
  wrap('fillRect', function (a) { if (a[0] === 0 && a[1] === 0) { seen.text = []; seen.rings = []; } });
  wrap('fillText', function ([t, x, y]) {
    const m = this.measureText(t), T = this.getTransform(), k = T.a / (window.devicePixelRatio || 1);
    const at = [T.e / T.a + x, T.f / T.d + y];
    if (this.globalAlpha > 0.05) seen.text.push({ t, alpha: this.globalAlpha, box: [at[0] - m.actualBoundingBoxLeft, at[1] - m.actualBoundingBoxAscent, at[0] + m.actualBoundingBoxRight, at[1] + m.actualBoundingBoxDescent].map((v) => v * k) });
  });
  // The ring around a highlighted city is the only circle 8 screen pixels wide.
  wrap('arc', function ([x, y, r]) { const T = this.getTransform(), d = window.devicePixelRatio || 1; if (Math.abs((r * T.a) / d - 8) < 0.01) seen.rings.push([(x * T.a + T.e) / d, (y * T.d + T.f) / d]); });
}

const server = await preview({ root: ROOT, preview: { port: 4190, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const found = [];
await Promise.all(SCREENS.flatMap(([w, h, dpr]) => [0, 1].map(async (half) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => found.push({ w, id: '(page)', kind: 'error', what: e.message }));
  await page.addInitScript(listen);
  const mine = stops.slice(half ? Math.ceil(stops.length / 2) : 0, half ? undefined : Math.ceil(stops.length / 2));
  let chapter = '';
  for (const s of mine) {
    await page.goto(`${base}#/human/${s.chapter}/${s.id}`);
    if (chapter !== s.chapter) { chapter = s.chapter; await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); }
    await page.waitForFunction((id) => document.querySelector('.hs-card.on')?.dataset.stop === id, s.id, { timeout: 5000 }).catch(() => found.push({ w, id: s.id, kind: 'error', what: 'did not become the active stop' }));
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => {
      const map = document.querySelector('.hs-map').getBoundingClientRect();
      const rel = (e) => { if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return [b.left - map.left, b.top - map.top, b.right - map.left, b.bottom - map.top]; };
      return { ...window.__map, size: [map.width, map.height], place: rel(document.querySelector('.hs-marker')), panels: [rel(document.querySelector('.hs-readout')), rel(document.querySelector('.hs-unit'))].filter(Boolean) };
    });
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const add = (kind, what) => found.push({ w, id: s.id, kind, what });
    const at = [...r.rings.map(([x, y]) => [x - 6, y - 6, x + 6, y + 6]), ...(r.place ? [[r.place[0] + 2, r.place[1] + 2, r.place[2] - 2, r.place[3] - 2]] : [])];
    r.text.forEach((a, i) => {
      r.text.slice(i + 1).forEach((b) => { if (hit(a.box, b.box)) add('touch', `${a.t} / ${b.t}`); if (a.t.toLowerCase() === b.t.toLowerCase() && (s.map.labels ?? []).filter((l) => l.text === a.t).length < 2) add('twice', a.t); });
      if (at.some((p) => hit(a.box, p))) add('place', a.t);
      if (r.panels.some((p) => hit(a.box, p))) add('panel', a.t);
    });
    for (const p of at) if (r.panels.some((o) => hit(p, o)) || p[0] < 0 || p[1] < 0 || p[2] > r.size[0] || p[3] > r.size[1]) add('hidden', 'a highlighted place is under a panel or off the map');
    // A ring needs a name beside it.
    if (r.place) { const [x0, y0, x1, y1] = r.place, near = [x0 - 24, y0 - 24, x1 + 24, y1 + 24]; if (!r.text.some((t) => hit(t.box, near))) add('nameless', 'the marked place has no name'); }
    const drawn = new Set(r.text.map((t) => t.t.toLowerCase().replace(/z/g, 's')));
    for (const t of [...(s.map.labels ?? []).map((l) => l.text), ...(s.map.highlight?.polities ?? [])]) if (!drawn.has(t.toLowerCase().replace(/z/g, 's'))) add('left out', t);
    if (shots) await page.locator('.hs-mapcol').screenshot({ path: join(shots, `${s.chapter}-${String(stops.indexOf(s)).padStart(3, '0')}-${s.id}-${w}.png`) });
  }
  await ctx.close();
})));
await browser.close();
await server.close();

for (const [w] of SCREENS) {
  const mine = found.filter((f) => f.w === w), n = (k) => mine.filter((f) => f.kind === k).length;
  console.log(`${w} px, ${stops.length} stops: ${n('touch')} labels touching, ${n('place')} on a highlighted place, ${n('panel')} under a panel, ${n('hidden')} highlighted places hidden, ${n('nameless')} without a name, ${n('twice')} names twice, ${n('left out')} asked for but left out${n('error') ? `, ${n('error')} errors` : ''}`);
  for (const f of mine) if (f.kind !== 'left out' || process.argv.includes('--all')) console.log(`  ${f.id}  ${f.kind}: ${f.what}`);
}
process.exit(found.some((f) => f.kind !== 'left out') ? 1 : 0);
