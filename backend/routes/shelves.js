import { Router } from 'express'
import { db } from '../db/database.js'

const router = Router()
const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/

function toShelfJson(row) {
  return {
    id: row.id,
    name: row.name,
    direction: row.direction,
    colorTheme: row.color_theme,
    bookCount: row.book_count ?? 0,
  }
}

const SHELF_SELECT = `
  SELECT s.*,
    (SELECT COUNT(*) FROM shelf_books sb WHERE sb.shelf_id = s.id) AS book_count
  FROM shelves s
`

router.get('/', (req, res) => {
  const rows = db.prepare(`${SHELF_SELECT} ORDER BY s.id ASC`).all()
  res.json({ shelves: rows.map(toShelfJson) })
})

router.post('/', (req, res) => {
  const rawName = req.body?.name
  if (typeof rawName !== 'string' || rawName.trim().length === 0) {
    return res.status(400).json({ error: 'Shelf name is required' })
  }
  const name = rawName.trim().slice(0, 80)
  const rawDirection = req.body?.direction
  const direction =
    rawDirection === 'rtl' || rawDirection === 'ltr'
      ? rawDirection
      : ARABIC_SCRIPT_RE.test(name)
        ? 'rtl'
        : 'ltr'
  const rawTheme = req.body?.colorTheme
  const colorTheme =
    typeof rawTheme === 'string' && rawTheme.trim() ? rawTheme.trim().slice(0, 40) : 'blue'

  try {
    const result = db
      .prepare('INSERT INTO shelves (name, direction, color_theme) VALUES (?, ?, ?)')
      .run(name, direction, colorTheme)
    const row = db.prepare(`${SHELF_SELECT} WHERE s.id = ?`).get(Number(result.lastInsertRowid))
    return res.status(201).json({ shelf: toShelfJson(row) })
  } catch (error) {
    if (String(error.code || '').startsWith('SQLITE_CONSTRAINT')) {
      return res.status(409).json({ error: 'A shelf with this name already exists' })
    }
    throw error
  }
})

router.put('/:shelfId/move', (req, res) => {
  const shelfId = Number(req.params.shelfId)
  const bookId = Number(req.body?.bookId)
  if (!Number.isInteger(shelfId) || shelfId <= 0 || !Number.isInteger(bookId) || bookId <= 0) {
    return res.status(400).json({ error: 'Valid shelfId and bookId are required' })
  }

  const shelf = db.prepare('SELECT id FROM shelves WHERE id = ?').get(shelfId)
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' })
  const book = db.prepare('SELECT id FROM books WHERE id = ?').get(bookId)
  if (!book) return res.status(404).json({ error: 'Book not found' })

  const rawPosition = req.body?.position
  const move = db.transaction(() => {
    db.prepare('DELETE FROM shelf_books WHERE book_id = ?').run(bookId)
    let position
    if (rawPosition !== undefined && rawPosition !== null && Number.isFinite(Number(rawPosition))) {
      position = Math.max(0, Math.trunc(Number(rawPosition)))
    } else {
      const next = db
        .prepare(
          'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM shelf_books WHERE shelf_id = ?',
        )
        .get(shelfId)
      position = next.next
    }
    db.prepare(
      'INSERT INTO shelf_books (shelf_id, book_id, position) VALUES (?, ?, ?)',
    ).run(shelfId, bookId, position)
    return position
  })

  const position = move()
  return res.json({ success: true, shelfId, bookId, position })
})

export default router
