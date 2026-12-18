import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { COVERS_DIR, db } from '../db/database.js'
import { extractMetadata, FORMAT_BY_EXTENSION } from './metadataParser.js'

export const SUPPORTED_EXTENSIONS = new Set(Object.keys(FORMAT_BY_EXTENSION))

const HASH_SAMPLE_BYTES = 2 * 1024 * 1024

function createStats() {
  return { scanned: 0, added: 0, duplicatesSkipped: 0, errors: [] }
}

function recordError(stats, message) {
  const text = String(message)
  if (stats) stats.errors.push(text)
  console.error(`[scanner] ${text}`)
}

/**
 * SHA-256 of the first 2 MB of the file + its byte size.
 * Fast, deterministic identity for local deduplication of e-books.
 */
export async function computeFileHash(filePath) {
  const stat = await fsp.stat(filePath)
  const sampleSize = Math.min(stat.size, HASH_SAMPLE_BYTES)
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    if (sampleSize === 0) {
      hash.update(`:${stat.size}`)
      resolve(hash.digest('hex'))
      return
    }
    const stream = fs.createReadStream(filePath, { start: 0, end: sampleSize - 1 })
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => {
      hash.update(`:${stat.size}`)
      resolve(hash.digest('hex'))
    })
  })
}

async function walkDirectory(dir, files) {
  const entries = await fsp.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await walkDirectory(fullPath, files)
    } else if (
      entry.isFile() &&
      SUPPORTED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    ) {
      files.push(fullPath)
    }
  }
  return files
}

export async function collectBookFiles(folderPath) {
  const files = []
  await walkDirectory(folderPath, files)
  return files
}

function splitAuthors(metadata) {
  if (Array.isArray(metadata.authors) && metadata.authors.length > 0) {
    return metadata.authors
  }
  const raw = metadata.author || ''
  const parts = raw
    .split(/\s*;\s*/)
    .map((name) => name.trim())
    .filter(Boolean)
  return parts.length ? parts : ['Unknown Author']
}

function insertBookRecord(filePath, fileHash, stat, metadata) {
  const insertBook = db.prepare(`
    INSERT INTO books (
      title, isbn, file_hash, file_path, format, language, cover_path,
      file_size, published_year, description, page_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertAuthor = db.prepare('INSERT OR IGNORE INTO authors (name) VALUES (?)')
  const selectAuthor = db.prepare('SELECT id FROM authors WHERE name = ?')
  const linkAuthor = db.prepare(
    'INSERT OR IGNORE INTO book_authors (book_id, author_id) VALUES (?, ?)',
  )
  const insertTag = db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)')
  const selectTag = db.prepare('SELECT id FROM tags WHERE name = ?')
  const linkTag = db.prepare('INSERT OR IGNORE INTO book_tags (book_id, tag_id) VALUES (?, ?)')

  const insertAll = db.transaction(() => {
    const format = FORMAT_BY_EXTENSION[path.extname(filePath).toLowerCase()] || 'EPUB'
    const result = insertBook.run(
      metadata.title || 'Untitled',
      metadata.isbn || null,
      fileHash,
      filePath,
      format,
      metadata.language || 'en',
      metadata.coverPath || null,
      stat.size,
      metadata.publishedYear || null,
      metadata.description || null,
      metadata.pageCount || null,
    )
    const bookId = Number(result.lastInsertRowid)

    for (const authorName of splitAuthors(metadata)) {
      insertAuthor.run(authorName)
      const author = selectAuthor.get(authorName)
      if (author) linkAuthor.run(bookId, author.id)
    }

    const tags = Array.isArray(metadata.tags) ? metadata.tags : []
    for (const tagName of tags) {
      const trimmed = typeof tagName === 'string' ? tagName.trim() : ''
      if (!trimmed) continue
      insertTag.run(trimmed)
      const tag = selectTag.get(trimmed)
      if (tag) linkTag.run(bookId, tag.id)
    }

    return bookId
  })

  return insertAll()
}

export async function indexFile(filePath, { stats, coversDir = COVERS_DIR } = {}) {
  const ext = path.extname(filePath).toLowerCase()
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    return { status: 'ignored' }
  }

  let stat
  try {
    stat = await fsp.stat(filePath)
    if (!stat.isFile()) return { status: 'ignored' }
  } catch (error) {
    recordError(stats, `Cannot read ${filePath}: ${error.message}`)
    return { status: 'error', error: error.message }
  }
  if (stats) stats.scanned += 1

  let fileHash
  try {
    fileHash = await computeFileHash(filePath)
  } catch (error) {
    recordError(stats, `Failed to hash ${filePath}: ${error.message}`)
    return { status: 'error', error: error.message }
  }

  const existing = db
    .prepare('SELECT id FROM books WHERE file_hash = ? OR file_path = ? LIMIT 1')
    .get(fileHash, filePath)
  if (existing) {
    if (stats) stats.duplicatesSkipped += 1
    return { status: 'duplicate', id: existing.id }
  }

  const metadata = await extractMetadata(filePath, { fileHash, coversDir })

  try {
    const bookId = insertBookRecord(filePath, fileHash, stat, metadata)
    if (stats) stats.added += 1
    return { status: 'added', id: bookId }
  } catch (error) {
    if (String(error.code || '').startsWith('SQLITE_CONSTRAINT')) {
      if (stats) stats.duplicatesSkipped += 1
      return { status: 'duplicate' }
    }
    recordError(stats, `Failed to index ${filePath}: ${error.message}`)
    return { status: 'error', error: error.message }
  }
}

export async function scanFolders(folders = [], { coversDir = COVERS_DIR } = {}) {
  const stats = createStats()
  const foldersSummary = []

  for (const rawFolder of folders) {
    if (typeof rawFolder !== 'string' || !rawFolder.trim()) continue
    const folderPath = path.resolve(rawFolder.trim())

    let folderStat
    try {
      folderStat = await fsp.stat(folderPath)
    } catch {
      recordError(stats, `Folder not found: ${folderPath}`)
      foldersSummary.push({ folder: folderPath, files: 0, error: 'not found' })
      continue
    }
    if (!folderStat.isDirectory()) {
      recordError(stats, `Not a directory: ${folderPath}`)
      foldersSummary.push({ folder: folderPath, files: 0, error: 'not a directory' })
      continue
    }

    let files
    try {
      files = await collectBookFiles(folderPath)
    } catch (error) {
      recordError(stats, `Failed to read ${folderPath}: ${error.message}`)
      foldersSummary.push({ folder: folderPath, files: 0, error: error.message })
      continue
    }

    for (const filePath of files) {
      await indexFile(filePath, { stats, coversDir })
    }
    foldersSummary.push({ folder: folderPath, files: files.length })
  }

  return {
    scanned: stats.scanned,
    added: stats.added,
    duplicatesSkipped: stats.duplicatesSkipped,
    errors: stats.errors,
    folders: foldersSummary,
  }
}
