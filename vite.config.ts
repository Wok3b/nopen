import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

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
