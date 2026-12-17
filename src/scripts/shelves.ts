// Fills client-side shelves: recently played, favourites, today's pick, and the "What should I play?" picker.
import { recent, favorites } from './store';

export type Mini = { slug: string; title: string; tagline: string; categories: string[]; pace: string | null; accent: string; thumb: string | null; href: string; play: string };
export const catalog: Mini[] = JSON.parse(document.getElementById('lba-catalog')?.textContent || '[]');
const bySlug = new Map(catalog.map((g) => [g.slug, g]));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function miniHTML(g: Mini, sub = g.tagline) {
  return `<li><a class="mini" href="${g.href}" style="--accent:${g.accent}">${g.thumb ? `<img src="${g.thumb}" alt="" width="80" height="50" loading="lazy">` : ''}<span><strong>${esc(g.title)}</strong><span>${esc(sub)}</span></span></a></li>`;
}

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 2) return 'Just now';
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'An hour ago' : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

export function renderRecent() {
  const sec = document.getElementById('recent');
  if (!sec) return;
  const items = recent.list().map((r) => ({ g: bySlug.get(r.slug), at: r.at })).filter((x) => x.g);
  sec.hidden = items.length === 0;
  sec.querySelector('[data-shelf]')!.innerHTML = items.map((x) => miniHTML(x.g!, `Played ${ago(x.at).toLowerCase()}`)).join('');
}

/** Same pick for everyone on a UTC day; stable while the catalog is unchanged. */
export function dailySlug(date = new Date()) {
  const key = date.toISOString().slice(0, 10);
  let h = 2166136261;
  for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const sorted = [...catalog].sort((a, b) => a.slug.localeCompare(b.slug));
  return sorted[(h >>> 0) % sorted.length]?.slug;
}

export function renderFavoritesInto(list: HTMLElement) {
  const favs = favorites.list();
  // Cards are pre-rendered; show the favourites in saved order.
  const lis = [...list.querySelectorAll<HTMLElement>(':scope > li')];
  lis.forEach((li) => { li.hidden = !favs.includes(li.dataset.slug!); });
  // Reorder the DOM itself (not just CSS order) so reading and tab order match what is shown.
  favs.forEach((slug) => { const li = lis.find((l) => l.dataset.slug === slug); if (li) list.appendChild(li); });
  return favs.filter((s) => bySlug.has(s)).length;
}

document.querySelector('[data-clear-recent]')?.addEventListener('click', () => { recent.clear(); renderRecent(); });
window.addEventListener('lba:store', renderRecent);
renderRecent();
