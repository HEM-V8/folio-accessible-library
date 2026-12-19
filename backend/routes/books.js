import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { COVERS_DIR, db } from '../db/database.js'
import { extractBookContent } from '../services/metadataParser.js'

const router = Router()

const DEFAULT_PAGE_COUNT = 280

const FILE_CONTENT_TYPES = {
  PDF: 'application/pdf',
  EPUB: 'application/epub+zip',
  MOBI: 'application/x-mobipocket-ebook',
  AZW3: 'application/vnd.amazon.ebook',
}

function clampInt(value, min, max, fallback) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

function normalizeLastLocation(value) {
  if (!value) return null
  let source = value
  if (typeof value === 'string') {
    try {
      source = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null
  const pageNum = Number(source.page)
  const chapterNum = Number(source.chapterIndex)
  const scrollNum = Number(source.scrollRatio)
  return {
    page: Number.isFinite(pageNum) && pageNum > 0 ? Math.round(pageNum) : null,
    chapterIndex:
      Number.isFinite(chapterNum) && chapterNum >= 0 ? Math.round(chapterNum) : null,
    scrollRatio: Number.isFinite(scrollNum)
      ? Math.min(1, Math.max(0, scrollNum))
      : 0,
  }
}

function parseStoredLocation(raw) {
  if (!raw) return null
  return normalizeLastLocation(raw)
}

const BOOK_SELECT = `
  SELECT b.*,
    (SELECT group_concat(a.name, ' | ')
     FROM book_authors ba JOIN authors a ON a.id = ba.author_id
     WHERE ba.book_id = b.id) AS author_names,
    (SELECT sb.shelf_id
     FROM shelf_books sb
     WHERE sb.book_id = b.id
     ORDER BY sb.position ASC, sb.shelf_id ASC
     LIMIT 1) AS shelf_id
  FROM books b
`

function formatFileSize(bytes) {
  const size = Number(bytes) || 0
  if (size >= 1024 ** 3) return `${(size / 1024 ** 3).toFixed(1)} GB`
  if (size >= 1024 ** 2) return `${(size / 1024 ** 2).toFixed(1)} MB`
  if (size >= 1024) return `${Math.round(size / 1024)} KB`
  return `${size} B`
}

function parseAuthors(row) {
  const raw = row.author_names || ''
  return raw
    .split(' | ')
    .map((name) => name.trim())
    .filter(Boolean)
}

function toBookJson(row, { tags = [] } = {}) {
  const pageCount = Number(row.page_count) > 0 ? Number(row.page_count) : DEFAULT_PAGE_COUNT
  const progress = Math.min(100, Math.max(0, Number(row.reading_progress) || 0))
  const lastLocation = parseStoredLocation(row.last_location)
  const progressPage = Math.round((progress / 100) * pageCount) || 1
  const savedPage =
    lastLocation?.page != null
      ? clampInt(lastLocation.page, 1, pageCount, progressPage)
      : progressPage
  const currentPage = Math.min(pageCount, Math.max(1, savedPage))
  const authors = parseAuthors(row)

  return {
    id: row.id,
    title: row.title,
    author: authors.join(' | '),
    authors,
    language: row.language,
    format: row.format,
    cover: row.cover_path || '/covers/placeholder.svg',
    year: row.published_year ?? null,
    fileSize: formatFileSize(row.file_size),
    fileSizeBytes: row.file_size,
    isbn: row.isbn || '',
    description: row.description || '',
    shelfId: row.shelf_id ?? null,
    pages: pageCount,
    currentPage,
    progress,
    lastLocation,
    addedAt: row.added_at,
    tags,
  }
}

function buildFtsQuery(raw) {
  const tokens = raw
    .replace(/["'{}()[\]:^*]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
  if (tokens.length === 0) return ''
  return tokens.map((token) => `"${token}"*`).join(' AND ')
}

router.get('/', (req, res) => {
  const rawLang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'ALL'
  const lowered = rawLang.toLowerCase()
  const lang = ['ar', 'fr', 'en'].includes(lowered) ? lowered : 'ALL'
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  const matchQuery = buildFtsQuery(q)

  let rows
  if (matchQuery) {
    const params = [matchQuery]
    let sql = `${BOOK_SELECT} JOIN books_fts ON books_fts.rowid = b.id WHERE books_fts MATCH ?`
    if (lang !== 'ALL') {
      sql += ' AND b.language = ?'
      params.push(lang)
    }
    sql += ' ORDER BY bm25(books_fts) ASC, b.added_at DESC'
    rows = db.prepare(sql).all(...params)
  } else {
    const params = []
    let sql = BOOK_SELECT
    if (lang !== 'ALL') {
      sql += ' WHERE b.language = ?'
      params.push(lang)
    }
    sql += ' ORDER BY b.added_at DESC, b.id DESC'
    rows = db.prepare(sql).all(...params)
  }

  const books = rows.map((row) => toBookJson(row))
  res.json({ books, total: books.length })
})

router.get('/:id/content', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid book id' })
  }
  const row = db
    .prepare('SELECT id, title, language, format, file_path FROM books WHERE id = ?')
    .get(id)
  if (!row) return res.status(404).json({ error: 'Book not found' })

  try {
    const content = await extractBookContent(row.file_path, row.format, {
      bookId: row.id,
      coversDir: COVERS_DIR,
    })
    return res.json({
      bookId: row.id,
      title: row.title,
      language: row.language,
      format: row.format,
      totalPages: content.pages,
      chapters: content.chapters,
    })
  } catch (error) {
    return res.status(422).json({
      error: 'Unable to extract book content',
      details: error.message,
    })
  }
})

router.get('/:id/file', (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid book id' })
  }
  const row = db
    .prepare('SELECT id, format, file_path FROM books WHERE id = ?')
    .get(id)
  if (!row) return res.status(404).json({ error: 'Book not found' })
  if (!row.file_path) {
    return res.status(404).json({ error: 'Book file not found' })
  }
  const filePath = path.resolve(row.file_path)
  let isFile = false
  try {
    isFile = fs.statSync(filePath).isFile()
  } catch {
    isFile = false
  }
  if (!isFile) return res.status(404).json({ error: 'Book file missing on disk' })

  const contentType = FILE_CONTENT_TYPES[row.format] || 'application/octet-stream'
  res.setHeader('Content-Type', contentType)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Cache-Control', 'private, max-age=3600')
  return res.sendFile(filePath, (error) => {
    if (!error) return
    if (res.headersSent) {
      if (typeof res.destroy === 'function') res.destroy()
      return
    }
    const status = error.status || error.statusCode || 500
    res.status(status).json({ error: 'Unable to stream book file' })
  })
})

router.get('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid book id' })
  }
  const row = db.prepare(`${BOOK_SELECT} WHERE b.id = ?`).get(id)
  if (!row) return res.status(404).json({ error: 'Book not found' })
  const tags = db
    .prepare(
      `SELECT t.name FROM tags t
       JOIN book_tags bt ON bt.tag_id = t.id
       WHERE bt.book_id = ? ORDER BY t.name`,
    )
    .all(id)
    .map((tag) => tag.name)
  return res.json(toBookJson(row, { tags }))
})

router.patch('/:id/progress', (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid book id' })
  }
  const rawProgress = req.body?.reading_progress ?? req.body?.progress
  const progress = Number(rawProgress)
  if (!Number.isFinite(progress)) {
    return res
      .status(400)
      .json({ error: 'reading_progress must be a number between 0 and 100' })
  }
  const clamped = Math.min(100, Math.max(0, progress))
  const rawLocation = req.body?.last_location ?? req.body?.lastLocation
  let storedLocation = null
  if (rawLocation !== undefined && rawLocation !== null && rawLocation !== '') {
    const normalized = normalizeLastLocation(rawLocation)
    if (!normalized) {
      return res.status(400).json({
        error: 'last_location must be a JSON object with page, chapterIndex, scrollRatio',
      })
    }
    storedLocation = JSON.stringify(normalized)
  }
  const result = storedLocation
    ? db
        .prepare(
          'UPDATE books SET reading_progress = ?, last_location = ? WHERE id = ?',
        )
        .run(clamped, storedLocation, id)
    : db
        .prepare('UPDATE books SET reading_progress = ? WHERE id = ?')
        .run(clamped, id)
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Book not found' })
  }
  return res.json({
    success: true,
    bookId: id,
    progress: clamped,
    reading_progress: clamped,
    last_location: storedLocation,
    lastLocation: storedLocation ? JSON.parse(storedLocation) : null,
  })
})

export default router
