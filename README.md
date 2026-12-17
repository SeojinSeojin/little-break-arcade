# Little Break Arcade

**Small games, happy little moments.** A free arcade of small browser games: cozy puzzles about
squirrels, ducks, cats, otters and friends. Every game opens instantly, with no download and no account.

**Live:** https://seojinseojin.github.io/little-break-arcade/

The arcade links to and embeds each game's own deployment. The games live in their own repositories and are
not copied here.

## Develop

Needs Node ≥ 22.22 (e.g. `source ~/.nvm/nvm.sh && nvm use 22`).

```bash
npm ci
npm run dev          # http://localhost:4410/little-break-arcade/
npm run build        # static site in dist/
npm run preview      # serve dist/ (Astro runs it in the background; `npx astro preview stop` ends it)
```

Stack: [Astro](https://astro.build) static output, plain TypeScript islands (no UI framework), self-hosted fonts.
Runtime dependencies: Astro and two Fontsource packages.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`: unit tests, build, internal link check, then GitHub
Pages (Settings → Pages → Source: GitHub Actions). The base path is `/little-break-arcade`. For a custom
domain, build with `SITE=https://example.com BASE=/`.

## Catalog

| File | Who writes it | What |
|---|---|---|
| `catalog/curated.json` | people | Titles, copy, controls, categories, featured order, chosen screenshots, exclusions. Always wins. |
| `arcade.json` in a game repo | the game's author (optional) | Self-description for discovery. Schema: `public/arcade-manifest.schema.json`. |
| `catalog/discovered.json` | `npm run sync:games` | Repo metadata, deployment URL, last verification result. |
| `src/data/games.json` | `npm run sync:games` | The merged catalog the site is built from. Don't edit by hand. |

Each game has: id/slug, title, tagline, description, how to play, controls (mouse/touch/keyboard),
genre, categories, tags, pace, session note, mobile status, embed flag, repo URL, play URL, date added,
featured order, accent colour, thumbnail + screenshots (with sizes), alt text, verification status.

### Add a new game

See **[ADD_NEW_GAME.md](ADD_NEW_GAME.md)**. In short: `npm run sync:games` → curate → `npm run capture -- <slug>` →
`npm run images && npm run og` → test → PR.

### Sync repositories

```bash
npm run sync:games              # GitHub API (token from $GITHUB_TOKEN or `gh auth token`) + deployment checks
npm run sync:games -- --offline # rebuild games.json from local files only
```

It lists your public repos, finds games (curated, `arcade.json`, or the `little-break-arcade` topic),
checks each deployment (with retries), merges, and prints a report (`catalog/sync-report.md`). Games
are never removed because a check failed; they're flagged. New games are added only if their deployment
works. Other repos with websites are listed under "needs review", and nothing is published automatically.
`.github/workflows/catalog.yml` runs this weekly and opens a **pull request** for any change, plus an
**issue** if a link is broken. Merging is the human review step.

### Screenshots

```bash
npm run capture -- <slug>   # plays the LIVE game in Chromium (desktop 1280×800 and phone 390×844 touch)
npm run images              # crops + optimizes chosen frames → public/images/games/<slug>/*.webp + meta.json
npm run og                  # 1200×630 social images → public/og/
```

Routes in `scripts/capture/routes/` drive real input. Raw frames go to `captures/raw/` (git-ignored); the
pass/fail of each route is in `captures/capture-report.json`. Only real gameplay frames are used.

### Featured games

Set `featured` in `catalog/curated.json`: `1` is the hero ("Start here"), `2`–`5` the hand-picked row, `0`
is not featured. Then `npm run sync:games -- --offline`. The daily game is chosen from the date, the same for
everyone. There are no popularity rankings, because there is no real data for them.

### Broken links

```bash
npm run build && npm run check:links   # internal links/assets under the base path + every game & repo URL
```

## Tests

```bash
npm test                 # unit tests for the catalog merge rules
npm run test:e2e         # Playwright: desktop + phone, search/filters/sort, favourites & recent persistence,
                         # every detail page's metadata, every game running inside the player, axe-core
SITE_URL=https://seojinseojin.github.io/little-break-arcade/ npm run test:e2e   # against the live site
```

## Privacy and analytics

Favourites and recently played games are kept in `localStorage`. Analytics is off. See
[docs/ANALYTICS.md](docs/ANALYTICS.md) to turn on cookie-less GoatCounter.

## Known limitations

- `robots.txt` is generated, but on a GitHub Pages project site crawlers only read the domain root's
  robots.txt. The sitemap is also linked from every page head. Submit it in Search Console for faster indexing.
- Mobile support means "played with touch in a 390×844 Chromium phone viewport by an automated route", not
  tested on physical iOS/Android devices. Full-screen mode isn't available on iPhone Safari, so the player
  page uses the whole window instead.
- Session lengths are descriptions from each game's rules ("one pond, one launch"), not measured play times.
- The weekly sync can't capture screenshots for a new game by itself. The PR is the reminder to do it.
- The games and the arcade share the `seojinseojin.github.io` origin, so each game's `localStorage` (best
  scores) is shared between playing inside the arcade and on its own page. That's convenient, but don't
  reuse storage keys across games.

## Docs

[ADD_NEW_GAME.md](ADD_NEW_GAME.md) · [docs/SKILLS_USED.md](docs/SKILLS_USED.md) · [docs/DESIGN.md](docs/DESIGN.md) ·
[docs/ANALYTICS.md](docs/ANALYTICS.md)

Code: MIT. The games belong to their own repositories and licenses.
