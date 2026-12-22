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
  if (!Number.isInteger(shelfId) || shelfId <= 0) {
    return res.status(400).json({ error: 'Valid shelfId is required' })
  }

  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {}
  const isBatch = Object.prototype.hasOwnProperty.call(body, 'bookIds')

  if (isBatch && Object.prototype.hasOwnProperty.call(body, 'bookId')) {
    return res.status(400).json({ error: 'Provide either bookId or bookIds, not both' })
  }

  let bookIds
  if (isBatch) {
    if (!Array.isArray(body.bookIds) || body.bookIds.length === 0) {
      return res.status(400).json({
        error: 'bookIds must be a non-empty array of positive integer book ids',
      })
    }
    bookIds = []
    const seen = new Set()
    for (const rawBookId of body.bookIds) {
      const bookId = Number(rawBookId)
      if (!Number.isInteger(bookId) || bookId <= 0) {
        return res.status(400).json({
          error: 'bookIds must be a non-empty array of positive integer book ids',
        })
      }
      if (!seen.has(bookId)) {
        seen.add(bookId)
        bookIds.push(bookId)
      }
    }
  } else {
    const bookId = Number(body.bookId)
    if (!Number.isInteger(bookId) || bookId <= 0) {
      return res.status(400).json({ error: 'Valid shelfId and bookId are required' })
    }
    bookIds = [bookId]
  }

  const shelf = db.prepare('SELECT id FROM shelves WHERE id = ?').get(shelfId)
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' })

  const findBook = db.prepare('SELECT id FROM books WHERE id = ?')
  const missingIds = bookIds.filter((bookId) => !findBook.get(bookId))
  if (missingIds.length > 0) {
    if (isBatch) {
      return res.status(404).json({ error: 'Book not found', missingIds })
    }
    return res.status(404).json({ error: 'Book not found' })
  }

  const rawPosition = body.position
  const deleteMembership = db.prepare('DELETE FROM shelf_books WHERE book_id = ?')
  const insertMembership = db.prepare(
    'INSERT INTO shelf_books (shelf_id, book_id, position) VALUES (?, ?, ?)',
  )
  const nextPositionQuery = db.prepare(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM shelf_books WHERE shelf_id = ?',
  )

  const move = db.transaction(() => {
    for (const bookId of bookIds) deleteMembership.run(bookId)
    let position
    if (
      !isBatch &&
      rawPosition !== undefined &&
      rawPosition !== null &&
      Number.isFinite(Number(rawPosition))
    ) {
      position = Math.max(0, Math.trunc(Number(rawPosition)))
    } else {
      position = nextPositionQuery.get(shelfId).next
    }
    const moves = []
    for (const bookId of bookIds) {
      insertMembership.run(shelfId, bookId, position)
      moves.push({ bookId, position })
      position += 1
    }
    return moves
  })

  const moves = move()
  if (!isBatch) {
    return res.json({
      success: true,
      shelfId,
      bookId: bookIds[0],
      position: moves[0].position,
    })
  }
  return res.json({
    success: true,
    shelfId,
    bookIds,
    movedCount: bookIds.length,
    moves,
  })
})

export default router
