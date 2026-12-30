# Accessible E-Book Library (Web SPA)

**المكتبة الإلكترونية المحلية الشاملة | Bibliothèque Numérique Locale Inclusive**

A local-first, privacy-focused e-book library delivered as a **Web SPA**:

- `frontend/` — React 19 + Vite 8 + TailwindCSS single-page application.
- `backend/` — Express.js API backed by an embedded SQLite 3 database with FTS5 full-text search.
- `docs/` — architecture, database, API, frontend, and developer documentation.

The platform centralizes, deduplicates, and organizes scattered e-books (`.epub`, `.pdf`, `.mobi`, `.azw3`) with a WCAG 2.2 AAA **accessibility target** and Arabic/French/English RTL/LTR support. Full-text reading and browser upload are implemented for EPUB/PDF; MOBI/AZW3 currently receive filename-derived metadata with no content extraction. Known accessibility gaps are documented in the frontend guide rather than treated as full conformance.

> **Repository scope:** only the Web SPA (`frontend/` + `backend/`), `docs/`, CI configuration, and this README are tracked. Desktop-native Electron packaging (`electron/`, `release/`, `build/`, `install-desktop-entry.sh`, `.deb`/`.AppImage`/`.exe`/`.dmg` artifacts) is intentionally **local-only** and excluded by `.gitignore`. It is not required to run, test, or deploy the Web SPA.

---

## Quick Start (Web SPA)

**Prerequisites:** Node.js 20+ and npm.

### 1. Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

Both packages are standalone: neither `backend/package.json` nor `frontend/package.json` depends on Electron at runtime.

### 2. Run in development

```bash
# Terminal 1 — Express API on http://127.0.0.1:5000
npm --prefix backend run dev

# Terminal 2 — Vite dev server on http://localhost:5173
npm --prefix frontend run dev
```

The frontend talks to `http://127.0.0.1:5000` by default. Override it at build/dev time with `VITE_API_ORIGIN`.

### 3. Run the production SPA (single origin)

```bash
npm --prefix frontend run build
npm --prefix backend start
```

The backend serves `frontend/dist` when it exists, including SPA fallback routing for client-side routes, and exposes the API under `/api`. Open `http://127.0.0.1:5000`.

### Backend environment variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5000` | HTTP port. |
| `USER_DATA_PATH` | Unset → `backend/data/` | Directory for the SQLite database plus extracted covers and uploaded files (`covers/`, `uploads/`). |
| `LIBRARY_DB_PATH` | `<data dir>/library.db` | Explicit SQLite database path. |
| `FRONTEND_DIST` | `frontend/dist` | Built SPA directory served by Express. |

`COVERS_DIR` and `UPLOADS_DIR` are derived paths exported by `backend/db/database.js`, not environment variables. In browser development, set `VITE_API_ORIGIN` to override the default API origin `http://127.0.0.1:5000`.

---

## Verification

Run the same checks as CI locally:

```bash
# Backend syntax + API health + SQLite 3NF/FTS5 smoke test (uses a temp database)
node --check backend/server.js
npm --prefix backend test

# Frontend lint and production build
npm --prefix frontend run lint
npm --prefix frontend run build
```

The smoke test boots the Express API on an ephemeral port with a temporary `USER_DATA_PATH` and verifies the 3NF tables, FTS5 index, health/static serving, PDF/EPUB metadata, Range file streaming, progress/metadata PATCH updates, and multipart uploads. It does not exercise frontend behavior; there is no frontend automated test script.

---

## CI/CD and Deployment

The GitHub Actions workflow is [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml). It runs on pushes and pull requests to `main`, plus manual `workflow_dispatch`.

### Job 1 — `test-and-build-spa`

1. Checks out the repository and sets up Node.js 20 with npm caching.
2. Installs `backend/` dependencies, runs `node --check backend/server.js`, then the API/SQLite smoke test.
3. Installs `frontend/` dependencies, runs ESLint, and builds the production SPA.
4. Adds SPA fallback files (`404.html` and `_redirects`) and uploads `frontend/dist` as the `web-spa-dist` artifact.

The artifact is ready for static hosting on GitHub Pages, Vercel, or Netlify.

### Job 2 — `deploy-pages` (optional)

This job deploys the built SPA to **GitHub Pages** on `main`. It is opt-in:

1. In **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Create the repository variable `ENABLE_PAGES` with value `true`.
3. Push to `main` (or run the workflow manually).

The workflow computes the Vite base path automatically for project pages. For a custom domain (served at `/`), set the repository variable `VITE_BASE_PATH` to `/`.

### Hosting elsewhere

- **Vercel / Netlify:** use `frontend/` as the project root, `npm run build` as the build command, and `frontend/dist` as the publish directory. Add a SPA rewrite to `/index.html` (the workflow also emits `_redirects` for Netlify). Set `VITE_API_ORIGIN` to the public backend URL.
- **Backend:** deploy `backend/` to any Node.js 20+ host with a persistent volume for the SQLite file and covers. Set `USER_DATA_PATH` (or `LIBRARY_DB_PATH`) to that volume, then run `npm start`.

---

## Repository Layout

```text
accessible-ebook-library/
├── .github/workflows/ci-cd.yml   # CI tests, SPA build artifact, optional Pages deploy
├── backend/
│   ├── db/
│   │   ├── database.js           # SQLite connection, schema bootstrap, FTS5 sync, data paths
│   │   └── schema.sql            # 3NF relational schema
│   ├── routes/                   # books (upload/file/content/metadata/progress), scan, shelves
│   ├── scripts/smoke-test.js     # API/schema/FTS/streaming/progress/upload smoke test
│   ├── services/                 # scanner, metadata parser, chokidar watcher
│   ├── utils/hof/                # createFormatPipeline registry
│   ├── package.json
│   └── server.js                 # Express API + static SPA serving
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/           # cards, navbar, accessibility popover, details drawer
│   │   ├── context/              # accessibility and library/RTL/LTR state
│   │   ├── hooks/                # PDF renderer, text-to-speech
│   │   ├── screens/              # route screens + scan/move modals
│   │   ├── services/api.js       # API client (VITE_API_ORIGIN, uploads, HOF wrappers)
│   │   └── utils/hof/            # async, collection, keyboard higher-order functions
│   ├── package.json
│   └── vite.config.js
├── docs/                         # architecture, schema, API, frontend, handbook, HOF
├── .gitignore                    # excludes desktop packaging + local runtime data
└── README.md
```

Local-only desktop files (`electron/`, `release/`, `build/`, `install-desktop-entry.sh`, and installer binaries) are not tracked by Git.

---

## Features

- **Local-first persistence:** embedded SQLite 3 with FTS5, no external database server.
- **Flexible local ingestion:** recursive folder scans, `chokidar` live watching, and zero-typing browser uploads for single files, multiple files, or a selected folder's EPUB/PDF files. Native Electron folder-path selection is optional; manual path entry remains an advanced fallback.
- **SHA-256 deduplication:** file identity is cryptographic (`file_hash` UNIQUE) per NIST FIPS 180-4; skipped duplicates and original files are never deleted.
- **Reader:** EPUB HTML/accessible text plus PDF.js original-page streaming (`GET /api/books/:id/file`) and accessible text mode; 50%–350% zoom, Fit Width (95vw), TOC, page/scroll progress persistence, TTS, and language-driven RTL/LTR typography.
- **Accessibility-focused UI:** Warm Archival and Comfort Dark themes, 90%–150% text scaling, dyslexia-friendly font toggle, keyboard arrow paging/focus handling, live-region announcements, and non-drag shelf moves. Tokens target 7:1 text contrast, an 18px minimum `1rem` typography base, and 48×48px targets; manual and automated conformance checks remain incomplete, so see the frontend guide's known gaps.
- **Library management:** details drawer, metadata editing, five-book shelf tiers, drag/drop plus accessible move modal, and voice search with typed fallback.
- **Composable data/UI logic:** async cache/retry/fallback, collection pipelines, keyboard navigation, and format parser HOFs documented in [docs/06-HOF-ARCHITECTURE.md](docs/06-HOF-ARCHITECTURE.md).

---

## Database (SQLite 3NF + FTS5)

Core tables: `books`, `authors`, `book_authors`, `tags`, `book_tags`, `shelves`, `shelf_books`, and `watched_folders`. `books_fts` is an FTS5 virtual table synchronized by triggers.

The database file (`backend/data/*.db*`) and extracted covers (`backend/covers/*`) are local runtime data and are gitignored. See [docs/02-DATABASE-SCHEMA.md](docs/02-DATABASE-SCHEMA.md) for the full reference.

---

## Documentation

| Document | What it covers |
| :--- | :--- |
| [System Architecture & Lifecycle](docs/01-ARCHITECTURE.md) | Process model, startup/shutdown, data paths, ingestion flows, and packaging layout. |
| [SQLite 3NF & FTS5 Reference](docs/02-DATABASE-SCHEMA.md) | ERD, tables, indexes, triggers, FTS5 behavior, and seeding. |
| [API & IPC Reference](docs/03-API-AND-IPC-REFERENCE.md) | REST endpoints, request/response shapes, static/SPA serving, and the Electron IPC contract. |
| [Frontend Developer Guide](docs/04-FRONTEND-GUIDE.md) | Routing, contexts, RTL/LTR behavior, Warm Archival/Comfort Dark tokens, reader zoom/Fit Width, uploads, screens, and API layer. |
| [Developer Handbook](docs/05-DEVELOPER-HANDBOOK.md) | Setup, workflows, environment variables, debugging, upload/reader guidance, packaging, and troubleshooting. |
| [HOF Architecture](docs/06-HOF-ARCHITECTURE.md) | Async pipelines, collection/keyboard HOFs, format parser registry, contracts, examples, and extension checklist. |

Some documentation also describes the local-only Electron wrapper; the Web SPA instructions above are the supported path for this repository and its CI/CD.

---

## Standards & Compliance

- **ISO/IEC/IEEE 29148:2018** — requirements engineering.
- **ISO/IEC/IEEE 42010:2022** — architecture description.
- **ISO 15836-1:2017 (Dublin Core)** — bibliographic metadata.
- **NIST FIPS PUB 180-4** — SHA-256 file identity and deduplication.
- **W3C WCAG 2.2 (Level AAA)** — accessibility target and design reference; see the documented implementation gaps before claiming conformance.
- **ISO 9241-171** — ergonomics of human-system interaction guidance.

---

## Local-Only Desktop Packaging(The time has not yet come to export it.)

The Electron wrapper and installers are maintained outside this repository's tracked scope. If you build them locally, `npm start`, `npm run dist`, and `install-desktop-entry.sh` at the repository root still work on your machine; their outputs (`release/`, `build/`, `.AppImage`, `.deb`, `.exe`, `.dmg`) are ignored by Git and are never uploaded by CI.

---

## License

Distributed under the **MIT License**. See `LICENSE` for more information.
