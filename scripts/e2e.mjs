#!/usr/bin/env node
/**
 * npm run test:e2e                       # run `npm run build` first; serves dist/ like GitHub Pages
 * SITE_URL=https://seojinseojin.github.io/little-break-arcade/ npm run test:e2e   # test the live site
 *
 * Real-browser checks (Playwright Chromium, desktop 1280x800 and phone 390x844 touch):
 * homepage + every card, thumbnails, detail pages + metadata, embedded play (game canvas inside the iframe),
 * search, category/tag filters, sorting, random, favourites + recently played persistence across reloads,
 * daily pick + picker, mobile menu, keyboard skip link, horizontal overflow, axe-core (no serious/critical).
 * Writes screenshots to test-results/e2e/.
 */
import { chromium } from '@playwright/test';
import { serve } from './static-server.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { games } = JSON.parse(readFileSync(join(root, 'src/data/games.json'), 'utf8'));
const out = join(root, 'test-results/e2e');
mkdirSync(out, { recursive: true });

let server;
let base = process.env.SITE_URL;
if (!base) {
  base = 'http://127.0.0.1:4411/little-break-arcade/';
  server = await serve(join(root, 'dist'), 4411);
}
const results = [];
const check = (name, cond, detail = '') => { results.push({ name, pass: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };
const gpu = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ args: gpu });

async function axe(page, label) {
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, target: v.nodes[0]?.target })));
  const bad = r.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  check(`axe: no serious/critical issues on ${label}`, bad.length === 0, bad.map((v) => `${v.id}×${v.n} ${JSON.stringify(v.target)}`).join('; ') || `${r.length} minor`);
}
const noOverflow = async (page, label) => {
  // On a mobile viewport the layout width grows to fit wide content, so compare with the real viewport width too.
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  const vw = page.viewportSize().width;
  check(`no horizontal overflow on ${label}`, r.sw <= vw + 1 && r.iw <= vw + 1, `scrollWidth ${r.sw}, innerWidth ${r.iw}, viewport ${vw}`);
};

for (const vp of [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'mobile', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
]) {
  const ctx = await browser.newContext({ viewport: vp.viewport, hasTouch: !!vp.hasTouch, isMobile: !!vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`${r.status()} ${r.url()}`); });
  const P = `[${vp.name}]`;

  // Home
  await page.goto(base, { waitUntil: 'networkidle' });
  check(`${P} home title`, (await page.title()).includes('Little Break Arcade'));
  const cards = await page.locator('#all-games .ticket').count();
  check(`${P} home lists every game`, cards === games.length, `${cards}/${games.length}`);
  await page.evaluate(async () => { for (const img of document.images) { img.loading = 'eager'; } window.scrollTo(0, document.body.scrollHeight); await new Promise((r) => setTimeout(r, 800)); window.scrollTo(0, 0); });
  await page.waitForTimeout(800);
  const brokenImgs = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
  check(`${P} every image on home loads`, brokenImgs.length === 0, brokenImgs.join(', '));
  check(`${P} daily pick rendered`, await page.locator('[data-daily-slot] a.mini').count() === 1);
  check(`${P} picker suggests a game`, await page.locator('[data-picker-result] a.mini').count() === 1);
  await page.locator('label.pick', { hasText: 'Wobbly physics' }).click();
  const physicsPick = await page.locator('[data-picker-result] strong').textContent();
  check(`${P} picker respects "Wobbly physics"`, ['Hamster Tower', 'Mochi Mountain'].includes(physicsPick?.trim() ?? ''), physicsPick ?? '');
  await page.screenshot({ path: join(out, `${vp.name}-home.png`) });
  await noOverflow(page, `${P} home`);
  if (vp.name === 'desktop') {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    check(`${P} first Tab reaches the skip link`, await page.evaluate(() => document.activeElement?.classList.contains('skip-link')));
  }
  await axe(page, `${P} home`);

  // Mobile menu
  if (vp.isMobile) {
    const nav = page.locator('#site-nav');
    check(`${P} nav collapsed behind the menu button`, !(await nav.isVisible()));
    await page.locator('[data-menu-toggle]').click();
    check(`${P} menu opens`, await nav.isVisible() && (await page.locator('[data-menu-toggle]').getAttribute('aria-expanded')) === 'true');
    await page.screenshot({ path: join(out, `${vp.name}-menu.png`) });
    await page.locator('#site-nav a', { hasText: 'About' }).click();
    await page.waitForURL(/about\/$/);
    check(`${P} menu link navigates`, page.url().endsWith('about/'));
  }

  // Favourites (persist across reload) + badge
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#all-games [data-fav="frog-feast"]').click();
  await page.locator('#all-games [data-fav="honeycomb"]').click();
  await page.reload({ waitUntil: 'networkidle' });
  check(`${P} favourite state persists after reload`, (await page.locator('#all-games [data-fav="frog-feast"]').getAttribute('aria-pressed')) === 'true');
  await page.goto(base + 'favorites/', { waitUntil: 'networkidle' });
  const favVisible = await page.locator('#fav-grid > li:visible').evaluateAll((els) => els.map((e) => e.dataset.slug));
  check(`${P} favourites page shows saved games, newest first`, JSON.stringify(favVisible) === JSON.stringify(['honeycomb', 'frog-feast']), favVisible.join(','));
  await page.locator('#fav-grid [data-fav="honeycomb"]').click();
  check(`${P} unsaving removes it from favourites`, (await page.locator('#fav-grid > li:visible').count()) === 1);
  await page.screenshot({ path: join(out, `${vp.name}-favorites.png`), fullPage: true });

  // All games: search, filters, sort
  await page.goto(base + 'games/', { waitUntil: 'networkidle' });
  const visible = () => page.locator('#game-list > li:visible').evaluateAll((els) => els.map((e) => e.dataset.slug));
  await page.locator('[data-q]').fill('otter');
  check(`${P} search "otter"`, JSON.stringify(await visible()) === '["sushi-otter"]', (await visible()).join(','));
  await page.locator('[data-q]').fill('cascades');
  check(`${P} search matches tags/descriptions`, (await visible()).length === 2, (await visible()).join(','));
  await page.locator('[data-q]').fill('zzzz');
  check(`${P} empty state shown`, await page.locator('[data-empty]').isVisible());
  await page.locator('[data-reset]').click();
  await page.locator('[data-cat="physics"]').click();
  check(`${P} category filter physics`, JSON.stringify((await visible()).sort()) === '["hamster-tower","mochi-mountain"]');
  check(`${P} filter state in URL`, page.url().includes('category=physics'));
  await page.locator('[data-cat=""]').click();
  await page.locator('[data-tag="levels"]').click();
  check(`${P} tag filter levels`, (await visible()).length === 3);
  await page.locator('[data-tag="levels"]').click();
  await page.selectOption('[data-sort]', 'az');
  check(`${P} A to Z sort`, (await visible())[0] === 'autumn-pantry' && (await visible()).at(-1) === 'sushi-otter');
  await page.selectOption('[data-sort]', 'recent');
  check(`${P} recently added sort`, (await visible()).at(-1) === 'autumn-pantry');
  await page.goto(base + 'games/?category=routing', { waitUntil: 'networkidle' });
  check(`${P} category from URL`, (await visible()).length === 4);
  await noOverflow(page, `${P} games`);
  await axe(page, `${P} games`);
  await page.locator('[data-random]').click();
  await page.waitForURL(/games\/[a-z-]+\/$/);
  check(`${P} random game opens a detail page`, /games\/[a-z-]+\/$/.test(page.url()));

  // Detail pages (every game) — metadata + content
  for (const g of games) {
    const res = await page.goto(base + `games/${g.slug}/`, { waitUntil: 'domcontentloaded' });
    const meta = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent?.trim(),
      canonical: document.querySelector('link[rel=canonical]')?.href,
      og: document.querySelector('meta[property="og:image"]')?.content,
      desc: document.querySelector('meta[name=description]')?.content,
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)['@type']),
      play: document.querySelector('a.btn-play')?.getAttribute('href'),
    }));
    const okMeta = res.ok() && meta.h1 === g.title && meta.canonical?.endsWith(`/games/${g.slug}/`) && meta.og?.endsWith(`/og/${g.slug}.jpg`) && meta.desc?.length > 50 && meta.ld.includes('VideoGame') && meta.play;
    check(`${P} detail page ${g.slug}`, okMeta, okMeta ? '' : JSON.stringify(meta));
  }
  await page.goto(base + 'games/duck-traffic/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(out, `${vp.name}-detail.png`), fullPage: true });
  await noOverflow(page, `${P} detail`);
  await axe(page, `${P} detail`);

  // Launch + recently played + embedded game actually running
  await page.locator('a.btn-play', { hasText: 'Play now' }).click();
  await page.waitForURL(/play\/duck-traffic\/$/);
  const frame = page.frameLocator('iframe');
  await frame.locator('canvas').first().waitFor({ timeout: 30000 });
  check(`${P} embedded game renders a canvas`, true);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `${vp.name}-player.png`) });
  check(`${P} full-screen button available`, vp.isMobile ? true : await page.locator('[data-fullscreen]').isVisible());
  await page.goto(base, { waitUntil: 'networkidle' });
  const recent = await page.locator('#recent a.mini strong').allTextContents();
  check(`${P} recently played shelf shows the launched game`, recent[0] === 'Duck Traffic', recent.join(','));

  // Surprise me
  await page.locator('.hero [data-surprise]').click();
  await page.waitForURL(/games\/[a-z-]+\/$/);
  check(`${P} Surprise me picks a game`, /games\/[a-z-]+\/$/.test(page.url()) && !page.url().includes('duck-traffic'));

  // 404 + about
  const nf = await page.goto(base + 'no-such-page/');
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('no-such-page') && !/status of 404/.test(e)));
  check(`${P} unknown page returns the 404 page`, nf.status() === 404 && (await page.locator('h1').textContent())?.includes('wandered off'));
  await page.goto(base + 'about/', { waitUntil: 'networkidle' });
  await axe(page, `${P} about`);
  await noOverflow(page, `${P} about`);
  for (const path of ['categories/', 'favorites/', 'play/honeycomb/']) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    await noOverflow(page, `${P} ${path}`);
  }
  await page.goto(base + 'categories/', { waitUntil: 'networkidle' });
  await axe(page, `${P} categories`);
  await page.goto(base + 'favorites/', { waitUntil: 'networkidle' });
  await axe(page, `${P} favorites`);

  check(`${P} no console errors or failed requests`, errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}

// Every embedded game loads inside the player (desktop)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
for (const g of games.filter((x) => x.embed)) {
  await page.goto(base + `play/${g.slug}/`, { waitUntil: 'domcontentloaded' });
  const src = await page.locator('iframe').getAttribute('src');
  let canvas = false;
  try { await page.frameLocator('iframe').locator('canvas').first().waitFor({ timeout: 30000 }); canvas = true; } catch {}
  check(`player embeds ${g.slug} from its own deployment`, src === g.playUrl && canvas, src);
}
await ctx.close();

await browser.close();
server?.close();
const failed = results.filter((r) => !r.pass);
writeFileSync(join(out, 'report.json'), JSON.stringify({ base, at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed against ${base}`);
process.exit(failed.length ? 1 : 0);
