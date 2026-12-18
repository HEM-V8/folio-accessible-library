import path from 'node:path'
import { Router } from 'express'
import { db } from '../db/database.js'
import { scanFolders } from '../services/scanner.js'
import { refreshWatcher } from '../services/watcher.js'

const router = Router()

router.post('/', async (req, res) => {
  const rawFolders = req.body?.folders
  if (!Array.isArray(rawFolders) || rawFolders.length === 0) {
    return res.status(400).json({ error: 'folders must be a non-empty array of paths' })
  }

  const folders = [
    ...new Set(
      rawFolders
        .filter((folder) => typeof folder === 'string' && folder.trim().length > 0)
        .map((folder) => path.resolve(folder.trim())),
    ),
  ]
  if (folders.length === 0) {
    return res.status(400).json({ error: 'folders must contain at least one valid path' })
  }

  const insertFolder = db.prepare(
    'INSERT OR IGNORE INTO watched_folders (folder_path) VALUES (?)',
  )
  const saveFolders = db.transaction(() => {
    for (const folder of folders) insertFolder.run(folder)
  })
  saveFolders()

  const summary = await scanFolders(folders)

  const markScanned = db.prepare(
    "UPDATE watched_folders SET last_scanned = datetime('now') WHERE folder_path = ?",
  )
  const updateScans = db.transaction(() => {
    for (const folder of folders) markScanned.run(folder)
  })
  updateScans()

  refreshWatcher()

  return res.json({ success: true, ...summary })
})

export default router
