import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  base: '/config/',
  plugins: [vue()],
  build: { rollupOptions: { input: { config: 'index.html', devices: 'api-device.html', items: 'items.html' } }, sourcemap: false, assetsInlineLimit: 0 },
})
