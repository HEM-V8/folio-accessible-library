import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PDFJS_ROOT = path.resolve(__dirname, 'node_modules', 'pdfjs-dist')
const PDFJS_ASSET_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
const PDFJS_ASSET_URL = '/pdfjs'
const PDFJS_ASSET_CACHE = 'public, max-age=604800, immutable'

const PDFJS_MIME_TYPES = {
  '.bcmap': 'application/octet-stream',
  '.icc': 'application/vnd.iccprofile',
  '.js': 'text/javascript',
  '.otf': 'font/otf',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
}

function servePdfjsAsset(req, res, next) {
  const requestPath = decodeURIComponent((req.url || '').split('?')[0])
  const filePath = path.resolve(PDFJS_ROOT, `.${requestPath}`)

  if (!filePath.startsWith(`${PDFJS_ROOT}${path.sep}`)) {
    next()
    return
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      next()
      return
    }

    res.setHeader(
      'Content-Type',
      PDFJS_MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    )
    res.setHeader('Cache-Control', PDFJS_ASSET_CACHE)
    fs.createReadStream(filePath).pipe(res)
  })
}

function pdfjsAssetsPlugin() {
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use(PDFJS_ASSET_URL, servePdfjsAsset)
    },
    writeBundle(outputOptions) {
      const outDir = outputOptions.dir || path.resolve(__dirname, 'dist')
      for (const assetDir of PDFJS_ASSET_DIRS) {
        const sourceDir = path.join(PDFJS_ROOT, assetDir)
        if (!fs.existsSync(sourceDir)) continue
        fs.cpSync(sourceDir, path.join(outDir, 'pdfjs', assetDir), { recursive: true })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssetsPlugin()],
})
