/**
 * Capture real gameplay screenshots from the LIVE deployments.
 *   npm run capture                 # every game in src/data/games.json that has a route
 *   npm run capture -- duck-traffic # one game
 * Each route in scripts/capture/routes/<slug>.mjs drives real input (mouse on desktop, touch on a phone
 * viewport) and calls shot(label). Raw PNGs land in captures/raw/<slug>/ (git-ignored); pick frames in
 * catalog/curated.json ("screenshots") and run `npm run images` to produce the optimized WebP set.
 * A route-less game is opened, clicked once in the middle, and captured after a short wait.
 * Results (checks, console errors) go to captures/capture-report.json.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const games = JSON.parse(readFileSync(join(root, 'src/data/games.json'), 'utf8')).games;
const only = process.argv.slice(2);
const list = games.filter((g) => !only.length || only.includes(g.slug));
const args = process.platform === 'darwin'
  ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args });
const viewports = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: false, isMobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
];
const reportPath = join(root, 'captures/capture-report.json');
const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')) : {};
for (const g of list) {
  const routeFile = join(root, 'scripts/capture/routes', `${g.slug}.mjs`);
  const route = existsSync(routeFile) ? (await import(pathToFileURL(routeFile).href)).play : null;
  const out = join(root, 'captures/raw', g.slug);
  mkdirSync(out, { recursive: true });
  report[g.slug] = { url: g.playUrl, at: new Date().toISOString(), runs: [] };
  for (const vp of viewports) {
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.deviceScaleFactor, hasTouch: vp.hasTouch, isMobile: vp.isMobile, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    const run = { viewport: vp.name, checks: [], errors: [], shots: [] };
    page.on('console', (m) => { if (m.type() === 'error') run.errors.push(m.text()); });
    page.on('pageerror', (e) => run.errors.push(e.message));
    const shot = async (label) => { const p = join(out, `${vp.name}-${label}.png`); await page.screenshot({ path: p }); run.shots.push(`${vp.name}-${label}.png`); };
    const check = (name, cond, detail = '') => { run.checks.push({ name, pass: !!cond, detail }); };
    const state = () => page.evaluate(() => window.__game.state());
    try {
      if (route) await route({ page, base: g.playUrl, vp, shot, check, state, mobile: vp.hasTouch });
      else { await page.goto(g.playUrl); await page.waitForTimeout(4000); await page.mouse.click(vp.viewport.width / 2, vp.viewport.height / 2); await page.waitForTimeout(2000); await shot('generic'); }
    } catch (e) { run.exception = String(e?.message || e).slice(0, 400); await shot('failure').catch(() => {}); }
    const passed = run.checks.filter((c) => c.pass).length;
    console.log(`${g.slug} [${vp.name}] checks ${passed}/${run.checks.length} shots ${run.shots.length} errors ${run.errors.length}${run.exception ? ' EXCEPTION ' + run.exception.slice(0, 120) : ''}`);
    report[g.slug].runs.push(run);
    await ctx.close();
  }
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
}
await browser.close();
