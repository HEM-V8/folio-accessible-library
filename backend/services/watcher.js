import fs from 'node:fs'
import path from 'node:path'
import { watch } from 'chokidar'
import { db } from '../db/database.js'
import { indexFile, SUPPORTED_EXTENSIONS } from './scanner.js'

let watcher = null

function getWatchedFolders() {
  return db
    .prepare('SELECT folder_path FROM watched_folders ORDER BY id')
    .all()
    .map((row) => row.folder_path)
    .filter((folderPath) => {
      try {
        return fs.statSync(folderPath).isDirectory()
      } catch {
        return false
      }
    })
}

async function handleNewFile(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase()
    if (!SUPPORTED_EXTENSIONS.has(ext)) return
    const result = await indexFile(filePath)
    if (result.status === 'added') {
      console.log(`[watcher] Indexed new book #${result.id}: ${path.basename(filePath)}`)
    }
  } catch (error) {
    console.error(`[watcher] Failed to index ${filePath}: ${error.message}`)
  }
}

export function startWatcher() {
  if (watcher) {
    watcher.close().catch(() => {})
    watcher = null
  }
  const folders = getWatchedFolders()
  if (folders.length === 0) return null

  watcher = watch(folders, {
    ignoreInitial: true,
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 250 },
    ignored: (filePath, stats) => {
      if (path.basename(filePath).startsWith('.')) return true
      if (stats?.isFile()) {
        return !SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase())
      }
      return false
    },
  })

  watcher.on('add', handleNewFile)
  watcher.on('error', (error) => {
    console.error(`[watcher] ${error.message}`)
  })
  console.log(`[watcher] Watching ${folders.length} folder(s) for new books.`)
  return watcher
}

export async function stopWatcher() {
  if (!watcher) return
  const current = watcher
  watcher = null
  await current.close()
}

export function refreshWatcher() {
  return startWatcher()
}
