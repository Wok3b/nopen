import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// Tauri sets this for its beforeBuildCommand. The desktop build ships its
// own updater and loads from disk, so a service worker there would only
// add a way to serve stale assets.
const isTauriBuild = Boolean(process.env.TAURI_ENV_PLATFORM)

// GitHub Pages serves a project site from /<repo>/, so the build needs to
// know its prefix. Set PAGES_BASE=/nopen/ for that; everything else —
// Tauri, local preview, a custom domain — stays at the root.
const base = process.env.PAGES_BASE ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,

  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: isTauriBuild,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Nopen',
        short_name: 'Nopen',
        description: 'A local-first, block-based workspace.',
        // Must match the deployed prefix, or iOS opens the installed app
        // at a URL outside its own scope and it behaves like a bookmark.
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#1a1918',
        theme_color: '#1a1918',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // The SQLite engine has to be cached or the app cannot open its
        // own database offline, and it is over the default size cap.
        globPatterns: ['**/*.{js,css,html,woff2,wasm,png,svg}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],

  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },

  // sqlite-wasm resolves its .wasm relative to its own module URL, which
  // pre-bundling breaks. Excluding it lets Vite emit the asset intact.
  optimizeDeps: {
    exclude: ['@sqlite.org/sqlite-wasm'],
  },

  build: {
    // sqlite-wasm uses top-level await.
    target: 'es2022',
  },

  // Tauri expects a fixed port and reads its own env vars.
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_'],
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
})
