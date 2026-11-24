import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      // 只要前端發送 /api 開頭的請求，自動轉交給後端 Node.js 伺服器
      '/api': {
        target: 'http://localhost:3000', // 請確認與你 server.js 的 port 一致
        changeOrigin: true
      }
    }
  }
})