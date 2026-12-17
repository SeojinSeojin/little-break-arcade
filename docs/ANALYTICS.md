# Analytics (disabled)

The arcade ships with **no analytics**: no cookies, no tracking scripts, no third-party requests.

There is a ready integration point in case you want simple, privacy-friendly numbers later:

- `src/scripts/analytics.ts` exposes `track(event, details)`. It does nothing unless analytics is enabled.
- Events already wired: `card_click`, `game_launch` (with where it was launched from), `search`,
  `filter_category`, `surprise`, `favorite`, `picker_another`.
- Page views and referrers come from the provider's own script.

## Enabling GoatCounter (free, no cookies, open source)

1. Create an account at https://www.goatcounter.com/ and choose a code, e.g. `littlebreak`.
2. In `src/data/site.json` set `"analytics": { "provider": "goatcounter", "goatcounterCode": "littlebreak" }`.
3. Mention it on the About page ("Your data"), then build and deploy.

Before enabling anything, update the About page's privacy text, which currently says no tracking is used.

## What this can and cannot measure

It can measure visits, referrers, returning visitors (roughly), card clicks, game launches and searches.
It **cannot** measure what happens inside a game (completion, play time, scores). The games run on
their own pages and send nothing to the arcade. That would need telemetry added to each game.
