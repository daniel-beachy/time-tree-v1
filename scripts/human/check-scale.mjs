// Opens the long scroll (#/human/to-scale) and measures it: is every stop where its date says, at one constant scale?
//   npm run build && npm run check:scale [-- --shots folder]
// Needs Playwright, like check-labels.mjs.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const i = process.argv.indexOf('--shots'), shots = i > 0 ? process.argv[i + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

// The dates and checks come from the content files, not from what the page was built with.
const read = (p) => JSON.parse(readFileSync(join(ROOT, p)));
const content = new Map(read('content/human/chapters.json').flatMap((c) => read(`content/human/stops/${String(c.n).padStart(2, '0')}-${c.id}.json`)).map((s) => [s.id, s]));
const START = -298000, NOW = new Date().getFullYear(), FARMING = content.get('fertile-crescent').year;

const server = await preview({ root: ROOT, preview: { port: 4191, strictPort: false }, logLevel: 'error' });
const url = server.resolvedUrls.local[0] + '#/human/to-scale';
const browser = await chromium.launch();
const bad = [], timing = [];
await Promise.all([[1440, 900, 1, 'no-preference'], [1024, 768, 1, 'no-preference'], [375, 812, 2, 'no-preference'], [375, 812, 2, 'reduce']].map(async ([w, h, dpr, motion]) => {
  const tag = `${w}${motion === 'reduce' ? '-reduced' : ''}`;
  const ok = (test, what) => { if (!test) bad.push(`${tag}: ${what}`); };
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: motion, hasTouch: w < 500, isMobile: w < 500 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok(false, `error: ${e.message}`));
  page.on('console', (m) => ok(m.type() !== 'error', `console: ${m.text()}`));
  await page.goto(url.replace('/to-scale', ''));
  const link = await page.locator('.hs-long-link').boundingBox();
  ok(link.x >= 0 && link.x + link.width <= w - 16, 'the link on the landing page runs off the side');
  await page.goto(url);
  await page.waitForSelector('.hs-long-track a.s0');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}-${tag}.png`) });
  await shot('0-start');

  const m = await page.evaluate(() => {
    const t = document.querySelector('.hs-long-track'), T = t.getBoundingClientRect();
    const rows = [...t.querySelectorAll('li')].map((li) => { const a = li.querySelector('a'), b = a.getBoundingClientRect(); return { id: a.dataset.stop, y: li.getBoundingClientRect().top - T.top, shown: getComputedStyle(a).visibility === 'visible', box: [b.left, b.top, b.right, b.bottom] }; });
    const names = [...t.querySelectorAll('.hs-long-tick')].filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => { const b = e.getBoundingClientRect(); return { id: e.textContent, box: [b.left, b.top, b.right, b.bottom] }; });
    return { height: T.height, rows, names, wide: document.documentElement.scrollWidth };
  });
  const at = (y) => ((y - START) / (NOW - START)) * m.height;
  ok(Math.abs(m.height / h - (NOW - START) / 10000) < 0.01, `the line is ${m.height / h} screens tall`);
  ok(m.wide <= w, `page is ${m.wide} px wide`);
  for (const r of m.rows) {
    const s = content.get(r.id);
    ok(s?.checked, `${r.id} is on the line but not checked`);
    ok(Math.abs(r.y - at(s.year)) < 1, `${r.id} is ${(r.y - at(s.year)).toFixed(1)} px off its date`);
  }
  const seen = [...m.rows.filter((r) => r.shown), ...m.names];
  seen.forEach((a, n) => {
    ok(a.box[0] >= 0 && a.box[2] <= w, `${a.id} runs off the side`);
    seen.slice(n + 1).forEach((b) => ok(!(a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]), `${a.id} touches ${b.id}`));
  });
  const fromEnd = (m.height - at(FARMING)) / h;
  ok(Math.abs(fromEnd - (NOW - FARMING) / 10000) < 0.01, `farming is ${fromEnd} screens from the end`);

  // Scroll by hand to a few dates and read the marker.
  const now = () => page.textContent('.hs-long-now b');
  const top = await page.evaluate(() => document.querySelector('.hs-long-track').getBoundingClientRect().top + scrollY);
  for (const [y, want] of [[-198000, '200,000 years ago'], [-9500, '9,500 BCE'], [1500, '1500'], [NOW, 'today']]) {
    await page.evaluate((v) => scrollTo(0, v), top + at(y) - h / 2);
    await page.waitForTimeout(120);
    ok((await now()) === want, `marker says ${await now()} at ${want}`);
    await shot(`1-${want.replace(/\W+/g, '-')}`);
  }
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(120); await shot('3-end');
  ok(await page.evaluate(() => { const b = document.querySelector('.hs-long-bar').getBoundingClientRect().top; return [...document.querySelectorAll('.hs-long-track a')].every((a) => getComputedStyle(a).visibility !== 'visible' || a.getBoundingClientRect().bottom <= b); }), 'the bar covers a name at the end of the line');

  // The skip link, then out to a stop and back.
  await page.evaluate(() => scrollTo(0, innerHeight * 5)); await page.waitForTimeout(120); await shot('2-empty');
  await page.click('.hs-long-bar .btn'); await page.waitForTimeout(150);
  ok((await now()) === '9,500 BCE', `skipping to farming lands on ${await now()}`);
  ok(await page.evaluate(() => document.activeElement?.dataset.stop === 'fertile-crescent'), 'skipping does not move the keyboard to farming');
  await page.evaluate(() => document.querySelector('[data-stop="ice-age-peak"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(150);
  await page.click('[data-stop="ice-age-peak"]');
  await page.waitForSelector('.hs-chapter'); await page.waitForTimeout(800);
  await page.goBack();
  if (!(await page.waitForSelector('.hs-long-track a.s0').catch(() => null))) { ok(false, `Back goes to ${page.url()}`); return ctx.close(); }
  await page.waitForTimeout(500);
  ok((await now()) === '27,000 years ago' || (await now()) === '26,000 years ago', `Back lands on ${await now()} instead of the ice age`);

  timing.push([tag, ctx, page, top + at(-140000)]);
  console.log(`${tag}: ${(m.height / h).toFixed(2)} screens, ${m.rows.length} stops, ${m.rows.filter((r) => r.shown).length} named`);
}));

// Smoothness: 120 wheel-sized steps at 4x CPU slowdown. One screen at a time, so they don't slow each other down.
for (const [tag, ctx, page, from] of timing) {
  await page.bringToFront();
  await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async (y) => {
    const gaps = []; let last = 0;
    for (let k = 0; k < 120; k++) { scrollTo(0, y + k * 120); const t = await new Promise(requestAnimationFrame); if (last) gaps.push(t - last); last = t; }
    return gaps.sort((p, q) => p - q);
  }, from);
  console.log(`${tag}: scrolling at 4x slowdown, median ${ms[60].toFixed(0)} ms a frame, slowest tenth ${ms[107].toFixed(0)} ms`);
  await ctx.close();
}
await browser.close();
await server.close();
bad.forEach((b) => console.log('  ' + b));
console.log(bad.length ? `${bad.length} problems` : 'The scale holds.');
process.exit(bad.length ? 1 : 0);
