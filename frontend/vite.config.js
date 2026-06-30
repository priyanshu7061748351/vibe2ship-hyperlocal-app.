import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/gov': {
        target: 'https://api.postalpincode.in',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/gov/, '')
      }
    }
  }
})