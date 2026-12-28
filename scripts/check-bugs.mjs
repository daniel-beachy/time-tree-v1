// One check for each bug in docs/bugs-found.md, so that they stay fixed. Each failed before its fix.
//   npm run build && npm run check:bugs [-- --only 4,13] [--root folder-with-dist] [--shots folder] [--fonts]
// Needs Playwright, like scripts/check-tree-pages.mjs. Other sites are never asked: TimeTree, iNaturalist and
// Wikipedia are played by `net` below, which can be slow or fail. --fonts lets the real fonts load.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
const { chromium } = createRequire(import.meta.url)('playwright');
const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const only = arg('only')?.split(',').map(Number);
const shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({ root: arg('root') ?? here, preview: { port: 4193, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();

// ── the other sites ─────────────────────────────────────────────────────────────────────────────
const { nodes } = JSON.parse(readFileSync(join(here, 'public/data/tree.json'), 'utf8'));
const species = JSON.parse(readFileSync(join(here, 'public/data/species.json'), 'utf8'));
const idOf = (sci) => species.find((s) => s.sci === sci).id;
/** What TimeTree would answer for a bird that branches off the chicken's line in the pheasant family. */
const timeline = (() => {
  const out = [];
  let i = species.find((s) => s.sci === 'Gallus gallus').node;
  while (nodes[i].n !== 'Phasianidae') i = nodes[i].p;
  for (; i >= 0; i = nodes[i].p) {
    const n = nodes[i];
    out.push({ ncbi_id: n.x, name: { scientific: n.n || 'unnamed', common: '' }, level: n.v, rank: n.r || 'unknown', branch: { ci_low: n.lo, ci_high: n.hi, summary_age: n.s, adjusted_age: n.a }, studies: [] });
  }
  return out;
})();
const LIVE = {
  'Lophophorus impejanus': { taxon: 9040001, common: 'himalayan Monal', iconic: 'Aves' },
  'Rosa canina': { taxon: 74635, common: null, iconic: 'Plantae' },
};
const MONAL = 'Lophophorus%20impejanus';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** `net` is changed by a test while it runs: ms of delay, or 'fail'. */
async function playNet(ctx, net) {
  await ctx.route((u) => !u.href.startsWith(base), async (route) => {
    const url = decodeURIComponent(route.request().url());
    const json = async (how, body) => {
      if (how === 'fail') return route.abort();
      if (how) await wait(how);
      return route.fulfill({ json: body, headers: { 'Access-Control-Allow-Origin': '*' } }).catch(() => {});
    };
    if (url.includes('timetree-proxy')) {
      const name = Object.keys(LIVE).find((n) => url.includes(n));
      return json(net.timetree, !name ? { message: 'not found' } : url.includes('/taxon/') ? { taxon_id: LIVE[name].taxon, scientific_name: name } : timeline);
    }
    if (url.includes('api.inaturalist.org')) {
      const q = new URL(route.request().url()).searchParams.get('q').toLowerCase();
      const hits = Object.entries(LIVE).filter(([n, l]) => n.toLowerCase().includes(q) || l.common?.toLowerCase().includes(q));
      return json(typeof net.inat === 'function' ? net.inat(q) : net.inat, { results: hits.map(([name, l]) => ({ id: l.taxon, name, rank: 'species', preferred_common_name: l.common ?? undefined, iconic_taxon_name: l.iconic })) });
    }
    if (url.includes('wikipedia.org/api')) {
      const title = url.split('/summary/')[1];
      return json(typeof net.wiki === 'function' ? net.wiki(title) : net.wiki, { type: 'standard', title, extract: `Text about ${title}.` });
    }
    if (process.argv.includes('--fonts') && /fonts\.g/.test(url)) return route.continue();
    return route.abort();
  });
}

// ── helpers ─────────────────────────────────────────────────────────────────────────────────────
const boxes = (page, sel) => page.$$eval(sel, (els) => els.map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, x0: b.left, x1: b.right, y0: b.top, y1: b.bottom }; }).filter((b) => b.x1 > b.x0));
const overlaps = (list, others = list) => list.flatMap((a, i) => others.slice(others === list ? i + 1 : 0)
  .filter((b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2).map((b) => `"${a.t}" and "${b.t}"`));
const pickFrom = async (page, box, text, option = 0) => { await box.locator('input').fill(text); await box.locator('.picker-opt', { hasText: new RegExp(text, 'i') }).nth(option).click(); };
const pairs = JSON.parse(`[["Homo sapiens","Agaricus bisporus"],["Gallus gallus","Alligator mississippiensis"],["Elephas maximus","Trichechus manatus"],["Homo sapiens","Pan troglodytes"],["Homo sapiens","Escherichia coli"]]`).map((p) => p.map(idOf));

const shows = (loc) => loc.first().waitFor().then(() => true, () => false);

// ── one test per bug ────────────────────────────────────────────────────────────────────────────
const WIDE = [1440, 900], PHONE = [375, 812], TABLET = [1024, 768];
const tests = {
  1: { at: [WIDE, PHONE], async run(page, ok) {
    for (const [a, b] of pairs) {
      await page.goto(`${base}#/relate/${a}/${b}`);
      for (const mode of ['Stretched', 'Linear']) {
        await page.locator('.timestrip .seg button', { hasText: mode }).click();
        const t = await boxes(page, '.ts-tick'), hit = overlaps(t);
        ok(!hit.length, `${mode} dates overlap on ${a}/${b}: ${hit[0]}`);
        ok(t.length >= 4 && t.some((x) => x.t === 'now'), `${mode} has only ${t.length} dates, or no "now"`);
      }
    }
  } },
  2: { at: [WIDE, TABLET, PHONE], async run(page, ok) {
    const steps = [];
    await page.goto(`${base}#/tours`);
    await page.waitForSelector('.tour-tile');
    for (const h of await page.$$eval('.tour-tile', (els) => els.map((e) => e.getAttribute('href')))) {
      await page.goto(base + h);
      const n = await page.locator('.tour-progress a').count();
      for (let i = 1; i <= n; i++) steps.push(`${h}/${i}`);
    }
    steps.push('#/build', `#/build?ids=${['Dictyostelium discoideum', 'Homo sapiens', 'Methanocaldococcus jannaschii', 'Bacteroides thetaiotaomicron', 'Gallus gallus'].map((s) => species.find((x) => x.sci === s)?.id).filter(Boolean)}`);
    for (const s of steps) {
      await page.goto(base + s);
      await page.waitForSelector('.dated-tree svg');
      await page.waitForTimeout(60);
      const svg = (await boxes(page, '.dated-tree svg'))[0];
      const cut = (await boxes(page, '.dated-tree svg text')).filter((b) => b.x0 < svg.x0 - 0.5 || b.x1 > svg.x1 + 0.5);
      ok(!cut.length, `${s}: ${cut.length} cut off, first "${cut[0]?.t}"`);
      const leaves = overlaps(await boxes(page, '.dtr-leaf text'));
      ok(!leaves.length, `${s}: names overlap: ${leaves[0]}`);
      const forks = overlaps(await boxes(page, '.dtr-node text'));
      ok(!forks.length, `${s}: dates overlap: ${forks[0]}`);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${s}: the page scrolls sideways`);
    }
    if (page.viewportSize().width === 1440) {
      await page.goto(`${base}#/tours/dinosaurs/2`);
      await page.waitForTimeout(100);
      const said = (await page.locator('.dtr-node text').allTextContents()).join(' | ');
      ok(/243 Mya/.test(said) && /Crocodiles & birds \(and dinosaurs\)/.test(said), `the highlighted fork says only ${said}`);
    }
  } },
  3: { at: [WIDE, PHONE], async run(page, ok) {
    const go = async (what, click) => {
      await page.goto('about:blank'); await page.goto(`${base}#/relate/9606/9685`);
      await page.waitForSelector('.next-steps');
      await click();
      await page.waitForFunction(() => !location.hash.endsWith('/9606/9685'));
      await page.waitForTimeout(250);
      ok((await page.evaluate(() => scrollY)) < 5, `${what} leaves the page ${await page.evaluate(() => Math.round(scrollY))} px down`);
    };
    await go('Random pair', () => page.click('text=Random pair'));
    await go('a relative', () => page.locator('.section', { hasText: 'Who else descends' }).locator('a.chip').first().click());
    await go('Compare those two', async () => { await page.locator('.mq-opt').first().click(); await page.click('text=Compare those two'); });
    // Going back is not a new choice: the browser keeps the place it had.
    await page.goBack();
    await page.waitForTimeout(400);
    ok((await page.evaluate(() => scrollY)) > 200, 'Back goes to the top as well');
  } },
  4: { at: [WIDE], async run(page, ok, net) {
    net.timetree = 1200;
    await page.goto(`${base}#/build?ids=9606,${MONAL}`);
    await page.waitForTimeout(200);
    await page.click('text=🐒 Primates');
    await page.waitForTimeout(1600);
    ok(!/monal/i.test(await page.innerText('.build-chips')), 'Build a Tree: the monal replaces the primates');
    const fresh = async (h) => { await page.goto('about:blank'); await page.goto(base + h); };
    await fresh(`#/time/${MONAL}`);
    await page.waitForSelector('.dt-controls .picker');
    await page.evaluate((h) => { location.hash = h; }, '#/time/6645');
    await page.waitForTimeout(1600);
    ok(/octopus/i.test(await page.innerText('.dt-head')), 'Deep Time: the monal replaces the octopus');
    await fresh(`#/quiz?with=${MONAL}`);
    await page.waitForTimeout(150);
    await page.evaluate((h) => { location.hash = h; }, '#/quiz?with=6645');
    await page.waitForTimeout(1600);
    ok(/octopus/i.test(await page.innerText('.quiz-focus')), 'Quiz: the monal replaces the octopus');
    // The search box: a late answer to an earlier search.
    net.timetree = 0; net.inat = (q) => (q.includes('monal') ? 1200 : 0);
    await fresh('#/relate');
    const first = page.locator('.pick-row .picker').first();
    await first.locator('input').fill('himalayan monal');
    await page.waitForTimeout(400);
    await first.locator('input').fill('octopus');
    await page.waitForTimeout(1500);
    ok(!/monal/i.test(await first.innerText()), 'Search: the monal is added to the octopus results');
    // A pick that is still loading, and another pick after it.
    net.timetree = 1200; net.inat = 0;
    await fresh('#/relate/9606/9685');
    const second = page.locator('.pick-row .picker').nth(1);
    await second.locator('.picker-value').click();
    await pickFrom(page, second, 'himalayan monal');
    await pickFrom(page, second, 'octopus');
    await page.waitForTimeout(1600);
    ok(/9606\/6645$/.test(page.url()), `Species box: the address ends at ${page.url().split('#')[1]}`);
    // A pick in one box must not undo one made in the other meanwhile.
    await fresh('#/relate/9606/9685');
    await first.locator('.picker-value').click();
    await pickFrom(page, first, 'himalayan monal');
    await second.locator('.picker-value').click();
    await pickFrom(page, second, 'octopus');
    await page.waitForTimeout(1600);
    ok(/Lophophorus%20impejanus\/6645$/.test(page.url()), `Two boxes: the address ends at ${page.url().split('#')[1]}`);
    // Build a Tree: a new start drops a pick that is still loading, and quick edits don't undo each other.
    await fresh('#/build?ids=9606,9685');
    await pickFrom(page, page.locator('.build-add'), 'himalayan monal');
    await page.click('text=🐒 Primates');
    await page.waitForTimeout(1600);
    ok((await page.locator('.build-chip').count()) === 7 && !/Loph/.test(page.url()), 'Build a Tree: a late pick joins the preset chosen after it');
    await fresh(`#/build?ids=9606,9685,${MONAL}`);
    for (const [name, id] of [['octopus', 6645], ['chicken', 9031]]) { await pickFrom(page, page.locator('.build-add'), name); ok(page.url().includes(id), `Build a Tree: no ${name}`); }
    ok(/9606,9685,Loph.*,6645,9031/.test(decodeURIComponent(page.url())), `Build a Tree: quick picks leave ${page.url().split('ids=')[1]}`);
    await page.waitForTimeout(1500);
    // A pick on a page the visitor has left.
    await fresh('#/build?ids=9606,9685');
    await pickFrom(page, page.locator('.build-add'), 'himalayan monal');
    await page.click('.nav >> text=Tours');
    await page.waitForTimeout(1600);
    ok(page.url().endsWith('#/tours'), 'a late answer takes the visitor back to a page they left');
    net.timetree = 0; net.wiki = (t) => (/human/i.test(t) ? 1200 : 0);
    const node = (id) => species.find((s) => s.id === id).node;
    await fresh(`#/explore/0?sel=${node(9606)}`);
    await page.waitForSelector('.ex-panel h2');
    await page.evaluate((h) => { location.hash = h; }, `#/explore/0?sel=${node(6645)}`);
    await page.waitForTimeout(1600);
    ok(/Text about/.test(await page.innerText('.ex-panel')) && !/Text about human/i.test(await page.innerText('.ex-panel')), 'Tree of Life: the octopus has the text about humans');
  } },
  5: { at: [WIDE, PHONE], async run(page, ok) {
    await page.goto(`${base}#/explore/5485`); // Agaricus, with one species
    await page.waitForSelector('.ex-legend');
    const text = await page.innerText('.explore');
    ok(!/Center = 1 million years ago/.test(text), 'the date in the middle is made up');
    ok((await page.locator('.leaf').count()) >= 2, 'the tree has one dot');
    const view = page.viewportSize(), dots = await boxes(page, '.leaf');
    ok(dots.every((d) => d.x0 > 0 && d.x1 < view.width && d.y0 > 0 && d.y1 < view.height), 'part of the small tree is off the screen');
    ok(/button mushroom/i.test(text), 'nothing says which species the group is');
  } },
  6: { at: [WIDE], async run(page, ok, net) {
    await page.goto(`${base}#/quiz?with=Nonsense%20beast`);
    await page.waitForSelector('.quiz');
    await page.waitForTimeout(900);
    let t = await page.innerText('.quiz');
    ok(!/Try enabling more/.test(t) && /Nonsense beast/.test(t), 'Quiz: an unknown species is blamed on the question types');
    net.timetree = 1500;
    await page.goto(`${base}#/quiz?with=${MONAL}`);
    await page.waitForTimeout(500);
    t = await page.innerText('.quiz');
    ok(/loading/i.test(t) && !/Try enabling more/.test(t), 'Quiz: nothing says a species is loading');
    await page.waitForTimeout(1500);
    ok(/monal/i.test(await page.innerText('.quiz-focus')), 'Quiz: the monal never comes');
    net.timetree = 'fail';
    await page.goto('about:blank');
    await page.goto(`${base}#/build?ids=9606,9685,${MONAL}`);
    ok(await shows(page.locator('.build-panel', { hasText: 'Lophophorus impejanus' })), 'Build a Tree: nothing says the third species is missing');
    await pickFrom(page, page.locator('.build-add'), 'octopus');
    await page.waitForTimeout(300);
    ok(/Lophophorus/.test(page.url()) && /6645/.test(page.url()), 'Build a Tree: the missing species is dropped from the address');
    net.timetree = 0;
    await page.click('.build-panel button >> text=Try again');
    await page.waitForTimeout(900);
    ok((await page.locator('.build-chip').count()) === 4 && !/Try again/.test(await page.innerText('.build-panel')), 'Build a Tree: trying again does not bring it back');
    await page.goto('about:blank');
    await page.goto(`${base}#/relate/9606/9685`);
    await page.waitForSelector('.relate-result');
    await page.evaluate(() => { location.hash = '#/relate/9606/Nonsense%20beast'; });
    await page.waitForTimeout(500);
    ok((await page.locator('.relate .error').count()) && !(await page.locator('.relate-result').count()), 'Relate: the old result stays under the error');
    ok(/Human/.test(await page.locator('.pick-row').innerText()), 'Relate: the human is gone too');
    await page.evaluate(() => { location.hash = '#/relate/9606/99999999'; });
    await page.waitForTimeout(300);
    ok(/99999999/.test(await page.locator('.relate .error').innerText().catch(() => '')), 'Relate: an unknown number is not mentioned');
    await page.evaluate(() => { location.hash = '#/time/Nonsense%20beast'; });
    await page.waitForTimeout(500);
    ok(/Nonsense beast/.test(await page.innerText('.dt-head')), 'Deep Time: shows another species without a word');
  } },
  7: { at: [[375, 812], [412, 915], [375, 667], [844, 390], [1440, 900]], async run(page, ok) {
    await page.goto(`${base}#/human/becoming-human`);
    await page.waitForSelector('[data-stop]');
    const { height } = page.viewportSize();
    await page.evaluate(() => scrollBy(0, 1500));
    await page.waitForTimeout(300);
    const open = async () => { await page.click('.hs-mapcol .hs-scale-bar'); await page.waitForSelector('.hs-scale-pop'); };
    await open();
    const head = (await boxes(page, '.topbar'))[0];
    const top = Math.max(0, head.y1), box = (await boxes(page, '.hs-scale-pop'))[0], x = (await boxes(page, '.hs-scale-pop .btn'))[0];
    ok(box.y0 >= top - 1 && box.y1 <= height + 1, `the panel runs from ${Math.round(box.y0)} to ${Math.round(box.y1)} on a screen of ${height}, under a header of ${Math.round(top)}`);
    ok(x.y0 >= top - 1, 'the Close button is off the screen');
    await page.locator('.hs-scale-pop li').last().scrollIntoViewIfNeeded();
    ok((await boxes(page, '.hs-scale-pop li')).at(-1).y1 <= height, 'the last chapter cannot be reached');
    await page.keyboard.press('Escape');
    ok(!(await page.locator('.hs-scale-pop').count()), 'Escape does not close it');
    if (await page.locator('.hs-scale-pop').count()) return;
    await open();
    await page.mouse.click(12, top + 30);
    ok(!(await page.locator('.hs-scale-pop').count()), 'a tap elsewhere does not close it');
  } },
  8: { at: [WIDE], async run(page, ok) {
    for (const h of ['#/build', '#/tours/mammals/1']) {
      await page.goto(base + h);
      const link = await page.locator('.dtr-leaf a', { hasText: 'Human' }).first().getAttribute('href');
      ok(!/9606\/9606/.test(link) && /relate\/9606\/\d+/.test(link), `${h}: Human leads to ${link}`);
    }
  } },
  9: { at: [WIDE], async run(page, ok, net) {
    await page.goto(`${base}#/relate`);
    const box = page.locator('.pick-row .picker').first();
    await box.locator('input').fill('qwertyzz');
    await page.waitForTimeout(800);
    ok(/nothing|no /i.test(await box.innerText()) && !/Searching/.test(await box.innerText()), 'a search without results never ends');
    net.inat = 'fail';
    await box.locator('input').fill('qwertyzzz');
    await page.waitForTimeout(800);
    ok(/reach|connection/i.test(await box.innerText()), 'a failed search never ends');
    net.inat = 0;
    await page.route(/api\.inaturalist/, (r) => r.fulfill({ status: 429, json: { error: 'busy' }, headers: { 'Access-Control-Allow-Origin': '*' } }));
    await box.locator('input').fill('qwertyyy');
    await page.waitForTimeout(800);
    ok(/reach|connection/i.test(await box.innerText()), 'a refused search says that nothing was found');
    await page.unroute(/api\.inaturalist/);
    net.inat = 1500;
    await box.locator('input').fill('qwertyzzzz');
    await page.waitForTimeout(500);
    ok(/Searching/.test(await box.innerText()), 'a running search is not shown');
    await page.goto(`${base}#/build?ids=9606,9685`);
    await page.locator('.build-add input').fill('homo sapiens');
    await page.waitForTimeout(200);
    ok(/Already here: Human/.test(await page.innerText('.build-add')), 'a species that is in the tree is said not to exist');
  } },
  10: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/relate/9031/8496`);
    ok(!/lived in the age of dinosaurs/.test(await page.innerText('.facts')), '243 million years is called the age of dinosaurs');
    await page.goto(`${base}#/relate/9606/9615`).catch(() => {});
    await page.goto(`${base}#/relate/9606/${idOf('Canis lupus')}`);
    await page.waitForSelector('.facts');
    ok(/age of dinosaurs/.test(await page.innerText('.facts')), 'human and dog no longer in the age of dinosaurs');
  } },
  11: { at: [WIDE], async run(page, ok) {
    for (const h of ['9606/562', '9188/37610', '9733/9739']) {
      await page.goto(`${base}#/relate/${h}`);
      await page.waitForSelector('.ci');
      const t = await page.innerText('.ci');
      ok(!/\b0 studies/.test(t) && !/0k ya/.test(t), `${h} says "${t}"`);
    }
    ok(/between 0 and 15\.1 Mya/.test(await page.innerText('.ci')), 'the range of orca and dolphin does not start at 0');
    await page.goto(`${base}#/relate/9188/37610`);
    await page.waitForSelector('.ci');
    ok(!/its studies/i.test(await page.innerText('.ci')), 'it speaks of studies, and says there are none');
    await page.goto(`${base}#/explore?sel=1442`);
    await page.waitForSelector('.ex-panel h2');
    ok(!/\b0 studies/.test(await page.innerText('.ex-panel')), 'the Tree of Life panel says "0 studies"');
  } },
  12: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/relate/9544/9555`);
    await page.waitForSelector('.ci');
    const t = await page.innerText('.ci');
    ok(!/Likely between/.test(t) && /10 Mya/.test(t) && /fit/.test(t), `Relate says "${t}"`);
    await page.goto(`${base}#/quiz?with=9544,9555`);
    await page.click('text=Lock in my guess');
    ok(/fit/.test(await page.innerText('.q-explain')), 'the quiz gives a date outside its range without a word');
    await page.goto(`${base}#/explore?sel=${(() => { const up = (i) => { const s = []; for (; i >= 0; i = nodes[i].p) s.push(i); return s; }; const a = up(species.find((s) => s.id === 9544).node); return up(species.find((s) => s.id === 9555).node).find((i) => a.includes(i)); })()}`);
    await page.waitForSelector('.ex-panel h2');
    ok(/fit/.test(await page.innerText('.ex-panel')), 'the Tree of Life panel does the same');
    await page.goto(`${base}#/build?ids=9544,9555`);
    await page.locator('.dtr-node').first().hover();
    ok(/fit/.test(await page.innerText('.dtr-tip')), 'the pop-up on a fork does the same');
    // A date inside its range keeps the plain sentence.
    await page.goto(`${base}#/relate/9606/9598`);
    ok(/Likely between/.test(await page.innerText('.ci')), 'an ordinary range lost its sentence');
  } },
  13: { at: [WIDE], async run(page, ok, net) {
    const inside = (sel) => page.evaluate((s) => !!document.activeElement?.closest(s), sel);
    await page.goto(`${base}#/relate/9606/9685`);
    const why = page.locator('.ci .explain-link');
    await why.click();
    ok(await inside('.modal'), 'the focus stays behind the explainer');
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); ok(await inside('.modal'), `Tab ${i + 1} leaves the explainer`); }
    await page.keyboard.press('Shift+Tab');
    ok(await inside('.modal'), 'Shift+Tab leaves the explainer');
    await page.keyboard.press('Escape');
    ok(!(await page.locator('.modal').count()) && await why.evaluate((e) => e === document.activeElement), 'closing it does not give the focus back');
    // The species box
    await page.goto('about:blank'); await page.goto(`${base}#/relate`);
    const box = page.locator('.pick-row .picker').first();
    await box.locator('input').fill('octopus');
    const n = await box.locator('.picker-opt').count();
    for (let i = 0; i <= n; i++) await page.keyboard.press('Tab');
    ok(!(await inside('.picker-menu')) && !(await page.locator('.picker-menu').count()), 'the list stays open when the focus has left it');
    await box.locator('input').fill('octopus');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    ok(!(await page.locator('.picker-menu').count()), 'Escape on a result does not close the list');
    net.inat = 600;
    await box.locator('input').fill('impejanus');
    await page.keyboard.press('ArrowDown');
    await box.locator('.picker-opt').first().waitFor();
    ok(await box.locator('.picker-opt.hi').count(), 'no result is highlighted after an early arrow key');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    ok(/impejanus/.test(page.url()), 'Enter does nothing after an early arrow key');
    // The drawer in Human Story
    await page.goto(`${base}#/human/becoming-human/early-ventures?d=1`);
    await page.waitForSelector('.hs-deep');
    await page.waitForTimeout(200);
    await page.keyboard.press('Shift+Tab');
    ok(await inside('.hs-deep'), 'Shift+Tab leaves the Go deeper drawer');
    await page.keyboard.press('Tab');
    ok(await inside('.hs-deep'), 'Tab leaves the Go deeper drawer');
  } },
  14: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/tours/whales/3`);
    await page.waitForSelector('.tour-text');
    for (const mod of ['Alt', 'Control', 'Meta', 'Shift']) {
      // Straight to the page, so that the browser's own shortcut is not what moves it.
      await page.evaluate((m) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, [`${m}Key`]: true })), { Alt: 'alt', Control: 'ctrl', Meta: 'meta', Shift: 'shift' }[mod]);
      await page.waitForTimeout(50);
      ok(page.url().endsWith('/whales/3'), `${mod} + Left goes to another step`);
      await page.evaluate(() => { location.hash = '#/tours/whales/3'; });
      await page.waitForTimeout(50);
    }
    await page.click('.tour-tree .explain-link');
    await page.keyboard.press('ArrowRight');
    ok(await page.locator('.modal').count() && page.url().endsWith('/whales/3'), 'an arrow key changes the step behind an open explainer');
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(50);
    ok(page.url().endsWith('/whales/2'), 'the plain arrow keys no longer work');
  } },
  15: { at: [WIDE, TABLET, PHONE], async run(page, ok) {
    for (const h of ['9783/9778', '9031/8496', '9606/5341', '9606/562', '9606/9598', '9606/6645', `${idOf('Balaenoptera musculus')}/${idOf('Hippopotamus amphibius')}`, `${idOf('Dictyostelium discoideum')}/${idOf('Danaus plexippus')}`]) {
      await page.goto(`${base}#/relate/${h}`);
      await page.waitForSelector('.lineage svg');
      await page.waitForTimeout(60);
      const names = await boxes(page, '.lp-leaf'), events = await boxes(page, '.lp-event'), groups = await boxes(page, '.lp-node'), svg = (await boxes(page, '.lineage svg'))[0];
      const hit = [...overlaps(names), ...overlaps(events), ...overlaps(events, groups), ...overlaps(names, events)];
      ok(!hit.length, `${h}: ${hit.length} overlaps, first ${hit[0]}`);
      // Every dotted line says what it is: all but "today" have a label, whole or as an icon.
      const lines = await page.locator('.lineage svg g > line').count();
      ok(events.length - 1 === lines, `${h}: ${lines - events.length + 1} events have no label`);
      const out = [...names, ...events].filter((b) => b.x0 < svg.x0 || b.x1 > svg.x1);
      ok(!out.length, `${h}: "${out[0]?.t}" runs off the edge`);
    }
  } },
  16: { at: [WIDE], async run(page, ok, net, ctx) {
    await page.goto(base);
    await page.waitForSelector('.home');
    await ctx.setOffline(true);
    await page.click('.nav >> text=Quiz');
    await page.waitForTimeout(700);
    ok(await page.locator('.topbar').count(), 'the page is gone after losing the connection');
    ok(/connection|offline/i.test(await page.innerText('body').catch(() => '')), 'nothing says the connection is the problem');
    await page.click('.nav >> text=Relate').catch(() => {});
    ok(await page.locator('.relate').waitFor({ timeout: 2000 }).then(() => true, () => false), 'the pages that were loaded no longer open');
    await ctx.setOffline(false);
    await page.click('.nav >> text=Quiz').catch(() => {});
    await page.waitForTimeout(300);
    if (!(await page.locator('.quiz').count())) await page.click('text=Try again').catch(() => {});
    ok(await page.locator('.quiz').waitFor().then(() => true, () => false), 'the section does not open when the connection is back');
    // The tree data fails once.
    let fail = true;
    const p2 = await ctx.newPage();
    p2.setDefaultTimeout(3000);
    await p2.route('**/data/tree.json', (r) => (fail ? r.abort() : r.continue()));
    await p2.route('**/data/studies.json', (r) => (fail ? r.abort() : r.continue()));
    await p2.goto(`${base}#/relate/9606/9685`);
    await p2.waitForSelector('.error');
    fail = false;
    await p2.click('text=Try again').catch(() => {});
    ok(await p2.locator('.relate-result').waitFor().then(() => true, () => false), 'the tree data stays missing');
    await p2.close();
    const p3 = await ctx.newPage();
    p3.setDefaultTimeout(3000);
    fail = true;
    await p3.route('**/data/studies.json', (r) => (fail ? r.abort() : r.continue()));
    await p3.goto(`${base}#/relate/9606/9685`);
    await p3.click('.expert-toggle');
    await p3.waitForTimeout(400);
    ok(!(await p3.locator('.expert .spinner').count()) && /Couldn.t load/.test(await p3.innerText('.expert')), 'For scientists spins without end');
    fail = false;
    await p3.click('.expert >> text=Try again').catch(() => {});
    ok(await p3.locator('.studies tr').first().waitFor().then(() => true, () => false), 'the studies stay missing');
    await p3.close();
  } },
  17: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/relate/50%/9606`);
    ok(await page.locator('.topbar').waitFor({ timeout: 2000 }).then(() => true, () => false), 'a stray % gives an empty page');
    await page.waitForTimeout(500);
    ok(/Human/.test(await page.innerText('.pick-row').catch(() => '')), 'the other species is lost');
    await page.goto('about:blank');
    await page.goto(`${base}#/explore/1.5`);
    ok(await shows(page.locator('.ex-svg')), '#/explore/1.5 does not open');
  } },
  18: { at: [WIDE, PHONE], async run(page, ok) {
    let fail = true;
    await page.route('**/data/human/series.json', (r) => (fail ? r.abort() : r.continue()));
    await page.goto(`${base}#/human/modern-world/living-longer`);
    ok(await page.locator('.hs-chartpanel', { hasText: 'load the data' }).waitFor().then(() => true, () => false), 'an empty panel covers the map');
    fail = false;
    await page.click('.hs-stage >> text=Try again').catch(() => {});
    ok(await page.locator('.hs-chartpanel svg').first().waitFor().then(() => true, () => false), 'the chart stays missing');
  } },
  19: { at: [WIDE], async run(page, ok, net) {
    const lede = async (sp, want) => {
      await page.goto('about:blank');
      await page.goto(`${base}#/time/${sp}`);
      await page.waitForTimeout(500);
      const t = await page.innerText('.dt-head p');
      ok(t.includes(want), `says "${t.match(/moment (the .*? lineage)/)?.[1]}"`);
    };
    await lede(idOf('Papilio machaon'), 'the Old World swallowtail lineage');
    await lede(MONAL, 'the Himalayan Monal lineage');
    await lede('9606', 'the human lineage');
    await lede(idOf('Turdus migratorius'), 'the American robin lineage');
    net.inat = 'fail';
    await lede('Rosa%20canina', 'the Rosa canina lineage');
  } },
  20: { at: [WIDE, PHONE], async run(page, ok, net, ctx) {
    await page.goto(`${base}#/build`);
    await page.waitForSelector('.dated-tree svg');
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('.build-toolbar >> text=SVG')]);
    const svg = readFileSync(await d.path(), 'utf8');
    const p = await ctx.newPage();
    await p.setContent(svg.replace(/^<\?xml.*?\?>/, ''));
    const all = await boxes(p, 'svg text'), credit = all.filter((b) => /TimeTree 5/.test(b.t)), whole = (await boxes(p, 'svg'))[0], back = (await boxes(p, 'svg rect'))[0];
    const hit = overlaps(credit, all.filter((b) => !credit.includes(b)));
    ok(credit.length === 1 && !hit.length, `the credit runs through ${hit.length} labels: ${hit[0]}`);
    ok(credit[0].y1 <= whole.y1 + 1 && back.y1 >= whole.y1 - 1, 'the picture is too short for the credit or its background');
    await p.close();
    const [png] = await Promise.all([page.waitForEvent('download'), page.click('.build-toolbar >> text=PNG')]);
    const head = readFileSync(await png.path());
    ok(Math.abs(head.readUInt32BE(20) / 2 - (whole.y1 - whole.y0)) < 2, 'the PNG has another height than the SVG');
  } },
  21: { at: [WIDE, PHONE], async run(page, ok) {
    await page.goto(`${base}#/explore`);
    await page.waitForSelector('.ex-svg');
    const { width, height } = page.viewportSize();
    const at = () => page.$eval('.ex-svg > g', (g) => { const m = g.transform.baseVal.consolidate().matrix; return [m.a, m.e, m.f]; });
    const start = await at();
    await page.mouse.move(width * 0.3, height * 0.45);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(30); }
    const [k] = await at();
    ok(k > start[0] * 1.5, 'the wheel does not zoom');
    await page.setViewportSize({ width, height: height - 50 });
    await page.waitForTimeout(400);
    ok(Math.abs((await at())[0] - k) < 0.01, 'the zoom is lost when the window changes height');
    await page.click('text=Reset view');
    await page.waitForTimeout(900);
    const reset = await at();
    ok(Math.abs(reset[0] - 1) < 0.01, 'Reset view does not work');
    // A flight to a species ends there, also when the window changes on the way or after its panel is closed.
    await page.locator('.ex-search input').fill('octopus');
    await page.locator('.picker-opt').first().click();
    await page.waitForTimeout(250);
    await page.setViewportSize({ width, height: height - 90 });
    await page.waitForTimeout(900);
    const [there] = await at();
    await page.click('.ex-panel .modal-x');
    await page.setViewportSize({ width, height: height - 60 });
    await page.waitForTimeout(400);
    ok(there > 2.4 && Math.abs((await at())[0] - there) < 0.01, `the flight to a species ends at ${there.toFixed(2)}, and at ${(await at())[0].toFixed(2)} after closing its panel`);
    await page.click('text=Reset view');
    await page.waitForTimeout(900);
    // A view nobody moved still follows the window.
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const again = await at();
    ok(again.every((v, i) => Math.abs(v - start[i]) < 1), 'the untouched view is no longer centred after a change of size');
  } },
  22: { at: [WIDE, PHONE], async run(page, ok) {
    for (const h of ['30538/9844', '176014/13146', '9606/9685', '9544/9555']) {
      await page.goto('about:blank'); await page.goto(`${base}#/relate/${h}`);
      await page.click('.expert-toggle');
      await page.waitForSelector('.histo-l');
      const [l] = await boxes(page, '.histo-l'), [svg] = await boxes(page, '.histo svg');
      ok(l.x1 <= svg.x1 + 0.5 && l.x0 >= svg.x0 - 0.5, `${h}: "${l.t}" runs off the chart`);
    }
  } },
  23: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/human/settling-down`);
    await page.waitForSelector('.hs-map canvas');
    await page.waitForTimeout(600);
    await page.mouse.move(400, 450);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(40); }
    ok(await page.locator('.hs-reset').waitFor().then(() => true, () => false), 'no Reset view after zooming');
    await page.waitForTimeout(300); // the wheel has come to rest
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.waitForTimeout(500);
    ok(!(await page.locator('.hs-reset').count()), 'Reset view stays when there is nothing to reset');
  } },
  24: { at: [WIDE], async run(page, ok) {
    await page.goto(`${base}#/relate/9606/9685`);
    await page.waitForSelector('.next-steps');
    // The first two numbers are the same, which picked the same species twice.
    await page.evaluate(() => { const real = Math.random; let n = 0; Math.random = () => (n++ < 2 ? 0.3 : real()); });
    await page.click('text=Random pair');
    await page.waitForTimeout(300);
    const [a, b] = page.url().split('/').slice(-2);
    ok(a !== b && await page.locator('.relate-result').count(), `the pair is ${a} and ${b}`);
  } },
  25: { at: [WIDE, PHONE, [320, 640]], async run(page, ok) {
    await page.addInitScript(() => localStorage.setItem('deeproots:scale', '"linear"'));
    await page.goto(`${base}#/time`);
    await page.waitForSelector('.dt-item');
    await page.waitForTimeout(500);
    const ticks = await page.$$eval('.dt-tick', (els) => els.map((e) => [e.textContent, parseFloat(e.style.top)]));
    const px = ((ticks.find((t) => t[0] === '4 Bya')[1] - ticks.find((t) => t[0] === 'today')[1]) / 4000) * 0.3;
    const said = await page.innerText('.human-door');
    ok(/less than half a pixel/.test(said) ? px < 0.5 : /about a pixel/.test(said) && px < 1.1, `300,000 years take ${px.toFixed(2)} px, and the page says "${said.match(/take up [^.]*/)?.[0]}"`);
  } },
};

// ── run ─────────────────────────────────────────────────────────────────────────────────────────
const jobs = Object.entries(tests).filter(([id]) => !only || only.includes(+id)).flatMap(([id, t]) => t.at.map((size) => ({ id, run: t.run, size })));
const bad = [];
await Promise.all(Array.from({ length: Math.max(4, Math.min(8, cpus().length * 2)) }, async () => {
  for (let job; (job = jobs.shift());) {
    const { id, run, size: [width, height] } = job;
    const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
    const net = { timetree: 0, inat: 0, wiki: 0 };
    await playNet(ctx, net);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('deeproots:quizKinds', '["when"]'); });
    const ok = (test, what) => { if (!test) bad.push([+id, `Bug ${id} (${width} px): ${what}`]); };
    page.on('pageerror', (e) => ok(false, `error: ${e.message}`));
    await run(page, ok, net, ctx).catch((e) => ok(false, e.message.split('\n').slice(0, 2).join(' ')));
    if (shots) await page.screenshot({ path: join(shots, `bug-${id}-${width}.png`) }).catch(() => {});
    await ctx.close();
  }
}));
await browser.close();
await server.close();
bad.sort((a, b) => a[0] - b[0]).forEach((b) => console.log('  ' + b[1]));
console.log(bad.length ? `${bad.length} problems` : `None of the bugs in docs/bugs-found.md is back (${only?.length ?? Object.keys(tests).length} checks)`);
process.exit(bad.length ? 1 : 0);
