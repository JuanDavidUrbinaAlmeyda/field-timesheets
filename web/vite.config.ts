import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const api = process.env.API_URL ?? 'http://127.0.0.1:3003';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Keeps the app itself on the device, so it opens without a connection. The data is the app's own job.
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,svg,png}'], navigateFallbackDenylist: [/^\/api\//] },
      manifest: {
        name: 'Field timesheets',
        short_name: 'Timesheets',
        description: 'A demo that records crew hours without a signal and syncs them later.',
        theme_color: '#4d2412',
        background_color: '#4d2412',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { port: 5175, strictPort: true, proxy: { '/api': api } },
});
