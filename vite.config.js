import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: { target: 'es2020', sourcemap: false },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeManifestIcons: false, // icons are already matched by the glob; duplicates abort precaching
      manifest: {
        name: 'Rookery Chess',
        short_name: 'Rookery',
        description: 'Play chess offline against Stockfish or a friend.',
        theme_color: '#120f0d',
        background_color: '#120f0d',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        categories: ['games', 'entertainment'],
        icons: [
          { src: '/assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/assets/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache everything, including the 1.9 MB Stockfish WASM, so games work offline.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,wasm,txt}'],
        globIgnores: ['**/fraunces-vietnamese*', '**/fraunces-latin-ext*'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
