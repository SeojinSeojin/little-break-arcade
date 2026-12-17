// Global behaviour for every page: favourite buttons, launch tracking, Surprise me, share, toast, nav menu.
import { favorites, recent } from './store';
import { track } from './analytics';

type Mini = { slug: string; title: string; play: string; href: string };
const catalog: Mini[] = JSON.parse(document.getElementById('lba-catalog')?.textContent || '[]');

export function toast(msg: string) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout((el as any)._t);
  (el as any)._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function syncFavButtons() {
  const favs = new Set(favorites.list());
  document.querySelectorAll<HTMLButtonElement>('[data-fav]').forEach((b) => {
    const on = favs.has(b.dataset.fav!);
    b.setAttribute('aria-pressed', String(on));
    const label = b.querySelector('.fav-label');
    if (label) label.textContent = on ? 'Saved' : 'Save';
  });
  document.querySelectorAll<HTMLElement>('[data-fav-count]').forEach((el) => {
    el.textContent = favs.size ? String(favs.size) : '';
    el.hidden = !favs.size;
  });
}

export function pickRandom(exclude: string[] = []) {
  const pool = catalog.filter((g) => !exclude.includes(g.slug));
  return (pool.length ? pool : catalog)[Math.floor(Math.random() * (pool.length || catalog.length))];
}

document.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  const fav = t.closest<HTMLButtonElement>('[data-fav]');
  if (fav) {
    e.preventDefault();
    const slug = fav.dataset.fav!;
    const on = favorites.toggle(slug);
    const title = catalog.find((g) => g.slug === slug)?.title ?? 'Game';
    toast(on ? `${title} saved to Favorites` : `${title} removed from Favorites`);
    track('favorite', { slug, on });
    return;
  }
  const launch = t.closest<HTMLAnchorElement>('[data-launch]');
  if (launch) { recent.add(launch.dataset.launch!); track('game_launch', { slug: launch.dataset.launch!, from: launch.dataset.from || '' }); }
  const card = t.closest<HTMLAnchorElement>('[data-card-link]');
  if (card) track('card_click', { slug: card.dataset.cardLink! });
  const surprise = t.closest<HTMLElement>('[data-surprise]');
  if (surprise) {
    e.preventDefault();
    const last = recent.list()[0]?.slug;
    const g = pickRandom([last, surprise.dataset.surprise].filter(Boolean) as string[]);
    track('surprise', { slug: g.slug });
    location.href = g.href;
    return;
  }
  const share = t.closest<HTMLButtonElement>('[data-share]');
  if (share) {
    const url = share.dataset.share!;
    const title = share.dataset.title || document.title;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title, url }); return; } catch { /* cancelled */ return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); }
    catch { prompt('Copy this link:', url); }
  }
});

// Mobile menu disclosure
const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const menu = document.getElementById('site-nav');
menuBtn?.addEventListener('click', () => {
  const open = menuBtn.getAttribute('aria-expanded') !== 'true';
  menuBtn.setAttribute('aria-expanded', String(open));
  menu?.classList.toggle('open', open);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuBtn?.getAttribute('aria-expanded') === 'true') { menuBtn.click(); menuBtn.focus(); }
});

syncFavButtons();
window.addEventListener('lba:store', syncFavButtons);
window.addEventListener('storage', syncFavButtons);
