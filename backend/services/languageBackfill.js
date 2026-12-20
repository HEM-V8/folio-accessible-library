import fs from 'node:fs'
import { db } from '../db/database.js'
import { detectPdfLanguageFromFile } from './metadataParser.js'

const PDF_LANGUAGE_BACKFILL_VERSION = 1

export async function backfillPdfLanguages({ force = false } = {}) {
  const currentVersion = Number(db.pragma('user_version', { simple: true })) || 0
  if (!force && currentVersion >= PDF_LANGUAGE_BACKFILL_VERSION) {
    return { skipped: true, checked: 0, updated: 0 }
  }

  const rows = db
    .prepare(
      `SELECT id, file_path, language
       FROM books
       WHERE UPPER(COALESCE(format, '')) = 'PDF'
         AND COALESCE(language, '') <> 'ar'`,
    )
    .all()
  const promoted = []
  let checked = 0

  for (const row of rows) {
    if (!row.file_path || !fs.existsSync(row.file_path)) continue
    checked += 1
    const language = await detectPdfLanguageFromFile(row.file_path)
    if (language === 'ar') promoted.push({ id: row.id, language: row.language })
  }

  let updated = 0
  if (promoted.length > 0) {
    const update = db.prepare(
      "UPDATE books SET language = 'ar' WHERE id = ? AND language = ?",
    )
    const applyUpdates = db.transaction((candidates) => {
      let count = 0
      for (const { id, language } of candidates) {
        count += update.run(id, language).changes
      }
      return count
    })
    updated = applyUpdates(promoted)
  }

  db.pragma(`user_version = ${PDF_LANGUAGE_BACKFILL_VERSION}`)
  if (updated > 0) {
    console.log(`[language-backfill] Re-detected ${updated} PDF(s) as Arabic`)
  }
  return { skipped: false, checked, updated }
}
