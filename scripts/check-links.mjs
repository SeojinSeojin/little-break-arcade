#!/usr/bin/env node
/**
 * npm run check:links [-- --internal-only]
 * 1. Internal: every href/src/srcset in dist/**.html must resolve to a built file under the deploy base path
 *    (run `npm run build` first). Also checks every game has a thumbnail and a social image.
 * 2. External: every game's deployment URL (must serve a playable page) and repository URL.
 * Exits 1 on any failure. Used by CI on every push and by the weekly catalog workflow.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify } from './sync-games.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const BASE = (process.env.BASE ?? '/little-break-arcade').replace(/\/$/, '');
const internalOnly = process.argv.includes('--internal-only');
const failures = [];

function walk(dir) { return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
if (!existsSync(dist)) { console.error('dist/ is missing: run npm run build first'); process.exit(1); }
const htmlFiles = walk(dist).filter((f) => f.endsWith('.html'));
const seen = new Set();
let checked = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) refs.push(...m[1].split(',').map((s) => s.trim().split(/\s+/)[0]));
  for (const ref of refs) {
    if (/^(https?:|mailto:|data:|#|javascript:)/.test(ref)) continue;
    const path = ref.split(/[?#]/)[0];
    if (!path.startsWith(BASE + '/') && path !== BASE) { failures.push(`${file.replace(dist, '')}: link outside base path: ${ref}`); continue; }
    if (seen.has(path)) continue;
    seen.add(path);
    checked++;
    const rel = decodeURIComponent(path.slice(BASE.length)) || '/';
    const target = join(dist, rel);
    const ok = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')));
    if (!ok) failures.push(`${file.replace(dist, '')}: broken internal link ${ref}`);
  }
}
console.log(`internal: ${checked} unique links/assets checked in ${htmlFiles.length} pages`);

const { games } = JSON.parse(readFileSync(join(root, 'src/data/games.json'), 'utf8'));
for (const g of games) {
  if (!g.thumbnail) failures.push(`${g.slug}: missing thumbnail (npm run capture -- ${g.slug} && npm run images)`);
  if (!existsSync(join(root, 'public/og', `${g.slug}.jpg`))) failures.push(`${g.slug}: missing social image (npm run og)`);
}

if (!internalOnly) {
  const urls = games.flatMap((g) => [{ g, url: g.playUrl, kind: 'deployment' }, { g, url: g.repoUrl, kind: 'repository' }]);
  const results = await Promise.all(urls.map(async (u) => ({ ...u, r: u.kind === 'deployment' ? await verify(u.url) : await head(u.url) })));
  for (const { g, url, kind, r } of results) {
    console.log(`${r.status === 'ok' ? 'ok    ' : 'BROKEN'} ${kind.padEnd(10)} ${g.slug.padEnd(16)} ${url}${r.status === 'ok' ? '' : `  (${r.error})`}`);
    if (r.status !== 'ok') failures.push(`${g.slug}: ${kind} ${url} ${r.error}`);
  }
}
async function head(url) {
  try { const res = await fetch(url, { method: 'HEAD', redirect: 'follow' }); return res.ok ? { status: 'ok' } : { status: 'broken', error: `HTTP ${res.status}` }; }
  catch (e) { return { status: 'broken', error: e.message }; }
}

if (failures.length) { console.error(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('All links OK');
