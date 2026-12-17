import data from '../data/games.json';
import curated from '../../catalog/curated.json';
import site from '../data/site.json';

export type Img = { src: string; w: number; h: number };
export type Shot = { sm: Img; lg: Img; orientation: 'landscape' | 'portrait' };
export type Game = (typeof data.games)[number] & {
  thumbnail: { sm: Img; md: Img; lg: Img } | null;
  screenshots: Shot[];
};
export type Category = { id: string; name: string; blurb: string };

export const SITE = site;
export const games = data.games as unknown as Game[];
export const categories: Category[] = (curated.categories as Category[]).map((c) => ({ ...c }));

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Prefix a site-relative path with the deploy base ("/little-break-arcade/"). */
export const url = (path = '') => base + path.replace(/^\//, '');
/** Absolute URL for canonical / OG tags. */
export const abs = (path = '') => new URL(url(path), import.meta.env.SITE).href;

export const gameUrl = (g: Pick<Game, 'slug'>) => url(`games/${g.slug}/`);
export const playUrl = (g: Pick<Game, 'slug'>) => url(`play/${g.slug}/`);

export const featured = games.filter((g) => g.featured > 0).sort((a, b) => a.featured - b.featured);
export const byCategory = (id: string) => games.filter((g) => g.categories.includes(id));
/** Categories worth a row: at least 2 games and not the whole catalog. */
export const usefulCategories = () => categories.filter((c) => { const n = byCategory(c.id).length; return n >= 2 && n < games.length; });
export const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

/** Related games: shared categories first, then shared pace, then everything else; stable order. */
export function related(g: Game, n = 3) {
  return games
    .filter((o) => o.slug !== g.slug)
    .map((o) => ({ o, score: o.categories.filter((c) => g.categories.includes(c)).length * 2 + (o.pace === g.pace ? 1 : 0) }))
    .sort((a, b) => b.score - a.score || a.o.title.localeCompare(b.o.title))
    .slice(0, n)
    .map((x) => x.o);
}

export const inputLabels = (g: Game) => (['mouse', 'touch', 'keyboard'] as const).filter((k) => g.input[k]);
export const paceLabel = (p: string | null) => (p === 'levels' ? 'Level by level' : p === 'endless' ? 'Play until it fills up' : null);

/** Lightweight public data the client scripts need (favourites, recent, daily pick, picker). */
export const clientCatalog = games.map((g) => ({
  slug: g.slug, title: g.title, tagline: g.tagline, categories: g.categories, pace: g.pace, accent: g.accent,
  thumb: g.thumbnail ? url(g.thumbnail.sm.src) : null, href: gameUrl(g), play: playUrl(g),
}));
