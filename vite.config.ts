import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/GymbrOpus/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png', 'favicon.svg'],
      manifest: {
        name: 'GymbrOpus',
        short_name: 'GymbrOpus',
        description: 'Allenamento upper tracciato dal pacco pesi',
        lang: 'it',
        theme_color: '#142230',
        background_color: '#142230',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/GymbrOpus/',
        scope: '/GymbrOpus/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'], maximumFileSizeToCacheInBytes: 4_000_000 },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // GitHub Pages (Jekyll) ignores files starting with "_"
        sanitizeFileName: (n: string) => n.replace(/^_+/, 'x').replace(/[^\w.-]/g, '-'),
        chunkFileNames: 'assets/c-[name]-[hash].js',
        entryFileNames: 'assets/e-[name]-[hash].js',
        assetFileNames: 'assets/a-[name]-[hash][extname]',
      },
    },
  },
})
