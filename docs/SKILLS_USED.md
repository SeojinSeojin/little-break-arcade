# Agent skills used

Researched December 2026. Skills were read in full before use. Bundled scripts were read before anything was run.
Copies of the adopted skills are in `.claude/skills/`, so future agents working in this repo get them automatically.

## Installed and actually used

| Skill | Source (commit) | License | How it was used |
|---|---|---|---|
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) `c82f95b` (2026-12-04) | Apache-2.0 | Two-pass design plan (tokens → review against the brief → build → screenshot critique). Its calibration list flags "cream + high-contrast serif + terracotta" as the generic AI look. The brief asked for cream and orange, so those stayed, but the type is a grotesque plus a hyperlegible sans, and the boldness went into one device: the paper ticket card. Also: one orchestrated motion moment (the hero ticket "prints"), sentence case, no eyebrow labels, no numbered markers. |
| `webapp-testing` | anthropics/skills `c82f95b` | Apache-2.0 | Reconnaissance-then-action Playwright pattern for `scripts/e2e.mjs` (wait for network idle, inspect the rendered DOM, act with role/text selectors, capture console errors). Its `with_server.py` helper was not needed: the suite serves `dist/` itself. |
| `astro-seo` | [jdevalk/skills](https://github.com/jdevalk/skills) `106fc68` (2026-06-20) | MIT | Used as the audit checklist for the head and structure. Covered: single head component, `site` + `base` set, canonical from site config, robots meta with `max-image-preview:large`, OG image per page at 1200×630 JPEG, JSON-LD (WebSite, ItemList, VideoGame, BreadcrumbList, CollectionPage, AboutPage), sitemap, alt text on every image, static output with near-zero JS, 404 page. Its package `@jdevalk/astro-seo-graph` was **not** installed: the skill allows a hand-rolled head that meets the "Must" checks, and this keeps dependencies minimal. IndexNow, llms.txt and the other agent-discovery extras were skipped as out of scope for a 10-game site. |
| `accessibility-engineering` | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) `57d90c8` (2026-12-02) | MIT | WCAG 2.2 AA workflow: automated axe-core audit (run in-page through Playwright with `axe-core` 4.14.1 rather than `@axe-core/cli`), then keyboard checks (skip link, visible focus, Escape closes the menu), 44 px touch targets, reduced motion, and semantic HTML before ARIA. The script `scripts/audit-a11y.sh` was read (it only runs pinned `@axe-core/cli` and `pa11y` via npx) but not executed. |
| `web-game-playtest` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) `b673603` (2026-12-15) | Apache-2.0 | Each game's Playwright route (copied into `scripts/capture/routes/`) follows it: real pointer, touch and keyboard input, state read from the game's `?test` hooks, screenshots and console errors collected. Used to capture every screenshot from the live deployments and to verify touch play on a phone viewport. |

## Reviewed, not used

| Resource | Why not |
|---|---|
| [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) `abc0de7` | Studio-process skills (sprints, GDDs, gates) for building games, not for a static portal. |
| [xikhar/papercraft](https://github.com/xikhar/papercraft) `47495a7` (2026-12-15) | A three.js pop-up papercraft rendering style for scenes and games. The arcade only borrows the general idea of paper (ticket cards, grain); a 3D renderer would slow the portal down. |
| [MengTo/Skills](https://github.com/MengTo/Skills) `f83641b` | Showpiece three.js and landing-page effects (particles, rain on glass). Too heavy for a fast catalog. |
| anthropics/skills `web-artifacts-builder`, `theme-factory` | Built for claude.ai artifacts and themed documents, not an Astro site. |
| jdevalk/skills `static-seo` | Same author's non-Astro variant. `astro-seo` fits better. |
| Other a11y and SEO skills found on skills.sh / tessl (wshobson `wcag-audit-patterns`, accesslint, dalroot `agentic-seo`) | Overlapping checklists. Picked the two most actively maintained, clearly licensed, documented ones above. One listed collection was flagged by a registry security audit and was avoided. |

Selection criteria: recent commits, a clear license, docs that match the task, and no install scripts that
need broad permissions. Star counts were not used to decide.
