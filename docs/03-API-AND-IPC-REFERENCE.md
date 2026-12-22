# API & IPC Reference

> Backend contracts are implemented in `backend/server.js`, `backend/routes/books.js`, `backend/routes/scan.js`, and `backend/routes/shelves.js`. The IPC contract is implemented in `electron/main.js` and `electron/preload.js`.

## Backend REST API

### Base URL and Transport

| Mode | Base URL |
| :--- | :--- |
| Electron dev / packaged | `http://127.0.0.1:<ephemeral-port>` (port assigned by `startServer(0)`) |
| Standalone backend | `http://127.0.0.1:5000` (or `PORT` when set) |
| Frontend Vite dev | `VITE_API_ORIGIN` or `http://127.0.0.1:5000` |

- All API routes are mounted under `/api`.
- Requests and responses are JSON unless noted; the body limit is `1mb` (`express.json({ limit: '1mb' })`).
- The server binds only to `127.0.0.1` and enables `cors()` for all origins. There is no authentication; do not expose the port beyond the local machine.
- Covers are served statically from `COVERS_DIR` at `/covers/*` with `Cache-Control: max-age=86400` (1 day).
- When `frontend/dist/index.html` exists, built frontend assets are served from `/` with a 1-hour cache, and GET/HEAD routes that are not `/api/*` or `/covers/*` fall back to `index.html` (SPA routing). If the frontend build is missing, `GET /` returns:
  ```json
  { "service": "folio-backend", "status": "ok", "api": "/api/health", "frontendBuild": "missing" }
  ```

### Common Response Shapes

#### Book object

Returned by `GET /api/books`, `GET /api/books/:id`:

| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | number | `books.id` |
| `title` | string | `books.title` |
| `author` | string | Authors joined with `" \| "`; empty string if none |
| `authors` | string[] | Split author names |
| `language` | `"ar" \| "fr" \| "en"` | `books.language` |
| `format` | string | Stored format (`EPUB`, `PDF`, `MOBI`, `AZW3` in schema) |
| `cover` | string | `cover_path` or `/covers/placeholder.svg` |
| `year` | number \| null | `published_year` |
| `fileSize` | string | Human-readable (`B`, `KB`, `MB`, `GB`) |
| `fileSizeBytes` | number | Raw byte size |
| `isbn` | string | `isbn` or `""` |
| `description` | string | `description` or `""` |
| `shelfId` | number \| null | Current shelf ID or `null` |
| `pages` | number | `page_count` when positive, otherwise `280` |
| `currentPage` | number | `lastLocation.page` when present, otherwise derived from `progress` and page count; clamped to `1..pages` |
| `progress` | number | `reading_progress`, clamped to `0..100` |
| `lastLocation` | object \| null | Parsed `last_location` JSON: `{ "page": number \| null, "chapterIndex": number \| null, "scrollRatio": number }`. Invalid/missing stored values become `null`; `scrollRatio` is always `0..1`. |
| `addedAt` | string | SQLite `datetime('now')` timestamp |
| `tags` | string[] | Empty in list results; populated and sorted by name in `GET /api/books/:id` |

#### Shelf object

| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | number | `shelves.id` |
| `name` | string | Shelf name |
| `direction` | `"rtl" \| "ltr"` | Shelf direction |
| `colorTheme` | string | Mapped from `color_theme` |
| `bookCount` | number | Count of `shelf_books` rows for the shelf |

#### Error responses

| Situation | Status | Body |
| :--- | :--- | :--- |
| Malformed JSON body | `400` | `{ "error": "Invalid JSON body" }` |
| Unknown `/api/*` route | `404` | `{ "error": "Endpoint not found" }` |
| Unhandled route (no SPA build) | `404` | Plain text `Not found` |
| Global error handler | `500` | `{ "error": "<message>" }` |

Validation errors and not-found errors use endpoint-specific JSON such as `{ "error": "..." }`; see each endpoint below.

### Endpoint Summary

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check and total counts |
| `GET` | `/api/books` | List/filter/full-text search books |
| `POST` | `/api/books/upload` | Upload one or more EPUB/PDF files directly from the browser/device |
| `GET` | `/api/books/:id` | Get one book with tags |
| `GET` | `/api/books/:id/content` | Extract reader chapters from the source file |
| `GET` | `/api/books/:id/file` | Stream the original book file with byte-range support |
| `PATCH` | `/api/books/:id` | Update editable metadata fields |
| `PATCH` | `/api/books/:id/progress` | Update reading progress and optional `last_location` |
| `DELETE` | `/api/books/:id` | Remove a library entry (source file untouched) |
| `POST` | `/api/books/batch-delete` | Remove multiple library entries (source files untouched) |
| `POST` | `/api/scan` | Register watched folders, scan them, refresh watcher |
| `GET` | `/api/shelves` | List shelves with book counts |
| `POST` | `/api/shelves` | Create a shelf |
| `PUT` | `/api/shelves/:shelfId/move` | Move one or more books to a shelf (with optional position) |
| `GET` | `/covers/:file` | Static cover images |

---

### `GET /api/health`

Returns service status and total row counts. Used for quick diagnostics; not called by the frontend context loader.

**Request:** no parameters.

**Response `200`:**

```json
{
  "status": "ok",
  "books": 14,
  "shelves": 3
}
```

---

### `GET /api/books`

Lists all matching books. When `q` produces FTS tokens, results are ranked with BM25; otherwise results are sorted newest-first.

**Query parameters:**

| Name | Type | Default | Behavior |
| :--- | :--- | :--- | :--- |
| `lang` | string | `ALL` | Case-insensitive match for `ar`, `fr`, or `en`; any other value (including `ALL`) disables the language filter. |
| `q` | string | `""` | Trimmed search text. Characters `" ' { } ( ) [ ] : ^ *` are replaced with spaces, tokens are split on whitespace, and each token becomes `"token"*` joined by `AND` (for example `left dark` → `"left"* AND "dark"*`). Searches indexed `title` and `authors` only. Empty/sanitized-to-empty queries use the non-FTS listing. |

Ordering: FTS queries use `bm25(books_fts) ASC, added_at DESC`; non-FTS queries use `added_at DESC, id DESC`. There is no pagination; all matches are returned.

**Example request:**

```http
GET /api/books?lang=en&q=dark
```

**Response `200`:**

```json
{
  "books": [
    {
      "id": 1,
      "title": "The Left Hand of Darkness",
      "author": "Ursula K. Le Guin",
      "authors": ["Ursula K. Le Guin"],
      "language": "en",
      "format": "EPUB",
      "cover": "/covers/a1b2c3d4.svg",
      "year": 1969,
      "fileSize": "2.4 MB",
      "fileSizeBytes": 2516582,
      "isbn": "978-0-441-47812-5",
      "description": "A lone human envoy is sent to the icy planet Gethen...",
      "shelfId": 2,
      "pages": 24,
      "currentPage": 10,
      "progress": 42,
      "addedAt": "2026-12-18 09:15:00",
      "tags": []
    }
  ],
  "total": 1
}
```

> `tags` is always `[]` for list results; call `GET /api/books/:id` to retrieve tags.

---

### `POST /api/books/upload`

Uploads one or more `.epub`/`.pdf` files as multipart form data, stores each file under `UPLOADS_DIR`, indexes it through `scanner.indexFile()`, and returns an upload/index summary. No filesystem path has to be typed.

**Request:** `multipart/form-data`. The frontend sends each file in a field named `files`; the server uses `upload.any()`, so any field name is accepted. Requests are accepted up to:

| Limit | Value | Failure |
| :--- | :--- | :--- |
| Files per request | `500` | `400` `{ "error": "No more than 500 files can be uploaded at once" }` for `LIMIT_FILE_COUNT` |
| File size | `512 MiB` (`512 * 1024 * 1024` bytes) per file | `413` `{ "error": "Uploaded file is too large" }` for `LIMIT_FILE_SIZE` |
| Multipart fields | `20` | `400` multer error message |
| Allowed extension | `.epub`, `.pdf` (case-insensitive, from the original filename) | `400` `{ "error": "Only .epub and .pdf files are supported" }` |

Files are written to `UPLOADS_DIR` (`$USER_DATA_PATH/uploads` when `USER_DATA_PATH` is set, otherwise `backend/uploads`) with a generated name `${Date.now()}-${crypto.randomUUID()}-${sanitizedStem}${extension}`. The sanitized stem keeps Unicode letters/numbers and `._-`, replaces other runs with `-`, trims punctuation, and is limited to 80 characters (fallback `book`).

Each accepted file is processed sequentially with `indexFile(file.path, { stats, coversDir: COVERS_DIR })`:

- A new SHA-256 identity is inserted and counted in `added`.
- An existing `file_hash` or `file_path` (or insert constraint race) is counted in `duplicatesSkipped` and resolves to the existing book. **The newly uploaded duplicate file is left on disk**; nothing is deleted to deduplicate.
- Scanner/hash/insert failures for an individual file are collected in `errors` and the request still returns `200` if at least one file passed multer.
- `scanned` counts files that passed extension validation and were statted and processed by `indexFile()`.
- `found = added + duplicatesSkipped`; `duplicates` and `duplicatesSkipped` carry the same count; `ready = added`.

**Responses:**

- `400` `{ "error": "No files uploaded. Select one or more .epub or .pdf files." }` — multipart parsed successfully but contained no files.
- `400` unsupported extension, invalid multipart request, too many fields, or more than 500 files.
- `413` a file exceeds 512 MiB.
- `200` upload summary. `books` contains a full Book object for every result that has a book (duplicates resolve to the existing book); `book` is the first entry or `null`; `results` preserves input order.

```jsonc
{
  "success": true,
  "uploaded": 2,
  "scanned": 2,
  "added": 1,
  "duplicatesSkipped": 1,
  "found": 2,
  "duplicates": 1,
  "ready": 1,
  "errors": [],
  "books": [
    { "id": 15, "title": "Sample EPUB", /* ...remaining Book fields... */ },
    { "id": 9, "title": "Existing PDF", /* same existing book returned for the duplicate */ }
  ],
  "book": { "id": 15, "title": "Sample EPUB", /* ...remaining Book fields... */ },
  "results": [
    {
      "originalName": "sample.epub",
      "fileName": "1766000000000-8d0e...-sample.epub",
      "status": "added",
      "id": 15,
      "error": null,
      "book": { "id": 15, "title": "Sample EPUB" }
    },
    {
      "originalName": "existing-copy.pdf",
      "fileName": "1766000000001-2f7a...-existing-copy.pdf",
      "status": "duplicate",
      "id": 9,
      "error": null,
      "book": { "id": 9, "title": "Existing PDF" }
    }
  ]
}
```

`results[].status` is `"added"`, `"duplicate"`, or `"error"`. An error result has `id: null`, `book: null`, and a non-null `error`; the same failure is also represented in `errors`.

---

### `GET /api/books/:id`

Returns one book, including its tags sorted alphabetically.

**Path parameter:** `id` must be a positive integer.

**Responses:**

- `400` `{ "error": "Invalid book id" }` — non-integer or `<= 0`.
- `404` `{ "error": "Book not found" }` — ID not present.
- `200` — Book object with populated `tags`.

**Example response `200`:**

```json
{
  "id": 1,
  "title": "The Left Hand of Darkness",
  "author": "Ursula K. Le Guin",
  "authors": ["Ursula K. Le Guin"],
  "language": "en",
  "format": "EPUB",
  "cover": "/covers/a1b2c3d4.svg",
  "year": 1969,
  "fileSize": "2.4 MB",
  "fileSizeBytes": 2516582,
  "isbn": "978-0-441-47812-5",
  "description": "A lone human envoy is sent to the icy planet Gethen...",
  "shelfId": 2,
  "pages": 24,
  "currentPage": 10,
  "progress": 42,
  "addedAt": "2026-12-18 09:15:00",
  "tags": ["Fiction", "Science Fiction"]
}
```

---

### `GET /api/books/:id/content`

Extracts reader content from the original file at `books.file_path` using the stored format.

**Path parameter:** `id` must be a positive integer.

**Extraction behavior:**

| Format | Behavior |
| :--- | :--- |
| `EPUB` | Iterates `epub.flow`, reads each chapter with `getChapter`, converts HTML to plain text, skips empty/unreadable chapters. Returns `chapters` with `id` = flow item ID, `title` = flow title or `Chapter N`, and sequential `index` starting at `1`. `totalPages` = number of returned chapters. |
| `PDF` | Extracts text per page with `pdf-parse`. If page array is empty, splits `result.text` on form feeds; if a single page text is longer than 3500 characters, splits it into paragraph-aware chunks of roughly 3000 characters. Each page becomes a chapter with `id: "page-N"`, `title: "Page N"`, `index: N`. `totalPages` = number of chapters. |
| `MOBI` / `AZW3` (or other) | No content extractor is implemented; returns `totalPages: 0, chapters: []` with `200`. |

**Responses:**

- `400` `{ "error": "Invalid book id" }`
- `404` `{ "error": "Book not found" }`
- `422` `{ "error": "Unable to extract book content", "details": "<parser message>" }` — missing/unreadable/corrupt source file or parser failure.
- `200`:

```json
{
  "bookId": 1,
  "title": "The Left Hand of Darkness",
  "language": "en",
  "format": "EPUB",
  "totalPages": 2,
  "chapters": [
    {
      "index": 1,
      "id": "chapter-1",
      "title": "Chapter 1: A Parade in Erhenrang",
      "text": "I shall make my report as if I stood on the threshold..."
    },
    {
      "index": 2,
      "id": "chapter-2",
      "title": "Chapter 2",
      "text": "The next chapter text..."
    }
  ]
}
```

For a PDF, `id` values are `page-1`, `page-2`, etc., and titles are `Page 1`, `Page 2`, etc. EPUB chapters include sanitized `html` in addition to plain `text` when rich HTML is available. The frontend falls back to preview text when `chapters` is empty or the request fails; PDF reader mode streams the original file through `/file` instead.

---

### `GET /api/books/:id/file`

Streams the original source file referenced by `books.file_path` for embedded PDF rendering and download/range clients.

**Path parameter:** `id` positive integer.

**Headers on success/range responses:**

| Header | Value |
| :--- | :--- |
| `Content-Type` | Format map: `PDF` → `application/pdf`, `EPUB` → `application/epub+zip`, `MOBI` → `application/x-mobipocket-ebook`, `AZW3` → `application/vnd.amazon.ebook`; fallback `application/octet-stream`. |
| `Accept-Ranges` | `bytes` |
| `Cache-Control` | `private, max-age=3600` |

The body is sent with `res.sendFile(path.resolve(row.file_path))`; Express handles full `200` responses and byte-range `206 Partial Content` responses. There is no `Content-Disposition` header and the endpoint does not delete, transform, or expose any other path.

**Example:**

```http
GET /api/books/1/file HTTP/1.1
Range: bytes=0-65535
```

**Responses:**

- `200` full file bytes.
- `206` partial bytes when a valid `Range` is supplied; unsatisfiable ranges follow Express `sendFile` behavior (`416`).
- `400` `{ "error": "Invalid book id" }`
- `404` `{ "error": "Book not found" }`
- `404` `{ "error": "Book file not found" }` — `file_path` is null/missing.
- `404` `{ "error": "Book file missing on disk" }` — path does not resolve to a regular file.
- `500` `{ "error": "Unable to stream book file" }` if streaming fails before headers are sent; after headers are sent the response is destroyed.

---

### `PATCH /api/books/:id`

Updates metadata in a transaction. The request body must be a JSON object containing at least one recognized field.

**Supported fields:**

| Field | Behavior |
| :--- | :--- |
| `title` | Trimmed non-empty string; empty/non-string → `400` `title must not be empty`. |
| `language` | Lowercased `ar`, `fr`, or `en`; otherwise `400` `language must be ar, fr, or en`. |
| `description` | Trimmed string; empty/non-string becomes `null`. |
| `isbn` | Trimmed string; empty/non-string becomes `null`. |
| `year`, `publishedYear`, or `published_year` | First matching property is used. `null`/empty string clears the year; otherwise an integer `0..3000`, else `400` `year must be an integer between 0 and 3000 or null`. |
| `author` or `authors` | First matching property is used. Array entries, or a string split on `|`, are trimmed, filtered, deduplicated, then replace `book_authors` links via `authors`. An empty list clears authors. |

An update with no recognized fields returns `400` `{ "error": "No updatable fields provided" }`. Tags, shelf placement, progress, and format are not editable here.

**Responses:**

- `400` invalid ID, non-object body, validation failure, or no updatable fields.
- `404` `{ "error": "Book not found" }`
- `500` `{ "error": "Unable to update book metadata" }`
- `200` `{ "success": true, "book": <full Book object with tags> }`

---

### `PATCH /api/books/:id/progress`

Sets reading progress and optionally stores the reader's last location.

**Path parameter:** `id` positive integer.

**Request body:**

- Progress is read from `reading_progress` first, then `progress`. The value is converted with `Number(...)`; non-finite values are rejected, while finite values outside `0..100` are clamped. Either key name is accepted.
- Location is read from `last_location` first, then `lastLocation`. It may be an object or a JSON string. If omitted, `null`, or `""`, only `reading_progress` is updated and any existing DB `last_location` is preserved; the response still reports `last_location: null` and `lastLocation: null`.
- A non-empty location is normalized to exactly `{ page, chapterIndex, scrollRatio }`:
  - `page`: positive finite `Number` rounded, otherwise `null`.
  - `chapterIndex`: finite `Number >= 0` rounded, otherwise `null`.
  - `scrollRatio`: finite clamped to `0..1`, otherwise `0`.
- If a provided location cannot be parsed (invalid JSON or not an object), the request fails with `400` instead of partially updating progress.

```json
{
  "reading_progress": 42.5,
  "last_location": {
    "page": 118,
    "chapterIndex": 117,
    "scrollRatio": 0.35
  }
}
```

**Responses:**

- `400` `{ "error": "Invalid book id" }`
- `400` `{ "error": "reading_progress must be a number between 0 and 100" }` — missing, null, or non-numeric (`Number(...)` not finite). The message names `reading_progress` even when the `progress` alias is used.
- `400` `{ "error": "last_location must be a JSON object with page, chapterIndex, scrollRatio" }`
- `404` `{ "error": "Book not found" }`
- `200`:

```json
{
  "success": true,
  "bookId": 1,
  "progress": 42.5,
  "reading_progress": 42.5,
  "last_location": "{\"page\":118,\"chapterIndex\":117,\"scrollRatio\":0.35}",
  "lastLocation": {
    "page": 118,
    "chapterIndex": 117,
    "scrollRatio": 0.35
  }
}
```

`last_location` in the response is the stored JSON string (or `null`) when a location was provided; `lastLocation` is the parsed object (or `null`). Subsequent Book reads return the parsed `lastLocation` field and derive `currentPage` from `lastLocation.page` when available. The reader calls this endpoint on page changes, after a 600 ms scroll debounce in reflowable mode, on `pagehide`/hidden visibility, and on unmount; `LibraryContext.updateBookProgress` also updates local state optimistically before the request completes.

---

### `DELETE /api/books/:id`

Removes a single book entry from the library database only. The `books` row is deleted inside a transaction; foreign-key cascades remove `book_authors`, `book_tags`, and `shelf_books` links, and the `books_fts_ad` trigger removes the FTS5 row. The source e-book file at `file_path` and any generated cover are never modified or deleted.

**Path parameter:** `id` positive integer.

**Response `200`:**

```json
{
  "success": true,
  "removedIds": [1],
  "removedCount": 1,
  "filesDeleted": false
}
```

**Responses:**

- `400` `{ "error": "Invalid book id" }` — non-integer or non-positive id.
- `404` `{ "error": "Book not found" }`
- `200` as above.

---

### `POST /api/books/batch-delete`

Removes multiple book entries in a single transaction. IDs are deduplicated; missing IDs do not fail the request and are reported in `missingIds`. Only database rows are removed: cascades and FTS triggers run for each removed book, while files on disk (source e-books and covers) remain untouched.

**Request body:**

| Field | Type | Required | Behavior |
| :--- | :--- | :--- | :--- |
| `ids` | number[] | Yes | Non-empty array of positive integer book ids. Duplicates are ignored. Any invalid entry rejects the whole request with `400` before deleting anything. |

**Example request:**

```json
{ "ids": [1, 2, 2] }
```

**Response `200`:**

```json
{
  "success": true,
  "removedIds": [1, 2],
  "removedCount": 2,
  "missingIds": [],
  "filesDeleted": false
}
```

**Responses:**

- `400` `{ "error": "ids must be a non-empty array of positive integer book ids" }`
- `200` as above, including when every id is missing (`removedIds: []`, `removedCount: 0`, `missingIds: [...]`).

---

### `POST /api/scan`

Registers folders in `watched_folders`, scans them synchronously, marks them scanned, and refreshes the chokidar watcher. The response is returned after scanning completes; there is no streaming progress.

**Request body:**

| Field | Type | Required | Behavior |
| :--- | :--- | :--- | :--- |
| `folders` | string[] | Yes | Must be a non-empty array; entries must be non-empty strings. Each is trimmed and passed through `path.resolve`, then deduplicated. Invalid entries are dropped; if none remain, `400`. |

**Example request:**

```json
{ "folders": ["/home/user/Documents/Books", "/home/user/Downloads/Reading"] }
```

**Scan summary fields:**

| Field | Type | Notes |
| :--- | :--- | :--- |
| `success` | boolean | Always `true` on `200`. |
| `scanned` | number | Supported files successfully statted and hashed for indexing (per `scanner.js`). |
| `added` | number | New books inserted. |
| `duplicatesSkipped` | number | Files skipped because `file_hash`/`file_path` already exists or a constraint race was detected. |
| `errors` | string[] | Human-readable errors for missing folders, unreadable folders/files, hash failures, or insert failures. |
| `folders` | object[] | Per-folder summary: `{ "folder": "<resolved path>", "files": <count> }`; failures also include `"error": "not found"`, `"not a directory"`, or a read-error message and `files: 0`. |

**Response `200`:**

```json
{
  "success": true,
  "scanned": 12,
  "added": 4,
  "duplicatesSkipped": 2,
  "errors": [],
  "folders": [
    { "folder": "/home/user/Documents/Books", "files": 10 },
    { "folder": "/home/user/Downloads/Reading", "files": 2 }
  ]
}
```

**Error example `200` (folder missing):**

```json
{
  "success": true,
  "scanned": 0,
  "added": 0,
  "duplicatesSkipped": 0,
  "errors": ["Folder not found: /home/user/Missing"],
  "folders": [
    { "folder": "/home/user/Missing", "files": 0, "error": "not found" }
  ]
}
```

**Responses:**

- `400` `{ "error": "folders must be a non-empty array of paths" }`
- `400` `{ "error": "folders must contain at least one valid path" }`
- `200` scan summary above.

Supported extensions are derived from `FORMAT_BY_EXTENSION` in `metadataParser.js`: `.epub`, `.pdf`, `.mobi`, `.azw3`. Dotfiles and dot-directories are skipped. The original files are never modified or deleted.

---

### `GET /api/shelves`

Returns all shelves ordered by `id ASC`, each with a live count of books on that shelf.

**Response `200`:**

```json
{
  "shelves": [
    {
      "id": 1,
      "name": "الروايات العربية",
      "direction": "rtl",
      "colorTheme": "teal",
      "bookCount": 9
    },
    {
      "id": 2,
      "name": "Sciences & Tech",
      "direction": "ltr",
      "colorTheme": "blue",
      "bookCount": 2
    }
  ]
}
```

---

### `POST /api/shelves`

Creates a shelf.

**Request body:**

| Field | Type | Required | Behavior |
| :--- | :--- | :--- | :--- |
| `name` | string | Yes | Must be a string with non-whitespace content. Stored trimmed and truncated to 80 characters. Unique. |
| `direction` | `"rtl" \| "ltr"` | No | Used only if exactly `rtl` or `ltr`; otherwise inferred: Arabic-script characters (`\u0600-\u06FF`) in the name → `rtl`, else `ltr`. |
| `colorTheme` | string | No | Trimmed; defaults to `"blue"` if missing/empty; truncated to 40 characters. |

**Example request:**

```json
{ "name": "روايات عربية", "colorTheme": "teal" }
```

**Response `201`:**

```json
{
  "shelf": {
    "id": 4,
    "name": "روايات عربية",
    "direction": "rtl",
    "colorTheme": "teal",
    "bookCount": 0
  }
}
```

**Responses:**

- `400` `{ "error": "Shelf name is required" }`
- `409` `{ "error": "A shelf with this name already exists" }` — any `SQLITE_CONSTRAINT*` error on insert.
- `201` as above.

---

### `PUT /api/shelves/:shelfId/move`

Moves one or more books to a shelf in a single transaction. A book belongs to at most one shelf: existing `shelf_books` rows for each target book are deleted before inserting the target membership. Provide either `bookId` (single mode) or `bookIds` (batch mode), not both.

**Path parameter:** `shelfId` positive integer.

**Request body:**

| Field | Type | Required | Behavior |
| :--- | :--- | :--- | :--- |
| `bookId` | number | Single mode | Positive integer; book must exist. Omit when using `bookIds`. |
| `bookIds` | number[] | Batch mode | Non-empty array of positive integer book ids; duplicates are deduplicated. Every id must exist or the request returns `404` with `missingIds` and changes nothing. Batch mode ignores `position` and appends each book after the current maximum position on the shelf. |
| `position` | number | No | Single mode only. If supplied and `Number.isFinite(Number(position))`, stored as `Math.max(0, Math.trunc(Number(position)))`. Otherwise auto-appended as `MAX(position) + 1` on the target shelf (or `0` when empty). |

**Example requests:**

```json
{ "bookId": 1, "position": 3 }
```

```json
{ "bookIds": [1, 2, 3] }
```

**Single response `200`:**

```json
{ "success": true, "shelfId": 2, "bookId": 1, "position": 3 }
```

**Batch response `200`:**

```json
{
  "success": true,
  "shelfId": 2,
  "bookIds": [1, 2, 3],
  "movedCount": 3,
  "moves": [
    { "bookId": 1, "position": 0 },
    { "bookId": 2, "position": 1 },
    { "bookId": 3, "position": 2 }
  ]
}
```

**Responses:**

- `400` `{ "error": "Valid shelfId is required" }` — non-integer or non-positive `shelfId`.
- `400` `{ "error": "Provide either bookId or bookIds, not both" }`
- `400` `{ "error": "Valid shelfId and bookId are required" }` — single mode with a missing/invalid `bookId`.
- `400` `{ "error": "bookIds must be a non-empty array of positive integer book ids" }`
- `404` `{ "error": "Shelf not found" }`
- `404` `{ "error": "Book not found" }` — single mode.
- `404` `{ "error": "Book not found", "missingIds": [999] }` — batch mode with one or more missing books; no memberships are changed.
- `200` as above.

Positions are not compacted or unique; moving away leaves gaps; moving the same book to the same shelf with no `position` deletes and re-appends it. Batch moves validate all books before mutating and then delete/re-insert memberships sequentially in one transaction, so duplicate rows cannot appear. There is no batch reorder endpoint. See `docs/02-DATABASE-SCHEMA.md#shelf-ordering-shelf_booksposition` for the full semantics.

---

### Static Files and SPA Fallback

| Route | Behavior |
| :--- | :--- |
| `GET /covers/:file` | Serves files from `COVERS_DIR` with a 1-day cache. Missing files fall through to the 404 handling. |
| `GET /` or `GET /<spa-route>` | If `frontend/dist/index.html` exists, returns static assets with a 1-hour cache and serves `index.html` for non-API/non-cover GET/HEAD routes. This is what lets the React Router routes (`/shelves`, `/book/:id`, etc.) reload in Electron or a browser. |
| `GET /` when no build exists | Returns the `{ "service": "folio-backend", ... }` JSON shown above. |
| Unknown `/api/*` | `404` `{ "error": "Endpoint not found" }` |
| Any other unmatched route | `404` plain text `Not found` |

## Electron IPC Contract (`window.electronAPI`)

### Exposed Surface

`electron/preload.js` exposes a single method through `contextBridge.exposeInMainWorld('electronAPI', ...)`:

```js
window.electronAPI = {
  selectFolders: () => Promise<string[]>
}
```

### Channel Table

| Channel | Pattern | Exposed As | Request | Response |
| :--- | :--- | :--- | :--- | :--- |
| `dialog:openDirectory` | `ipcRenderer.invoke` → `ipcMain.handle` | `window.electronAPI.selectFolders()` | No arguments | `Promise<string[]>` — absolute selected directory paths, or `[]` if canceled |

**Main-process handler details (`electron/main.js`):**

- Parent window is derived with `BrowserWindow.fromWebContents(event.sender)` when available.
- Calls `dialog.showOpenDialog(parentWindow, options)` with:
  - `title: 'اختيار مجلدات الكتب'`
  - `buttonLabel: 'اختيار المجلد'`
  - `defaultPath: app.getPath('documents')`
  - `properties: ['openDirectory', 'multiSelections']`
- Returns `result.canceled ? [] : result.filePaths`.

```mermaid
sequenceDiagram
    participant UI as ScanFoldersModal
    participant Bridge as preload.js
    participant Main as main.js
    participant OS as OS Dialog

    UI->>Bridge: window.electronAPI.selectFolders()
    Bridge->>Main: ipcRenderer.invoke('dialog:openDirectory')
    Main->>OS: dialog.showOpenDialog(parent, options)
    OS-->>Main: { canceled, filePaths }
    Main-->>Bridge: [] or filePaths
    Bridge-->>UI: Promise<string[]>
```

**Renderer usage (`frontend/src/screens/scan-folders-modal/ScanFoldersModal.jsx`):**

```js
const hasNativeFolderPicker = Boolean(
  typeof window !== 'undefined' && window.electronAPI?.selectFolders,
)

if (hasNativeFolderPicker) {
  const folders = await window.electronAPI.selectFolders()
  if (Array.isArray(folders) && folders.length > 0) {
    mergeFolders(folders)
  }
}
```

In Electron, the folder picker returns paths only; it does not itself start a scan. Selected paths are merged into the modal's folder list and are sent to `POST /api/scan` only when the user activates **بدء الفحص**.

In a plain browser (Vite dev or standalone backend without Electron), `window.electronAPI` is undefined and no path typing is required:

- **اختيار كتاب واحد (PDF / EPUB)** triggers a hidden `<input type="file" accept=".pdf,.epub" multiple>` and uploads the selected supported files through `uploadBooks()` → `POST /api/books/upload`.
- **اختيار مجلد كامل** triggers a hidden `<input type="file" webkitdirectory multiple>` in the browser. Its files are filtered client-side to `.epub`/`.pdf` and uploaded through `POST /api/books/upload`; unsupported files are skipped and reported in the result errors. This is a browser directory upload, not a server-side recursive scan.
- **إدخال مسار يدوياً (للمتقدمين)** is a collapsed advanced option that accepts newline/comma-separated paths and adds them to the folder list for `POST /api/scan`.
- Upload progress is indeterminate/simulated UI (half-width pulsing bar) while the single request is pending; the modal refreshes the library after results if books were added/found.

### Security Boundaries

- **Renderer isolation:** the `BrowserWindow` is created with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. Renderer code has no direct access to Node.js, `ipcRenderer`, the filesystem, or shell APIs.
- **Minimal preload:** `electron/preload.js` imports only `contextBridge` and `ipcRenderer`, and exposes only `selectFolders`. Raw `ipcRenderer`, arbitrary `send`/`invoke`, and event subscriptions are not exposed.
- **Single narrow IPC channel:** `dialog:openDirectory` is the only `ipcMain.handle` registration. It accepts no arguments from the renderer, opens an OS directory picker constrained to `openDirectory` + `multiSelections`, and returns string paths only. It cannot read file contents or write files.
- **No new windows:** `mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))` blocks renderer-initiated popups/new BrowserWindows.
- **Loopback network boundary:** Express listens on `127.0.0.1` with an ephemeral port in Electron; the renderer loads the SPA from that same origin. CORS is permissive, and there is no API authentication, so the local server must not be exposed on a public interface. Backend routes accept filesystem paths only from the local renderer/user.
- **External resource notes:** `frontend/index.html` loads Google Fonts and Material Symbols over HTTPS; mock/Book cover URLs can reference external HTTPS images in development/mock data. No Content-Security-Policy is currently set in `index.html`; if the app is hardened further, CSP and removing remote mock image URLs are the natural next steps.

### Adding IPC Channels (Guidelines)

1. Register a narrowly named `ipcMain.handle('namespace:action', ...)` in `electron/main.js`; validate all arguments and return JSON-serializable values.
2. Expose a purpose-specific function in `electron/preload.js` through `contextBridge`; never expose `ipcRenderer` itself.
3. Call it from the renderer only after feature-detecting `window.electronAPI?.<method>` so the browser fallback still works.
4. Keep filesystem writes/reads in the main process or backend, not in renderer code, and document the new channel in this file.
