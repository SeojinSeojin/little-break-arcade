import type { APIRoute } from 'astro';
import { games, abs } from '../lib/catalog';
import data from '../data/games.json';

export const GET: APIRoute = () => {
  const day = data.generatedAt.slice(0, 10);
  const pages = [
    { loc: abs(), lastmod: day },
    { loc: abs('games/'), lastmod: day },
    { loc: abs('categories/'), lastmod: day },
    { loc: abs('about/') },
    ...games.map((g) => ({ loc: abs(`games/${g.slug}/`), lastmod: g.dateAdded })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((p) => `  <url><loc>${p.loc}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
