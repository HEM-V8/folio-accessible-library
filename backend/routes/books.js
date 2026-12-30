import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { COVERS_DIR, UPLOADS_DIR, db } from "../db/database.js";
import { extractBookContent } from "../services/metadataParser.js";
import { indexFile } from "../services/scanner.js";

const router = Router();

const DEFAULT_PAGE_COUNT = 280;
const UPLOADABLE_EXTENSIONS = new Set([".epub", ".pdf"]);
const MAX_UPLOAD_FILES = 500;
const MAX_UPLOAD_BYTES = 512 * 1024 * 1024;

const FILE_CONTENT_TYPES = {
  PDF: "application/pdf",
  EPUB: "application/epub+zip",
  MOBI: "application/x-mobipocket-ebook",
  AZW3: "application/vnd.amazon.ebook",
};

function decodeOriginalName(originalName) {
  const raw = String(originalName || "");
  if (!raw || /[^\u0000-\u00FF]/.test(raw)) return raw;
  const decoded = Buffer.from(raw, "latin1").toString("utf8");
  return decoded.includes("\uFFFD") ? raw : decoded;
}

function uploadExtension(originalName) {
  const normalized = String(originalName || "").replace(/\\/g, "/");
  return path.extname(path.basename(normalized)).toLowerCase();
}

function uploadStem(originalName, extension) {
  const normalized = String(originalName || "").replace(/\\/g, "/");
  const basename = path.basename(normalized);
  const withoutExtension = basename.slice(
    0,
    Math.max(0, basename.length - extension.length),
  );
  const cleaned = withoutExtension
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/^[-_.]+|[-_.]+$/g, "")
    .slice(0, 80);
  return cleaned || "book";
}

const upload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, callback) {
      callback(null, UPLOADS_DIR);
    },
    filename(_req, file, callback) {
      const originalName = decodeOriginalName(file.originalname);
      const extension = uploadExtension(originalName);
      const stem = uploadStem(originalName, extension);
      callback(
        null,
        `${Date.now()}-${crypto.randomUUID()}-${stem}${extension}`,
      );
    },
  }),
  limits: {
    files: MAX_UPLOAD_FILES,
    fields: 20,
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter(_req, file, callback) {
    if (
      !UPLOADABLE_EXTENSIONS.has(
        uploadExtension(decodeOriginalName(file.originalname)),
      )
    ) {
      const error = new Error("Only .epub and .pdf files are supported");
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

function handleBookFiles(req, res, next) {
  upload.any()(req, res, (error) => {
    if (!error) return next();
    const status =
      error.code === "LIMIT_FILE_SIZE"
        ? 413
        : error.status && Number.isInteger(error.status)
          ? error.status
          : 400;
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file is too large"
        : error.code === "LIMIT_FILE_COUNT"
          ? `No more than ${MAX_UPLOAD_FILES} files can be uploaded at once`
          : error.message || "Invalid upload request";
    return res.status(status).json({ error: message });
  });
}

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeLastLocation(value) {
  if (!value) return null;
  let source = value;
  if (typeof value === "string") {
    try {
      source = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!source || typeof source !== "object" || Array.isArray(source))
    return null;
  const pageNum = Number(source.page);
  const chapterNum = Number(source.chapterIndex);
  const scrollNum = Number(source.scrollRatio);
  return {
    page: Number.isFinite(pageNum) && pageNum > 0 ? Math.round(pageNum) : null,
    chapterIndex:
      Number.isFinite(chapterNum) && chapterNum >= 0
        ? Math.round(chapterNum)
        : null,
    scrollRatio: Number.isFinite(scrollNum)
      ? Math.min(1, Math.max(0, scrollNum))
      : 0,
  };
}

function parseStoredLocation(raw) {
  if (!raw) return null;
  return normalizeLastLocation(raw);
}

function parseFavoriteFlag(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }
  const hasCamel = Object.prototype.hasOwnProperty.call(payload, "isFavorite");
  const hasSnake = Object.prototype.hasOwnProperty.call(payload, "is_favorite");
  if (!hasCamel && !hasSnake) return undefined;
  const value = hasCamel ? payload.isFavorite : payload.is_favorite;
  return typeof value === "boolean" ? value : undefined;
}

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
`;

function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size >= 1024 ** 3) return `${(size / 1024 ** 3).toFixed(1)} GB`;
  if (size >= 1024 ** 2) return `${(size / 1024 ** 2).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.round(size / 1024)} KB`;
  return `${size} B`;
}

function parseAuthors(row) {
  const raw = row.author_names || "";
  return raw
    .split(" | ")
    .map((name) => name.trim())
    .filter(Boolean);
}

function toBookJson(row, { tags = [] } = {}) {
  const pageCount =
    Number(row.page_count) > 0 ? Number(row.page_count) : DEFAULT_PAGE_COUNT;
  const progress = Math.min(
    100,
    Math.max(0, Number(row.reading_progress) || 0),
  );
  const lastLocation = parseStoredLocation(row.last_location);
  const progressPage = Math.round((progress / 100) * pageCount) || 1;
  const savedPage =
    lastLocation?.page != null
      ? clampInt(lastLocation.page, 1, pageCount, progressPage)
      : progressPage;
  const currentPage = Math.min(pageCount, Math.max(1, savedPage));
  const authors = parseAuthors(row);

  return {
    id: row.id,
    title: row.title,
    author: authors.join(" | "),
    authors,
    language: row.language,
    format: row.format,
    cover: row.cover_path || "/covers/placeholder.svg",
    year: row.published_year ?? null,
    fileSize: formatFileSize(row.file_size),
    fileSizeBytes: row.file_size,
    isbn: row.isbn || "",
    description: row.description || "",
    shelfId: row.shelf_id ?? null,
    isFavorite: Boolean(row.is_favorite),
    pages: pageCount,
    currentPage,
    progress,
    lastLocation,
    addedAt: row.added_at,
    tags,
  };
}

const SEARCH_NOISE_PATTERN = /[^\p{L}\p{N}\p{M}]+/gu;

function stripDiacritics(value) {
  return value.normalize("NFKD").replace(/\p{M}+/gu, "");
}

function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(SEARCH_NOISE_PATTERN, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function createSearchCandidates(normalized) {
  const tokens = normalized.split(" ");
  const stripped = stripDiacritics(normalized);
  const candidates = [
    ...new Set([
      normalized,
      stripped,
      tokens.join(""),
      ...tokens,
      ...stripped.split(" "),
    ]),
  ].filter(Boolean);
  return { tokens, candidates };
}

function createFtsPrefixQuery(tokens) {
  return tokens.map((token) => `"${token}"*`).join(" AND ");
}

export function createBookSearchQuery(rawQuery) {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return null;
  const { tokens, candidates } = createSearchCandidates(normalized);
  return {
    ftsQuery: createFtsPrefixQuery(tokens),
    likePatterns: candidates.map(
      (candidate) => `%${escapeLikePattern(candidate)}%`,
    ),
  };
}

function createColumnLikeMatcher(column) {
  return (patterns) => ({
    sql: patterns.map(() => `${column} LIKE ? ESCAPE '\\'`).join(" OR "),
    params: patterns,
  });
}

const matchTitleLike = createColumnLikeMatcher("LOWER(b.title)");
const matchAuthorNameLike = createColumnLikeMatcher("LOWER(a.name)");

function readBookJsonById(id) {
  const row = db.prepare(`${BOOK_SELECT} WHERE b.id = ?`).get(id);
  if (!row) return null;
  const tags = db
    .prepare(
      `SELECT t.name FROM tags t
       JOIN book_tags bt ON bt.tag_id = t.id
       WHERE bt.book_id = ? ORDER BY t.name`,
    )
    .all(id)
    .map((tag) => tag.name);
  return toBookJson(row, { tags });
}

router.get("/", (req, res) => {
  const rawLang =
    typeof req.query.lang === "string" ? req.query.lang.trim() : "ALL";
  const lowered = rawLang.toLowerCase();
  const lang = ["ar", "fr", "en"].includes(lowered) ? lowered : "ALL";
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const search = createBookSearchQuery(q);

  let rows;
  if (search) {
    const titleLike = matchTitleLike(search.likePatterns);
    const authorLike = matchAuthorNameLike(search.likePatterns);
    const params = [search.ftsQuery, ...titleLike.params, ...authorLike.params];
    let sql = `
      WITH fts_hits AS (
        SELECT rowid AS book_id, bm25(books_fts) AS rank
        FROM books_fts
        WHERE books_fts MATCH ?
      )
      ${BOOK_SELECT}
      LEFT JOIN fts_hits ON fts_hits.book_id = b.id
      WHERE (
        fts_hits.book_id IS NOT NULL
        OR ${titleLike.sql}
        OR EXISTS (
          SELECT 1
          FROM book_authors ba
          JOIN authors a ON a.id = ba.author_id
          WHERE ba.book_id = b.id
            AND (${authorLike.sql})
        )
      )`;
    if (lang !== "ALL") {
      sql += " AND b.language = ?";
      params.push(lang);
    }
    sql +=
      " ORDER BY fts_hits.rank IS NULL, fts_hits.rank ASC, b.added_at DESC";
    rows = db.prepare(sql).all(...params);
  } else {
    const params = [];
    let sql = BOOK_SELECT;
    if (lang !== "ALL") {
      sql += " WHERE b.language = ?";
      params.push(lang);
    }
    sql += " ORDER BY b.added_at DESC, b.id DESC";
    rows = db.prepare(sql).all(...params);
  }

  const books = rows.map((row) => toBookJson(row));
  res.json({ books, total: books.length });
});

router.post("/upload", handleBookFiles, async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) {
    return res.status(400).json({
      error: "No files uploaded. Select one or more .epub or .pdf files.",
    });
  }

  const stats = { scanned: 0, added: 0, duplicatesSkipped: 0, errors: [] };
  const results = [];

  for (const file of files) {
    let outcome;
    try {
      outcome = await indexFile(file.path, { stats, coversDir: COVERS_DIR });
    } catch (error) {
      const message = `Failed to index ${path.basename(file.path)}: ${error.message}`;
      stats.errors.push(message);
      outcome = { status: "error", error: error.message };
    }
    const book = outcome.id ? readBookJsonById(outcome.id) : null;
    results.push({
      originalName:
        decodeOriginalName(file.originalname) || path.basename(file.path),
      fileName: path.basename(file.path),
      status: outcome.status,
      id: outcome.id ?? book?.id ?? null,
      error: outcome.error || null,
      book,
    });
  }

  const books = results.map((entry) => entry.book).filter(Boolean);
  const found = stats.added + stats.duplicatesSkipped;

  return res.json({
    success: true,
    uploaded: files.length,
    scanned: stats.scanned,
    added: stats.added,
    duplicatesSkipped: stats.duplicatesSkipped,
    found,
    duplicates: stats.duplicatesSkipped,
    ready: stats.added,
    errors: stats.errors,
    books,
    book: books[0] ?? null,
    results,
  });
});

router.post("/batch-delete", (req, res) => {
  const rawIds = req.body?.ids;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return res.status(400).json({
      error: "ids must be a non-empty array of positive integer book ids",
    });
  }

  const ids = [];
  const seen = new Set();
  for (const rawId of rawIds) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        error: "ids must be a non-empty array of positive integer book ids",
      });
    }
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  const deleteBook = db.prepare("DELETE FROM books WHERE id = ?");
  const removeBooks = db.transaction((bookIds) => {
    const removedIds = [];
    const missingIds = [];
    for (const id of bookIds) {
      const result = deleteBook.run(id);
      if (result.changes > 0) removedIds.push(id);
      else missingIds.push(id);
    }
    return { removedIds, missingIds };
  });

  const { removedIds, missingIds } = removeBooks(ids);
  return res.json({
    success: true,
    removedIds,
    removedCount: removedIds.length,
    missingIds,
    filesDeleted: false,
  });
});

router.post("/batch-favorite", (req, res) => {
  const rawIds = req.body?.ids;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return res.status(400).json({
      error: "ids must be a non-empty array of positive integer book ids",
    });
  }

  const ids = [];
  const seen = new Set();
  for (const rawId of rawIds) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        error: "ids must be a non-empty array of positive integer book ids",
      });
    }
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  const isFavorite = parseFavoriteFlag(req.body);
  if (isFavorite === undefined) {
    return res.status(400).json({ error: "isFavorite must be a boolean" });
  }

  const placeholders = ids.map(() => "?").join(", ");
  const existing = db
    .prepare(`SELECT id FROM books WHERE id IN (${placeholders})`)
    .all(...ids);
  const existingIds = new Set(existing.map((row) => row.id));
  const missingIds = ids.filter((id) => !existingIds.has(id));
  if (missingIds.length > 0) {
    return res.status(404).json({
      error: "One or more books were not found",
      missingIds,
    });
  }

  const flag = isFavorite ? 1 : 0;
  const updateFavorite = db.prepare(
    "UPDATE books SET is_favorite = ? WHERE id = ?",
  );
  const updateAll = db.transaction((bookIds) => {
    for (const bookId of bookIds) updateFavorite.run(flag, bookId);
  });
  updateAll(ids);

  return res.json({
    success: true,
    isFavorite,
    bookIds: ids,
    updatedCount: ids.length,
  });
});

router.get("/:id/content", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const row = db
    .prepare(
      "SELECT id, title, language, format, file_path FROM books WHERE id = ?",
    )
    .get(id);
  if (!row) return res.status(404).json({ error: "Book not found" });

  try {
    const content = await extractBookContent(row.file_path, row.format, {
      bookId: row.id,
      coversDir: COVERS_DIR,
    });
    return res.json({
      bookId: row.id,
      title: row.title,
      language: row.language,
      format: row.format,
      totalPages: content.pages,
      chapters: content.chapters,
    });
  } catch (error) {
    return res.status(422).json({
      error: "Unable to extract book content",
      details: error.message,
    });
  }
});

router.get("/:id/file", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const row = db
    .prepare("SELECT id, format, file_path FROM books WHERE id = ?")
    .get(id);
  if (!row) return res.status(404).json({ error: "Book not found" });
  if (!row.file_path) {
    return res.status(404).json({ error: "Book file not found" });
  }
  const filePath = path.resolve(row.file_path);
  let isFile = false;
  try {
    isFile = fs.statSync(filePath).isFile();
  } catch {
    isFile = false;
  }
  if (!isFile)
    return res.status(404).json({ error: "Book file missing on disk" });

  const contentType =
    FILE_CONTENT_TYPES[row.format] || "application/octet-stream";
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, max-age=3600");
  return res.sendFile(filePath, (error) => {
    if (!error) return;
    if (res.headersSent) {
      if (typeof res.destroy === "function") res.destroy();
      return;
    }
    const status = error.status || error.statusCode || 500;
    res.status(status).json({ error: "Unable to stream book file" });
  });
});

router.get("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const book = readBookJsonById(id);
  if (!book) return res.status(404).json({ error: "Book not found" });
  return res.json(book);
});

router.delete("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }

  const removeBook = db.transaction(() =>
    db.prepare("DELETE FROM books WHERE id = ?").run(id),
  );
  const result = removeBook();
  if (result.changes === 0) {
    return res.status(404).json({ error: "Book not found" });
  }

  return res.json({
    success: true,
    removedIds: [id],
    removedCount: 1,
    filesDeleted: false,
  });
});

router.patch("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const payload = req.body;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return res
      .status(400)
      .json({ error: "Request body must be a JSON object" });
  }
  const existing = db.prepare("SELECT id FROM books WHERE id = ?").get(id);
  if (!existing) return res.status(404).json({ error: "Book not found" });

  const assignments = [];
  const params = [];

  if (Object.prototype.hasOwnProperty.call(payload, "title")) {
    const title = typeof payload.title === "string" ? payload.title.trim() : "";
    if (!title)
      return res.status(400).json({ error: "title must not be empty" });
    assignments.push("title = ?");
    params.push(title);
  }

  if (Object.prototype.hasOwnProperty.call(payload, "language")) {
    const language = String(payload.language ?? "")
      .trim()
      .toLowerCase();
    if (!["ar", "fr", "en"].includes(language)) {
      return res.status(400).json({ error: "language must be ar, fr, or en" });
    }
    assignments.push("language = ?");
    params.push(language);
  }

  if (Object.prototype.hasOwnProperty.call(payload, "description")) {
    const description =
      typeof payload.description === "string" ? payload.description.trim() : "";
    assignments.push("description = ?");
    params.push(description || null);
  }

  if (Object.prototype.hasOwnProperty.call(payload, "isbn")) {
    const isbn = typeof payload.isbn === "string" ? payload.isbn.trim() : "";
    assignments.push("isbn = ?");
    params.push(isbn || null);
  }

  const yearKey = ["year", "publishedYear", "published_year"].find((key) =>
    Object.prototype.hasOwnProperty.call(payload, key),
  );
  if (yearKey) {
    const rawYear = payload[yearKey];
    if (rawYear === null || rawYear === "") {
      assignments.push("published_year = ?");
      params.push(null);
    } else {
      const year = Number(rawYear);
      if (!Number.isInteger(year) || year < 0 || year > 3000) {
        return res
          .status(400)
          .json({
            error: "year must be an integer between 0 and 3000 or null",
          });
      }
      assignments.push("published_year = ?");
      params.push(year);
    }
  }

  let hasAuthorUpdate = false;
  let nextAuthors = [];
  const authorKey = ["author", "authors"].find((key) =>
    Object.prototype.hasOwnProperty.call(payload, key),
  );
  if (authorKey) {
    hasAuthorUpdate = true;
    const rawAuthors = payload[authorKey];
    let list = [];
    if (Array.isArray(rawAuthors)) list = rawAuthors;
    else if (typeof rawAuthors === "string") list = rawAuthors.split("|");
    nextAuthors = [
      ...new Set(list.map((name) => String(name ?? "").trim()).filter(Boolean)),
    ];
  }

  if (assignments.length === 0 && !hasAuthorUpdate) {
    return res.status(400).json({ error: "No updatable fields provided" });
  }

  const applyUpdate = db.transaction(() => {
    if (assignments.length > 0) {
      db.prepare(`UPDATE books SET ${assignments.join(", ")} WHERE id = ?`).run(
        ...params,
        id,
      );
    }
    if (hasAuthorUpdate) {
      db.prepare("DELETE FROM book_authors WHERE book_id = ?").run(id);
      const insertAuthor = db.prepare(
        "INSERT OR IGNORE INTO authors (name) VALUES (?)",
      );
      const findAuthor = db.prepare("SELECT id FROM authors WHERE name = ?");
      const linkAuthor = db.prepare(
        "INSERT OR IGNORE INTO book_authors (book_id, author_id) VALUES (?, ?)",
      );
      for (const name of nextAuthors) {
        insertAuthor.run(name);
        const author = findAuthor.get(name);
        if (author) linkAuthor.run(id, author.id);
      }
    }
  });

  try {
    applyUpdate();
  } catch {
    return res.status(500).json({ error: "Unable to update book metadata" });
  }

  const row = db.prepare(`${BOOK_SELECT} WHERE b.id = ?`).get(id);
  const tags = db
    .prepare(
      `SELECT t.name FROM tags t
       JOIN book_tags bt ON bt.tag_id = t.id
       WHERE bt.book_id = ? ORDER BY t.name`,
    )
    .all(id)
    .map((tag) => tag.name);

  return res.json({
    success: true,
    book: toBookJson(row, { tags }),
  });
});

router.patch("/:id/favorite", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const isFavorite = parseFavoriteFlag(req.body);
  if (isFavorite === undefined) {
    return res.status(400).json({ error: "isFavorite must be a boolean" });
  }
  const existing = db.prepare("SELECT id FROM books WHERE id = ?").get(id);
  if (!existing) return res.status(404).json({ error: "Book not found" });

  db.prepare("UPDATE books SET is_favorite = ? WHERE id = ?").run(
    isFavorite ? 1 : 0,
    id,
  );
  const book = readBookJsonById(id);
  if (!book) return res.status(404).json({ error: "Book not found" });

  return res.json({
    success: true,
    bookId: id,
    isFavorite: book.isFavorite,
    book,
  });
});

router.patch("/:id/progress", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }
  const rawProgress = req.body?.reading_progress ?? req.body?.progress;
  const progress = Number(rawProgress);
  if (!Number.isFinite(progress)) {
    return res
      .status(400)
      .json({ error: "reading_progress must be a number between 0 and 100" });
  }
  const clamped = Math.min(100, Math.max(0, progress));
  const rawLocation = req.body?.last_location ?? req.body?.lastLocation;
  let storedLocation = null;
  if (rawLocation !== undefined && rawLocation !== null && rawLocation !== "") {
    const normalized = normalizeLastLocation(rawLocation);
    if (!normalized) {
      return res.status(400).json({
        error:
          "last_location must be a JSON object with page, chapterIndex, scrollRatio",
      });
    }
    storedLocation = JSON.stringify(normalized);
  }
  const result = storedLocation
    ? db
        .prepare(
          "UPDATE books SET reading_progress = ?, last_location = ? WHERE id = ?",
        )
        .run(clamped, storedLocation, id)
    : db
        .prepare("UPDATE books SET reading_progress = ? WHERE id = ?")
        .run(clamped, id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "Book not found" });
  }
  return res.json({
    success: true,
    bookId: id,
    progress: clamped,
    reading_progress: clamped,
    last_location: storedLocation,
    lastLocation: storedLocation ? JSON.parse(storedLocation) : null,
  });
});

export default router;
