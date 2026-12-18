# System Architecture & Lifecycle

> Last reviewed against the codebase: 2026-12-18

This document explains how the Electron shell, the embedded Express backend, SQLite/FTS5, and the React frontend fit together, and how the application starts, runs in the background, persists data, and shuts down.

## Source of Truth

| Area | Files |
| :--- | :--- |
| Electron main process | `electron/main.js` |
| Electron preload bridge | `electron/preload.js` |
| Express server lifecycle | `backend/server.js` |
| Database bootstrap | `backend/db/database.js`, `backend/db/schema.sql` |
| Domain services | `backend/services/scanner.js`, `backend/services/metadataParser.js`, `backend/services/watcher.js` |
| HTTP routes | `backend/routes/books.js`, `backend/routes/scan.js`, `backend/routes/shelves.js` |
| React SPA | `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/context/`, `frontend/src/screens/`, `frontend/src/services/api.js` |
| Packaging | `package.json` (`build` field), `install-desktop-entry.sh` |

## High-Level Architecture

```mermaid
flowchart TB
  subgraph Desktop["Electron Desktop Shell"]
    Main["Electron Main<br/>electron/main.js"]
    Preload["Preload Bridge<br/>electron/preload.js"]
    Renderer["React 19 SPA<br/>frontend/src → frontend/dist"]
  end

  subgraph Backend["Express Backend · Node.js"]
    Server["server.js<br/>Express app · startServer / stopServer"]
    BooksRoute["routes/books.js"]
    ScanRoute["routes/scan.js"]
    ShelvesRoute["routes/shelves.js"]
    Scanner["services/scanner.js"]
    Parser["services/metadataParser.js"]
    Watcher["services/watcher.js"]
  end

  subgraph Storage["Local Persistence"]
    DB[("SQLite library.db<br/>WAL mode")]
    FTS[("FTS5 books_fts")]
    Covers["covers/ directory"]
  end

  OS["OS Native Dialogs · Tray · Notifications"]
  Files["Book folders on disk<br/>EPUB · PDF · MOBI · AZW3"]

  Main -->|"startServer(0) / stopServer()"| Server
  Main -->|"ipcMain.handle('dialog:openDirectory')"| Preload
  Renderer -->|"window.electronAPI.selectFolders()"| Preload
  Preload -->|"ipcRenderer.invoke('dialog:openDirectory')"| Main
  Main -->|"dialog.showOpenDialog · Tray · Menu"| OS

  Server -->|"serves built SPA + /covers"| Renderer
  Renderer -->|"HTTP /api/* same origin"| Server

  Server --> BooksRoute
  Server --> ScanRoute
  Server --> ShelvesRoute

  BooksRoute --> DB
  BooksRoute --> Parser
  ShelvesRoute --> DB
  ScanRoute --> Scanner
  ScanRoute -->|"refreshWatcher()"| Watcher
  Scanner --> Parser
  Scanner --> DB
  Scanner --> Covers
  Parser --> Covers

  Server -->|"startWatcher() / stopWatcher()"| Watcher
  Watcher -->|"watch(add) → indexFile()"| Scanner
  Watcher -.->|"watches existing directory paths"| Files
  Files -.->|"recursive walk + SHA-256"| Scanner

  DB -->|"SQLite triggers maintain"| FTS
  Main -->|"sets USER_DATA_PATH before backend import"| DB
```

### Component Responsibilities

| Component | Responsibility |
| :--- | :--- |
| **Electron Main** (`electron/main.js`) | App identity (`setName`, `setAppUserModelId`, `setDesktopName`), single-instance lock, native application menu, BrowserWindow lifecycle, System Tray, notifications, native folder dialog handler, starts/stops the Express backend, and runs the tray-triggered scan directly against backend modules. |
| **Preload** (`electron/preload.js`) | A minimal `contextBridge` surface exposing only `window.electronAPI.selectFolders()`, which invokes the single IPC channel `dialog:openDirectory`. |
| **React Renderer** (`frontend/src`) | Renders the accessible SPA served by the same Express origin; talks to the API over HTTP and calls the native folder picker through the preload bridge when available. |
| **Express Server** (`backend/server.js`) | Merges API routes, static `/covers`, and the built SPA; listens on `127.0.0.1`; exposes `startServer(port)` and `stopServer()` for the Electron shell; starts/stops the chokidar watcher. |
| **SQLite layer** (`backend/db/database.js`) | Chooses the data directory from `USER_DATA_PATH`/`LIBRARY_DB_PATH`, opens `better-sqlite3`, applies `schema.sql`, enables WAL/FKs/busy timeout, seeds default shelves and placeholder cover, and rebuilds FTS. |
| **Scanner** (`backend/services/scanner.js`) | Recursively walks folders, filters dotfiles/unsupported extensions, computes a fast SHA-256 identity, deduplicates against existing rows, extracts metadata/cover, and inserts normalized rows in a transaction. |
| **Metadata Parser** (`backend/services/metadataParser.js`) | Maps extensions to formats, extracts EPUB/PDF metadata and covers, generates SVG placeholder covers, and extracts reader chapters for EPUB/PDF. |
| **Watcher** (`backend/services/watcher.js`) | Watches `watched_folders` paths using chokidar and indexes newly added supported files. |
| **React Contexts** (`frontend/src/context/`) | Global accessibility preferences (`AccessibilityContext`) and library/shelf/UI state (`LibraryContext`). |

## Process and Communication Model

- **Single Electron main process**: the Express backend is **not** a child process; Electron dynamically imports `backend/server.js` and calls `startServer(0)` inside the main process. This keeps lifecycle, database close, and watcher shutdown deterministic, but also means a fatal backend error affects the main process.
- **HTTP is loopback-only**: Express binds to `127.0.0.1` on an ephemeral port in Electron (`startServer(0)`), or `PORT`/`5000` when run directly. The renderer loads the SPA from that same origin, so production API calls use `window.location.origin`.
- **HTTP API traffic**: JSON requests (`express.json({ limit: '1mb' })`), cover images served from `COVERS_DIR` at `/covers/*` (1-day cache), and SPA fallback for non-API/non-cover GET/HEAD routes.
- **IPC traffic**: one `invoke`/`handle` channel, `dialog:openDirectory`, used only to show a native directory picker and return absolute paths.
- **CORS**: `cors()` is enabled for all origins on the loopback API. The server is not designed to be exposed beyond localhost.
- **File safety**: scanner, watcher, and metadata parser only read book files; they never move, edit, or delete user files. Deduplication is database-only.

## Startup Sequence

```mermaid
sequenceDiagram
    actor User
    participant Main as Electron Main
    participant Server as Express Server
    participant DB as SQLite
    participant Watcher as chokidar Watcher
    participant Renderer as React Renderer
    participant Tray as System Tray

    User->>Main: Launch application
    Main->>Main: requestSingleInstanceLock()
    alt Lock already held
        Main-->>Main: app.quit()
        Main-->>User: Existing instance receives second-instance → focus window
    else Lock acquired
        Main->>Main: app.whenReady()
        Main->>Main: process.env.USER_DATA_PATH = app.getPath('userData')
        Main->>Main: createApplicationMenu()
        Main->>Server: import server.js + startServer(0)
        Server->>DB: import database.js → open DB, apply schema, seed, rebuild FTS
        Server->>Watcher: startWatcher()
        Server-->>Main: { port, url }
        Main->>Renderer: new BrowserWindow + loadURL(url)
        Renderer->>Server: GET /api/books, GET /api/shelves
        Server->>DB: SELECT queries
        Server-->>Renderer: JSON responses
        Main->>Tray: createTray()
        Main->>Renderer: ready-to-show → maximize + show
    end
```

### Detailed Startup Steps

1. **Module load** (`electron/main.js`):
   - Sets app name to `Folio Accessible Library`, AppUserModelId to `com.folio.accessible-ebook-library`, and (on Linux) desktop name to `folio-accessible-library.desktop`.
   - Registers the `dialog:openDirectory` IPC handler.
   - Requests the single-instance lock. If it is not acquired, `app.quit()` is called and the process exits; the primary instance receives `second-instance` and calls `showMainWindow()`.
   - Registers `before-quit` and `will-quit` hooks for cleanup.
2. **`app.whenReady()`**:
   - Sets `process.env.USER_DATA_PATH = app.getPath('userData')`.
   - Builds and sets the bilingual application menu (`File` / `View` / `Help`).
   - Calls `createWindow()`.
   - After the window promise resolves, calls `createTray()`.
3. **`createWindow()`**:
   - Sets `USER_DATA_PATH` again before importing backend code (the database module reads the variable at import time).
   - Dynamically imports `../backend/server.js` and awaits `startServer(0)`. Stores `backend.stopServer` in `stopBackend`.
   - Creates a `BrowserWindow` (`1440×900`, minimum `1024×700`, background `#FAF9F6`, taskbar/menu bar visible, app icon, preload script, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
   - Denies new windows with `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))`.
   - Loads `started.url` and, on `ready-to-show`, maximizes and shows the window.
4. **Backend startup** (`backend/server.js` + `backend/db/database.js`):
   - Importing `database.js` creates data/cover directories, opens SQLite, enables `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`, executes `schema.sql`, ensures the placeholder cover exists, seeds default shelves when the `shelves` table is empty, and rebuilds `books_fts`.
   - `startServer(0)` listens on `127.0.0.1` with an OS-assigned port, logs `[folio] API listening on ...`, and calls `startWatcher()` once.
   - The watcher reads valid directories from `watched_folders` and starts a chokidar watcher with `ignoreInitial: true`, `awaitWriteFinish` (1500 ms stability, 250 ms poll), and dotfile/unsupported-extension filtering.
5. **Renderer boot**:
   - `frontend/src/main.jsx` mounts `BrowserRouter` → `AccessibilityProvider` → `LibraryProvider` → `App`.
   - `LibraryProvider` calls `fetchBooks()` and `fetchShelves()` in parallel.
   - In Electron production mode, the API origin is the current page origin (`http://127.0.0.1:<ephemeral-port>`), so no hardcoded port is needed.
6. **Tray creation**:
   - `createTray()` resolves the icon (`resources/icon.png` when packaged, `build/icon.png` in development), resizes it (`18px` on macOS, `32px` otherwise), sets tooltip and context menu, and binds click/double-click to show the window.
   - If the tray cannot be created, the error is logged (`[electron] System tray unavailable:`) and `tray` stays `null`; the close behavior falls back to quitting.

## Background System Tray Lifecycle

### Close-to-Tray Behavior

- When the user clicks the window close button while a tray exists:
  - The `close` event is prevented.
  - The window is hidden and removed from the taskbar (`mainWindow.hide()`, `setSkipTaskbar(true)`).
  - The first time this happens, a bilingual notification explains that Folio stays in the tray to keep indexing books.
  - The Express server and chokidar watcher keep running, so newly added supported files continue to be indexed.
- If the tray is unavailable (`tray === null`), closing the window sets `isQuitting = true`, runs cleanup, and quits instead of hiding invisibly.

### Showing the Window Again

`showMainWindow()` is the shared re-entry point used by the tray click/double-click, the tray/menu "Open Library" item, `second-instance`, and `activate`:

- If `mainWindow` is missing or destroyed, it calls `createWindow()` to rebuild the window/backend reference.
- If minimized, it restores the window.
- It sets `setSkipTaskbar(false)`, calls `show()`, and calls `focus()`.

### Tray Menu Actions

| Label | Action |
| :--- | :--- |
| `فتح مكتبة فوليو / Open Library` | `showMainWindow()` |
| `فحص المجلدات الآن / Scan Folders` | `scanWatchedFolders()` |
| `إنهاء البرنامج / Quit` | `quitApp()` |

`scanWatchedFolders()` runs inside the main process against the backend modules:

1. Guards against overlapping scans (`scanInProgress`).
2. Dynamically imports `backend/db/database.js` and selects `folder_path` from `watched_folders ORDER BY id`.
3. If no folders are configured, shows a notification and opens the main window.
4. Calls `scanFolders(folders)` from `backend/services/scanner.js`, updates `watched_folders.last_scanned` with `datetime('now')` in a transaction, and calls `refreshWatcher()`.
5. Sends a completion or failure notification including scanned/added/error counts.

### Application Menu

A native application menu is always installed (`Menu.setApplicationMenu`):

- **ملف / File**: Open Library, Scan Folders, Hide to Tray (`CmdOrCtrl+Shift+H`), Quit (`CmdOrCtrl+Q`).
- **عرض / View**: Zoom In, Zoom Out, Actual Size, Fullscreen (Electron roles).
- **مساعدة / Help**: About Folio (shows app version and bilingual description).

## `USER_DATA_PATH` and Local Persistence

Electron assigns `process.env.USER_DATA_PATH = app.getPath('userData')` before the backend is imported. `backend/db/database.js` reads the environment at module load:

| Runtime | `DATA_DIR` | `DB_PATH` | `COVERS_DIR` |
| :--- | :--- | :--- | :--- |
| Electron (dev or packaged) | `app.getPath('userData')` (Linux default: `~/.config/Folio Accessible Library/`) | `$DATA_DIR/library.db`, unless `LIBRARY_DB_PATH` is set | `$USER_DATA_PATH/covers` |
| Standalone backend | `backend/data/` | `backend/data/library.db`, unless `LIBRARY_DB_PATH` is set | `backend/covers/` |

Additional notes:

- `LIBRARY_DB_PATH` overrides only the database file path; `USER_DATA_PATH` moves both the database directory and covers directory.
- Directories are created recursively at startup.
- The packaged application excludes `backend/data/**`, `backend/covers/**`, and `backend/node_modules/**`; runtime writes go to user data, not inside `app.asar`.
- The database is a local SQLite file with WAL journaling; the `-wal` and `-shm` sidecar files live beside `library.db`.
- Accessibility preferences are stored in the renderer's `localStorage` under `folio-accessibility-settings`, not in SQLite.

### Environment Variables

| Variable | Consumer | Default / Behavior |
| :--- | :--- | :--- |
| `USER_DATA_PATH` | `backend/db/database.js` | If set, database and covers live under this path; set automatically by Electron. |
| `LIBRARY_DB_PATH` | `backend/db/database.js` | Overrides the SQLite file path (highest precedence for the DB file). |
| `PORT` | `backend/server.js` | Defaults to `5000`; used only when `startServer()` is called without an explicit port (direct Node run). Electron passes `0` for an ephemeral port. |
| `FRONTEND_DIST` | `backend/server.js` | Overrides the built SPA directory; defaults to `frontend/dist` relative to the backend root. Evaluated at module load. |
| `VITE_API_ORIGIN` | `frontend/src/services/api.js` | Frontend development API origin; defaults to `http://127.0.0.1:5000`. Not used in production builds. |

## Graceful Shutdown Sequence

Shutdown is coordinated by `cleanup()`, which memoizes a single promise created from the backend `stopServer` function.

### Trigger Paths

1. **Tray → Quit / File → Quit / `CmdOrCtrl+Q`**: calls `quitApp()`.
2. **Window close when tray creation failed**: sets `isQuitting = true`, runs `cleanup()`, then quits.
3. **Startup failure**: the `whenReady()` catch logs the error, shows an error dialog, and calls `quitApp()`.
4. **OS/session quit** (e.g. desktop logout): `before-quit` intercepts the first attempt if `isQuitting` is false, prevents default, sets `isQuitting = true`, runs cleanup, destroys the tray, and calls `app.quit()` again.
5. **Direct backend process only**: `SIGINT` and `SIGTERM` handlers call `stopServer()` and exit.

### Order of Operations

1. `isQuitting` is set to `true` (prevents the window `close` handler from hiding the window).
2. `cleanup()` awaits `stopBackend()` exactly once (subsequent calls share the same promise):
   - stops the chokidar watcher if it was started (`stopWatcher()`),
   - closes the HTTP server and all open connections (`server.close()` + `closeAllConnections()`),
   - closes the SQLite database (`db.close()`),
   - clears `activeServer` / `activeInfo`.
3. The tray is destroyed (`tray.destroy()`, `tray = null`) if present.
4. `app.quit()` completes; `will-quit` also destroys any remaining tray.

Notes for maintainers:

- `stopServer()` is intentionally idempotent, and **cannot restart the backend in the same process** because `stopPromise` remains resolved after the first stop.
- `window-all-closed` is not used to quit; staying alive in the tray is the intended behavior when a tray exists.
- In the direct Node entrypoint, the server logs the received signal and calls `process.exit(0)` in `finally` after `stopServer()`.

## Runtime Request and Data Flows

### Browser/Electron → API

- SPA requests use `frontend/src/services/api.js` (`axios`).
- `API_ORIGIN` is `VITE_API_ORIGIN || http://127.0.0.1:5000` in Vite dev mode and `window.location.origin` in production builds.
- Relative cover paths (for example `/covers/placeholder.svg`) are resolved against `API_ORIGIN`.
- API requests time out after 8 seconds; see `docs/04-FRONTEND-GUIDE.md` for the client fallback behavior.

### Native Folder Picker

1. `ScanFoldersModal` checks `window.electronAPI?.selectFolders`.
2. It calls the preload bridge → `ipcRenderer.invoke('dialog:openDirectory')`.
3. Main handles the channel with `dialog.showOpenDialog`, `openDirectory`, `multiSelections`, and returns `[]` on cancel or `string[]` of selected paths.
4. Selected paths are added to the modal list and submitted to `POST /api/scan`. In a browser without Electron, the modal falls back to typed comma/newline-separated paths.

### File Ingestion and Watching

- `POST /api/scan` inserts paths into `watched_folders` (`INSERT OR IGNORE`), runs `scanFolders(folders)`, marks all requested folders with `last_scanned`, and calls `refreshWatcher()`.
- `scanFolders()` walks each folder recursively (skipping entries whose name starts with `.`), filters supported extensions derived from `FORMAT_BY_EXTENSION` (`.epub`, `.pdf`, `.mobi`, `.azw3`), and calls `indexFile()` sequentially.
- `indexFile()` computes a SHA-256 identity over the first 2 MB plus file size, skips existing `file_hash` or `file_path`, extracts metadata/cover, and inserts `books`, `authors`, `book_authors`, `tags`, and `book_tags` inside one transaction.
- The watcher reacts to `add` events (with write stabilization) by calling `indexFile()`; it does not remove database rows when files are deleted and does not handle `unlink`/`change` events in the current implementation.
- The server does not copy the original book file. `books.file_path` points at the user's file; deleting/moving the source file later makes reader content extraction fail while metadata rows remain.

## Packaging and Runtime Layout

- Electron Builder packages `electron/**`, `backend/**` (excluding local data/covers/dependencies), `frontend/dist/**`, and `package.json`; production root `node_modules` supplies runtime dependencies.
- `better-sqlite3` is unpacked from `app.asar` via `asarUnpack`.
- `build/icon.png` is copied to `resources/icon.png` via `extraResources`; packaged `getIconPath()` reads that path.
- Linux targets are `AppImage` and `deb`; Windows NSIS and macOS DMG targets are configured but require their respective build environments.
- The packaged Linux window class is `folio-accessible-library` (via `desktopName`, `app.setDesktopName`, and `StartupWMClass`), matching the installed `.desktop` launcher.
