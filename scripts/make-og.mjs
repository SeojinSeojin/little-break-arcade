#!/usr/bin/env node
/**
 * npm run og
 * Renders 1200x630 social preview images with Playwright from real screenshots
 * (public/images/games/<slug>/thumb-master.jpg, made by `npm run images`):
 *   public/og/<slug>.jpg  one per game
 *   public/og/arcade.jpg  the arcade itself (a row of game tickets)
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { games } = JSON.parse(readFileSync(join(root, 'src/data/games.json'), 'utf8'));
const site = JSON.parse(readFileSync(join(root, 'src/data/site.json'), 'utf8'));
const f = (p) => pathToFileURL(join(root, p)).href;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const master = (slug) => join(root, 'public/images/games', slug, 'thumb-master.jpg');
mkdirSync(join(root, 'public/og'), { recursive: true });

const css = `
@font-face { font-family: B; src: url(${f('node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')}); font-weight: 200 800; }
@font-face { font-family: A; src: url(${f('node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-400-normal.woff2')}); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: #f7eedc; font-family: A; color: #2f2a22; overflow: hidden; }
.mark { display: flex; align-items: center; gap: 12px; font: 780 30px/1 B; letter-spacing: -0.02em; }
.mark b { font-weight: 500; color: #46663f; }
.stub { width: 52px; transform: rotate(-6deg); }
`;
const stub = `<svg class="stub" viewBox="0 0 44 32"><path d="M4 3h36a2 2 0 0 1 2 2v7a4 4 0 0 0 0 8v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a4 4 0 0 0 0-8V5a2 2 0 0 1 2-2z" fill="#E0782F"/><path d="M30 6v20" stroke="#FFFBF3" stroke-width="1.6" stroke-dasharray="2.2 2.4"/><path d="M10.5 21.5c0-6.5 4.6-10.6 11.5-11-.3 6.8-4.5 11.3-11.5 11zm0 0 6.5-6.5" fill="#46663F" stroke="#FFFBF3" stroke-width="1.3" stroke-linejoin="round"/></svg>`;

function gameHTML(g) {
  return `<!doctype html><html><head><style>${css}
  .shot { position: absolute; left: 44px; top: 44px; width: 700px; padding: 12px; background: ${g.accent}; border-radius: 22px; box-shadow: 0 18px 40px -22px rgba(60,40,10,.7); transform: rotate(-1.5deg); }
  .shot img { display: block; width: 100%; aspect-ratio: 16/10; object-fit: cover; border-radius: 12px; }
  .side { position: absolute; left: 790px; right: 48px; top: 60px; bottom: 56px; display: flex; flex-direction: column; }
  .genre { font: 600 22px/1.2 B; color: #5f5546; margin-top: auto; }
  h1 { font: 760 60px/1.02 B; letter-spacing: -0.03em; margin-top: 10px; }
  p { font-size: 25px; line-height: 1.35; color: #5f5546; margin-top: 16px; }
  .free { margin-top: auto; font: 650 22px/1 B; color: #46663f; }
  </style></head><body>
  <div class="shot"><img src="${pathToFileURL(master(g.slug)).href}"></div>
  <div class="side"><div class="mark">${stub}<span>Little Break <b>Arcade</b></span></div>
  <div class="genre">${esc(g.genre)}</div><h1>${esc(g.title)}</h1><p>${esc(g.tagline)}</p><div class="free">Free · plays in your browser</div></div>
  </body></html>`;
}

function arcadeHTML(list) {
  const tickets = list.map((g, i) => `<div class="t" style="--a:${g.accent};--r:${[-4, 2.5, -1.5, 3.5, -2.5][i % 5]}deg"><img src="${pathToFileURL(master(g.slug)).href}"><span>${esc(g.title)}</span></div>`).join('');
  return `<!doctype html><html><head><style>${css}
  .top { position: absolute; left: 64px; top: 58px; right: 64px; }
  h1 { font: 760 66px/1.02 B; letter-spacing: -0.03em; margin-top: 26px; max-width: 980px; }
  .row { position: absolute; left: 56px; right: 56px; bottom: 34px; display: flex; gap: 30px; }
  .t { flex: 1; background: #fffbf3; border-radius: 16px; box-shadow: 0 14px 30px -18px rgba(60,40,10,.8); transform: rotate(var(--r)); overflow: hidden; }
  .t img { display: block; width: 100%; aspect-ratio: 16/10; object-fit: cover; border: 7px solid var(--a); border-bottom: 0; border-radius: 16px 16px 0 0; }
  .t span { display: block; padding: 10px 14px 12px; font: 700 21px/1.1 B; border-top: 2px dashed #e2d3b8; }
  </style></head><body><div class="top"><div class="mark">${stub}<span>Little Break <b>Arcade</b></span></div><h1>${esc(site.tagline)}</h1></div><div class="row">${tickets}</div></body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const tmp = join(root, 'captures/og-tmp.html');
mkdirSync(dirname(tmp), { recursive: true });
async function render(html, out) {
  writeFileSync(tmp, html);
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
}
const ready = games.filter((g) => existsSync(master(g.slug)));
for (const g of ready) { await render(gameHTML(g), join(root, 'public/og', `${g.slug}.jpg`)); console.log(`og/${g.slug}.jpg`); }
const pick = [...ready].sort((a, b) => (a.featured || 99) - (b.featured || 99)).slice(0, 4);
if (pick.length) { await render(arcadeHTML(pick), join(root, 'public/og/arcade.jpg')); console.log('og/arcade.jpg'); }
await browser.close();
