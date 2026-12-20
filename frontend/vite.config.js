import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { syncPdfjsAssets } from './scripts/sync-pdfjs-assets.js'

function pdfjsAssetsPlugin() {
  return {
    name: 'pdfjs-assets',
    enforce: 'pre',
    configResolved() {
      syncPdfjsAssets()
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssetsPlugin()],
})
