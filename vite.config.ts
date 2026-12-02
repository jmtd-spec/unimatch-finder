import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'inline',
      manifestFilename: 'manifest.json',
      includeAssets: ['university-match-logo.png'],
      manifest: {
        name: 'University Match',
        short_name: 'UniMatch',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#172a39',
        background_color: '#fbfaf7',
        icons: [
          {
            src: '/university-match-logo.png',
            sizes: '1254x1254',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
})
