// Analytics integration point. Disabled unless src/data/site.json sets analytics.provider.
// Supported today: GoatCounter (free, cookie-less). See docs/ANALYTICS.md.
// Events: card_click, game_launch, search, filter_category, surprise, favorite.
declare global { interface Window { goatcounter?: { count: (o: Record<string, unknown>) => void } } }

export function track(name: string, detail: Record<string, string | number | boolean> = {}) {
  const provider = document.documentElement.dataset.analytics;
  if (!provider) return;
  if (provider === 'goatcounter' && window.goatcounter?.count) {
    const label = Object.values(detail).join(' ');
    window.goatcounter.count({ path: `event/${name}${detail.slug ? `/${detail.slug}` : ''}`, title: label || name, event: true });
  }
}
