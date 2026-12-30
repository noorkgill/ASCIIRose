import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'single' && viteSingleFile()],
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 2000 },
}))
