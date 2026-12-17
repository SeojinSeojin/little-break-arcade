#!/usr/bin/env node
/**
 * npm run sync:games [-- --offline] [-- --strict]
 *
 * 1. Lists the owner's public repositories (GitHub REST API; token from $GITHUB_TOKEN or `gh auth token`).
 * 2. Finds game candidates: repos already in catalog/curated.json, repos with an `arcade.json` manifest,
 *    and repos tagged with the `little-break-arcade` topic. Other repos with a GitHub Pages site are only
 *    *reported* as "needs review" — they are never published automatically.
 * 3. Verifies each deployment (HTTP 200 + an HTML page with a script), retrying with back-off.
 * 4. Merges  discovered metadata  <  repo manifest  <  curated overrides  into src/data/games.json.
 *    Existing games are never removed because a check failed; they are flagged instead.
 *    New games are only added when their deployment verifies.
 * 5. Writes catalog/discovered.json and catalog/sync-report.md, and prints the report.
 *
 * --offline  skip GitHub + network; rebuild games.json from curated.json + discovered.json only.
 * --strict   exit 1 when any published game's deployment is broken (used by CI link checks).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = new Set(process.argv.slice(2));
const OFFLINE = argv.has('--offline');
const STRICT = argv.has('--strict');
const TOPIC = 'little-break-arcade';
const MANIFEST = 'arcade.json';

const readJSON = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);
const curatedPath = join(root, 'catalog/curated.json');
const discoveredPath = join(root, 'catalog/discovered.json');
const gamesPath = join(root, 'src/data/games.json');
const curated = readJSON(curatedPath, null);
if (!curated) throw new Error('catalog/curated.json is missing');
const prevDiscovered = readJSON(discoveredPath, { repos: {} });
const prevGames = readJSON(gamesPath, { games: [] });
const owner = process.env.ARCADE_OWNER || curated.owner;
const now = new Date().toISOString();

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try { return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}
let TOKEN;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gh(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'little-break-arcade-sync', 'X-GitHub-Api-Version': '2022-11-28' };
  if (TOKEN === undefined) TOKEN = OFFLINE ? '' : token();
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return res.json();
}
async function listRepos() {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const batch = await gh(`/users/${owner}/repos?type=owner&per_page=100&page=${page}`);
    if (!batch?.length) break;
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}
async function readManifest(repo) {
  const file = await gh(`/repos/${owner}/${repo.name}/contents/${MANIFEST}`).catch(() => null);
  if (!file?.content) return null;
  try { return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')); }
  catch { return { __invalid: true }; }
}

/** HTTP check with retries. A deployment is "ok" when it serves HTML that loads a script. */
export async function verify(url, tries = 3) {
  let last = { status: 'broken', httpStatus: 0, error: 'not checked' };
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': 'little-break-arcade-linkcheck' } });
      clearTimeout(t);
      const html = await res.text();
      const title = (/<title>([^<]*)<\/title>/i.exec(html)?.[1] || '').trim();
      const xfo = res.headers.get('x-frame-options');
      const csp = res.headers.get('content-security-policy') || '';
      const frameBlocked = !!xfo || /frame-ancestors/i.test(csp);
      if (res.ok && /<script/i.test(html)) return { status: 'ok', httpStatus: res.status, pageTitle: title, frameBlocked };
      last = { status: 'broken', httpStatus: res.status, pageTitle: title, error: res.ok ? 'page has no script' : `HTTP ${res.status}` };
    } catch (e) {
      last = { status: 'broken', httpStatus: 0, error: String(e.name === 'AbortError' ? 'timeout' : e.message) };
    }
    if (i < tries - 1) await sleep(1500 * (i + 1));
  }
  return last;
}

const VOLATILE = new Set(['generatedAt', 'syncedAt', 'checkedAt', 'lastOk', 'pushedAt']);
/** JSON without timestamps, for change detection. */
export const stable = (o) => JSON.stringify(o, (k, v) => (VOLATILE.has(k) ? undefined : v));

function pagesUrl(repo) {
  if (!repo.has_pages) return null;
  return repo.name.toLowerCase() === `${owner.toLowerCase()}.github.io` ? `https://${owner.toLowerCase()}.github.io/` : `https://${owner.toLowerCase()}.github.io/${repo.name}/`;
}

function imagesFor(slug) {
  // Written by `npm run images` (scripts/make-images.mjs).
  const meta = join(root, 'public/images/games', slug, 'meta.json');
  if (!existsSync(meta)) return { thumbnail: null, screenshots: [] };
  const m = JSON.parse(readFileSync(meta, 'utf8'));
  return { thumbnail: m.thumbnail || null, screenshots: m.screenshots || [] };
}

function inputsFrom(controls = {}) {
  return { mouse: !!controls.mouse, touch: !!controls.touch, keyboard: !!controls.keyboard };
}

/**
 * Pure merge step (unit-tested in tests/unit/sync.test.mjs).
 * Precedence: discovered repo metadata < repo arcade.json manifest < catalog/curated.json.
 * - Games already in the catalog are never dropped because a check failed (they keep their entry, flagged).
 * - A NEW game is only added when its deployment verified "ok" (curated games may be added offline).
 * - Anything in curated.excluded is never published.
 */
export function mergeCatalog({ curated, discovered, prevGames, offline = false, images = imagesFor }) {
  const prevBySlug = Object.fromEntries(prevGames.games.map((g) => [g.slug, g]));
  const withManifest = Object.entries(discovered.repos).filter(([, r]) => r.manifest).map(([s]) => s);
  const slugs = new Set([...Object.keys(curated.games), ...withManifest, ...prevGames.games.map((g) => g.slug)]);
  const games = [], added = [], updated = [];
  for (const slug of slugs) {
    if (curated.excluded?.[slug]) continue;
    const disc = discovered.repos[slug];
    const prev = prevBySlug[slug];
    const cur = curated.games[slug];
    const manifest = disc?.manifest || null;
    if (!cur && !manifest && !prev) continue;
    const ok = disc?.verification?.status === 'ok';
    if (!prev && !ok && !(offline && cur)) continue; // never publish an unverified new game
    const entry = buildEntry(slug, disc, manifest, cur, prev, images);
    if (!entry.playUrl) continue;
    games.push(entry);
    if (!prev) added.push(slug);
    else if (JSON.stringify({ ...prev, verification: 0 }) !== JSON.stringify({ ...entry, verification: 0 })) updated.push(slug);
  }
  return { games, added, updated };
}

function buildEntry(slug, disc, manifest, cur, prev, images = imagesFor) {
  const m = manifest && !manifest.__invalid ? manifest : {};
  const c = cur || {};
  const merged = { ...m, ...c };
  const imgs = images(slug);
  const v = disc?.verification || prev?.verification || { status: 'unknown' };
  return {
    id: slug,
    slug,
    title: merged.title || disc?.name || slug,
    tagline: merged.tagline || disc?.description || '',
    description: merged.description || disc?.description || '',
    howToPlay: merged.howToPlay || [],
    controls: merged.controls || {},
    input: inputsFrom(merged.controls),
    features: merged.features || [],
    genre: merged.genre || 'Game',
    categories: merged.categories || [],
    tags: merged.tags || [],
    pace: merged.pace || null,
    sessionNote: merged.sessionNote || null,
    mobile: merged.mobile || 'unknown',
    mobileNote: merged.mobileNote || null,
    embed: merged.embed === true && !v.frameBlocked,
    repoUrl: disc?.repoUrl || merged.repoUrl || `https://github.com/${owner}/${slug}`,
    playUrl: merged.playUrl || disc?.deployUrl,
    dateAdded: merged.dateAdded || prev?.dateAdded || (disc?.createdAt || new Date().toISOString()).slice(0, 10),
    featured: merged.featured || 0,
    accent: merged.accent || '#6B7A5A',
    thumbnail: imgs.thumbnail,
    thumbnailAlt: merged.thumbnailAlt || `Screenshot of ${merged.title || slug}`,
    screenshots: imgs.screenshots,
    source: cur ? 'curated' : 'manifest',
    verification: v,
  };
}

async function main() {
  const report = { added: [], updated: [], broken: [], recovered: [], needsReview: [], invalidManifest: [], skipped: [] };
  const discovered = { syncedAt: OFFLINE ? prevDiscovered.syncedAt : now, owner, repos: { ...prevDiscovered.repos } };

  if (!OFFLINE) {
    const repos = (await listRepos()).filter((r) => !r.fork && !r.archived && !r.private);
    for (const repo of repos) {
      const slug = repo.name;
      if (curated.excluded?.[slug]) { report.skipped.push(slug); continue; }
      const isCurated = !!curated.games[slug];
      const tagged = (repo.topics || []).includes(TOPIC);
      const maybe = isCurated || tagged || repo.has_pages || !!repo.homepage;
      if (!maybe) continue;
      const manifest = await readManifest(repo);
      if (manifest?.__invalid) report.invalidManifest.push(slug);
      const deployUrl = curated.games[slug]?.playUrl || manifest?.playUrl || pagesUrl(repo) || repo.homepage || null;
      const prev = discovered.repos[slug];
      if (!isCurated && !manifest && !tagged) {
        report.needsReview.push({ slug, deployUrl, reason: 'has a website but no arcade.json manifest or topic' });
        continue;
      }
      if (!deployUrl) { report.needsReview.push({ slug, reason: 'no deployment URL found' }); continue; }
      const v = await verify(deployUrl);
      const verification = { ...v, checkedAt: now, lastOk: v.status === 'ok' ? now : prev?.verification?.lastOk || null };
      if (v.status !== 'ok') report.broken.push({ slug, deployUrl, error: v.error });
      else if (prev?.verification?.status === 'broken') report.recovered.push(slug);
      discovered.repos[slug] = {
        name: repo.name, repoUrl: repo.html_url, description: repo.description, homepage: repo.homepage || null,
        deployUrl, hasPages: repo.has_pages, topics: repo.topics || [], createdAt: repo.created_at, pushedAt: repo.pushed_at,
        hasManifest: !!manifest && !manifest.__invalid, manifest: manifest && !manifest.__invalid ? manifest : null, verification,
      };
    }
  }

  const { games, added, updated } = mergeCatalog({ curated, discovered, prevGames, offline: OFFLINE });
  report.added = added; report.updated = updated;
  games.sort((a, b) => (a.featured || 99) - (b.featured || 99) || a.title.localeCompare(b.title));

  const out = { $comment: 'Generated by `npm run sync:games` from catalog/curated.json, repo arcade.json manifests and catalog/discovered.json. Edit those, not this file.', generatedAt: now, games };
  // Only rewrite files when something other than timestamps changed, so scheduled runs stay quiet.
  const changedGames = stable(out) !== stable(prevGames);
  const changedDisc = !OFFLINE && stable(discovered) !== stable(prevDiscovered);
  if (changedGames) writeFileSync(gamesPath, JSON.stringify(out, null, 2) + '\n');
  if (changedDisc) writeFileSync(discoveredPath, JSON.stringify(discovered, null, 2) + '\n');

  const md = [
    `# Catalog sync report`,
    ``,
    `${OFFLINE ? 'Offline rebuild' : 'Synced'} at ${now} for **${owner}**. Published games: **${games.length}**. Catalog ${changedGames ? '**changed**' : 'unchanged'}.`,
    ``,
    `| Game | Deployment | Status |`,
    `|---|---|---|`,
    ...games.map((g) => `| ${g.title} | ${g.playUrl} | ${g.verification.status === 'ok' ? 'ok' : `**${g.verification.status}** ${g.verification.error || ''}`} |`),
    ``,
    `- New games added: ${report.added.join(', ') || 'none'}`,
    `- Updated entries: ${report.updated.join(', ') || 'none'}`,
    `- Broken deployments (kept in the catalog, flagged): ${report.broken.map((b) => `${b.slug} (${b.error})`).join(', ') || 'none'}`,
    `- Recovered deployments: ${report.recovered.join(', ') || 'none'}`,
    `- Invalid arcade.json manifests: ${report.invalidManifest.join(', ') || 'none'}`,
    `- Needs review (site found, not registered): ${report.needsReview.map((r) => `${r.slug}${r.deployUrl ? ` <${r.deployUrl}>` : ''}`).join(', ') || 'none'}`,
    `- Excluded on purpose (catalog/curated.json "excluded"): ${report.skipped.length}`,
    ``,
    report.added.length ? `New games have no screenshots yet: run \`npm run capture -- <slug>\` and \`npm run images\`.` : '',
  ].join('\n');
  writeFileSync(join(root, 'catalog/sync-report.md'), md + '\n');
  console.log(md);
  if (STRICT && report.broken.some((b) => games.find((g) => g.slug === b.slug))) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
