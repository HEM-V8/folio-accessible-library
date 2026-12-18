PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ============================================================
-- Core entities (3NF)
-- ============================================================

CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  isbn TEXT,
  file_hash TEXT NOT NULL UNIQUE,
  file_path TEXT NOT NULL UNIQUE,
  format TEXT NOT NULL DEFAULT 'EPUB' CHECK (format IN ('EPUB', 'PDF', 'MOBI', 'AZW3')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('ar', 'fr', 'en')),
  cover_path TEXT,
  file_size INTEGER NOT NULL DEFAULT 0,
  published_year INTEGER,
  description TEXT,
  page_count INTEGER,
  reading_progress REAL NOT NULL DEFAULT 0 CHECK (reading_progress >= 0 AND reading_progress <= 100),
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS authors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS book_authors (
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, author_id)
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS book_tags (
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, tag_id)
);

CREATE TABLE IF NOT EXISTS shelves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  direction TEXT NOT NULL DEFAULT 'ltr' CHECK (direction IN ('rtl', 'ltr')),
  color_theme TEXT NOT NULL DEFAULT 'blue'
);

CREATE TABLE IF NOT EXISTS shelf_books (
  shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shelf_id, book_id)
);

CREATE TABLE IF NOT EXISTS watched_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_path TEXT NOT NULL UNIQUE,
  last_scanned TEXT
);

CREATE INDEX IF NOT EXISTS idx_books_language ON books(language);
CREATE INDEX IF NOT EXISTS idx_books_added_at ON books(added_at);
CREATE INDEX IF NOT EXISTS idx_book_authors_author ON book_authors(author_id);
CREATE INDEX IF NOT EXISTS idx_book_tags_tag ON book_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_shelf_books_book ON shelf_books(book_id);

-- ============================================================
-- Full-text search (FTS5) across titles and authors.
-- rowid mirrors books.id so triggers/joins stay simple.
-- ============================================================

CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
  title,
  authors,
  tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS books_fts_ai
AFTER INSERT ON books
BEGIN
  INSERT INTO books_fts(rowid, title, authors) VALUES (new.id, new.title, '');
END;

CREATE TRIGGER IF NOT EXISTS books_fts_au
AFTER UPDATE OF title ON books
BEGIN
  DELETE FROM books_fts WHERE rowid = old.id;
  INSERT INTO books_fts(rowid, title, authors)
  VALUES (
    new.id,
    new.title,
    COALESCE(
      (SELECT group_concat(a.name, ' | ')
       FROM book_authors ba JOIN authors a ON a.id = ba.author_id
       WHERE ba.book_id = new.id),
      ''
    )
  );
END;

CREATE TRIGGER IF NOT EXISTS books_fts_ad
AFTER DELETE ON books
BEGIN
  DELETE FROM books_fts WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS book_authors_fts_ai
AFTER INSERT ON book_authors
BEGIN
  DELETE FROM books_fts WHERE rowid = new.book_id;
  INSERT INTO books_fts(rowid, title, authors)
  SELECT b.id, b.title,
    COALESCE(
      (SELECT group_concat(a.name, ' | ')
       FROM book_authors ba JOIN authors a ON a.id = ba.author_id
       WHERE ba.book_id = b.id),
      ''
    )
  FROM books b WHERE b.id = new.book_id;
END;

CREATE TRIGGER IF NOT EXISTS book_authors_fts_ad
AFTER DELETE ON book_authors
BEGIN
  DELETE FROM books_fts WHERE rowid = old.book_id;
  INSERT INTO books_fts(rowid, title, authors)
  SELECT b.id, b.title,
    COALESCE(
      (SELECT group_concat(a.name, ' | ')
       FROM book_authors ba JOIN authors a ON a.id = ba.author_id
       WHERE ba.book_id = b.id),
      ''
    )
  FROM books b WHERE b.id = old.book_id;
END;

CREATE TRIGGER IF NOT EXISTS authors_fts_au
AFTER UPDATE OF name ON authors
BEGIN
  DELETE FROM books_fts
  WHERE rowid IN (SELECT book_id FROM book_authors WHERE author_id = new.id);
  INSERT INTO books_fts(rowid, title, authors)
  SELECT b.id, b.title,
    COALESCE(
      (SELECT group_concat(a.name, ' | ')
       FROM book_authors ba JOIN authors a ON a.id = ba.author_id
       WHERE ba.book_id = b.id),
      ''
    )
  FROM books b JOIN book_authors ba ON ba.book_id = b.id
  WHERE ba.author_id = new.id;
END;
