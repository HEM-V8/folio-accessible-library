import { Router } from 'express'
import { db } from '../db/database.js'
import { extractBookContent } from '../services/metadataParser.js'

const router = Router()

const DEFAULT_PAGE_COUNT = 280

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
  const currentPage = Math.min(
    pageCount,
    Math.max(1, Math.round((progress / 100) * pageCount) || 1),
  )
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
    const content = await extractBookContent(row.file_path, row.format)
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
  const progress = Number(req.body?.progress)
  if (!Number.isFinite(progress)) {
    return res.status(400).json({ error: 'progress must be a number between 0 and 100' })
  }
  const clamped = Math.min(100, Math.max(0, progress))
  const result = db
    .prepare('UPDATE books SET reading_progress = ? WHERE id = ?')
    .run(clamped, id)
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Book not found' })
  }
  return res.json({ success: true, bookId: id, progress: clamped })
})

export default router
