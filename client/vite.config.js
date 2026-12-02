import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig(({ mode }) => {
  // 從專案根目錄 .env 讀取開發代理目標，避免在設定檔寫死本機網址
  const env = loadEnv(mode, path.resolve(import.meta.dirname, '..'), '');
  const proxyTarget = env.VITE_PROXY_TARGET;

  return {
    base: './',
    plugins: [vue()],
    server: {
      proxy: proxyTarget
        ? {
            '/api': {
              target: proxyTarget,
              changeOrigin: true
            },
            '/uploads': {
              target: proxyTarget,
              changeOrigin: true
            }
          }
        : undefined
    }
  };
});
