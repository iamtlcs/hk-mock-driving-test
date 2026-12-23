import { defineConfig } from 'vite'
export default defineConfig({
  server: { watch: { usePolling: true, interval: 450, ignored: ['**/unity-project/**'] } },
  build: { chunkSizeWarningLimit: 1500 },
})
