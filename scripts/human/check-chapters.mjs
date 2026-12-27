// Reads the whole Human Story the way a visitor would, chapter by chapter, and reports what is off.
//   npm run build && npm run check:chapters [-- --width 375] [--only chapter-id,chapter-id] [--shots folder]
// For every chapter: scrolling reaches every stop in order, the address, date and map follow, every link to a stop lands on it,
// deep dives open and close, pictures load, chart labels fit, nothing runs off the side, no errors. Also the size budgets and
// the sources page. Labels and highlighted places on the maps are check-labels.mjs's job. Needs Playwright, like that script.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { preview } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
const shots = arg('shots'), only = arg('only')?.split(',');
if (shots) mkdirSync(shots, { recursive: true });
const SCREENS = [[1440, 900], [1024, 768], [375, 812]].filter(([w]) => (arg('width') ? w === Number(arg('width')) : w !== 1024));
const FIRST_RENDER = 400_000, ALL_DATA = 4_000_000; // plan section 4, "Performance and accessibility"

const read = (p) => JSON.parse(readFileSync(join(ROOT, p)));
const allChapters = read('content/human/chapters.json').map((c) => ({ ...c, stops: read(`content/human/stops/${String(c.n).padStart(2, '0')}-${c.id}.json`) }));
const chapters = allChapters.filter((c) => !only || only.includes(c.id));

const server = await preview({ root: ROOT, preview: { port: 4193, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const bad = [], rows = [];

/** Runs in the page: a fingerprint of the painted map, to tell whether it changed. */
const fingerprint = () => {
  const c = document.querySelector('.hs-map canvas'), s = document.createElement('canvas');
  s.width = 48; s.height = 32;
  const g = s.getContext('2d', { willReadFrequently: true });
  g.drawImage(c, 0, 0, 48, 32);
  return [...g.getImageData(0, 0, 48, 32).data].filter((_, i) => i % 4 === 0);
};
const differ = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 3 ? 1 : 0), 0);
const active = () => document.querySelector('.hs-card.on')?.dataset.stop ?? null;

async function open(w, h, ok, reduced, skip) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch: w < 500, isMobile: w < 500 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => ok(false, `error: ${e.message}`));
  if (skip) await page.route(skip, (r) => r.abort());
  page.on('console', (m) => ok(m.type() !== 'error' || skip?.test(m.location().url), `console: ${m.text()}`));
  page.on('response', (r) => ok(!r.url().startsWith(base) || r.status() < 400, `${r.status()} for ${r.url()}`));
  return page;
}

/**
 * What has arrived by the time a chapter can be read (its cards and its first map), on a 10 Mbit/s line, by the browser's
 * own clock. The finer map, terrain and pictures follow. Fonts from Google are left out: text shows without them.
 */
async function firstRender(c) {
  const ok = (test, what) => { if (!test) bad.push(`${c.id} (first render): ${what}`); };
  const page = await open(1440, 900, ok, true);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1_250_000, uploadThroughput: 1_250_000 });
  await page.goto(`${base}#/human/${c.id}`);
  await page.waitForFunction((id) => ['land-110m', `chapters/${id}`].every((n) => performance.getEntriesByType('resource').some((r) => r.name.includes(n) && r.responseEnd > 0)), c.id);
  const files = await page.evaluate((id) => {
    const all = performance.getEntriesByType('resource'), end = (n) => all.find((r) => r.name.includes(n)).responseEnd;
    const ready = Math.max(end('land-110m'), end(`chapters/${id}`));
    return all.filter((r) => r.name.startsWith(location.origin) && r.responseEnd <= ready).map((r) => new URL(r.name).pathname);
  }, c.id);
  await page.context().close();
  // GitHub Pages sends text compressed; the preview server does not, so the files are compressed here.
  const zipped = (f) => gzipSync(readFileSync(join(ROOT, 'dist', f))).length;
  c.first = files.reduce((t, f) => t + zipped(f), zipped('index.html'));
  ok(c.first < FIRST_RENDER, `${Math.round(c.first / 1000)} KB`);
}

async function chapterAt(c, w, h) {
  const tag = `${c.id} (${w} px)`;
  const ok = (test, what) => { if (!test) bad.push(`${tag}: ${what}`); };
  const row = { chapter: c.n, w, stops: c.stops.length, first: c.first, deep: 0, pictures: 0, maps: 0 };
  rows.push(row);
  let page = await open(w, h, ok, true);

  await page.goto(`${base}#/human/${c.id}`);
  await page.waitForSelector('.hs-card[data-stop]');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
  if (shots) await page.screenshot({ path: join(shots, `${c.n}-0-intro-${w}.png`) });

  // Scroll down from the top in small steps.
  const seen = [];
  let map = c.map, print = await page.evaluate(fingerprint);
  const end = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < end; y += 160) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const id = await page.evaluate(active);
    if (!id || id === seen.at(-1)) continue;
    seen.push(id);
    const s = c.stops.find((x) => x.id === id);
    await page.waitForTimeout(260);
    const now = await page.evaluate(() => ({
      hash: location.hash, wide: document.documentElement.scrollWidth, readout: document.querySelector('.hs-readout-main').textContent,
      when: document.querySelector('.hs-card.on .hs-when span').textContent, chart: document.querySelector('.hs-chartpanel.on') != null,
      pic: document.querySelector('.hs-card.on img')?.complete ? document.querySelector('.hs-card.on img').naturalWidth : null,
    }));
    ok(now.hash === `#/human/${c.id}/${id}`, `at ${id} the address says ${now.hash}`);
    ok(now.readout === now.when, `at ${id} the map says "${now.readout}" and the card "${now.when}"`);
    ok(now.wide <= w, `at ${id} the page is ${now.wide} px wide`);
    ok(now.chart === (s.kind === 'chart'), `at ${id} the chart is ${now.chart ? '' : 'not '}showing`);
    if (s.image) {
      const wide = await page.locator('.hs-card.on img').evaluate((i) => i.decode().then(() => i.naturalWidth, () => 0));
      ok(wide === s.image.width, `the picture of ${id} did not load`);
      row.pictures++;
    }
    if (s.kind === 'chart') {
      const labels = await page.evaluate(() => {
        const svg = document.querySelector('.hs-chartpanel svg').getBoundingClientRect();
        return [...document.querySelectorAll('.hs-chartpanel svg text')].map((t) => { const b = t.getBoundingClientRect(); return { t: t.textContent, x0: b.left - svg.left, x1: b.right - svg.left, y0: b.top, y1: b.bottom, over: b.right > svg.right + 0.5 || b.left < svg.left - 0.5 }; });
      });
      for (const l of labels) ok(!l.over, `on the chart of ${id}, "${l.t}" is cut off`);
      labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 + 2 < b.y1 && b.y0 + 2 < a.y1), `on the chart of ${id}, "${a.t}" touches "${b.t}"`)));
    } else if (s.map) {
      const p = await page.evaluate(fingerprint);
      if (JSON.stringify(s.map) !== JSON.stringify(map)) { ok(differ(p, print) > 0, `the map did not change at ${id}`); row.maps++; }
      print = p; map = s.map;
    }
    if (shots) await page.screenshot({ path: join(shots, `${c.n}-${String(seen.length).padStart(2, '0')}-${id}-${w}.png`) });
  }
  ok(seen.join() === c.stops.map((s) => s.id).join(), `scrolling showed ${seen.join(', ') || 'nothing'}`);
  await page.context().close();

  // Every link to a stop, opened cold in its own page.
  // Pictures, terrain, water and the fine coast are left out: they take most of the time and have no say in where a link lands.
  page = await open(w, h, ok, false, /\.webp$|land-50m|rivers|lakes/);
  for (const s of c.stops) {
    await page.goto('about:blank');
    await page.goto(`${base}#/human/${c.id}/${s.id}${s.deep ? '?d=1' : ''}`);
    await page.waitForFunction((id) => document.querySelector('.hs-card.on')?.dataset.stop === id, s.id).catch(() => ok(false, `the link to ${s.id} does not land on it`));
    const at = await page.evaluate((id) => {
      const card = document.querySelector(`[data-stop="${id}"]`), h2 = card.querySelector('h2').getBoundingClientRect(), panel = document.querySelector('.hs-mapcol').getBoundingClientRect();
      const under = panel.width > innerWidth * 0.9 ? panel.bottom : 0;
      return { top: h2.top - under, bottom: innerHeight - h2.bottom, hash: location.hash };
    }, s.id);
    ok(at.top >= 0 && at.bottom >= 0, `the link to ${s.id} leaves its title off screen`);
    ok(at.hash === `#/human/${c.id}/${s.id}${s.deep ? '?d=1' : ''}`, `the link to ${s.id} turns into ${at.hash}`);
    if (!s.deep) continue;
    row.deep++;
    const drawer = page.getByRole('dialog', { name: s.title });
    if (!await drawer.waitFor().then(() => true, () => false)) { ok(false, `the deep dive of ${s.id} does not open from its link`); continue; }
    ok((await drawer.locator('h3').count()) >= 5, `the deep dive of ${s.id} is incomplete`);
    ok(await drawer.evaluate((e) => e.scrollWidth <= e.clientWidth), `the deep dive of ${s.id} runs off the side`);
    // Another stop's address closes it.
    const other = c.stops.find((x) => x.id !== s.id);
    await page.evaluate((h) => { location.hash = h; }, `#/human/${c.id}/${other.id}`);
    await page.waitForFunction((id) => document.querySelector('.hs-card.on')?.dataset.stop === id, other.id).catch(() => ok(false, `going from ${s.id} to ${other.id} by its address does not move there`));
    ok(!(await page.locator('.hs-deep').count()), `the deep dive of ${s.id} stays open at another stop`);
    // The same address again opens it again, and Escape closes it.
    await page.evaluate((h) => { location.hash = h; }, `#/human/${c.id}/${s.id}?d=1`);
    if (!await drawer.waitFor().then(() => true, () => false)) { ok(false, `the deep dive of ${s.id} does not open a second time`); continue; }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    ok(!(await page.locator('.hs-deep').count()), `Escape does not close the deep dive of ${s.id}`);
    ok(!page.url().includes('d=1'), `the address still asks for the deep dive of ${s.id} after it closed`);
  }
  // The chapter's own number goes back to its top.
  await page.evaluate((n) => { [...document.querySelectorAll('.hs-rail a')].find((a) => a.textContent === n).click(); }, String(c.n));
  await page.waitForTimeout(150);
  ok((await page.evaluate(() => scrollY)) === 0 && (await page.evaluate(active)) === null, `the chapter's own number does not go to its top`);
  await page.context().close();
}

async function others(w, h) {
  const ok = (test, what) => { if (!test) bad.push(`other pages (${w} px): ${what}`); };
  const page = await open(w, h, ok, true);
  await page.goto(`${base}#/human`);
  await page.waitForSelector('.hs-chap');
  ok((await page.locator('.hs-chap').count()) === 9 && !(await page.locator('.hs-soon').count()), 'the landing page does not show nine finished chapters');
  await page.click('.hs-landing a:text("Sources & method")');
  await page.waitForSelector('.hs-doc');
  const cited = new Set(allChapters.flatMap((c) => c.stops.flatMap((s) => s.sources)));
  for (const d of await page.locator('.hs-doc-list').all()) await d.evaluate((e) => { e.open = true; });
  const links = new Set(await page.locator('.hs-doc-list ol a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))));
  for (const s of read('content/human/sources.json')) if (cited.has(s.id)) ok(links.has(s.url), `the sources page leaves out ${s.id}`);
  const pics = allChapters.flatMap((c) => c.stops.filter((s) => s.image));
  ok((await page.locator('.hs-doc-list ul li').count()) === pics.length, 'the sources page does not credit every picture');
  ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= w, 'the sources page runs off the side');
  ok((await page.evaluate(() => scrollY)) === 0, 'the sources page does not start at its top');
  await page.context().close();
}

const jobs = SCREENS.flatMap(([w, h]) => [...chapters.map((c) => () => chapterAt(c, w, h).catch((e) => bad.push(`${c.id} (${w} px): stopped: ${e.message.split('\n')[0]}`))), () => others(w, h).catch((e) => bad.push(`other pages (${w} px): stopped: ${e.message.split('\n')[0]}`))]);
const first = [...chapters];
await Promise.all([0, 1, 2].map(async () => { for (let c; (c = first.shift());) await firstRender(c).catch((e) => bad.push(`${c.id} (first render): stopped: ${e.message.split('\n')[0]}`)); }));
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) await j(); }));
await browser.close();
await server.close();

const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((t, f) => t + (f.isDirectory() ? size(join(d, f.name)) : statSync(join(d, f.name)).size), 0);
const data = size(join(ROOT, 'public/data/human'));
if (data > ALL_DATA) bad.push(`all human data is ${(data / 1e6).toFixed(2)} MB`);
rows.sort((a, b) => b.w - a.w || a.chapter - b.chapter);
console.log('width  chapter  stops  map changes  deep dives  pictures  KB before first render (gzip)');
for (const r of rows) console.log(`${String(r.w).padStart(5)}  ${String(r.chapter).padStart(7)}  ${String(r.stops).padStart(5)}  ${String(r.maps).padStart(11)}  ${String(r.deep).padStart(10)}  ${String(r.pictures).padStart(8)}  ${String(Math.round(r.first / 1000)).padStart(8)}`);
console.log(`Human data: ${(data / 1e6).toFixed(2)} MB`);
[...new Set(bad)].forEach((b) => console.log('  ' + b));
console.log(bad.length ? `${new Set(bad).size} problems` : 'Human Story OK');
process.exit(bad.length ? 1 : 0);
