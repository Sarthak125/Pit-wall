import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// The app's version (package.json), shown in Settings, About.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
// The commit it was built from (short), so a deploy between releases can still be told apart.
function buildCode(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}

// BASE_PATH lets the app live under a sub-path, e.g. "/pitwall/" on GitHub Pages.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version), __APP_BUILD__: JSON.stringify(buildCode()), __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()) },
  server: { host: true, port: 3030 },
  preview: { host: true, port: 3030 },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version waits until the user taps Reload on the update banner.
      registerType: 'prompt',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Pit Wall: F1 Dashboard',
        short_name: 'Pit Wall',
        description: 'Live timing, FIA race control messages, standings and calendar.',
        theme_color: '#0F1215',
        background_color: '#0B0D10',
        display: 'standalone',
        orientation: 'any',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Phone notifications: shows pushes from the "push" Edge Function and opens the page they link to.
        importScripts: ['push-sw.js'],
        // The Android app download must reach the server, not be answered with the app page.
        navigateFallbackDenylist: [/\.apk$/],
        runtimeCaching: [
          {
            // Standings and calendar: show the last saved copy when offline.
            urlPattern: ({ url }) => url.hostname === 'api.jolpi.ca',
            handler: 'NetworkFirst',
            options: { cacheName: 'jolpica', networkTimeoutSeconds: 8, expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 3600 } },
          },
          {
            // Weather: show the last copy when offline.
            urlPattern: ({ url }) => url.hostname.endsWith('open-meteo.com'),
            handler: 'NetworkFirst',
            options: { cacheName: 'weather', networkTimeoutSeconds: 8, expiration: { maxEntries: 60, maxAgeSeconds: 7 * 24 * 3600 } },
          },
          {
            // Circuit layouts for the track map rarely change.
            urlPattern: ({ url }) => url.hostname === 'api.multiviewer.app',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'circuits', expiration: { maxEntries: 40, maxAgeSeconds: 30 * 24 * 3600 } },
          },
          {
            // Live data must be fresh, so it is never served from cache.
            urlPattern: ({ url }) => url.hostname === 'api.openf1.org',
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 3600 } },
          },
        ],
      },
    }),
  ],
});
