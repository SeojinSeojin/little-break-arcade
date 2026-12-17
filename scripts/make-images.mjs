#!/usr/bin/env node
/**
 * npm run images [-- slug ...]
 * Turns the frames chosen in catalog/curated.json ("thumbnail", "screenshots", optional "thumbCrop")
 * from captures/raw/<slug>/<frame>.png into optimized WebP files under public/images/games/<slug>/,
 * and writes public/images/games/<slug>/meta.json (paths + sizes) for the sync script.
 * Then run `npm run sync:games -- --offline` to refresh src/data/games.json.
 */
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const curated = JSON.parse(readFileSync(join(root, 'catalog/curated.json'), 'utf8'));
const only = process.argv.slice(2);
const rel = (slug, f) => `images/games/${slug}/${f}`;

async function webp(input, out, width, crop) {
  let img = sharp(input);
  if (crop) img = img.extract(crop);
  const buf = await img.resize({ width, withoutEnlargement: true }).webp({ quality: 80, effort: 5 }).toFile(out);
  return { w: buf.width, h: buf.height };
}

for (const [slug, g] of Object.entries(curated.games)) {
  if (only.length && !only.includes(slug)) continue;
  const raw = join(root, 'captures/raw', slug);
  const outDir = join(root, 'public/images/games', slug);
  mkdirSync(outDir, { recursive: true });
  const src = (name) => { const p = join(raw, `${name}.png`); if (!existsSync(p)) throw new Error(`${slug}: missing capture ${name}.png (run npm run capture -- ${slug})`); return p; };
  const meta = { thumbnail: null, screenshots: [] };

  // Thumbnail: 16:10, optionally zoomed with thumbCrop = { left, top, width } as fractions of the frame.
  const tSrc = src(g.thumbnail);
  const { width: W, height: H } = await sharp(tSrc).metadata();
  let crop;
  if (g.thumbCrop) {
    const w = Math.round(W * g.thumbCrop.width), h = Math.round(w * 10 / 16);
    crop = { left: Math.round(W * g.thumbCrop.left), top: Math.round(H * g.thumbCrop.top), width: w, height: Math.min(h, H) };
  } else if (Math.abs(W / H - 1.6) > 0.01) {
    const h = Math.round(W * 10 / 16); crop = { left: 0, top: Math.max(0, Math.round((H - h) / 2)), width: W, height: h };
  }
  meta.thumbnail = {};
  for (const [k, w] of [['sm', 480], ['md', 800], ['lg', 1280]]) {
    const f = `thumb-${w}.webp`;
    meta.thumbnail[k] = { src: rel(slug, f), ...(await webp(tSrc, join(outDir, f), w, crop)) };
  }
  // A JPEG master for social preview generation (not referenced by pages).
  await sharp(tSrc).extract(crop ?? { left: 0, top: 0, width: W, height: H }).resize({ width: 1280 }).jpeg({ quality: 86 }).toFile(join(outDir, 'thumb-master.jpg'));

  for (const [i, name] of (g.screenshots || []).entries()) {
    const p = src(name);
    const m = await sharp(p).metadata();
    const portrait = m.height > m.width;
    const [smW, lgW] = portrait ? [380, 780] : [800, 1600];
    const n = i + 1;
    meta.screenshots.push({
      orientation: portrait ? 'portrait' : 'landscape',
      sm: { src: rel(slug, `shot-${n}-${smW}.webp`), ...(await webp(p, join(outDir, `shot-${n}-${smW}.webp`), smW)) },
      lg: { src: rel(slug, `shot-${n}-${lgW}.webp`), ...(await webp(p, join(outDir, `shot-${n}-${lgW}.webp`), lgW)) },
    });
  }
  writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`${slug}: thumbnail + ${meta.screenshots.length} screenshots`);
}

// Touch icon from the favicon.
await sharp(join(root, 'public/favicon.svg'), { density: 400 }).resize(180, 180).flatten({ background: '#f7eedc' }).png().toFile(join(root, 'public/apple-touch-icon.png'));
