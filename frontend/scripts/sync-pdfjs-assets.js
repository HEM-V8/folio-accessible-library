import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_ROOT = path.resolve(__dirname, '..')
const PDFJS_ROOT = path.resolve(FRONTEND_ROOT, 'node_modules', 'pdfjs-dist')
const PDFJS_PUBLIC_ROOT = path.resolve(FRONTEND_ROOT, 'public', 'pdfjs')
const PDFJS_ASSET_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
const PDFJS_VERSION_MARKER = path.join(PDFJS_PUBLIC_ROOT, '.pdfjs-version')

function readPdfjsVersion() {
  try {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(PDFJS_ROOT, 'package.json'), 'utf8'),
    )
    return String(packageJson.version || 'unknown')
  } catch {
    return 'unknown'
  }
}

function isPdfjsAssetCacheCurrent(version) {
  try {
    const markerMatches =
      fs.readFileSync(PDFJS_VERSION_MARKER, 'utf8').trim() === version
    if (!markerMatches) return false
    return PDFJS_ASSET_DIRS.every((assetDir) =>
      fs.existsSync(path.join(PDFJS_PUBLIC_ROOT, assetDir)),
    )
  } catch {
    return false
  }
}

export function syncPdfjsAssets({ force = false } = {}) {
  if (!fs.existsSync(PDFJS_ROOT)) {
    console.warn('[pdfjs-assets] pdfjs-dist is not installed; skipping asset copy')
    return false
  }
  const version = readPdfjsVersion()
  if (!force && isPdfjsAssetCacheCurrent(version)) return false
  fs.mkdirSync(PDFJS_PUBLIC_ROOT, { recursive: true })
  for (const assetDir of PDFJS_ASSET_DIRS) {
    const sourceDir = path.join(PDFJS_ROOT, assetDir)
    if (!fs.existsSync(sourceDir)) continue
    fs.cpSync(sourceDir, path.join(PDFJS_PUBLIC_ROOT, assetDir), {
      recursive: true,
      force: true,
    })
  }
  fs.writeFileSync(PDFJS_VERSION_MARKER, `${version}\n`)
  return true
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (isDirectExecution) {
  try {
    const synced = syncPdfjsAssets()
    if (synced) {
      console.log(
        `[pdfjs-assets] Synced pdfjs-dist ${readPdfjsVersion()} assets into public/pdfjs`,
      )
    }
  } catch (error) {
    console.error('[pdfjs-assets] Failed to sync PDF.js assets:', error)
    process.exitCode = 1
  }
}
