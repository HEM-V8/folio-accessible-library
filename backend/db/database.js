import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const BACKEND_ROOT = path.resolve(__dirname, '..')

const appRequire = createRequire(path.join(BACKEND_ROOT, '..', 'package.json'))
const localRequire = createRequire(import.meta.url)
let Database
try {
  Database = appRequire('better-sqlite3')
} catch {
  Database = localRequire('better-sqlite3')
}

const USER_DATA_PATH = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH)
  : null

export const DATA_DIR = USER_DATA_PATH || path.join(BACKEND_ROOT, 'data')
export const COVERS_DIR = USER_DATA_PATH
  ? path.join(USER_DATA_PATH, 'covers')
  : path.join(BACKEND_ROOT, 'covers')
export const UPLOADS_DIR = USER_DATA_PATH
  ? path.join(USER_DATA_PATH, 'uploads')
  : path.join(BACKEND_ROOT, 'uploads')
export const DB_PATH = process.env.LIBRARY_DB_PATH || path.join(DATA_DIR, 'library.db')

fs.mkdirSync(DATA_DIR, { recursive: true })
fs.mkdirSync(COVERS_DIR, { recursive: true })
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
db.pragma('busy_timeout = 5000')

const schemaPath = path.join(__dirname, 'schema.sql')
db.exec(fs.readFileSync(schemaPath, 'utf8'))

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

ensureColumn('books', 'last_location', 'TEXT')
ensureColumn(
  'books',
  'is_favorite',
  'INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1))',
)

export const DEFAULT_SHELVES = [
  { name: 'الروايات العربية', direction: 'rtl', colorTheme: 'teal' },
  { name: 'Sciences & Tech', direction: 'ltr', colorTheme: 'blue' },
  { name: 'Favorites', direction: 'ltr', colorTheme: 'indigo' },
]

function ensurePlaceholderCover() {
  const target = path.join(COVERS_DIR, 'placeholder.svg')
  if (fs.existsSync(target)) return
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600" role="img" aria-label="Folio book cover placeholder">
  <rect width="400" height="600" fill="#FAF9F6"/>
  <rect x="18" y="18" width="364" height="564" rx="12" fill="#F3EFE8" stroke="#3B2F2A" stroke-width="6"/>
  <path d="M120 210h160v180H120z" fill="none" stroke="#7C3A1D" stroke-width="14" stroke-linejoin="round"/>
  <path d="M200 210v180" stroke="#7C3A1D" stroke-width="10"/>
  <path d="M140 250h40M140 285h40M220 250h40M220 285h40" stroke="#7C3A1D" stroke-width="8" stroke-linecap="round"/>
  <text x="200" y="455" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="34" fill="#3B2F2A">Folio</text>
  <text x="200" y="492" text-anchor="middle" font-family="'Source Code Pro', monospace" font-size="14" letter-spacing="2" fill="#7C3A1D">LOCAL LIBRARY</text>
</svg>
`
  fs.writeFileSync(target, svg, 'utf8')
}

function seedShelves() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM shelves').get()
  if (count > 0) return
  const insert = db.prepare(
    'INSERT INTO shelves (name, direction, color_theme) VALUES (?, ?, ?)',
  )
  const seed = db.transaction(() => {
    for (const shelf of DEFAULT_SHELVES) {
      insert.run(shelf.name, shelf.direction, shelf.colorTheme)
    }
  })
  seed()
}

function syncBooksFts() {
  const resync = db.transaction(() => {
    db.prepare('DELETE FROM books_fts').run()
    db.prepare(
      `INSERT INTO books_fts(rowid, title, authors)
       SELECT b.id, b.title,
         COALESCE(
           (SELECT group_concat(a.name, ' | ')
            FROM book_authors ba JOIN authors a ON a.id = ba.author_id
            WHERE ba.book_id = b.id),
           ''
         )
       FROM books b`,
    ).run()
  })
  resync()
}

ensurePlaceholderCover()
seedShelves()
syncBooksFts()

export function initializeDatabase() {
  return db
}

export { db }
export default db
