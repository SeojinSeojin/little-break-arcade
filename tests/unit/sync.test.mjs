// Unit tests for the catalog merge rules (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCatalog } from '../../scripts/sync-games.mjs';

const noImages = () => ({ thumbnail: null, screenshots: [] });
const ok = { status: 'ok', httpStatus: 200 };
const broken = { status: 'broken', httpStatus: 503, error: 'HTTP 503' };
const repo = (name, extra = {}) => ({ name, repoUrl: `https://github.com/o/${name}`, deployUrl: `https://o.github.io/${name}/`, createdAt: '2026-12-20T00:00:00Z', verification: ok, ...extra });
const base = (over = {}) => ({ curated: { games: {}, excluded: {} }, discovered: { repos: {} }, prevGames: { games: [] }, images: noImages, ...over });

test('curated fields win over manifest and discovered metadata', () => {
  const { games } = mergeCatalog(base({
    curated: { games: { pond: { title: 'Pond (curated)', featured: 2 } }, excluded: {} },
    discovered: { repos: { pond: repo('pond', { description: 'repo text', manifest: { title: 'Pond (manifest)', tagline: 'from manifest', controls: { touch: 'tap' } } }) } },
  }));
  assert.equal(games[0].title, 'Pond (curated)');
  assert.equal(games[0].tagline, 'from manifest');
  assert.deepEqual(games[0].input, { mouse: false, touch: true, keyboard: false });
  assert.equal(games[0].playUrl, 'https://o.github.io/pond/');
});

test('a new manifest game is added only when its deployment verified', () => {
  const good = mergeCatalog(base({ discovered: { repos: { a: repo('a', { manifest: { title: 'A' } }) } } }));
  assert.deepEqual(good.added, ['a']);
  const bad = mergeCatalog(base({ discovered: { repos: { b: repo('b', { manifest: { title: 'B' }, verification: broken }) } } }));
  assert.equal(bad.games.length, 0);
});

test('an existing game is kept and flagged when its check fails', () => {
  const prev = { slug: 'c', title: 'C', playUrl: 'https://o.github.io/c/', verification: ok, source: 'curated' };
  const { games } = mergeCatalog(base({
    curated: { games: { c: { title: 'C' } }, excluded: {} },
    discovered: { repos: { c: repo('c', { verification: broken }) } },
    prevGames: { games: [prev] },
  }));
  assert.equal(games.length, 1);
  assert.equal(games[0].verification.status, 'broken');
});

test('excluded repos are never published, and repos without a manifest are not added', () => {
  const { games } = mergeCatalog(base({
    curated: { games: {}, excluded: { x: 'not a game' } },
    discovered: { repos: { x: repo('x', { manifest: { title: 'X' } }), y: repo('y') } },
  }));
  assert.equal(games.length, 0);
});

test('no duplicates when a game is both curated and has a manifest', () => {
  const { games } = mergeCatalog(base({
    curated: { games: { d: { title: 'D' } }, excluded: {} },
    discovered: { repos: { d: repo('d', { manifest: { title: 'D2' } }) } },
    prevGames: { games: [{ slug: 'd', title: 'D', playUrl: 'https://o.github.io/d/', verification: ok }] },
  }));
  assert.equal(games.length, 1);
});

test('embedding is turned off when the deployment blocks framing', () => {
  const { games } = mergeCatalog(base({ discovered: { repos: { e: repo('e', { manifest: { title: 'E', embed: true }, verification: { ...ok, frameBlocked: true } }) } } }));
  assert.equal(games[0].embed, false);
});
