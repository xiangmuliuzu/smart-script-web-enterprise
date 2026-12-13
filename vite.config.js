import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { remoteMediaFallback } from './vite.media-fallback'
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const prefix = env.VITE_APP_BASE_API || '/dev-api'
  const target = env.VITE_API_TARGET || 'http://127.0.0.1:8080'
  // 本机 uploadPath 缺的媒体从远端存储回源（仅 dev server 生效）
  const mediaFallback = remoteMediaFallback({
    apiPrefix: prefix,
    apiTarget: target,
    remoteBase: env.VITE_REMOTE_MEDIA_BASE,
    localDir: env.VITE_LOCAL_PROFILE_DIR
  })
  return {
    base: '/enterprise/',
    plugins: [vue(), mediaFallback],
    optimizeDeps: {
      include: ['vue', 'vue-router', 'element-plus', '@element-plus/icons-vue']
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('element-plus')) return 'vendor-element'
            if (id.includes('quill')) return 'vendor-quill'
            if (id.includes('qrcode') || id.includes('dompurify')) return 'vendor-rich'
            if (id.includes('vue-router') || id.includes('/vue/') || id.includes('@vue/')) return 'vendor-vue'
          }
        }
      }
    },
    server: {
      port: 3002,
      strictPort: true,
      warmup: {
        clientFiles: ['./src/main.js', './src/App.vue', './src/layout/index.vue']
      },
      proxy: {
        [prefix]: { target, changeOrigin: true, rewrite: path => path.slice(prefix.length) },
        '/profile': { target, changeOrigin: true },
        '/ws': { target, changeOrigin: true, ws: true }
      }
    }
  }
})
