// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages project site: https://seojinseojin.github.io/little-break-arcade/
// Override with SITE / BASE env vars when deploying elsewhere (e.g. a custom domain with BASE=/).
export default defineConfig({
  site: process.env.SITE || 'https://seojinseojin.github.io',
  base: process.env.BASE ?? '/little-break-arcade',
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
