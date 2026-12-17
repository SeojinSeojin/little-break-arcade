# Adding a new game to Little Break Arcade

For coding agents (and people) who have just shipped a browser game and want it in the arcade.
Do these steps **in the arcade repo** (`SeojinSeojin/little-break-arcade`). Never edit the game repo from here
except to add the optional `arcade.json` described in step 1.

## 0. Requirements

The game must be **deployed and publicly playable** (usually GitHub Pages at
`https://seojinseojin.github.io/<repo>/`), be an original game, and load without errors.
Unverified or unfinished games are never published.

## 1. (Optional, in the game repo) add `arcade.json`

A manifest lets the weekly sync find the game automatically. Put it at the repo root:

```json
{
  "$schema": "https://seojinseojin.github.io/little-break-arcade/arcade-manifest.schema.json",
  "title": "Otter Ferry",
  "tagline": "Row otters across the river.",
  "description": "Two or three sentences a stranger would understand. Say what you do, not how it is built.",
  "genre": "Routing puzzle",
  "categories": ["routing", "no-rush"],
  "tags": ["3D", "otter", "turn-based"],
  "howToPlay": ["Short step.", "Short step."],
  "controls": { "mouse": "Click a boat", "touch": "Tap a boat", "keyboard": "Arrows move" },
  "pace": "levels",
  "embed": true
}
```

Category ids: `packing`, `matching`, `routing`, `physics`, `levels` (one short puzzle at a time), `no-rush`
(turn-based). Leave out `mobile` unless you tested it; step 4 sets it. Alternatively, add the repo topic
`little-break-arcade` and write the entry in `catalog/curated.json` instead (step 3).

## 2. Sync and verify

```bash
source ~/.nvm/nvm.sh && nvm use 22   # Node >= 22.22
npm ci
npm run sync:games                   # finds the repo, checks the deployment, adds it if it verifies
```

Read the report it prints (also `catalog/sync-report.md`). The game must appear under **New games added**.
If it is under **Needs review**, it has a website but no manifest/topic. Do step 1 or 3.

## 3. Curate (recommended)

Add an entry under `games` in `catalog/curated.json` (copy an existing one). Curated fields override the
manifest. Write copy for players: plain words, no engine names, no claims you have not checked.
Set `dateAdded` (YYYY-MM-DD), `accent` (a colour from the game's art), and `featured` (0, or a
position in the home page picks).

## 4. Capture real screenshots

Write a route at `scripts/capture/routes/<slug>.mjs` that plays the live game with real input and calls
`shot('label')` (copy the game's own Playwright smoke route if it has one; see the existing routes).
Then:

```bash
npm run capture -- <slug>    # desktop 1280x800 + phone 390x844 touch, against the LIVE deployment
```

Look at `captures/raw/<slug>/` and pick frames that show actual play, not menus or result cards. Set in
curated.json: `"thumbnail": "desktop-..."`, `"screenshots": ["desktop-...", "mobile-..."]`,
optional `"thumbCrop": { "left": 0.1, "top": 0.08, "width": 0.8 }` (fractions; the crop is 16:10), and a
`thumbnailAlt` describing what is visible. If the touch route passed, set `"mobile": "tested"` and a
`mobileNote`. Then:

```bash
npm run images && npm run og && npm run sync:games -- --offline
```

## 5. Check and ship

```bash
npm test && npm run build && npm run check:links && npm run test:e2e
```

`test:e2e` loads every game inside the arcade player. If a game can't be embedded, set `"embed": false`
and it will open on its own page instead. Commit on a branch, open a PR, merge. Pushing to `main` deploys.

## What not to do

- Don't publish a game whose deployment fails or that isn't yours.
- Don't use concept art, AI images or menus as thumbnails. Use real gameplay frames only.
- Don't invent player counts, ratings, play times or reviews.
- Don't delete a game because one check failed. The sync flags it, and a person decides.
