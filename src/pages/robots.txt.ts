import type { APIRoute } from 'astro';
import { abs } from '../lib/catalog';
// Note: on a GitHub Pages *project* site this file lives at /little-break-arcade/robots.txt, which crawlers
// don't read (they only read the domain root). It is kept for custom-domain deployments; the sitemap is
// also linked from every page's <head>.
export const GET: APIRoute = () => new Response(`User-agent: *\nAllow: /\nDisallow: ${new URL(abs('play/')).pathname}\n\nSitemap: ${abs('sitemap.xml')}\n`, { headers: { 'Content-Type': 'text/plain' } });
