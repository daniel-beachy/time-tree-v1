// Clicks through the Tree of Life pages where bugs were found before, and checks that they stay fixed.
//   npm run build && npm run check:tree [-- --shots folder]
// Needs Playwright, like scripts/human/check-labels.mjs. The network is off, so only the built data is used.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({ root: arg('root') ?? join(dirname(fileURLToPath(import.meta.url)), '..'), preview: { port: 4192, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const bad = [];
const OCTOPUS = 'Octopus vulgaris', MOREL = 39407, TRUFFLE = 39416; // the split of those two has no published range

const tests = {
  async 'Relate keeps the second species when it is picked first'(page, ok) {
    await page.goto(`${base}#/relate`);
    const second = page.locator('.pick-row .picker').nth(1);
    await second.locator('input').fill(OCTOPUS);
    await page.locator('.picker-opt').first().click();
    await page.waitForTimeout(500);
    ok(!(await page.locator('.relate .error').count()), 'an error shows');
    ok((await second.innerText()).includes(OCTOPUS), 'the octopus is gone from its box');
    await page.locator('.pick-row .picker').first().locator('input').fill('Homo sapiens');
    await page.locator('.picker-opt').first().click();
    await page.waitForTimeout(400);
    ok(/relate\/9606\/6645/.test(page.url()), `the address is ${page.url()}`);
  },
  async 'Build a Tree opens on a preset, and Clear empties it'(page, ok) {
    await page.goto(`${base}#/build`);
    await page.waitForSelector('.build-chip');
    ok((await page.locator('.build-chip').count()) === 7, 'a first visit does not show the preset');
    await page.click('text=✕ Clear');
    await page.waitForTimeout(400);
    ok((await page.locator('.build-chip').count()) === 0, 'species come back after Clear');
    ok(await page.getByText('Add at least two species').count(), 'no hint on the empty tree');
    // Removing the last one by hand is the same thing.
    await page.goto(`${base}#/build?ids=9606`);
    await page.click('[aria-label="Remove Human"]');
    await page.waitForTimeout(400);
    ok((await page.locator('.build-chip').count()) === 0, 'species come back after removing the last one');
    await page.locator('.build-add input').fill(OCTOPUS);
    await page.locator('.picker-opt').first().click();
    await page.waitForTimeout(400);
    ok((await page.locator('.build-chip').count()) === 1, 'nothing can be added to an emptied tree');
  },
  async 'A split without a published range shows none'(page, ok) {
    await page.goto(`${base}#/build?ids=${MOREL},${TRUFFLE}`);
    await page.locator('.dtr-node').first().hover();
    ok(!/0k ya/.test(await page.innerText('.dtr-tip')), 'the pop-up on the fork shows "0k ya–0k ya"');
    await page.goto(`${base}#/quiz?with=${MOREL},${TRUFFLE}`);
    await page.click('text=Lock in my guess');
    const said = await page.innerText('.q-explain');
    ok(!/0k ya|range/.test(said), `the quiz says "${said.split('\n')[0]}"`);
    ok(!(await page.locator('.when-ci').count()), 'the quiz draws a range');
    // One with a range keeps it.
    await page.goto(`${base}#/quiz?with=9606,9598`);
    await page.waitForTimeout(300);
    await page.click('text=Lock in my guess');
    ok(/95% range/.test(await page.innerText('.q-explain')), 'the range is gone where there is one');
  },
  async 'A species without a photo still opens'(page, ok) {
    for (const [sci, name] of [['Ichthyophis bannanicus', 'Banna caecilian'], ['Mola mola', 'Ocean sunfish']]) {
      await page.goto(`${base}#/relate/${encodeURIComponent(sci)}/9606`);
      ok(await page.locator('.relate', { hasText: name }).waitFor().then(() => true, () => false), `${name} does not open`);
    }
  },
};

await Promise.all(Object.entries(tests).flatMap(([name, run]) => [[1440, 900], [375, 812]].map(async ([w, h]) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => { localStorage.setItem('deeproots:quizKinds', '["when"]'); });
  const ok = (test, what) => { if (!test) bad.push(`${name} (${w} px): ${what}`); };
  page.on('pageerror', (e) => ok(false, `error: ${e.message}`));
  await run(page, ok).catch((e) => ok(false, e.message.split('\n')[0]));
  if (shots) await page.screenshot({ path: join(shots, `${name.slice(0, 24).replace(/\W+/g, '-')}-${w}.png`) });
  await ctx.close();
})));
await browser.close();
await server.close();
bad.forEach((b) => console.log('  ' + b));
console.log(bad.length ? `${bad.length} problems` : `Tree pages OK: ${Object.keys(tests).length} checks at 1440 and 375 px`);
process.exit(bad.length ? 1 : 0);
