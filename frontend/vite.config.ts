import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig({
    base: '/',
  plugins: [
    react(),
    tailwindcss(),
    // VITE_HTTPS=1 serves dev over https://localhost — Facebook Login refuses http pages.
    ...(process.env.VITE_HTTPS ? [basicSsl()] : []),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // Set VITE_PROXY_TARGET=http://127.0.0.1:3001 to develop against a local backend.
        target: process.env.VITE_PROXY_TARGET || 'https://api.angotinder.me',
        changeOrigin: true,
        secure: true,
        ws: true,
      },
      // Locally stored photos/chat media are served by the backend under /static.
      '/static': {
        target: process.env.VITE_PROXY_TARGET || 'https://api.angotinder.me',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
