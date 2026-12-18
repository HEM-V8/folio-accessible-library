# SQLite 3NF & FTS5 Reference

> Source of truth: `backend/db/schema.sql` (executed by `backend/db/database.js`).

The application uses an embedded SQLite 3 database via `better-sqlite3`. The relational model is normalized to third normal form (3NF): books reference authors and tags through join tables, shelves reference books through `shelf_books`, and watched scan paths are stored separately. Full-text search is provided by an FTS5 virtual table kept in sync with SQLite triggers.

## Entity-Relationship Diagram

```mermaid
erDiagram
    BOOKS ||--o{ BOOK_AUTHORS : "written by"
    AUTHORS ||--o{ BOOK_AUTHORS : "credited in"
    BOOKS ||--o{ BOOK_TAGS : "tagged with"
    TAGS ||--o{ BOOK_TAGS : "classifies"
    SHELVES ||--o{ SHELF_BOOKS : "contains"
    BOOKS ||--o{ SHELF_BOOKS : "placed on"
    BOOKS ||..|| BOOKS_FTS : "rowid mirrors books.id"

    BOOKS {
        INTEGER id PK "AUTOINCREMENT"
        TEXT title "NOT NULL"
        TEXT isbn "NULL"
        TEXT file_hash "NOT NULL, UNIQUE"
        TEXT file_path "NOT NULL, UNIQUE"
        TEXT format "NOT NULL, DEFAULT 'EPUB', CHECK IN EPUB/PDF/MOBI/AZW3"
        TEXT language "NOT NULL, DEFAULT 'en', CHECK IN ar/fr/en"
        TEXT cover_path "NULL"
        INTEGER file_size "NOT NULL, DEFAULT 0"
        INTEGER published_year "NULL"
        TEXT description "NULL"
        INTEGER page_count "NULL"
        REAL reading_progress "NOT NULL, DEFAULT 0, CHECK 0 to 100"
        TEXT added_at "NOT NULL, DEFAULT datetime('now')"
    }

    AUTHORS {
        INTEGER id PK "AUTOINCREMENT"
        TEXT name "NOT NULL, UNIQUE"
    }

    BOOK_AUTHORS {
        INTEGER book_id PK "FK -> books.id, ON DELETE CASCADE"
        INTEGER author_id PK "FK -> authors.id, ON DELETE CASCADE"
    }

    TAGS {
        INTEGER id PK "AUTOINCREMENT"
        TEXT name "NOT NULL, UNIQUE"
    }

    BOOK_TAGS {
        INTEGER book_id PK "FK -> books.id, ON DELETE CASCADE"
        INTEGER tag_id PK "FK -> tags.id, ON DELETE CASCADE"
    }

    SHELVES {
        INTEGER id PK "AUTOINCREMENT"
        TEXT name "NOT NULL, UNIQUE"
        TEXT direction "NOT NULL, DEFAULT 'ltr', CHECK IN rtl/ltr"
        TEXT color_theme "NOT NULL, DEFAULT 'blue'"
    }

    SHELF_BOOKS {
        INTEGER shelf_id PK "FK -> shelves.id, ON DELETE CASCADE"
        INTEGER book_id PK "FK -> books.id, ON DELETE CASCADE"
        INTEGER position "NOT NULL, DEFAULT 0"
    }

    WATCHED_FOLDERS {
        INTEGER id PK "AUTOINCREMENT"
        TEXT folder_path "NOT NULL, UNIQUE"
        TEXT last_scanned "NULL"
    }

    BOOKS_FTS {
        INTEGER rowid PK "mirrors books.id"
        TEXT title "indexed"
        TEXT authors "group_concat of author names"
    }
```

Notes on the diagram:

- `BOOKS_FTS` is a virtual FTS5 table, not a table with foreign keys. It is shown with a dashed non-identifying relation because its `rowid` is intentionally set to `books.id`.
- `WATCHED_FOLDERS` is intentionally independent of `BOOKS`; scanned file paths live on `books.file_path`.
- Composite primary keys on `BOOK_AUTHORS`, `BOOK_TAGS`, and `SHELF_BOOKS` prevent duplicate pairings.

## Table Reference

### `books`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal book ID. |
| `title` | `TEXT` | `NOT NULL` | Display title; falls back to `Untitled` in scanner. |
| `isbn` | `TEXT` | Nullable | Extracted ISBN string (not normalized to ISBN-13). |
| `file_hash` | `TEXT` | `NOT NULL UNIQUE` | Deduplication identity computed by `computeFileHash()`: SHA-256 over the first 2 MB (or whole file if smaller) plus `:<byteSize>`. |
| `file_path` | `TEXT` | `NOT NULL UNIQUE` | Absolute path to the original user file; scanner never modifies or deletes it. |
| `format` | `TEXT` | `NOT NULL DEFAULT 'EPUB'`, `CHECK (format IN ('EPUB','PDF','MOBI','AZW3'))` | Stored uppercase format. |
| `language` | `TEXT` | `NOT NULL DEFAULT 'en'`, `CHECK (language IN ('ar','fr','en'))` | Metadata language; drives RTL/LTR and reader typography. |
| `cover_path` | `TEXT` | Nullable | Relative URL such as `/covers/<hash>.png` or `.svg`; API falls back to `/covers/placeholder.svg`. |
| `file_size` | `INTEGER` | `NOT NULL DEFAULT 0` | Source file size in bytes. |
| `published_year` | `INTEGER` | Nullable | Year extracted from metadata or filename. |
| `description` | `TEXT` | Nullable | Extracted EPUB description or empty; PDF/others leave it `NULL`. |
| `page_count` | `INTEGER` | Nullable | EPUB flow item count, PDF page count, or `NULL`; API converts missing/non-positive values to `280` for display. |
| `reading_progress` | `REAL` | `NOT NULL DEFAULT 0`, `CHECK (reading_progress >= 0 AND reading_progress <= 100)` | Percentage progress clamped by the API. |
| `added_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | SQLite UTC timestamp string; used for default ordering. |

### `authors`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal author ID. |
| `name` | `TEXT` | `NOT NULL UNIQUE` | Author name. Scanner inserts with `INSERT OR IGNORE`; unknown authors become `Unknown Author`. |

### `book_authors`

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `book_id` | `INTEGER` | `NOT NULL`, `REFERENCES books(id) ON DELETE CASCADE`, part of composite PK | Book side of many-to-many relation. |
| `author_id` | `INTEGER` | `NOT NULL`, `REFERENCES authors(id) ON DELETE CASCADE`, part of composite PK | Author side of many-to-many relation. |

### `tags`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal tag ID. |
| `name` | `TEXT` | `NOT NULL UNIQUE` | Tag name. EPUB subjects are cleaned and capped at 8 tags per book during indexing. |

### `book_tags`

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `book_id` | `INTEGER` | `NOT NULL`, `REFERENCES books(id) ON DELETE CASCADE`, part of composite PK | Book side of tag relation. |
| `tag_id` | `INTEGER` | `NOT NULL`, `REFERENCES tags(id) ON DELETE CASCADE`, part of composite PK | Tag side of tag relation. |

### `shelves`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal shelf ID. |
| `name` | `TEXT` | `NOT NULL UNIQUE` | Shelf name (API trims and limits to 80 characters on create). |
| `direction` | `TEXT` | `NOT NULL DEFAULT 'ltr'`, `CHECK (direction IN ('rtl','ltr'))` | Typography direction for shelf heading and shelf UI. |
| `color_theme` | `TEXT` | `NOT NULL DEFAULT 'blue'` | Free-form theme key; API trims and limits to 40 characters. Seed values use `teal`, `blue`, `indigo`. |

### `shelf_books`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `shelf_id` | `INTEGER` | `NOT NULL`, `REFERENCES shelves(id) ON DELETE CASCADE`, part of composite PK | Shelf membership. |
| `book_id` | `INTEGER` | `NOT NULL`, `REFERENCES books(id) ON DELETE CASCADE`, part of composite PK | Book membership. A book has at most one row across all shelves in normal API usage. |
| `position` | `INTEGER` | `NOT NULL DEFAULT 0` | Placement value used by the move endpoint; see [Shelf Ordering](#shelf-ordering-shelf_booksposition). |

### `watched_folders`

| Column | Type | Constraints / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Insertion order reference. |
| `folder_path` | `TEXT` | `NOT NULL UNIQUE` | Absolute scanned directory path (resolved by `POST /api/scan`). |
| `last_scanned` | `TEXT` | Nullable | Set to `datetime('now')` after a successful scan request for each requested folder. |

### Explicit Indexes

| Index | Table / Columns | Use |
| :--- | :--- | :--- |
| `idx_books_language` | `books(language)` | Language filter/search queries. |
| `idx_books_added_at` | `books(added_at)` | Default newest-first listing. |
| `idx_book_authors_author` | `book_authors(author_id)` | Reverse lookup from author to books / FTS updates. |
| `idx_book_tags_tag` | `book_tags(tag_id)` | Reverse tag lookup. |
| `idx_shelf_books_book` | `shelf_books(book_id)` | Book-to-shelf lookup and move deletion. |

Implicit unique indexes also exist for `books.file_hash`, `books.file_path`, `authors.name`, `tags.name`, `shelves.name`, `watched_folders.folder_path`, and the composite primary keys.

## FTS5 Full-Text Search

### Virtual Table

```sql
CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
  title,
  authors,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

- `rowid` mirrors `books.id`; the table stores `title` and a pipe-joined `authors` string (`"Author A | Author B"`).
- `unicode61` with `remove_diacritics 2` makes Arabic/Latin token matching diacritic-insensitive for the supported scripts.
- The table has no columns for description, ISBN, tags, or language; those are not full-text searchable.

### Triggers

| Trigger | Event | Behavior |
| :--- | :--- | :--- |
| `books_fts_ai` | `AFTER INSERT ON books` | Inserts `(new.id, new.title, '')`. Author names are attached when `book_authors` rows are inserted during the same indexing transaction. |
| `books_fts_au` | `AFTER UPDATE OF title ON books` | Deletes the existing FTS row for `old.id`, then re-inserts title and the current `group_concat(a.name, ' | ')` author list. Fires only when `title` is part of the update. |
| `books_fts_ad` | `AFTER DELETE ON books` | Deletes the FTS row for `old.id`. |
| `book_authors_fts_ai` | `AFTER INSERT ON book_authors` | Deletes/re-inserts the FTS row for `new.book_id` with the updated author list. |
| `book_authors_fts_ad` | `AFTER DELETE ON book_authors` | Deletes/re-inserts the FTS row for `old.book_id`; if the book was cascade-deleted, the `SELECT ... FROM books` returns no row and only the delete remains. |
| `authors_fts_au` | `AFTER UPDATE OF name ON authors` | Refreshes every linked book's FTS row after an author rename. |

There are no FTS triggers for `tags`, `books.description`, or `books.isbn`, and there are no insert/delete triggers on `authors` because an author only affects search once linked through `book_authors`. `book_authors` has no update trigger because its primary key columns are immutable in practice; updates are delete + insert.

### Startup Synchronization

On every backend start, `syncBooksFts()` in `backend/db/database.js` runs in a transaction:

1. `DELETE FROM books_fts`
2. Re-insert `(b.id, b.title, COALESCE(group_concat(...), ''))` for every book.

This is a deliberate one-time rebuild per process to recover from any stale index state. It costs work proportional to the library size and runs synchronously during `database.js` import.

### Search Query Behavior

`GET /api/books?q=...` uses `buildFtsQuery()` in `backend/routes/books.js`:

1. Strip `" ' { } ( ) [ ] : ^ *` by replacing them with spaces.
2. Split on whitespace, trim, drop empty tokens.
3. Build an AND query where every token is quoted and prefix-matched: `"token1"* AND "token2"*`.
4. If no tokens remain, skip FTS and fall back to the normal newest-first listing.
5. With FTS: join `books_fts ON books_fts.rowid = b.id`, add `b.language = ?` when a language filter is supplied, then order by `bm25(books_fts) ASC, b.added_at DESC`.

Example: `q=hand darkness` becomes `"hand"* AND "darkness"*`, matching books whose indexed title/authors contain both prefixes.

## Shelf Ordering (`shelf_books.position`)

### What the Code Currently Does

The write path is `PUT /api/shelves/:shelfId/move` in `backend/routes/shelves.js`:

1. Validate `shelfId` and `bookId` as positive integers; verify both exist (`404` otherwise).
2. Open a SQLite transaction:
   - `DELETE FROM shelf_books WHERE book_id = ?` — this enforces the single-shelf invariant by removing any previous shelf membership for the book.
   - Determine `position`:
     - If the request provides a finite numeric `position`, use `Math.max(0, Math.trunc(Number(position)))`.
     - Otherwise compute `SELECT COALESCE(MAX(position), -1) + 1 FROM shelf_books WHERE shelf_id = ?` and append at the end.
   - `INSERT INTO shelf_books (shelf_id, book_id, position) VALUES (?, ?, ?)`.
3. Return `{ success: true, shelfId, bookId, position }`.

Behavior examples:

- Empty shelf, no `position`: first book gets `0`.
- Next append, no `position`: next book gets `MAX(position) + 1` (for example `1`, or `6` if the current max is `5`).
- Explicit `position: 5.9`: stored as `5`.
- Explicit `position: -3`: clamped to `0`.
- Moving a book that already sits on the target shelf with no `position`: the old row is deleted first, so the old position becomes a gap and the book is re-inserted at the current end (`MAX + 1`).
- Positions are **not unique and not compacted**. Moving a book away leaves its old position unused. Concurrent writers are serialized by SQLite and the transaction, but the code does not renumber sibling rows.
- `position` is not indexed; there is no API endpoint for reordering multiple books in one request.

### What the Read Path Returns

- `GET /api/books` and `GET /api/books/:id` compute `shelf_id` with a correlated subquery ordered by `sb.position ASC, sb.shelf_id ASC LIMIT 1`. Because the API keeps at most one `shelf_books` row per book, this is effectively the book's shelf ID; the ordering is a deterministic fallback if legacy duplicate rows exist.
- **No current endpoint sorts books by `position`.** `GET /api/books` orders by `added_at DESC, id DESC` (or FTS relevance), and the frontend `LibraryContext.booksByShelf()` filters the global book list while preserving that order. `shelf_books.position` is therefore persisted and returned by the move endpoint, but is not yet consumed by the UI for shelf arrangement.
- To make `position` drive shelf display, add a read endpoint or ordering parameter (for example `GET /api/shelves/:id/books` ordered by `position ASC, book_id ASC`), sort in `booksByShelf()` or fetch per shelf, and optionally add an index on `(shelf_id, position)`. Any schema change requires human confirmation under the project rules.

## Bootstrap, Seeding, and Lifecycle Notes

- `database.js` executes the entire `schema.sql` on every open using `db.exec()`. Statements use `IF NOT EXISTS`, so this is idempotent for a fresh database, but there is **no migration/version table**. Changing an existing column definition, `CHECK` constraint, or adding a new format to the `format` CHECK requires an explicit migration and human approval; editing `schema.sql` alone does not alter an existing `library.db`.
- `ensurePlaceholderCover()` writes `covers/placeholder.svg` if missing.
- `seedShelves()` inserts the following default shelves only when `SELECT COUNT(*) FROM shelves` is `0`:
  - `الروايات العربية` — `direction: 'rtl'`, `color_theme: 'teal'`
  - `Sciences & Tech` — `direction: 'ltr'`, `color_theme: 'blue'`
  - `Favorites` — `direction: 'ltr'`, `color_theme: 'indigo'`
- Deleting a book cascades to `book_authors`, `book_tags`, and `shelf_books`, and deletes its FTS row. Orphaned `authors`/`tags` rows remain until manually removed. Cover files under the covers directory are not deleted.
- Deleting a shelf cascades to `shelf_books`; the books themselves remain in the library with `shelfId = null`.
- Deleting a book never touches the original e-book file on disk.
- `watched_folders` is not linked to `books`; removing a watched folder does not remove indexed books or their source paths.
- `books.file_path` is an absolute path captured at scan time. If the source file is moved or removed, existing metadata and cover remain, but `/api/books/:id/content` will return `422` (or empty chapters for unsupported-content formats).
- WAL files (`library.db-wal`, `library.db-shm`) are expected; back up all three or checkpoint before copying the database outside the app.
