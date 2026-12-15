import solid from '@solidjs/vite-plugin'
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    solid(),
    vanillaExtractPlugin({
      // 开发期用可读的类名，生产期用短哈希
      identifiers: process.env.NODE_ENV === 'production' ? 'short' : 'debug',
    }),
  ],
  resolve: {
    alias: {
      // src 内部一律用 "@/..." 绝对路径引用
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // 前后端分离：开发期把 /api 代理到 Bun 后端，避免 CORS
    proxy: {
      '/api': { target: 'http://127.0.0.1:8099', changeOrigin: false },
      '/rpc': { target: 'http://127.0.0.1:8099', changeOrigin: false },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
