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
const { db, DB_PATH, COVERS_DIR, UPLOADS_DIR } = await import('../db/database.js')
checkpoint(`Database module imported (${DB_PATH})`)

checkpoint('Importing server module (express, chokidar, routes, metadata parser)')
const { startServer, stopServer } = await import('../server.js')
const { detectLanguage, extractMetadata } = await import('../services/metadataParser.js')
const { prepareCoverBuffer } = await import('../services/coverOptimizer.js')
const { backfillPdfLanguages } = await import('../services/languageBackfill.js')
const { default: sharp } = await import('sharp')
checkpoint('Server module imported')

function encodePdfUtf16Hex(text) {
  return Buffer.from(`\uFEFF${text}`, 'utf16le').swap16().toString('hex').toUpperCase()
}

function buildPdfWithArabicTitle(title) {
  const stream = 'BT /F1 12 Tf 20 100 Td (Arabic metadata test) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Title <${encodePdfUtf16Hex(title)}> /Language (en-US) >>`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf))
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefOffset = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildStoredZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const { name, data } of entries) {
    const nameBuffer = Buffer.from(name, 'utf8')
    const content = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8')
    const checksum = crc32(content)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(content.length, 18)
    local.writeUInt32LE(content.length, 22)
    local.writeUInt16LE(nameBuffer.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBuffer, content)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(content.length, 20)
    central.writeUInt32LE(content.length, 24)
    central.writeUInt16LE(nameBuffer.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuffer)
    offset += local.length + nameBuffer.length + content.length
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, ...centralParts, end])
}

function buildArabicEpub() {
  return buildStoredZip([
    { name: 'mimetype', data: Buffer.from('application/epub+zip', 'ascii') },
    {
      name: 'META-INF/container.xml',
      data: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
    },
    {
      name: 'OEBPS/content.opf',
      data: `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>كتاب عربي من EPUB</dc:title>
    <dc:creator>مؤلف عربي</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="bookid">urn:uuid:smoke-arabic-epub</dc:identifier>
  </metadata>
  <manifest>
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter1"/>
  </spine>
</package>`,
    },
    {
      name: 'OEBPS/chapter1.xhtml',
      data: `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>الفصل الأول</title></head>
  <body>
    <h1>الفصل الأول</h1>
    <p>هذا نص عربي للاختبار في مكتبة الكتب الإلكترونية.</p>
  </body>
</html>`,
    },
  ])
}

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
  assert.ok(
    bookColumns.includes('is_favorite'),
    'books.is_favorite column must exist after migration',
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

  checkpoint('Verifying Arabic PDF language detection and backfill')
  assert.equal(
    detectLanguage('en-US', 'متن الأجرومية', 'Unknown Author', 'شرح مبسط'),
    'ar',
    'Arabic title and text must override misleading PDF metadata language',
  )
  assert.equal(
    detectLanguage('fr-FR', 'Un manuel de programmation', 'Auteur inconnu', 'Texte français'),
    'fr',
    'French metadata must remain French without Arabic evidence',
  )
  assert.equal(
    detectLanguage('en', 'Eloquent JavaScript', 'Marijn Haverbeke', 'A modern introduction'),
    'en',
    'English metadata must remain English without Arabic evidence',
  )

  const arabicPdfPath = path.join(tempRoot, 'arabic-metadata-test.pdf')
  fs.writeFileSync(arabicPdfPath, buildPdfWithArabicTitle('كتاب عربي للاختبار'))
  const arabicMetadata = await extractMetadata(arabicPdfPath, {
    fileHash: 'smoke-arabic-pdf',
    coversDir: COVERS_DIR,
  })
  assert.equal(
    arabicMetadata.language,
    'ar',
    'PDF metadata parsing must detect Arabic despite en-US metadata language',
  )
  const arabicBookId = Number(
    db
      .prepare(
        `INSERT INTO books (title, file_hash, file_path, format, language, file_size)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'كتاب عربي للاختبار',
        'smoke-arabic-pdf',
        arabicPdfPath,
        'PDF',
        'en',
        fs.statSync(arabicPdfPath).size,
      ).lastInsertRowid,
  )
  const backfillResult = await backfillPdfLanguages({ force: true })
  assert.equal(backfillResult.updated, 1, 'Backfill must promote the Arabic PDF to language ar')
  const storedLanguage = db
    .prepare('SELECT language FROM books WHERE id = ?')
    .get(arabicBookId).language
  assert.equal(storedLanguage, 'ar', 'Backfilled Arabic PDF must be stored as language ar')

  checkpoint('Verifying hash-bound covers and Arabic EPUB detection')
  assert.match(
    arabicMetadata.coverPath ?? '',
    /^\/covers\/smoke-arabic-pdf\.webp$/,
    'PDF raster cover must be optimized to a hash-bound WebP file',
  )
  const arabicCoverBytes = fs.readFileSync(
    path.join(COVERS_DIR, path.basename(arabicMetadata.coverPath)),
  )
  assert.equal(arabicCoverBytes.subarray(0, 4).toString('ascii'), 'RIFF')
  assert.equal(arabicCoverBytes.subarray(8, 12).toString('ascii'), 'WEBP')
  const secondPdfHash = 'smoke-arabic-pdf-second'
  const secondPdfMetadata = await extractMetadata(arabicPdfPath, {
    fileHash: secondPdfHash,
    coversDir: COVERS_DIR,
  })
  assert.match(
    secondPdfMetadata.coverPath ?? '',
    /^\/covers\/smoke-arabic-pdf-second\.webp$/,
    'Identical content must still bind covers to the supplied unique hash',
  )
  assert.notEqual(
    secondPdfMetadata.coverPath,
    arabicMetadata.coverPath,
    'Different hashes must not overwrite the same cover file',
  )

  checkpoint('Verifying cover optimization rules and non-destructive saves')
  const existingCoverPath = path.join(COVERS_DIR, 'smoke-existing-cover.png')
  const existingCoverBytes = Buffer.from('existing-cover-bytes-must-remain')
  fs.writeFileSync(existingCoverPath, existingCoverBytes)
  const existingCoverMetadata = await extractMetadata(arabicPdfPath, {
    fileHash: 'smoke-existing-cover',
    coversDir: COVERS_DIR,
  })
  assert.equal(
    existingCoverMetadata.coverPath,
    '/covers/smoke-existing-cover.webp',
    'New raster cover must use the WebP hash-bound filename',
  )
  assert.ok(
    fs.readFileSync(existingCoverPath).equals(existingCoverBytes),
    'Existing PNG covers must remain byte-for-byte unchanged',
  )
  const rotatedSource = await sharp({
    create: {
      width: 800,
      height: 600,
      channels: 3,
      background: { r: 15, g: 92, b: 122 },
    },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer()
  const rotatedCover = await prepareCoverBuffer({
    buffer: rotatedSource,
    mimeType: 'image/jpeg',
  })
  assert.equal(rotatedCover.ext, 'webp', 'Raster covers must convert to WebP')
  const rotatedMeta = await sharp(rotatedCover.buffer).metadata()
  assert.equal(rotatedMeta.format, 'webp', 'Optimized cover bytes must be WebP')
  assert.equal(rotatedMeta.width, 400, 'Raster covers must be resized to max width 400px')
  assert.equal(rotatedMeta.height, 533, 'Auto-rotation must be applied before resizing')
  const smallSource = await sharp({
    create: {
      width: 200,
      height: 120,
      channels: 3,
      background: { r: 15, g: 92, b: 122 },
    },
  })
    .png()
    .toBuffer()
  const smallCover = await prepareCoverBuffer({
    buffer: smallSource,
    mimeType: 'image/png',
  })
  const smallMeta = await sharp(smallCover.buffer).metadata()
  assert.equal(smallMeta.width, 200, 'Cover resize must not enlarge narrow images')
  assert.equal(smallMeta.height, 120, 'Cover resize must preserve aspect ratio')
  const brokenRaster = Buffer.from('not-a-valid-raster-cover')
  const fallbackCover = await prepareCoverBuffer({
    buffer: brokenRaster,
    mimeType: 'image/png',
  })
  assert.equal(fallbackCover.ext, 'png', 'Conversion errors must fall back to the original format')
  assert.ok(
    fallbackCover.buffer.equals(brokenRaster),
    'Conversion errors must fall back to the original bytes',
  )
  const svgSource = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"></svg>',
  )
  const preservedSvg = await prepareCoverBuffer({
    buffer: svgSource,
    mimeType: 'image/svg+xml',
  })
  assert.equal(preservedSvg.ext, 'svg', 'SVG covers must remain SVG')
  assert.ok(preservedSvg.buffer.equals(svgSource), 'SVG cover bytes must remain unchanged')

  const arabicEpubPath = path.join(tempRoot, 'arabic-metadata-test.epub')
  fs.writeFileSync(arabicEpubPath, buildArabicEpub())
  const epubMetadata = await extractMetadata(arabicEpubPath, {
    fileHash: 'smoke-arabic-epub',
    coversDir: COVERS_DIR,
  })
  assert.equal(
    epubMetadata.language,
    'ar',
    'EPUB metadata parsing must detect Arabic despite en metadata language',
  )
  assert.equal(epubMetadata.title, 'كتاب عربي من EPUB', 'EPUB title must be parsed')
  assert.equal(
    epubMetadata.coverPath,
    '/covers/smoke-arabic-epub.svg',
    'EPUB placeholder cover must be bound to the file hash',
  )
  assert.ok(
    fs.existsSync(path.join(COVERS_DIR, 'smoke-arabic-epub.svg')),
    'Placeholder cover must exist on disk',
  )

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

  checkpoint('Verifying favorite persistence and payloads')
  assert.equal(bookBody.isFavorite, false, 'Book payload must default isFavorite to false')
  const favoriteResponse = await fetch(`${url}/api/books/${testBookId}/favorite`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isFavorite: true }),
  })
  assert.equal(favoriteResponse.status, 200, 'PATCH favorite must return HTTP 200')
  const favoriteBody = await favoriteResponse.json()
  assert.equal(favoriteBody.success, true, 'Favorite PATCH must report success')
  assert.equal(favoriteBody.bookId, testBookId, 'Favorite PATCH must echo the book id')
  assert.equal(favoriteBody.isFavorite, true, 'Favorite PATCH must echo isFavorite')
  assert.equal(
    favoriteBody.book?.isFavorite,
    true,
    'Favorite PATCH book payload must expose isFavorite',
  )
  const storedFavorite = db
    .prepare('SELECT is_favorite FROM books WHERE id = ?')
    .get(testBookId)
  assert.equal(storedFavorite.is_favorite, 1, 'SQLite must store is_favorite as 1')

  const favoriteBookResponse = await fetch(`${url}/api/books/${testBookId}`)
  const favoriteBookBody = await favoriteBookResponse.json()
  assert.equal(favoriteBookBody.isFavorite, true, 'GET book must expose stored isFavorite')
  const favoriteListResponse = await fetch(`${url}/api/books`)
  const favoriteListBody = await favoriteListResponse.json()
  assert.equal(
    favoriteListBody.books.find((book) => book.id === testBookId)?.isFavorite,
    true,
    'GET /api/books must expose isFavorite on list items',
  )

  const unfavoriteResponse = await fetch(`${url}/api/books/${testBookId}/favorite`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_favorite: false }),
  })
  assert.equal(unfavoriteResponse.status, 200, 'Snake-case favorite PATCH must return HTTP 200')
  const unfavoriteBody = await unfavoriteResponse.json()
  assert.equal(unfavoriteBody.isFavorite, false, 'Favorite PATCH must support false')
  assert.equal(
    db.prepare('SELECT is_favorite FROM books WHERE id = ?').get(testBookId).is_favorite,
    0,
    'SQLite must clear is_favorite to 0',
  )

  for (const testCase of [
    { body: {}, label: 'missing favorite flag' },
    { body: { isFavorite: 'true' }, label: 'non-boolean favorite flag' },
  ]) {
    const response = await fetch(`${url}/api/books/${testBookId}/favorite`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testCase.body),
    })
    assert.equal(response.status, 400, `${testCase.label} must return HTTP 400`)
  }
  const invalidFavoriteId = await fetch(`${url}/api/books/not-an-id/favorite`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isFavorite: true }),
  })
  assert.equal(invalidFavoriteId.status, 400, 'Invalid favorite book id must return HTTP 400')
  const missingFavoriteBook = await fetch(`${url}/api/books/999999/favorite`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isFavorite: true }),
  })
  assert.equal(missingFavoriteBook.status, 404, 'Favorite PATCH for missing book must return HTTP 404')

  checkpoint('Verifying metadata PATCH updates normalized relations and FTS')
  const metadataPatch = await fetch(`${url}/api/books/${testBookId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'عنوان محدث',
      author: 'مؤلف أول | مؤلف ثانٍ',
      language: 'ar',
      year: 1999,
      isbn: '978-0-00-000000-1',
      description: 'وصف محدث للكتاب',
    }),
  })
  assert.equal(metadataPatch.status, 200, 'PATCH /api/books/:id must return HTTP 200')
  const metadataBody = await metadataPatch.json()
  assert.equal(metadataBody.success, true, 'Metadata PATCH must report success')
  assert.equal(metadataBody.book.title, 'عنوان محدث', 'Response must expose updated title')
  assert.equal(metadataBody.book.author, 'مؤلف أول | مؤلف ثانٍ', 'Response must join authors')
  assert.deepEqual(
    metadataBody.book.authors,
    ['مؤلف أول', 'مؤلف ثانٍ'],
    'Response must expose normalized author names',
  )
  assert.equal(metadataBody.book.language, 'ar', 'Response must expose updated language')
  assert.equal(metadataBody.book.year, 1999, 'Response must expose updated publication year')
  assert.equal(metadataBody.book.isbn, '978-0-00-000000-1', 'Response must expose updated ISBN')
  assert.equal(
    metadataBody.book.description,
    'وصف محدث للكتاب',
    'Response must expose updated description',
  )

  const storedMetadata = db
    .prepare(
      'SELECT title, language, isbn, description, published_year FROM books WHERE id = ?',
    )
    .get(testBookId)
  assert.equal(storedMetadata.title, 'عنوان محدث', 'SQLite must store updated title')
  assert.equal(storedMetadata.language, 'ar', 'SQLite must store updated language')
  assert.equal(storedMetadata.isbn, '978-0-00-000000-1', 'SQLite must store updated ISBN')
  assert.equal(storedMetadata.description, 'وصف محدث للكتاب', 'SQLite must store description')
  assert.equal(storedMetadata.published_year, 1999, 'SQLite must store publication year')
  const storedAuthors = db
    .prepare(
      `SELECT a.name FROM authors a
       JOIN book_authors ba ON ba.author_id = a.id
       WHERE ba.book_id = ? ORDER BY a.id ASC`,
    )
    .all(testBookId)
    .map((row) => row.name)
  assert.deepEqual(
    storedAuthors,
    ['مؤلف أول', 'مؤلف ثانٍ'],
    'book_authors links must be replaced with the patched authors',
  )

  const ftsResponse = await fetch(`${url}/api/books?q=${encodeURIComponent('محدث')}`)
  assert.equal(ftsResponse.status, 200, 'FTS search after metadata PATCH must return HTTP 200')
  const ftsBody = await ftsResponse.json()
  assert.ok(
    ftsBody.books.some((book) => book.id === testBookId),
    'Updated title must be indexed in FTS5',
  )

  checkpoint('Verifying partial search fallback for unspaced titles')
  const unspacedPdfPath = path.join(
    tempRoot,
    'automatetheboringstuffwithpythonnew.pdf',
  )
  fs.writeFileSync(unspacedPdfPath, fakePdfContent)
  const unspacedBookId = Number(
    insertBook.run(
      'automatetheboringstuffwithpythonnew.pdf',
      'smoke-unspaced-python-hash',
      unspacedPdfPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )
  const pythonPrefixPath = path.join(tempRoot, 'python-crash-course.pdf')
  fs.writeFileSync(pythonPrefixPath, fakePdfContent)
  const pythonPrefixBookId = Number(
    insertBook.run(
      'Python Crash Course',
      'smoke-python-prefix-hash',
      pythonPrefixPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )
  const partialSearchResponse = await fetch(
    `${url}/api/books?q=${encodeURIComponent('python')}`,
  )
  assert.equal(
    partialSearchResponse.status,
    200,
    'Partial substring search must return HTTP 200',
  )
  const partialSearchBody = await partialSearchResponse.json()
  assert.ok(
    partialSearchBody.books.some((book) => book.id === unspacedBookId),
    'Search for "python" must match "automatetheboringstuffwithpythonnew.pdf"',
  )
  assert.ok(
    partialSearchBody.books.some((book) => book.id === pythonPrefixBookId),
    'Search for "python" must still return FTS prefix matches',
  )

  const authorPatch = await fetch(`${url}/api/books/${testBookId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ author: 'مؤلف ثالث', year: null }),
  })
  assert.equal(authorPatch.status, 200, 'PATCH with author and null year must return HTTP 200')
  const authorBody = await authorPatch.json()
  assert.deepEqual(
    authorBody.book.authors,
    ['مؤلف ثالث'],
    'Author replacements must remove stale book_authors links',
  )
  assert.equal(authorBody.book.year, null, 'Null year must clear published_year')
  const authorLinkCount = db
    .prepare('SELECT COUNT(*) AS count FROM book_authors WHERE book_id = ?')
    .get(testBookId).count
  assert.equal(authorLinkCount, 1, 'Only the replaced author link must remain')

  const metadataValidationCases = [
    { body: {}, expectedStatus: 400, label: 'empty metadata PATCH' },
    { body: { title: '   ' }, expectedStatus: 400, label: 'blank title' },
    { body: { language: 'de' }, expectedStatus: 400, label: 'unsupported language' },
    { body: { year: 2020.5 }, expectedStatus: 400, label: 'fractional year' },
  ]
  for (const testCase of metadataValidationCases) {
    const response = await fetch(`${url}/api/books/${testBookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testCase.body),
    })
    assert.equal(response.status, testCase.expectedStatus, `${testCase.label} must return HTTP 400`)
  }
  const missingBookPatch = await fetch(`${url}/api/books/999999`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'غير موجود' }),
  })
  assert.equal(missingBookPatch.status, 404, 'Metadata PATCH for missing book must return HTTP 404')

  checkpoint('Verifying single and duplicate multipart book uploads')
  const uploadedEpub = buildArabicEpub()
  const uploadForm = new FormData()
  uploadForm.append(
    'files',
    new Blob([uploadedEpub], { type: 'application/epub+zip' }),
    'uploaded-book.epub',
  )
  const uploadResponse = await fetch(`${url}/api/books/upload`, {
    method: 'POST',
    body: uploadForm,
  })
  assert.equal(uploadResponse.status, 200, 'POST /api/books/upload must return HTTP 200')
  const uploadBody = await uploadResponse.json()
  assert.equal(uploadBody.success, true, 'Upload response must report success')
  assert.equal(uploadBody.added, 1, 'New uploaded book must be indexed')
  assert.equal(uploadBody.scanned, 1, 'Upload response must report scanned files')
  assert.equal(uploadBody.book?.title, 'كتاب عربي من EPUB', 'Upload must return indexed book')
  const storedUpload = db
    .prepare('SELECT file_path, format, file_hash FROM books WHERE id = ?')
    .get(uploadBody.book.id)
  assert.equal(storedUpload.format, 'EPUB', 'Uploaded file must be stored as EPUB')
  assert.ok(
    storedUpload.file_path.startsWith(`${UPLOADS_DIR}${path.sep}`),
    'Uploaded file must be stored inside the uploads directory',
  )
  assert.ok(fs.existsSync(storedUpload.file_path), 'Uploaded file must remain on disk')

  const duplicateForm = new FormData()
  duplicateForm.append(
    'file',
    new Blob([uploadedEpub], { type: 'application/epub+zip' }),
    'uploaded-book-copy.epub',
  )
  const duplicateResponse = await fetch(`${url}/api/books/upload`, {
    method: 'POST',
    body: duplicateForm,
  })
  assert.equal(duplicateResponse.status, 200, 'Duplicate upload must return HTTP 200')
  const duplicateBody = await duplicateResponse.json()
  assert.equal(duplicateBody.added, 0, 'Duplicate upload must not add a second book')
  assert.equal(duplicateBody.duplicatesSkipped, 1, 'Duplicate upload must be skipped by SHA-256')
  assert.equal(duplicateBody.book?.id, uploadBody.book.id, 'Duplicate upload must resolve existing book')
  assert.ok(fs.existsSync(storedUpload.file_path), 'Deduplication must not delete book files')

  const invalidUploadForm = new FormData()
  invalidUploadForm.append(
    'files',
    new Blob(['not an ebook'], { type: 'text/plain' }),
    'notes.txt',
  )
  const invalidUploadResponse = await fetch(`${url}/api/books/upload`, {
    method: 'POST',
    body: invalidUploadForm,
  })
  assert.equal(
    invalidUploadResponse.status,
    400,
    'Unsupported upload extensions must return HTTP 400',
  )

  checkpoint('Verifying batch favorite updates')
  const batchFavoriteResponse = await fetch(`${url}/api/books/batch-favorite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ids: [testBookId, uploadBody.book.id, testBookId],
      isFavorite: true,
    }),
  })
  assert.equal(
    batchFavoriteResponse.status,
    200,
    'POST /api/books/batch-favorite must return HTTP 200',
  )
  const batchFavoriteBody = await batchFavoriteResponse.json()
  assert.equal(batchFavoriteBody.success, true, 'Batch favorite must report success')
  assert.equal(batchFavoriteBody.isFavorite, true, 'Batch favorite must echo isFavorite')
  assert.deepEqual(
    batchFavoriteBody.bookIds,
    [testBookId, uploadBody.book.id],
    'Batch favorite must deduplicate book ids',
  )
  assert.equal(batchFavoriteBody.updatedCount, 2, 'Batch favorite must report updated count')
  const storedBatchFavorites = db
    .prepare('SELECT id, is_favorite FROM books WHERE id IN (?, ?) ORDER BY id ASC')
    .all(testBookId, uploadBody.book.id)
    .map((row) => row.is_favorite)
  assert.deepEqual(
    storedBatchFavorites,
    [1, 1],
    'Batch favorite must persist is_favorite for all books',
  )

  const missingBatchFavorite = await fetch(`${url}/api/books/batch-favorite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [testBookId, 999999], isFavorite: false }),
  })
  assert.equal(
    missingBatchFavorite.status,
    404,
    'Batch favorite with a missing book must return HTTP 404',
  )
  const missingBatchFavoriteBody = await missingBatchFavorite.json()
  assert.deepEqual(
    missingBatchFavoriteBody.missingIds,
    [999999],
    'Batch favorite must report missing book ids',
  )
  assert.equal(
    db.prepare('SELECT is_favorite FROM books WHERE id = ?').get(testBookId).is_favorite,
    1,
    'Failed batch favorite must not partially modify rows',
  )

  for (const testCase of [
    { body: { ids: [], isFavorite: true }, label: 'empty ids' },
    { body: { ids: [testBookId], isFavorite: 'true' }, label: 'non-boolean isFavorite' },
  ]) {
    const response = await fetch(`${url}/api/books/batch-favorite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testCase.body),
    })
    assert.equal(
      response.status,
      400,
      `Batch favorite with ${testCase.label} must return HTTP 400`,
    )
  }

  checkpoint('Verifying single book removal without deleting the source file')
  const singleDeleteResponse = await fetch(`${url}/api/books/${testBookId}`, {
    method: 'DELETE',
  })
  assert.equal(singleDeleteResponse.status, 200, 'DELETE /api/books/:id must return HTTP 200')
  const singleDeleteBody = await singleDeleteResponse.json()
  assert.equal(singleDeleteBody.success, true, 'Single delete must report success')
  assert.deepEqual(singleDeleteBody.removedIds, [testBookId], 'Single delete must report the removed id')
  assert.equal(singleDeleteBody.removedCount, 1, 'Single delete must report the removed count')
  assert.equal(singleDeleteBody.filesDeleted, false, 'Single delete must not delete files on disk')
  assert.ok(fs.existsSync(fakePdfPath), 'Single delete must leave the source file on disk')

  const deletedBookResponse = await fetch(`${url}/api/books/${testBookId}`)
  assert.equal(deletedBookResponse.status, 404, 'Deleted book must no longer be retrievable')
  assert.equal(
    db.prepare('SELECT COUNT(*) AS count FROM books WHERE id = ?').get(testBookId).count,
    0,
    'Deleted book row must be removed from SQLite',
  )
  assert.equal(
    db
      .prepare('SELECT COUNT(*) AS count FROM book_authors WHERE book_id = ?')
      .get(testBookId).count,
    0,
    'Deleting a book must cascade-delete book_authors links',
  )
  assert.equal(
    db.prepare('SELECT rowid FROM books_fts WHERE rowid = ?').get(testBookId),
    undefined,
    'Deleting a book must remove its FTS5 row',
  )
  const deletedSearchResponse = await fetch(
    `${url}/api/books?q=${encodeURIComponent('محدث')}`,
  )
  const deletedSearchBody = await deletedSearchResponse.json()
  assert.ok(
    !deletedSearchBody.books.some((book) => book.id === testBookId),
    'Deleted book must not appear in FTS search results',
  )
  const duplicateDeleteResponse = await fetch(`${url}/api/books/${testBookId}`, {
    method: 'DELETE',
  })
  assert.equal(duplicateDeleteResponse.status, 404, 'Deleting a missing book must return HTTP 404')
  const invalidDeleteResponse = await fetch(`${url}/api/books/not-an-id`, {
    method: 'DELETE',
  })
  assert.equal(invalidDeleteResponse.status, 400, 'DELETE with an invalid id must return HTTP 400')

  checkpoint('Verifying single and batch shelf moves')
  const moveAPath = path.join(tempRoot, 'shelf-move-a.pdf')
  const moveBPath = path.join(tempRoot, 'shelf-move-b.pdf')
  const moveCPath = path.join(tempRoot, 'shelf-move-c.pdf')
  for (const filePath of [moveAPath, moveBPath, moveCPath]) {
    fs.writeFileSync(filePath, fakePdfContent)
  }
  const moveAId = Number(
    insertBook.run(
      'Shelf Move A',
      'smoke-shelf-move-a',
      moveAPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )
  const moveBId = Number(
    insertBook.run(
      'Shelf Move B',
      'smoke-shelf-move-b',
      moveBPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )
  const moveCId = Number(
    insertBook.run(
      'Shelf Move C',
      'smoke-shelf-move-c',
      moveCPath,
      'PDF',
      'en',
      fakePdfContent.length,
    ).lastInsertRowid,
  )
  db.prepare('INSERT OR IGNORE INTO authors (name) VALUES (?)').run('Shelf Smoke Author')
  const shelfAuthor = db
    .prepare('SELECT id FROM authors WHERE name = ?')
    .get('Shelf Smoke Author')
  db.prepare(
    'INSERT OR IGNORE INTO book_authors (book_id, author_id) VALUES (?, ?)',
  ).run(moveBId, shelfAuthor.id)

  const singleMoveResponse = await fetch(`${url}/api/shelves/1/move`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookId: moveAId, position: 4 }),
  })
  assert.equal(singleMoveResponse.status, 200, 'Single shelf move must return HTTP 200')
  const singleMoveBody = await singleMoveResponse.json()
  assert.deepEqual(
    singleMoveBody,
    { success: true, shelfId: 1, bookId: moveAId, position: 4 },
    'Single shelf move response must remain backward compatible',
  )

  const batchMoveResponse = await fetch(`${url}/api/shelves/2/move`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookIds: [moveAId, moveBId, moveCId, moveBId] }),
  })
  assert.equal(batchMoveResponse.status, 200, 'Batch shelf move must return HTTP 200')
  const batchMoveBody = await batchMoveResponse.json()
  assert.equal(batchMoveBody.success, true, 'Batch shelf move must report success')
  assert.equal(batchMoveBody.shelfId, 2, 'Batch shelf move must report the target shelf')
  assert.deepEqual(
    batchMoveBody.bookIds,
    [moveAId, moveBId, moveCId],
    'Batch shelf move must deduplicate book ids',
  )
  assert.equal(batchMoveBody.movedCount, 3, 'Batch shelf move must report moved count')
  assert.deepEqual(
    batchMoveBody.moves,
    [
      { bookId: moveAId, position: 0 },
      { bookId: moveBId, position: 1 },
      { bookId: moveCId, position: 2 },
    ],
    'Batch shelf move must append positions sequentially',
  )
  const batchShelfRows = db
    .prepare('SELECT book_id, position FROM shelf_books WHERE shelf_id = 2 ORDER BY position ASC')
    .all()
    .map((row) => ({ bookId: row.book_id, position: row.position }))
  assert.deepEqual(
    batchShelfRows,
    batchMoveBody.moves,
    'Batch shelf move must persist shelf_books rows',
  )
  assert.equal(
    db
      .prepare('SELECT COUNT(*) AS count FROM shelf_books WHERE book_id = ? AND shelf_id = 1')
      .get(moveAId).count,
    0,
    'Batch shelf move must remove previous shelf memberships',
  )
  const movedBookResponse = await fetch(`${url}/api/books/${moveBId}`)
  const movedBookBody = await movedBookResponse.json()
  assert.equal(movedBookBody.shelfId, 2, 'Moved books must report the target shelf')

  const missingShelfBookMove = await fetch(`${url}/api/shelves/2/move`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookIds: [moveAId, 999999] }),
  })
  assert.equal(
    missingShelfBookMove.status,
    404,
    'Batch shelf move with a missing book must return HTTP 404',
  )
  const missingShelfBookMoveBody = await missingShelfBookMove.json()
  assert.deepEqual(
    missingShelfBookMoveBody.missingIds,
    [999999],
    'Batch shelf move must report missing book ids',
  )
  const batchShelfRowsAfterFailure = db
    .prepare('SELECT book_id FROM shelf_books WHERE shelf_id = 2 ORDER BY position ASC')
    .all()
    .map((row) => row.book_id)
  assert.deepEqual(
    batchShelfRowsAfterFailure,
    [moveAId, moveBId, moveCId],
    'Failed batch shelf move must not partially modify shelf memberships',
  )
  const invalidBatchMove = await fetch(`${url}/api/shelves/2/move`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookIds: [] }),
  })
  assert.equal(invalidBatchMove.status, 400, 'Empty bookIds must return HTTP 400')

  checkpoint('Verifying batch book removal without deleting source files')
  const batchDeleteResponse = await fetch(`${url}/api/books/batch-delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [moveBId, moveCId, moveBId, 999999] }),
  })
  assert.equal(
    batchDeleteResponse.status,
    200,
    'POST /api/books/batch-delete must return HTTP 200',
  )
  const batchDeleteBody = await batchDeleteResponse.json()
  assert.equal(batchDeleteBody.success, true, 'Batch delete must report success')
  assert.deepEqual(
    batchDeleteBody.removedIds,
    [moveBId, moveCId],
    'Batch delete must report removed ids once',
  )
  assert.equal(batchDeleteBody.removedCount, 2, 'Batch delete must report removed count')
  assert.deepEqual(
    batchDeleteBody.missingIds,
    [999999],
    'Batch delete must report missing ids',
  )
  assert.equal(batchDeleteBody.filesDeleted, false, 'Batch delete must not delete files on disk')
  assert.ok(fs.existsSync(moveAPath), 'Batch delete must leave unrelated files on disk')
  assert.ok(fs.existsSync(moveBPath), 'Batch delete must leave removed books on disk')
  assert.ok(fs.existsSync(moveCPath), 'Batch delete must leave removed books on disk')

  for (const deletedId of [moveBId, moveCId]) {
    assert.equal(
      db.prepare('SELECT COUNT(*) AS count FROM books WHERE id = ?').get(deletedId).count,
      0,
      'Batch-deleted book rows must be removed from SQLite',
    )
    assert.equal(
      db
        .prepare('SELECT COUNT(*) AS count FROM book_authors WHERE book_id = ?')
        .get(deletedId).count,
      0,
      'Batch delete must cascade-delete book_authors links',
    )
    assert.equal(
      db.prepare('SELECT rowid FROM books_fts WHERE rowid = ?').get(deletedId),
      undefined,
      'Batch delete must remove FTS5 rows',
    )
    assert.equal(
      db
        .prepare('SELECT COUNT(*) AS count FROM shelf_books WHERE book_id = ?')
        .get(deletedId).count,
      0,
      'Batch delete must cascade-delete shelf_books links',
    )
  }
  assert.equal(
    db
      .prepare('SELECT COUNT(*) AS count FROM shelf_books WHERE book_id = ? AND shelf_id = 2')
      .get(moveAId).count,
    1,
    'Batch delete must leave unrelated shelf memberships intact',
  )

  const invalidBatchDeletes = [
    { body: {}, label: 'missing ids' },
    { body: { ids: [] }, label: 'empty ids' },
    { body: { ids: [moveAId, 'bad'] }, label: 'non-integer id' },
  ]
  for (const testCase of invalidBatchDeletes) {
    const response = await fetch(`${url}/api/books/batch-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testCase.body),
    })
    assert.equal(
      response.status,
      400,
      `Batch delete with ${testCase.label} must return HTTP 400`,
    )
  }
  assert.equal(
    db.prepare('SELECT COUNT(*) AS count FROM books WHERE id = ?').get(moveAId).count,
    1,
    'Invalid batch delete must not remove any existing books',
  )
  const missingBatchDelete = await fetch(`${url}/api/books/batch-delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [999998] }),
  })
  assert.equal(
    missingBatchDelete.status,
    200,
    'Batch delete with only missing ids must still return HTTP 200',
  )
  const missingBatchDeleteBody = await missingBatchDelete.json()
  assert.equal(missingBatchDeleteBody.removedCount, 0, 'Missing-only batch delete removes nothing')
  assert.deepEqual(
    missingBatchDeleteBody.missingIds,
    [999998],
    'Missing-only batch delete reports missing ids',
  )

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
