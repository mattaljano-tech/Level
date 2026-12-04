import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

// GitHub Pages: https://mattaljano-tech.github.io/Level/
// Skiftlägeskänsligt – stort L. Samma värde används för manifestets
// start_url/scope och service workerns scope.
const BASE = '/Level/'

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      // Ny version installeras när användaren trycker Uppdatera – aldrig mitt i ett pass
      registerType: 'prompt',
      injectRegister: false,
      scope: BASE,
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: BASE,
        name: 'LEVEL',
        short_name: 'LEVEL',
        description: 'Styrketräning för viktnedgång – med bibehållen muskelmassa.',
        lang: 'sv',
        dir: 'ltr',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#111214',
        theme_color: '#111214',
        categories: ['health', 'fitness', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // Startskärmarna läses bara av iOS vid installation – inget att cacha
        globIgnores: ['splash/**'],
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
        // Övningsvideorna cachas första gången de visas och fungerar sedan offline
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(`${BASE}media/`) && url.pathname.endsWith('.mp4'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'level-media',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 200 },
            },
          },
        ],
      },
    }),
  ],
})
