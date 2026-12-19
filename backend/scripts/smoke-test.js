import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function checkpoint(message) {
  console.log(`[smoke] ${message}`)
}

checkpoint('Creating temporary data directory')
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-smoke-'))
process.env.USER_DATA_PATH = tempRoot
process.env.LIBRARY_DB_PATH = path.join(tempRoot, 'library.db')

checkpoint('Importing database module (loads better-sqlite3)')
const { db, DB_PATH } = await import('../db/database.js')
checkpoint(`Database module imported (${DB_PATH})`)

checkpoint('Importing server module (express, chokidar, routes, metadata parser)')
const { startServer, stopServer } = await import('../server.js')
checkpoint('Server module imported')

const REQUIRED_TABLES = [
  'books',
  'authors',
  'book_authors',
  'tags',
  'book_tags',
  'shelves',
  'shelf_books',
  'watched_folders',
  'books_fts',
]

let exitCode = 0
let server = null

try {
  checkpoint('Querying SQLite schema')
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')")
    .all()
    .map((row) => row.name)

  for (const table of REQUIRED_TABLES) {
    assert.ok(tables.includes(table), `Missing SQLite table: ${table}`)
  }

  checkpoint('Verifying FTS5 virtual table and foreign keys')
  const ftsTable = db
    .prepare("SELECT sql FROM sqlite_master WHERE name = 'books_fts'")
    .get()
  assert.match(ftsTable?.sql ?? '', /fts5/i, 'books_fts must be an FTS5 virtual table')
  assert.equal(
    db.pragma('foreign_keys', { simple: true }),
    1,
    'SQLite foreign key enforcement must be enabled',
  )

  checkpoint('Verifying last_location migration column')
  const bookColumns = db
    .prepare('PRAGMA table_info(books)')
    .all()
    .map((column) => column.name)
  assert.ok(
    bookColumns.includes('last_location'),
    'books.last_location column must exist after migration',
  )

  checkpoint('Checking seeded shelves')
  const shelves = db.prepare('SELECT COUNT(*) AS count FROM shelves').get().count
  assert.ok(shelves >= 3, `Expected seeded shelves, found ${shelves}`)

  checkpoint('Starting Express server and watcher')
  const started = await startServer(0)
  server = started.server
  const { url, port } = started
  checkpoint(`Server listening on ${url}`)

  checkpoint('Requesting /api/health')
  const healthResponse = await fetch(`${url}/api/health`)
  assert.equal(healthResponse.status, 200, 'GET /api/health must return HTTP 200')
  const health = await healthResponse.json()
  assert.equal(health.status, 'ok', 'GET /api/health must report status "ok"')
  assert.equal(health.books, 0, 'Fresh database must start with zero books')
  assert.ok(health.shelves >= 3, 'Health payload must report seeded shelves')

  checkpoint('Requesting /')
  const rootResponse = await fetch(`${url}/`)
  assert.equal(rootResponse.status, 200, 'GET / must return HTTP 200')

  checkpoint('Verifying raw PDF file streaming with Range support')
  const fakePdfPath = path.join(tempRoot, 'smoke-test.pdf')
  const fakePdfContent = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n',
    'ascii',
  )
  fs.writeFileSync(fakePdfPath, fakePdfContent)
  const insertBook = db.prepare(
    `INSERT INTO books (title, file_hash, file_path, format, language, file_size)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
  const testBookId = Number(
    insertBook.run(
      'Smoke Test PDF',
      'smoke-test-file-hash',
      fakePdfPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )

  const rangeResponse = await fetch(`${url}/api/books/${testBookId}/file`, {
    headers: { Range: 'bytes=0-7' },
  })
  assert.equal(rangeResponse.status, 206, 'Range request must return HTTP 206')
  assert.match(
    rangeResponse.headers.get('content-type') ?? '',
    /application\/pdf/i,
    'PDF file must stream with application/pdf content type',
  )
  assert.equal(
    rangeResponse.headers.get('accept-ranges'),
    'bytes',
    'File endpoint must advertise byte range support',
  )
  const rangeBody = Buffer.from(await rangeResponse.arrayBuffer())
  assert.equal(rangeBody.toString('latin1'), '%PDF-1.4', 'Range bytes must match file content')

  checkpoint('Verifying progress and last_location persistence')
  const patchResponse = await fetch(`${url}/api/books/${testBookId}/progress`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reading_progress: 37,
      last_location: { page: 12, chapterIndex: 11, scrollRatio: 0.4 },
    }),
  })
  assert.equal(patchResponse.status, 200, 'PATCH progress must return HTTP 200')
  const patchBody = await patchResponse.json()
  assert.equal(patchBody.progress, 37, 'Response must echo stored progress')
  assert.equal(patchBody.lastLocation?.page, 12, 'Response must echo stored page location')

  const storedBook = db
    .prepare('SELECT reading_progress, last_location FROM books WHERE id = ?')
    .get(testBookId)
  assert.equal(storedBook.reading_progress, 37, 'SQLite must store reading_progress')
  assert.equal(typeof storedBook.last_location, 'string', 'SQLite must store last_location JSON')
  assert.equal(
    JSON.parse(storedBook.last_location).chapterIndex,
    11,
    'last_location JSON must preserve chapterIndex',
  )

  const bookResponse = await fetch(`${url}/api/books/${testBookId}`)
  assert.equal(bookResponse.status, 200, 'GET book must return HTTP 200')
  const bookBody = await bookResponse.json()
  assert.equal(bookBody.progress, 37, 'Book payload must expose stored progress')
  assert.equal(bookBody.currentPage, 12, 'Book payload must expose saved page location')
  assert.equal(bookBody.lastLocation?.scrollRatio, 0.4, 'Book payload must expose scrollRatio')

  const invalidPatch = await fetch(`${url}/api/books/${testBookId}/progress`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reading_progress: 37, last_location: 'not-json' }),
  })
  assert.equal(invalidPatch.status, 400, 'Malformed last_location must return HTTP 400')

  checkpoint('Requesting unknown API route')
  const missingResponse = await fetch(`${url}/api/does-not-exist`)
  assert.equal(missingResponse.status, 404, 'Unknown API routes must return HTTP 404')

  console.log(
    `Smoke test passed: API healthy on port ${port}; SQLite schema and FTS5 verified at ${DB_PATH}`,
  )
} catch (error) {
  console.error(error)
  exitCode = 1
} finally {
  checkpoint('Stopping server and watcher')
  try {
    await stopServer()
  } catch (error) {
    console.error(`Failed to stop server cleanly: ${error.message}`)
    exitCode = 1
  }
  if (server?.listening) {
    checkpoint('Closing Express server')
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections()
        }
      })
    } catch (error) {
      console.error(`Failed to close Express server cleanly: ${error.message}`)
      exitCode = 1
    }
  }
  checkpoint('Closing SQLite database')
  try {
    if (db.open) db.close()
  } catch (error) {
    console.error(`Failed to close database cleanly: ${error.message}`)
    exitCode = 1
  }
  checkpoint('Removing temporary data directory')
  fs.rmSync(tempRoot, { recursive: true, force: true })
  checkpoint(`Exiting with code ${exitCode}`)
}

process.exit(exitCode)
