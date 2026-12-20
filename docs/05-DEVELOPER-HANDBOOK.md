# Developer Handbook

> Operations, debugging, extension, and release reference for `accessible-ebook-library` (Folio Accessible Library).

Related guides: [Architecture](./01-ARCHITECTURE.md) · [Database Schema](./02-DATABASE-SCHEMA.md) · [API & IPC Reference](./03-API-AND-IPC-REFERENCE.md) · [Frontend Guide](./04-FRONTEND-GUIDE.md) · [HOF Architecture](./06-HOF-ARCHITECTURE.md).

## 1. Local Setup and Development Workflow

### Prerequisites

| Tool | Requirement | Notes |
| :--- | :--- | :--- |
| Node.js | 22+ recommended for the desktop app (backend declares `>=20`) | Verified in this workspace on Node `v24.21.0`. Electron 45 requires a modern Node version for its tooling. |
| npm | Included with Node | Used by root/frontend scripts (`npm --prefix ...`). Verified on npm `11.19.0`. |
| pnpm | Required for the documented dependency install workflow | Verified on pnpm `12.29.0`; `pnpm-workspace.yaml` approves Electron build scripts. |
| Linux runtime libraries | GUI display (X11/Wayland), system tray support, speech voices for TTS | Tray and voice availability depend on desktop environment. |
| Disk/build tools | electron-builder downloads fpm/AppImage tooling for Linux packages | Not needed for browser-only development. |

Versions currently in the dependency manifests/lockfiles: Electron `45.8.1`, electron-builder `26.18.0`, `better-sqlite3` `13.2.0`, Express `5.3.0`, `chokidar` `6.0.1`, `epub2` `4.0.0`, `pdf-parse` `2.4.5`, `multer` `2.5.0` (upload handling in `backend`), React `19.3.1`, `react-router-dom` `7.18.8`, axios `1.22.0`, Vite `8.4.3` range (`8.4.4` installed), Tailwind CSS `4.3.5`. Do not add new dependencies without explicit human approval.

### Install Dependencies

Run from the repository root:

```bash
pnpm install
pnpm -C frontend install
npm run rebuild
```

- Root `pnpm install` installs the Electron toolchain plus root copies of backend libraries (`express`, `better-sqlite3`, `epub2`, `pdf-parse`, `chokidar`, `cors`, `fs-extra`) needed for the desktop app and packaging.
- `frontend/` is a separate package with its own `pnpm-lock.yaml`; install it as well (or use `npm --prefix frontend install` if following the README's standalone-web instructions).
- `npm run rebuild` is a **verification check**, not a native compile: its script loads `better-sqlite3` and prints `Native dependency ready (N-API prebuilt).` `better-sqlite3@13` ships N-API prebuilds usable by Node and Electron.
- `postinstall` runs the same check automatically. Network-restricted environments can set `ELECTRON_MIRROR` and/or `ELECTRON_BUILDER_BINARIES_MIRROR` before installing/packaging if download hosts are unreachable.

### Command Matrix

| Goal | Command | Notes |
| :--- | :--- | :--- |
| Build and launch desktop app | `npm start` | Runs `npm --prefix frontend run build && electron .`. Builds `frontend/dist`, then Electron imports the backend on an ephemeral loopback port. |
| Build production installers | `npm run dist` | Runs the frontend build then `electron-builder`; Linux outputs in `release/`. |
| Verify SQLite native module | `npm run rebuild` | Loads `better-sqlite3`; exits non-zero if it cannot load. |
| Frontend dev server | `npm --prefix frontend run dev` | Vite dev server (default `http://localhost:5173`); browser has no Electron folder picker. |
| Frontend production build | `npm --prefix frontend run build` | Writes `frontend/dist`; required before `electron .` and single-port backend serving. |
| Frontend lint | `npm --prefix frontend run lint` | ESLint flat config across `frontend/`. Mandatory after frontend edits. |
| Backend smoke tests | `npm --prefix backend test` | Runs `scripts/smoke-test.js` against a temporary `USER_DATA_PATH` (schema/FTS, health, streaming, progress, metadata PATCH, uploads). |
| Frontend preview | `npm --prefix frontend run preview` | Serves the production build locally; API dev-origin rules still apply (`import.meta.env.DEV` is false, so API uses page origin). |
| Standalone backend | `npm --prefix backend start` | Runs `node server.js`; default `http://127.0.0.1:5000`. |
| Backend watch mode | `npm --prefix backend run dev` | Runs `node --watch server.js`. |
| Syntax check backend/Electron | `node --check backend/server.js` etc. | Run on every modified `.js` file. |
| Syntax check shell helper | `bash -n install-desktop-entry.sh` | Only if helper changed. |
| Linux desktop launcher for AppImage | `./install-desktop-entry.sh` | Per-user launcher/icon installer; no `sudo`. |

### Workflow A — Desktop App (Electron + Express + Built SPA)

```bash
npm start
```

1. Vite builds `frontend/dist`.
2. `electron .` loads `electron/main.js`.
3. Electron sets `USER_DATA_PATH` to `app.getPath('userData')`, imports `backend/server.js`, calls `startServer(0)`, and loads the returned loopback URL in a sandboxed window.
4. Closing the window hides it to the system tray; use **Quit / إنهاء البرنامج** (tray or `Ctrl+Q`) to fully stop the process and backend.

Development notes:

- **No HMR inside Electron.** `electron/main.js` always loads the Express-served `frontend/dist`, not the Vite dev server. After frontend changes, rerun `npm --prefix frontend run build` then relaunch Electron (or use Workflow B for faster UI iteration).
- **Frontend-only changes:** rebuild and relaunch Electron. Reloading the window is not enough because assets are served from the build output and can be cached with `maxAge: 1h`; restart cleanly or force reload.
- **Backend/main/preload changes:** fully quit and relaunch. ESM modules and the SQLite connection are loaded once into the main process; `stopServer()` is not designed to restart within the same process.
- **Single-instance lock:** launching a second Electron process focuses the existing window instead of starting a new one. If a stale instance is hidden in the tray, your rebuilt code will not appear until you quit that instance. Check the tray or `Ctrl+Q`, or inspect running Electron processes if a launch seems to do nothing.
- **Headless/server environments:** Electron needs a display. Use Workflow B for headless API/frontend development.
- **Sandbox fallback (local testing only):** if Chromium cannot use its sandbox on this machine, run:
  ```bash
  npm --prefix frontend run build
  ./node_modules/.bin/electron . --no-sandbox
  ```
  Do not bake `--no-sandbox` into production launch paths except as a documented last-resort workaround; see Troubleshooting.

### Workflow B — Browser (Standalone Backend + Vite Dev Server)

Terminal 1 (API):

```bash
USER_DATA_PATH=/tmp/folio-dev-data PORT=5000 npm --prefix backend run dev
```

Terminal 2 (UI with HMR):

```bash
VITE_API_ORIGIN=http://127.0.0.1:5000 npm --prefix frontend run dev
```

- Vite dev runs on its default port (`5173`) and dev `api.js` points to `http://127.0.0.1:5000` unless `VITE_API_ORIGIN` overrides it. The backend has `cors()` enabled.
- `USER_DATA_PATH` isolates dev data from real user data; the backend creates `$USER_DATA_PATH/library.db`, `$USER_DATA_PATH/covers`, and `$USER_DATA_PATH/uploads`.
- Browser mode cannot use `window.electronAPI.selectFolders()` for native **folder-path** selection. The scan modal instead uploads single/multiple files or a folder's EPUB/PDF files through browser pickers (`POST /api/books/upload`); manual folder-path entry remains under the advanced option for `POST /api/scan`. TTS/voice search and browser picker behavior depend on browser support.
- If the backend is down, reads fall back to local mock books/shelves after a short delay. That can look like “demo data appeared”; verify backend health rather than assuming database contents.
- To run the production build in a browser through Express, build `frontend/dist` and open the backend URL (`http://127.0.0.1:5000`); Express serves the SPA and its client routes.

### Database Location and Reset

`backend/db/database.js` computes paths at import time (no env file loader):

| Context | Database | Covers | Uploads | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Electron (packaged or dev) | `<app.getPath('userData')>/library.db` | `<userData>/covers/` | `<userData>/uploads/` | `main.js` sets `USER_DATA_PATH` before importing backend. On Linux typical path is `~/.config/Folio Accessible Library/`. |
| Standalone with `USER_DATA_PATH` | `$USER_DATA_PATH/library.db` | `$USER_DATA_PATH/covers/` | `$USER_DATA_PATH/uploads/` | Directories are created automatically. |
| Standalone with `LIBRARY_DB_PATH` only | `$LIBRARY_DB_PATH` | `backend/covers/` | `backend/uploads/` | Parent directory of `LIBRARY_DB_PATH` is **not** created by the app; create it first. |
| Standalone default | `backend/data/library.db` | `backend/covers/` | `backend/uploads/` | `backend/data`, `backend/covers`, and `backend/uploads` are created at startup. |

`database.js` exports `DATA_DIR`, `COVERS_DIR`, `UPLOADS_DIR`, and `DB_PATH`; `UPLOADS_DIR` is derived from `USER_DATA_PATH` (not a separate environment variable). Uploaded files are copied into `UPLOADS_DIR` before SHA-256 indexing; the original user-selected source file is not modified.

Bootstrap on every backend start: create directories → open SQLite → enable WAL (`journal_mode = WAL`), `foreign_keys = ON`, `busy_timeout = 5000` → execute `schema.sql` → ensure `last_location` column → ensure `covers/placeholder.svg` → seed three default shelves only if `shelves` is empty → full rebuild of `books_fts`.

SQLite will also create `library.db-wal` and `library.db-shm` while in use. When moving/backing up the DB, include all three files after shutting down the app.

**Resetting local app data (index, shelves, progress):**

1. Quit fully (tray Quit / `Ctrl+Q` for Electron; `Ctrl+C` for standalone). Closing the window only hides Electron and leaves WAL/database open.
2. Move the database files to a backup name (do not discard them blindly):

   ```bash
   DATA_DIR="${USER_DATA_PATH:-$HOME/.config/Folio Accessible Library}"
   STAMP="$(date +%Y%m%d-%H%M%S)"
   mv "$DATA_DIR/library.db" "$DATA_DIR/library.db.bak-$STAMP"
   [ -f "$DATA_DIR/library.db-wal" ] && mv "$DATA_DIR/library.db-wal" "$DATA_DIR/library.db-wal.bak-$STAMP"
   [ -f "$DATA_DIR/library.db-shm" ] && mv "$DATA_DIR/library.db-shm" "$DATA_DIR/library.db-shm.bak-$STAMP"
   ```

   For a standalone dev backend without `USER_DATA_PATH`, use `DATA_DIR=backend/data`. To force regeneration of covers as well, move the nearby `covers/` directory aside; original e-book files are never touched by the app. Resetting the DB also does not delete copied uploads in `uploads/`; remove or archive those only deliberately after confirming no originals depend on them (uploaded copies are still user data).

3. Restart. A fresh `schema.sql` is applied, `syncBooksFts()` runs, default shelves are seeded, and the placeholder cover is recreated.
4. Re-scan source folders. Resetting the DB does not delete or modify user book files.

**Schema-change warning:** `schema.sql` is sacred under `AGENTS.md`; do not edit it without explicit human confirmation. There is no migration/version table, and `CREATE TABLE IF NOT EXISTS` does not alter existing tables. Test schema changes against a disposable database (for example `USER_DATA_PATH=/tmp/folio-schema-test`), back up real data, and record the migration decision in `DECISIONS.md`.

**Using a disposable test database in dev:**

```bash
rm -r /tmp/folio-dev-data  # only your own throwaway temp test directory
USER_DATA_PATH=/tmp/folio-dev-data PORT=5000 node backend/server.js
```

The first line above is deliberately wrapped as a caution: never run destructive cleanup against real document or library directories. The app itself never deletes book files.

## 2. Environment Variables and Ports

No `.env` files exist in the repo and no backend code loads dotenv; export variables in the shell, set them in your service manager, or rely on Electron's own setup. Never commit `.env*` or secret material. `COVERS_DIR`, `UPLOADS_DIR`, `DATA_DIR`, and `DB_PATH` are derived paths exported by `backend/db/database.js`, not environment variables; see the path table in Section 1.

| Variable | Read By | Default | Purpose / Behavior |
| :--- | :--- | :--- | :--- |
| `USER_DATA_PATH` | `backend/db/database.js`; set by `electron/main.js` | Unset → `backend/data/` | If set, data dir = resolved path and covers dir = `<path>/covers`. Electron always sets this to `app.getPath('userData')` before starting the backend. |
| `LIBRARY_DB_PATH` | `backend/db/database.js` | `<DATA_DIR>/library.db` | Overrides only the SQLite file path. Covers directory still follows `USER_DATA_PATH`/default. Its parent directory must exist. |
| `PORT` | `backend/server.js` at module load | `5000` | Port for standalone/direct server runs. Non-numeric/empty values become `NaN`/`0`, causing an ephemeral port (`startServer` treats non-finite requested port as `0`). Electron calls `startServer(0)` directly, so `PORT` does not affect Electron. |
| `FRONTEND_DIST` | `backend/server.js` at module load | `<repo>/frontend/dist` | Directory containing built SPA (`index.html`). Used for static serving and SPA fallback; changing it requires restarting the backend. |
| `VITE_API_ORIGIN` | `frontend/src/services/api.js` | `http://127.0.0.1:5000` | API origin **in Vite dev mode only** (`import.meta.env.DEV`). Production builds use `window.location.origin`. Restart Vite after changing. |
| `ELECTRON_MIRROR` | Electron install tooling | Unset | Alternative mirror for Electron binary download. |
| `ELECTRON_BUILDER_BINARIES_MIRROR` | electron-builder tooling | Unset | Alternative mirror for fpm/AppImage/NSIS/etc. build helpers. |
| `ELECTRON_ENABLE_LOGGING` | Electron/Chromium runtime | Unset | Set to `1` to forward renderer console logging to the terminal during desktop debugging. |

Ports and bindings:

| Service | Address | Notes |
| :--- | :--- | :--- |
| Express API/static server | `127.0.0.1:<ephemeral>` in Electron; `127.0.0.1:<PORT>` standalone | Hardcoded loopback bind in `server.js`; never binds `0.0.0.0`. No API authentication. |
| Vite dev server | Default `http://localhost:5173` | Only in Workflow B. |
| Electron window | Loads `http://127.0.0.1:<ephemeral>` | No separate port; origin matches API so production `api.js` uses same origin. |

Diagnostics:

```bash
curl -s http://127.0.0.1:5000/api/health
# {"status":"ok","books":0,"shelves":3}
```

If port 5000 is occupied, use another explicit port for standalone backend and align Vite:

```bash
PORT=5001 npm --prefix backend run dev
VITE_API_ORIGIN=http://127.0.0.1:5001 npm --prefix frontend run dev
```

Electron does not have this conflict because it requests port `0` and logs the chosen port as `[folio] API listening on http://127.0.0.1:<port>`.

## 3. Debugging

### Log Prefixes

| Prefix | Source | Meaning |
| :--- | :--- | :--- |
| `[folio]` | `backend/server.js` | Server listening URL, shutdown signals/failures. |
| `[server]` | Express error handler / listening errors | Unhandled API errors, late server errors. |
| `[scanner]` | `backend/services/scanner.js` | Per-file scan/hash/insert errors collected into `errors`. |
| `[metadata]` | `backend/services/metadataParser.js` | Metadata parsing failed; filename fallback used. |
| `[watcher]` | `backend/services/watcher.js` | Watcher start/failure, indexed new files. |
| `[api]` | `frontend/src/services/api.js` | Frontend request failure and mock/offline fallback. |
| `[reader]` | `frontend/src/screens/EbookReader.jsx` | Content extraction failed; reader is using preview text. |
| `[electron]` | `electron/main.js` | Startup/window/notification/tray/secondary-scan failures. |

### Backend and API Debugging

- Run standalone with an isolated DB (`USER_DATA_PATH`) and watch terminal logs.
- Confirm server/build state via `GET /api/health` and `GET /`.
- Exercise routes with `curl`; the full contract/examples are in [API & IPC Reference](./03-API-AND-IPC-REFERENCE.md):

  ```bash
  curl -s http://127.0.0.1:5000/api/books | head -c 1000
  curl -s http://127.0.0.1:5000/api/shelves
  curl -s -X POST http://127.0.0.1:5000/api/scan \
    -H 'Content-Type: application/json' \
    -d '{"folders":["/tmp/folio-test-books"]}'
  curl -i http://127.0.0.1:5000/api/books/1/content
  ```

- Scan errors are returned inside a `200` summary (`errors`, `folders[].error`) rather than HTTP error status; check the summary, not just the status code.
- For native debugging use the Node inspector, e.g. `node --inspect=9229 backend/server.js`, then attach Chrome DevTools to the printed WebSocket URL (local development only).
- Backend serves the production SPA only if `frontend/dist/index.html` exists at import time. If `GET /` returns `{"service":"folio-backend",... "frontendBuild":"missing"}`, run `npm --prefix frontend run build` or fix `FRONTEND_DIST`, then restart the server.
- `FRONTEND_DIST` and `PORT`/`DEFAULT_PORT` are resolved at module import; restart after changing.

#### Database Inspection

While the app is closed (safest), or read-only for simple queries:

```bash
node --input-type=module -e "
import Database from 'better-sqlite3';
const db = new Database(process.env.LIBRARY_DB_PATH ?? 'backend/data/library.db', { readonly: true });
console.log('books', db.prepare('SELECT COUNT(*) AS n FROM books').get());
console.log('shelves', db.prepare('SELECT id, name, direction FROM shelves').all());
console.log('watched', db.prepare('SELECT folder_path, last_scanned FROM watched_folders').all());
console.log('recent', db.prepare('SELECT id, title, format, language, reading_progress FROM books ORDER BY id DESC LIMIT 5').all());
db.close();
"
```

Useful diagnostics:

- **FTS mismatch:** `syncBooksFts()` rebuilds the whole index on every backend start. If search looks stale, restart first; then test with `SELECT rowid, title, authors FROM books_fts LIMIT 10;` or a `MATCH '"term"*'` query. Remember triggers keep title/authors updated during normal writes, but tags/description/ISBN are not indexed.
- **Missing/duplicate books:** duplicates are matched by sampled SHA-256 (`file_hash`) OR `file_path`; the hash covers the first 2 MB plus file size (`:<size>`), not the entire file. Two different files sharing the first 2 MB and exact byte size can be treated as duplicates; two files with the same content but different sizes cannot. This is intentional for speed; document/human-confirm before changing it.
- **Shelves with gaps:** `shelf_books.position` is stored but no read route orders by it and the frontend never supplies `position`; only direct API calls with `position` create non-default values. See [Database Schema — Shelf Ordering](./02-DATABASE-SCHEMA.md#shelf-ordering-shelf_booksposition).
- **FTS query syntax issues:** tokens are sanitized/quoted by `buildFtsQuery`; do not send raw FTS operators through `q` expecting them to be honored.

### Frontend Debugging

- **Browser mode (fastest):** use Vite dev server with devtools; React and network errors are visible directly. Watch console warnings like `[api] fetchBooks failed, using local mock data:` or `[reader] content unavailable, using preview text:`.
- **Electron logs:** launch from a terminal so stdout/stderr are visible. `ELECTRON_ENABLE_LOGGING=1 ./node_modules/.bin/electron .` forwards Chromium console messages. For sandbox-blocked local environments append `--no-sandbox`.
- **Electron renderer DevTools:** the app does not register a built-in DevTools menu role/shortcut. Options are (a) use browser mode, (b) start Electron with remote debugging and attach, e.g. `./node_modules/.bin/electron --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 .` for local-only inspection, or (c) temporarily add `mainWindow.webContents.openDevTools()` in `main.js` during development and remove it before delivery. Never expose a remote debugging port on a shared/public interface.
- **Electron main process:** use `--inspect=5858` (for example `./node_modules/.bin/electron --inspect=5858 .`) and attach a Node inspector; main-process console output also appears in the launching terminal. Main/module changes require full relaunch.
- **React state:** `LibraryContext` owns books/shelves/modals/drawer filtering and mutations; `AccessibilityContext` mirrors its settings to `localStorage['folio-accessibility-settings']` and body classes (`scale-*` at 90–150 in steps of 10, `high-contrast`, `comfort-dark`, `dyslexic-font`). The single `highContrast` flag toggles both `high-contrast` and `comfort-dark`; there is no separate theme switch. Inspect body classes, localStorage, and computed CSS variables in devtools to verify toggles.
- **Routing:** use `BrowserRouter`; server SPA fallback supports direct loads in production/Electron. In browser dev, Vite's history fallback handles routes.
- **Data path mismatch:** API returns numeric IDs; `MOCK_BOOKS`/`MOCK_SHELVES` use string IDs (`left-hand`, `currently-reading`), and mock shelves differ from seeded DB shelves. If IDs look nonnumeric or covers point to `googleusercontent.com`, the app is showing mock fallback data.
- **Cover images:** backend covers are `/covers/<hash>.<ext>` relative URLs resolved by `normalizeBook` against `API_ORIGIN`. If covers 404, verify `COVERS_DIR`, build/copy of cover files, and that `cover_path` is returned as `/covers/...`. Static covers are cached for a day; hard-reload or clear cache if a cover changed in place.
- **Scan/gallery timeout:** `api.js` axios timeout is 8s. Large scan requests can appear as “offline/failed” in the modal while the backend completes; check backend logs/DB or run `curl -X POST /api/scan` without the frontend timeout, then call `refreshLibrary()` via reload. Do not assume the scan did not happen. Uploads override the timeout to `120_000` ms, so do not apply this 8s diagnosis to `/api/books/upload`.

#### Theme and Reading-Comfort Debugging

- **Warm Archival palette:** tokens live in `frontend/src/index.css` (`@theme` and `:root`). Key light values are primary `#0f5c7a`, surface `#f8f6f0`, card `#ffffff`, ink `#1e293b`, and muted `#3f4a5a`. The older `#FAF9F6` cream is obsolete; do not hardcode it in new CSS. Comfort Dark remaps tokens to surface `#14171d`, card `#1e222b`, primary `#38bdf8`, muted `#cbd5e1` (plus amber accent `#f59e0b`).
- **Contrast is not uniformly AAA:** use the measured pairs in [Frontend Guide — Design Tokens and Themes](./04-FRONTEND-GUIDE.md#design-tokens-and-themes); light `outline` on `surface` is about `4.40:1`. Verify any changed token/class pair with a contrast checker instead of assuming the palette name guarantees 7:1.
- **Reading sanctuary:** `EbookReader` uses `.kindle-shell`, warm desk/paper inline styles, and `--reader-scale`. Comfort Dark omits the inline heritage paper style so CSS variables take over. Zoom is `50%–350%` (`MIN_ZOOM = 0.5`, `MAX_ZOOM = 3.5`, `ZOOM_STEP = 0.25`); Fit Width expands the paper to `95vw`/`maxWidth: 95vw` and relies on `.reader-canvas-wrap` overflow scrolling. Check computed width, container scroll dimensions, and the `aria-pressed`/percentage text when debugging layout.
- **PDF/text modes:** PDF pages stream from `GET /api/books/:id/file` through PDF.js `usePdfRenderer`; `pdfMode` is `original` or `accessible` (current page text). EPUB/non-PDF content comes from `/books/:id/content`, with HTML sanitized before rendering and an accessible paragraph mode. A `[reader] content unavailable, using preview text` warning means sample preview paragraphs are displayed; inspect the content API status before treating visible text as extracted book content.
- **Progress persistence:** page changes, scroll (600ms debounce), `pagehide`, `visibilitychange` to hidden, and unmount call `updateBookProgress(book.id, { progress, currentPage, lastLocation })`, which sends both `reading_progress` and `progress` plus optional `last_location`. Inspect the PATCH request/response in Network; an omitted `last_location` preserves the DB location but comes back as `null` in the response.
- **TTS and voice search:** browser capability checks announce unsupported states. `speechSynthesis` output depends on installed voices for `ar-SA`/`fr-FR`/`en-US`, and voice search requires `SpeechRecognition`/`webkitSpeechRecognition`. A silent button or missing microphone is often an environment limitation; verify `isSupported`/errors in the status region and console.

#### Zero-Typing Upload Debugging

- **Browser pickers:** `ScanFoldersModal` handles two upload inputs. A normal multiple file picker and a `webkitdirectory` folder picker both filter/accept `.epub`/`.pdf` files and immediately call `uploadBooks(files)` → `POST /api/books/upload`. The multipart field is `files` (one part per file), not a folder path or JSON body. Folder-path entry is only the manual/advanced fallback for `POST /api/scan`.
- **Electron picker:** `window.electronAPI.selectFolders()` returns absolute directory paths and does not upload; selected paths are merged into the scan list and submitted to `POST /api/scan`. Native folder selection is unavailable in a plain browser.
- **Limits and storage:** `multer` accepts up to 500 files, 512 MiB per file, and 20 fields in `UPLOADS_DIR` (`$USER_DATA_PATH/uploads` or `backend/uploads`), with timestamp/UUID/sanitized-stem destination filenames. SHA-256 indexing then deduplicates. Duplicate uploaded copies are skipped in the index but remain on disk; the app never auto-deletes book files.
- **Partial success:** accepted upload requests can still return HTTP `200` with a non-empty `errors` array when individual files fail. Inspect `uploaded`, `added`, `duplicatesSkipped`, `found`, `errors`, and `books`, not only the HTTP status. An offline/network failure is converted by `api.js` into a structured `success: false` result with `[api] uploadBooks failed` in the console.
- **Timeout mismatch:** upload requests use a 120s timeout with no retries and a unique cache key per request, unlike the 8s default reads. If uploads fail in a browser, check CORS/origin (`VITE_API_ORIGIN`), backend logs, multipart form construction, and `UPLOADS_DIR` write access.

### Electron, IPC, and Preload Debugging

- Verify the preload bridge from renderer devtools: `typeof window.electronAPI?.selectFolders` should be `'function'` in Electron and `undefined` in a plain browser. A missing bridge can mean preload failed to load (check terminal logs) or the app is being viewed in Vite browser mode.
- Only one `ipcMain.handle('dialog:openDirectory', ...)` registration exists. Registering a second handler for the same channel throws; if adding handlers, keep channel names unique and document them in [API & IPC Reference](./03-API-AND-IPC-REFERENCE.md).
- `electron/preload.js` is minimal and sandbox-compatible: it uses CommonJS `require('electron')` and only exposes `selectFolders` via `contextBridge`. Keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; do not expose `ipcRenderer` directly.
- The native folder dialog accepts no renderer arguments and returns `[]` on cancel or an array of absolute paths. If it fails to appear, check for a modal/X11 portal/display issue, main-process errors, or a second Electron instance handling focus.
- **Tray:** log line `[electron] System tray unavailable: ...` means tray creation failed (often missing AppIndicator/StatusNotifier support). In that case closing the window quits the app instead of hiding it. Verify tray availability on the target Linux desktop before testing close-to-background behavior.
- **Single-instance behavior:** the lock is acquired before `whenReady`; a second launch triggers `second-instance` and calls `showMainWindow()`. When testing startup changes, ensure no old instance remains in the tray.
- **Main window loading:** startup errors are caught in `whenReady` and shown via `dialog.showErrorBox`; backend port errors are logged. In dev, verify `frontend/dist` exists. Window creation sets `USER_DATA_PATH` before importing the backend and `startServer(0)` must resolve before `loadURL`.
- **Tray scan:** the tray runs scanner imports directly in main and notifies via OS notifications when supported. It reads `watched_folders` directly; with no rows it notifies and shows the main window. It does not use the frontend's 8s axios timeout.
- **Quit paths:** `Ctrl+Q` / tray Quit call `quitApp()` → `cleanup()` (stop watcher, close HTTP server, close SQLite) → destroy tray → `app.quit()`. Closing the last window with a tray present is intercepted. Use these quit paths before copying or resetting the DB.

## 4. Adding a New Format Parser End-to-End

Example: adding `.cbz` (comic archive) or another format. This touches more than three files, so under the project rules **stop and get human review/approval before implementing**, and confirm any schema modification first.

### Checklist

1. **Confirm requirement and schema impact.**
   - `FORMAT_BY_EXTENSION` in `backend/services/metadataParser.js` is the single source for scan extension → stored format.
   - Adding a format value such as `CBZ` requires updating the `CHECK (format IN ('EPUB','PDF','MOBI','AZW3'))` constraint in `backend/db/schema.sql`. Per `AGENTS.md`, do **not** edit `schema.sql` without explicit human confirmation.
   - Existing databases will not pick up a changed `CHECK` because `schema.sql` uses `CREATE TABLE IF NOT EXISTS` and there is no migration runner. Plan a migration (backup DB + WAL/SHM, rebuild table in a transaction preserving rows/IDs/FKs, recreate indexes/triggers, verify FTS rebuild) or document that users must start with a fresh database. Record the choice in `DECISIONS.md`.

2. **Choose/approve the parser dependency.**
   - Do not install new packages without explicit approval. Prefer an existing dependency if capable, or implement a focused parser using Node built-ins.
   - Keep parser failures non-fatal: `extractMetadata()` catches errors and falls back to `parseGenericFile()` with filename metadata and a placeholder cover.

3. **Update `backend/services/metadataParser.js`.**

   Metadata dispatch uses `createFormatPipeline` from `backend/utils/hof/createFormatPipeline.js` (full contract: [HOF Architecture](./06-HOF-ARCHITECTURE.md)). The registration sequence is intentionally small; an illustrative addition of `CBZ` is fewer than 15 lines:

   ```js
   const formatPipeline = createFormatPipeline({
     formatByExtension: FORMAT_BY_EXTENSION,
     fallbackHandler: parseGenericFormat,
     onError: (error, { filePath }) => console.warn(`[metadata] ${filePath}: ${error.message}`),
   })
     .registerFormat('EPUB', (filePath, context) => parseEpub(filePath, context))
     .registerFormat('PDF', (filePath, context) => parsePdf(filePath, context))
     .registerFormat('CBZ', (filePath, context) => parseCbz(filePath, context))
   ```

   - Add `'.cbz': 'CBZ'` (or your extension) to `FORMAT_BY_EXTENSION` **before** creating `formatPipeline`. `scanner.js` and `watcher.js` automatically derive `SUPPORTED_EXTENSIONS` from it; do not maintain a second extension list.
   - Implement `parseCbz()` and attach it with `.registerFormat('CBZ', ...)`; `extractMetadata()` should continue delegating to `formatPipeline.extract(filePath, { fileHash, coversDir })` rather than growing an `if/else` format chain. `.registerExtension('.cbz', 'CBZ')` registers a mapping at runtime; `.setFallback(...)` and `.setErrorHandler(...)` configure fallback/error behavior. Keep errors inside the handler so the pipeline's error callback and `parseGenericFile()` fallback still run.
   - Return the standard metadata object consumed by `scanner.js`:
     ```js
     {
       title,            // string; fallback filenameMetadata(filePath).title
       author,           // string; fallback filenameMetadata(filePath).author or 'Unknown Author'
       authors,          // string[]; preferred by splitAuthors, otherwise author is split on ';'
       language,         // 'ar' | 'fr' | 'en' via detectLanguage(...)
       format: 'CBZ',    // stored uppercase format
       isbn,             // string or null
       publishedYear,    // number or null
       description,      // string (plain text) or ''
       pageCount,        // number or null (reader fallback uses 280 if null/0)
       tags,             // string[], clean/dedupe/limit like parseEpub (<= 40 chars, <= 8)
       coverPath,        // '/covers/<fileHash>.<ext>' via saveCoverBuffer() or placeholder
     }
     ```
   - For covers, use `saveCoverBuffer({ coversDir, fileHash, buffer, mimeType })` (handles common image types) or `createPlaceholderCover(...)` from the parser module. `fileHash` is the SHA-256 identity passed in by scanner; using it names the cover uniquely.
   - For language, use `detectLanguage(rawLanguage, ...texts)` so unsupported language codes fall back (`en`); the DB `CHECK` only permits `ar`/`fr`/`en`.
   - Add a content branch in `extractBookContent(filePath, format)` returning:
     ```js
     {
       pages: chapters.length,
       chapters: [
         { index: 1, id: 'unique-chapter-id', title: 'Chapter 1', text: 'Plain text content' }
       ]
     }
     ```
     Chapter text must be plain text (HTML is stripped via `htmlToText` for EPUB; PDF pages become `page-N` / `Page N`; unsupported formats currently return `{ pages: 0, chapters: [] }`). The reader uses extracted chapters as pages and calls `updateProgress` with `round(page / totalPages * 100)`.
   - For image-only formats (comics), chapters with empty text cannot be read by the current text-only `EbookReader`; adding image rendering is a separate frontend feature and must maintain keyboard paging, alt text/descriptions, and accessibility controls.
   - `parseGenericFile()` currently handles MOBI/AZW3 metadata from filename with a generated placeholder cover, and content extraction returns empty; use it as a reference fallback but do not present filename-only metadata as full parser support.

4. **Update content/reader/UI touchpoints.**
   - Backend routes need no change if the standard `{ pages, chapters }` shape is used (`GET /api/books/:id/content` returns 422 on thrown extraction errors).
   - `frontend/src/screens/EbookReader.jsx` currently gives the streamed original-page view only to `format === 'PDF'` (`isPdf`), while every other format renders `/content` chapters as text/HTML. A new fixed-layout format therefore needs an explicit reader branch (plus zoom/Fit Width behavior) rather than being treated as EPUB.
   - `frontend/src/components/BookCard.jsx` (and shelf badge rendering where used) handles format badges; add styling for the new format if it should not fall back to the existing badge treatment. Colors must meet the project contrast requirements.
   - Update user-facing copy that enumerates only EPUB/PDF: `ScanFoldersModal.jsx`, `LibraryEmpty.jsx`, `LibraryDashboard.jsx`, root `README.md`, and docs that list supported formats. Legacy `screens/BookDetails.jsx` is unrouted; update it only if it is revived. Grep the repo for `EPUB`/`PDF` before finishing.
   - `frontend/src/services/api.js` `normalizeBook()` defaults format to `EPUB` only when missing; it does not reject new formats. Add mock data only if browser dev coverage is desired.
   - Reader preview/language behavior: once chapters load, direction/typography comes from `BOOK_CONTENT[book.language]` in the current reader; verify RTL/LTR and TTS locale behavior for your format (e.g., Arabic CBZ). Content extraction failure logs `[reader]` and shows preview paragraphs from `BOOK_CONTENT`, so do not mistake those for parsed new-format chapters.

5. **Test with realistic fixtures.**
   - `npm --prefix backend test` runs the backend smoke test (`node scripts/smoke-test.js`) in a temporary `USER_DATA_PATH`; it covers schema/FTS checks, health/static serving, PDF/EPUB metadata, streaming with Range, progress/last_location, metadata PATCH/FTS, and multipart uploads. Frontend has no automated test script yet. If adding tests, add them to the appropriate package and run `npm --prefix <pkg> test`; do not claim coverage the scripts do not exercise.
   - Start backend with a disposable data dir, place a valid sample + malformed sample + duplicate copy in a temp folder, call `POST /api/scan`, inspect `added`/`duplicatesSkipped`/`errors`, then `GET /api/books/:id` and `/content`.
   - Verify: metadata parsed vs fallback, cover file exists under `COVERS_DIR` and is served at `/covers/...`, language constrained to allowed values, duplicate detection (same hash skipped), tag/author joins in DB, content chapters readable, malformed file falls back gracefully, missing file returns 422 on content.
   - Run `npm --prefix backend test` plus `node --check` on every modified backend `.js`, `npm --prefix frontend run lint`, and `npm --prefix frontend run build`; rebuild Electron if main/preload changed.
   - Update `docs/01-ARCHITECTURE.md`, `docs/02-DATABASE-SCHEMA.md`, `docs/03-API-AND-IPC-REFERENCE.md`, `docs/04-FRONTEND-GUIDE.md`, `docs/06-HOF-ARCHITECTURE.md` if HOF contracts change, this handbook, and `DECISIONS.md` (schema/migration and parser choices).

## 5. Packaging and Release Build

### Configuration Summary (`package.json`)

| Setting | Value / Effect |
| :--- | :--- |
| `main` | `electron/main.js`. Root `"type": "module"`; Electron main uses ESM; preload is CommonJS. |
| `scripts.start` | `npm --prefix frontend run build && electron .` |
| `scripts.dist` | `npm --prefix frontend run build && electron-builder` |
| `scripts.rebuild` | Loads `better-sqlite3` as an N-API readiness check; no compilation step. |
| `build.appId` | `com.folio.accessible-ebook-library` (also `app.setAppUserModelId`). |
| `build.productName` | `Folio Accessible Library`; artifact filenames use this product name. |
| `build.asar` / `asarUnpack` | App packaged in `app.asar`; `node_modules/better-sqlite3/**/*` unpacked into `app.asar.unpacked` so its N-API `.node` binary loads. |
| `build.npmRebuild` | `false`; no source rebuild during packaging (`better-sqlite3` prebuilt N-API is reused). |
| `build.files` | Includes `electron/**/*`, `backend/**/*`, `frontend/dist/**/*`, `package.json`; excludes `backend/data/**`, `backend/covers/**`, `backend/node_modules/**`, `backend/pnpm-lock.yaml`. Root production dependencies (including `better-sqlite3`) are bundled automatically. |
| `build.extraResources` | Copies `build/icon.png` to `resources/icon.png`; main uses `process.resourcesPath/icon.png` when packaged. |
| `build.directories.output` | `release/` (gitignored). |
| `build.linux.target` | `AppImage`, `deb`. |
| Linux metadata | `executableName: folio-accessible-library`, `desktopName` from root `"desktopName": "folio-accessible-library.desktop"`, `category: Education;Office;Literature`, `synopsis`/`description`: `Accessible Local E-Book Manager`, vendor `Folio`, desktop entry `Name: Folio Accessible Library`, `Comment: Accessible Local E-Book Manager`, `StartupWMClass: folio-accessible-library`, `syncDesktopName: true`. |
| Other platforms | Windows `nsis`; macOS `dmg` with `public.app-category.books`; must be built on their respective platforms. No signing/notarization configuration is present. |
| Metadata placeholders | `homepage: https://folio-accessible-library.example`, Linux maintainer `maintainers@folio-accessible-library.example` — replace before public distribution. |

Electron main uses `app.setName('Folio Accessible Library')`, `app.setDesktopName('folio-accessible-library.desktop')` on Linux, single-instance lock, tray, bilingual native app menu (`Ctrl+Shift+H` hide to tray, `Ctrl+Q` quit, zoom/fullscreen roles, About dialog), and the `dialog:openDirectory` IPC handler. Keep desktop identifiers aligned with `package.json` if renaming.

### Build Procedure

Prerequisites: dependencies installed at root and frontend; network access to Electron/electron-builder download hosts or seeded caches; enough disk space for `frontend/dist`, `release/linux-unpacked`, AppImage, and `.deb`.

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
npm run dist
ls -lh release/
```

`npm run dist` rebuilds the frontend itself; running `build` explicitly first is useful to separate frontend failures from packaging failures. A successful Linux build produces:

- `release/Folio Accessible Library-1.0.0.AppImage`
- `release/folio-accessible-library_1.0.0_amd64.deb`
- `release/linux-unpacked/` (testable unpacked app)
- `release/builder-debug.yml` (build diagnostics)

Observed sizes on the last verified build: AppImage ~160 MiB (`167,584,014` bytes), `.deb` ~127 MiB (`132,397,920` bytes); `release/` is gitignored and should never be committed.

**Build cache / offline notes:** In this workspace Electron `45.8.1` and electron-builder helper archives (`fpm@2.1.4`, `appimage-12.0.1`, `7zip@1.0.0`) are cached under `~/.cache/electron/` and `~/.cache/electron-builder/`. On a fresh machine without reachable hosts, set `ELECTRON_MIRROR` and/or `ELECTRON_BUILDER_BINARIES_MIRROR` to reachable mirrors, or seed the caches from a trusted offline machine. When a previously cached helper was missing or corrupted, re-seeding the cache allowed the build to proceed; avoid manually altering package metadata or using destructive cleanup commands on caches.

### Installing / Registering on Linux

**`.deb` (system integration):**

```bash
sudo apt install "./release/folio-accessible-library_1.0.0_amd64.deb"
```

Installs under `/opt/Folio Accessible Library/` and registers the desktop entry/icon in the system menu. The package metadata includes the description/comment `Accessible Local E-Book Manager` and `StartupWMClass=folio-accessible-library`.

**AppImage with the included helper (per-user, no sudo):**

```bash
./install-desktop-entry.sh
```

What the helper does:

- Selects the newest `*.AppImage` (by modification time) in `release/` or the repo root; marks it executable; if none exists, shows an error and exits non-zero.
- Copies `build/icon.png` (or a fallback from `release/linux-unpacked/resources/icon.png` or the first PNG found under `release/`) to `~/.local/share/icons/hicolor/512x512/apps/folio-accessible-library.png`.
- Writes `~/.local/share/applications/folio-accessible-library.desktop` and a Desktop shortcut (uses `xdg-user-dir DESKTOP`, fallback `~/Desktop`) with `Name=Folio Accessible Library`, Arabic `Name[ar]=مكتبة فوليو`, `Comment=Accessible Local E-Book Manager`, absolute `Exec` path (escaped), `Icon=folio-accessible-library` (or fallback icon name), `Terminal=false`, categories, and `StartupWMClass=folio-accessible-library`. It does not add `--no-sandbox`.
- Marks entries trusted via `gio` when available and refreshes desktop/icon caches when `update-desktop-database`/`gtk-update-icon-cache` exist.
- Re-run the script after moving the AppImage so the launcher path updates. Edit the script (and update this handbook/docs) if you want a custom icon path or launcher flags.

**Packaged AppImage desktop entry behavior:** electron-builder generates its own embedded `.desktop` file inside the AppImage. In the verified build, the AppImage's generated entry launches via `AppRun --no-sandbox %U` (a relic of avoiding Chromium sandbox issues in the portable bundle); inspect `squashfs-root/*.desktop` after extraction if this matters for your distribution. The `.deb` and helper-generated entries launch without `--no-sandbox`. Local-only `--no-sandbox` remains a troubleshooting workaround when AppArmor/unprivileged user namespaces block Chromium's sandbox.

### Verifying a Build

```bash
# Package metadata and contents
dpkg-deb -f "release/folio-accessible-library_1.0.0_amd64.deb" Package Version Description
dpkg-deb -c "release/folio-accessible-library_1.0.0_amd64.deb" | less

# Inspect the embedded/package desktop entries
tmp="$(mktemp -d)"
dpkg-deb -x "release/folio-accessible-library_1.0.0_amd64.deb" "$tmp/deb"
find "$tmp/deb" -name '*.desktop' -print
desktop-file-validate "$tmp/deb/usr/share/applications/folio-accessible-library.desktop" || true

# Extract AppImage (run inside a temp directory)
(cd "$tmp" && "/absolute/path/to/release/Folio Accessible Library-1.0.0.AppImage" --appimage-extract >/dev/null)
find "$tmp/squashfs-root" -maxdepth 1 -name '*.desktop' -print
```

`desktop-file-validate` may flag the multi-category hint (`Education;Office;Literature`) as a hint only; check that `Name`, `Exec`, `Icon`, `Comment`, and `StartupWMClass` are correct in generated `.deb` and AppImage entries. Confirm `resources/app.asar.unpacked/node_modules/better-sqlite3` exists in `release/linux-unpacked/`.

Runtime smoke test checklist:

- Launch unpacked/dev Electron and each installer; verify app window shows library, frontend assets/fonts load (or fall back gracefully offline), SQLite file/covers are created under the user-data directory.
- Verify tray icon exists and its menu has **Open Library / Scan Folders / Quit**; close window hides to tray and taskbar entry disappears; tray Open restores; tray Quit exits fully and closes backend (check process list).
- Launch the app again while the first instance runs: second process exits and existing window is focused (single-instance lock).
- Use Scan Folders: native folder picker opens in Electron; selection fills folder chips; starting scan updates library; on Linux also verify the tray's Scan Folders path if tray is available.
- Verify `WM_CLASS` on X11 (for example `xprop WM_CLASS` and click the window) is `("folio-accessible-library", "folio-accessible-library")` and matches the desktop entries; on Wayland check app-id/desktop file naming (`folio-accessible-library.desktop`).
- Check desktop launcher shows custom icon and bilingual name, and `install-desktop-entry.sh` works with a temporary `HOME` if testing in isolation.

**Current verification status:** Backend has `npm --prefix backend test` (`node scripts/smoke-test.js`), which exercises database/schema/FTS setup and core APIs in a temporary `USER_DATA_PATH`; it does not build packages or launch Electron. Frontend still has no automated test script. Prior verified checks include the backend smoke test, `node --check` on modified JS, `bash -n`, frontend lint/build, `.deb` and AppImage extraction/desktop-entry validation, `WM_CLASS` inspection on X11, and a single-instance test. Re-run all relevant checks after changes; do not claim frontend tests pass when none exist.

## 6. Troubleshooting

| Symptom | Likely cause | Diagnosis / Fix |
| :--- | :--- | :--- |
| Electron exits immediately or refuses to start | Missing display; sandbox/AppArmor restrictions; backend/port error; frontend missing; stale lock | Launch from terminal and read `[electron]` / `[folio]`/`[server]` errors. Test the backend alone (`curl 127.0.0.1:5000/api/health` after standalone start). Ensure `frontend/dist/index.html` exists (`npm --prefix frontend run build`). If error mentions `SUID sandbox helper`/`No usable sandbox`/`Failed to move to new namespace`, see sandbox row. |
| Sandbox errors on Ubuntu/Fedora/AppImage | Chromium sandbox blocked by AppArmor or disabled unprivileged user namespaces | Local-only workaround: `./node_modules/.bin/electron . --no-sandbox` or AppImage with `--no-sandbox` after verifying build. Prefer fixing system sandbox policy (unprivileged userns or configured helper) for production. `.deb` provides standard integration but does not override kernel/AppArmor policy. |
| `npm start` shows old UI / changes ignored | Electron single-instance lock focused an existing hidden tray instance; or forgot frontend rebuild | Quit all instances via tray **Quit** or `Ctrl+Q`; confirm no process remains; rerun `npm start`. Rebuild the frontend after changes (`npm --prefix frontend run build`). |
| App window opens but page is blank or `Cannot GET /` | `frontend/dist` missing/stale; wrong `FRONTEND_DIST`; renderer/asset error | `GET /` should return JSON with `frontendBuild: "missing"` if no build. Run frontend build, verify `FRONTEND_DIST`, restart backend. For renderer errors use browser mode or Electron logging/remote debugging. |
| Browser dev shows sample books/shelves instead of real data | Backend not running/reachable or axios failed; `api.js` read fallback returned `MOCK_BOOKS`/`MOCK_SHELVES` | Start backend, check `curl http://127.0.0.1:5000/api/health`, check browser console `[api] ... using local mock data` and CORS/port. Mock IDs are strings and covers use remote URLs. |
| `404`/empty library on direct route reload in browser dev | Vite handles SPA routes; if loading via a bare static server without fallback, routes 404 | Use Vite dev server or serve the built SPA through the backend (which provides SPA fallback). In Electron, reloads work because Express serves `index.html` for non-API routes. |
| Port 5000 already in use | Another dev backend/app running | Stop the other process or run standalone with `PORT=5001` and set `VITE_API_ORIGIN=http://127.0.0.1:5001` for Vite. Electron uses ephemeral port `0`; inspect `[folio] API listening on ...`. |
| Frontend scan spins then reports failure on a large folder | Axios 8s timeout shorter than synchronous backend scan | Backend may still complete and persist. Check API logs/health or run `curl -X POST /api/scan`; refresh/restart the app to reload library. For a code fix, raise/adjust timeout or move scan to an async progress API (requires design/review). |
| Scan finds no new books | Unsupported files/extension case? (lowercased, supported `.epub/.pdf/.mobi/.azw3`); dotfiles/dot-directories skipped; folder missing/not directory; duplicates by `file_hash` or `file_path` | Check scan summary `errors` and `folders`; inspect `watched_folders`/`books`. Duplicate is reported as `duplicatesSkipped` even when hash matches an existing path. Metadata failure logs `[metadata] ... using filename fallback`; file may still be added. |
| Newly added files in watched folder don't appear | Watcher only handles chokidar `add`; `ignoreInitial: true`; `awaitWriteFinish` waits ~1.5s; folder must exist when watcher starts; unsupported/hidden files ignored | Wait a few seconds after write completes; confirm folder is in `watched_folders` (only scan endpoint/tray writes it) and still exists; restart scan to call `refreshWatcher()`. Watcher does not process deletes/moves/change events and indexes only supported extensions. |
| Reader shows placeholder English/Arabic/French sample text | No extracted chapters: MOBI/AZW3 unsupported for content; EPUB/PDF extraction failed (missing file/corrupt); or still loading | Check `[reader] content unavailable` and API `GET /api/books/:id/content` status (`422` details). For PDFs/EPUBs verify source file still exists at `books.file_path` and `pdf-parse`/`epub2` can read it. Content extraction is currently implemented for EPUB and PDF only. |
| Book metadata shows filename-derived title/placeholder cover | Metadata parser failed and fell back to `parseGenericFile`, or format is MOBI/AZW3 (generic parser) | Check `[metadata] Failed to parse metadata` log. EPUB/PDF rely on `epub2`/`pdf-parse`; malformed or DRM-protected files may fail. Generic metadata uses filename and generates a placeholder cover. |
| Icons appear as words like `menu_book`, `search`, or fonts look different/offline | Google Fonts / Material Symbols failed to load (offline/firewall) | The app relies on Google Fonts links in `index.html`; without network/cache it falls back to system fonts and icon ligature text may show. Network access or local font bundling (future improvement) resolves this; app functionality remains available. |
| No speech output / voice search says unsupported | Browser/OS lacks `speechSynthesis` or `SpeechRecognition`; missing OS voices for `ar-SA`/`fr-FR`/`en-US`; microphone permission denied | Voice search requires `SpeechRecognition`/`webkitSpeechRecognition`; unsupported browsers announce a typing fallback. TTS availability depends on installed system speech engines/voices; errors are announced/shown in BookDetails/reader status. Test in a Chromium-based browser/Electron with voices configured. |
| `better-sqlite3` fails to load / native module errors | Node/ABI mismatch, missing root dependency, packaged binary not unpacked, install incomplete | Run `npm run rebuild`; confirm root `node_modules/better-sqlite3` exists at the expected version (`13.2.0`). `database.js` resolves from the root package first, then local backend. Confirm Electron builder config still has `asarUnpack` for `better-sqlite3` and `npmRebuild: false`; check `release/linux-unpacked/resources/app.asar.unpacked/node_modules/better-sqlite3`. Reinstall dependencies if install was interrupted (do not add new packages). |
| Packaged app fails while dev works | Frontend not built before packaging; missing root production dependency; asar/unpack issue; missing `icon.png` resource | Run `npm run dist` from repo root with root dependencies installed. Inspect `release/linux-unpacked/resources/app.asar.unpacked` and `resources/icon.png`. Check `backend/node_modules` is excluded intentionally and root deps are bundled. Launch unpacked app/AppImage from terminal to see stderr. |
| Tray icon missing; close quits instead of hiding | Desktop environment lacks tray/AppIndicator support or icon failed to load | Log shows `[electron] System tray unavailable:`. On GNOME install/enable an AppIndicator extension or accept quit-on-close fallback (code intentionally quits when `tray` is null). Verify `build/icon.png` exists in dev and `resources/icon.png` in packaged app. |
| AppImage `.desktop` file has wrong comment/name; launcher doesn't start | Stale package from before metadata fix; moved AppImage path; desktop cache | Rebuild with `npm run dist` (current config includes `linux.description` and `linux.desktop.entry`), validate extracted `.desktop` with `desktop-file-validate`. For per-user launch use `./install-desktop-entry.sh` and re-run after moving the AppImage. Refresh desktop database/icon cache if menu not updated. |
| Build fails downloading Electron / fpm / AppImage tools | Network blocks GitHub/electron-builder hosts on a clean machine | Set `ELECTRON_MIRROR` / `ELECTRON_BUILDER_BINARIES_MIRROR`, or seed `~/.cache/electron` and `~/.cache/electron-builder` from a trusted machine with the same versions. Existing verified caches are present in this workspace. Do not modify package versions to bypass network failures. |
| TTS/voice or tray unavailable in automated/headless CI | No GUI session, audio stack, speech voices, or tray host | Use browser/headless API tests for backend; Electron UI smoke tests require a real display session (or Xvfb plus appropriate caveats). Treat TTS/tray as environment-dependent features with graceful fallbacks. |

## 7. Code Conventions and Verification Checklist

### Project Rules (`AGENTS.md`)

- **Never commit or push.** Only use `git add` if staging is explicitly needed; humans review and commit. Keep changes atomic; do not bundle unrelated work.
- **Never modify `.env`, `.env.local`, or secret files.** No dotenv loading exists; keep secrets out of Vite (`VITE_*` values are public client-side).
- **Never modify `backend/db/schema.sql` without explicit human confirmation.** Always consider migration impact for existing user databases (see [Database Schema](./02-DATABASE-SCHEMA.md)).
- **Never install new dependencies** without explicit instruction. Ask first and record the decision in `DECISIONS.md`.
- **Never run `sudo`, `rm -rf`, `docker`, or destructive commands** as an agent. Never delete user files or book files on disk. Dedup/scanner/watcher only read the filesystem; covers are written under the covers directory; the app never auto-deletes books. No book-delete route exists today.
- **Document architectural decisions** (library/schema/accessibility/packaging trade-offs) by appending to `DECISIONS.md`. Keep comments in code minimal and only where genuinely needed, following existing style.
- **Atomic changes discipline:** do not modify more than three files at once without stopping for human review. If a larger feature is requested, split it into reviewable increments.
- **Tech stack constraints:** React 19 + Vite 8 + Tailwind CSS v4 in `frontend/`; plain JS/JSX (no TypeScript); Express.js + Node.js 20+ + `better-sqlite3` (SQLite 3 + FTS5) in `backend/`; Electron shell in `electron/`; canonical 3NF tables `books`, `authors`, `book_authors`, `tags`, `book_tags`, `shelves`, `shelf_books`; file identity is SHA-256 (`file_hash` UNIQUE). Book language (`ar`, `fr`, `en`) and shelf direction drive RTL/LTR — never hardcode direction.

### Accessibility Requirements (WCAG 2.2 AAA Product Standard)

- Warm Archival light surface `#f8f6f0` with primary `#0f5c7a`; Comfort Dark (`high-contrast` + `comfort-dark`) surface `#14171d` with primary `#38bdf8`. Contrast target ≥ 7:1; measure actual token pairs — light `outline` on surface is around `4.40:1`, so do not treat the theme name as proof of AAA.
- Support text scaling (implemented range 90–150% in step 10; default 100%) and dyslexia-friendly spacing/font toggle (`.dyslexic-font`). Global scaling and reader zoom (`50%–350%`) are separate controls.
- Base font size target ≥ 18px for body content; some typography tokens are 14–16px and remain below that target. Interactive targets ≥ 48×48px; reader zoom/Fit Width controls currently use 44px minimums. Visible focus states and keyboard operation are required.
- Reading sanctuary: `EbookReader` warm paper/desk styling, Fit Width (`95vw`), original/accessible modes, TOC, TTS, and progress persistence are documented in Sections 3 and [Frontend Guide](./04-FRONTEND-GUIDE.md#reader-readerid).
- Every drag/gesture interaction needs a non-drag alternative (shelf drag/drop is paired with the “Move to Shelf” dialog); keyboard arrow paging respects RTL/LTR and ignores editable targets.
- Prefer semantic HTML and ARIA labels; screen-reader live announcements; graceful degradation for TTS and voice search when unsupported.
- Current code has known accessibility gaps (`04-FRONTEND-GUIDE.md` lists contrast/base-size/modal-focus issues); do not claim full conformance from existing tokens/classes without measuring and testing. Changes to design tokens require contrast verification.

### Mandatory Verification Commands

Run after every change set:

```bash
# Frontend (always after frontend edits; also recommended before releases)
npm --prefix frontend run lint
npm --prefix frontend run build

# Backend smoke test (temporary USER_DATA_PATH; schema/FTS, core APIs, uploads)
npm --prefix backend test

# Backend and Electron: syntax-check every modified JS file
node --check backend/server.js
node --check backend/db/database.js
node --check backend/routes/books.js
node --check backend/routes/scan.js
node --check backend/routes/shelves.js
node --check backend/services/scanner.js
node --check backend/services/metadataParser.js
node --check backend/services/watcher.js
node --check electron/main.js
node --check electron/preload.js

# Shell helper (if edited)
bash -n install-desktop-entry.sh

# Native module readiness
npm run rebuild
```

- **Tests:** `npm --prefix backend test` runs `backend/scripts/smoke-test.js` in a temporary `USER_DATA_PATH` (schema/FTS, seeded shelves, health/static serving, PDF/EPUB metadata, Range streaming, progress/last_location, metadata PATCH/FTS, multipart uploads, unknown routes). Root and frontend have no `test` script; do not claim frontend/unit coverage when none exists. If you add tests in a package, run `npm --prefix <pkg> test`; verification also requires lint + build + `node --check` + targeted runtime/API/Electron checks.
- **API smoke checks:** start backend with a disposable `USER_DATA_PATH`, verify `/api/health`, exercise the changed endpoint(s) with `curl` (including `/api/books/upload` for upload changes), and validate both success and error status codes from [API & IPC Reference](./03-API-AND-IPC-REFERENCE.md).
- **Electron smoke checks:** `npm start`, verify window load, native picker (if IPC touched), close-to-tray behavior, tray Quit, and single-instance focus.
- **Packaging checks (if packaging/electron/main changed):** `npm run dist`; inspect generated `.deb`/AppImage desktop entries and `app.asar.unpacked`; run unpacked app/installer smoke test. See Section 5.

**Final rule:** fix lint errors before declaring work complete. Do not mark a task complete based on intent; only report checks actually executed and their real results. Update these docs (`docs/` and `README.md` Documentation Index) when behavior/contracts change.
