import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'index.js',
        chunkFileNames: '[name].js',
        assetFileNames: (assetInfo) =>
          assetInfo.name?.endsWith('.css') ? 'index.css' : 'assets/[name][extname]',
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:5174',
      // 本地开发时由 moe-core 提供登录、KV 和客户端（先启动 moe-core）。
      '/_moe': { target: 'http://127.0.0.1:4532', headers: { Host: 'gugu.localhost:4532' } },
      '/auth': { target: 'http://127.0.0.1:4532', headers: { Host: 'gugu.localhost:4532' } },
    },
  },
})
