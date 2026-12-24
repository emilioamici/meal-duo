import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

// versione dell'app (package.json): compare in Impostazioni e decide quando mostrare le novità
const APP_VERSION = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version

/**
 * Base path dinamico per GitHub Pages:
 *  1. VITE_BASE (se impostato esplicitamente, es. "/" per un dominio custom)
 *  2. in GitHub Actions: "/<nome-repo>/" ricavato da GITHUB_REPOSITORY
 *  3. altrimenti "/" (sviluppo locale)
 */
function resolveBase(): string {
  const explicit = process.env.VITE_BASE
  if (explicit) return explicit.endsWith('/') ? explicit : `${explicit}/`
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1]
  if (process.env.GITHUB_ACTIONS && repo && !repo.endsWith('.github.io')) return `/${repo}/`
  return '/'
}

const base = resolveBase()
// Colore del tema chiaro (Mochi) = --md-sys-color-surface (src/styles/md-tokens.css)
const THEME_BG = '#fff8f6'

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'cats/*.webp'],
      manifest: {
        name: 'Meal Duo',
        short_name: 'Meal Duo',
        description: 'Piani alimentari settimanali condivisi e lista della spesa di famiglia',
        lang: 'it',
        start_url: base,
        scope: base,
        id: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: THEME_BG,
        background_color: THEME_BG,
        // Per sostituire l'icona: vedi README → "Icona dell'app" (npm run icons)
        icons: [
          { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        navigateFallback: `${base}index.html`,
        // Le API Google non vanno mai messe in cache dal service worker
        navigateFallbackDenylist: [/^\/api\//, /(privacy|info|termini)\.html$/],
        cleanupOutdatedCaches: true,
        // gestori delle notifiche push (public/push-sw.js), caricati dal service worker generato
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'worker/src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
})
