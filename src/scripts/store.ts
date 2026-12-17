// Local-only player memory: favourites and recently played games. Nothing leaves the browser.
const FAV = 'lba:favorites';
const RECENT = 'lba:recent';
const MAX_RECENT = 8;

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode / storage full: ignore */ }
  window.dispatchEvent(new CustomEvent('lba:store', { detail: { key } }));
}

export const favorites = {
  list: (): string[] => read<string[]>(FAV, []),
  has: (slug: string) => favorites.list().includes(slug),
  toggle(slug: string) {
    const l = favorites.list();
    const on = !l.includes(slug);
    write(FAV, on ? [slug, ...l] : l.filter((s) => s !== slug));
    return on;
  },
};

export type Recent = { slug: string; at: number };
export const recent = {
  list: (): Recent[] => read<Recent[]>(RECENT, []).filter((r) => r && typeof r.slug === 'string'),
  add(slug: string) {
    const l = recent.list().filter((r) => r.slug !== slug);
    write(RECENT, [{ slug, at: Date.now() }, ...l].slice(0, MAX_RECENT));
  },
  clear: () => write(RECENT, []),
};
