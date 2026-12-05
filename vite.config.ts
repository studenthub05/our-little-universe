import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const tauriHost = process.env.TAURI_DEV_HOST
const tauriPlatform = process.env.TAURI_ENV_PLATFORM
const tauriDebug = process.env.TAURI_ENV_DEBUG === 'true'

export default defineConfig({
  base: './',
  clearScreen: false,
  plugins: [react(), tailwindcss()],
  server: {
    host: tauriHost || false,
    port: 5173,
    strictPort: true,
    hmr: tauriHost ? {
      protocol: 'ws',
      host: tauriHost,
      port: 1421,
    } : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
      },
    },
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: tauriPlatform ? {
    target: tauriPlatform === 'windows' ? 'chrome105' : 'safari13',
    minify: !tauriDebug,
    sourcemap: tauriDebug,
  } : undefined,
})
