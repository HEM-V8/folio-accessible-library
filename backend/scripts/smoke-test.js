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
