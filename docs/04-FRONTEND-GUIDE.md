# Frontend Developer Guide

> Source of truth: `frontend/`. React 19 + Vite 8 + Tailwind CSS v4 + React Router 7 (plain JSX, no TypeScript).

The frontend is a browser-based React single-page application; the same build can be served by the local Express server or opened through `npm --prefix frontend run dev` against the default API origin `http://127.0.0.1:5000`. Arabic is the default page language (`lang="ar" dir="rtl"`), while book and shelf content switches direction and typography from language metadata. Accessibility is a first-class requirement, but this guide documents both the implemented behavior and the remaining accessibility gaps rather than claiming complete WCAG 2.2 AAA conformance.

## Architecture at a Glance

```mermaid
flowchart TD
    HTML["index.html (lang=ar, dir=rtl)"] --> Main["main.jsx (StrictMode)"]
    Main --> Router["BrowserRouter"]
    Router --> A11y["AccessibilityProvider"]
    A11y --> Library["LibraryProvider"]
    Library --> App["App.jsx"]
    App --> Routes["Routes"]
    Routes --> Layout["LibraryLayout (Navbar + Outlet)"]
    Layout --> Dashboard["LibraryDashboard /"]
    Layout --> Shelves["BookshelfView /shelves"]
    Routes --> Empty["LibraryEmpty /empty"]
    Routes --> Reader["EbookReader /reader/:id"]
    Routes --> Settings["Settings /settings"]
    Routes --> Fallback["* redirect to /"]
    App --> Drawer["BookDetailsDrawer (global drawer)"]
    App --> ScanModal["ScanFoldersModal (global overlay)"]
    App --> MoveModal["MoveToShelfModal (global overlay)"]
    Library -.-> API["services/api.js (axios + HOF pipelines)"]
    A11y -.-> Storage["localStorage (folio-accessibility-settings)"]
    Dashboard --> Cards["BookCard grid"]
    Shelves --> ShelfCards["ShelfBookCard tiers"]
    Cards --> API
    ShelfCards --> API
    Reader --> PDF["usePdfRenderer + GET /books/:id/file"]
    Reader --> TTS["useTextToSpeech"]
```

- **Composition root:** `src/main.jsx` renders `StrictMode` → `BrowserRouter` → `AccessibilityProvider` → `LibraryProvider` → `App`.
- **State ownership:** `AccessibilityProvider` owns persisted font scale, Comfort Dark/contrast, and dyslexia-font state. `LibraryProvider` owns book/shelf data, filtering, search, modal/drawer state, announcements, optimistic mutation, and reader progress updates.
- **Routing:** `/` and `/shelves` share `Navbar` through `LibraryLayout`; `/empty`, `/reader/:id`, and `/settings` render their own headers; unknown paths redirect to `/`. `BookshelfView`, `EbookReader`, `LibraryEmpty`, and `Settings` are lazy-loaded with an accessible status fallback.
- **Global overlays:** `BookDetailsDrawer`, `ScanFoldersModal`, and `MoveToShelfModal` are mounted once beside `Routes`; they return `null` when inactive. There is no `/book/:id` route and `screens/BookDetails.jsx` is legacy/unrouted.
- **Data access:** all REST calls go through `src/services/api.js` and the reusable higher-order functions documented in [`06-HOF-ARCHITECTURE.md`](./06-HOF-ARCHITECTURE.md). Read endpoints have local mock fallbacks; write/upload paths return structured failure results and callers surface announcements/errors.

## File Map

| Path | Responsibility |
| :--- | :--- |
| `frontend/index.html` | HTML shell with Arabic `lang`/`dir`, Google Fonts + Material Symbols, root mount node. |
| `frontend/vite.config.js` | Vite config with `@vitejs/plugin-react` and `@tailwindcss/vite`. |
| `frontend/eslint.config.js` | ESLint flat config (`js.recommended`, React Hooks, React Refresh, browser globals). |
| `src/main.jsx` | Providers, `BrowserRouter`, root render. |
| `src/App.jsx` | Route table, `LibraryLayout`, lazy routes, global drawer/modals, wildcard redirect. |
| `src/index.css` | Tailwind v4 theme tokens, light/Comfort Dark palettes, typography/scaling, focus, reader, shelf styles. |
| `src/context/AccessibilityContext.jsx` | Persisted `fontScale` (90–150, step 10), `highContrast`, `dyslexicFont`; body classes. |
| `src/context/LibraryContext.jsx` | Library loading, filtered books via `pipe`, search/language filters, announcements, modal/drawer state, shelf/progress/metadata mutations, cache refresh. |
| `src/services/api.js` | Axios instance, origin resolution, normalizers, mock data/fallbacks, upload/progress/file helpers, `withAsyncPipeline` wrappers. |
| `src/utils/hof/withAsyncPipeline.js` | Async HOF: TTL cache, in-flight dedupe, retries/backoff, fallback values, cache invalidation. |
| `src/utils/hof/collectionPipelines.js` | `pipe`, predicate composition, `createTierPartitioner` used for shelf tiers. |
| `src/utils/hof/withKeyboardNavigation.js` | Shared RTL/LTR arrow navigation, Escape handling, Tab focus trapping, `useKeyboardNavigation`. |
| `src/hooks/usePdfRenderer.js` | PDF.js document loading, canvas rendering, outline/page text extraction, zoom and Fit Width sizing. |
| `src/hooks/useTextToSpeech.js` | Capability detection and start/stop controls over `window.speechSynthesis`. |
| `src/components/Navbar.jsx` | Header, search + voice search, language filters, A-/A+ controls, contrast control, shelf links, scan status. |
| `src/components/AccessibilityPopover.jsx` | Font scaling buttons, Comfort Dark switch, dyslexia-font switch, settings link. |
| `src/components/BookCard.jsx` | Dashboard book card with cover, badges, progress, details and move actions; opens the reader. |
| `src/components/BookDetailsDrawer.jsx` | Global details/TTS/metadata-edit drawer with focus trap and reader link. |
| `src/screens/LibraryDashboard.jsx` | `/` grid of `BookCard`s, no-search-results panel, empty-library panel. |
| `src/screens/LibraryEmpty.jsx` | `/empty` onboarding screen opening `ScanFoldersModal`. |
| `src/screens/EbookReader.jsx` | `/reader/:id` PDF/EPUB reading surface, modes, zoom/Fit Width, TOC, TTS, keyboard controls, progress persistence. |
| `src/screens/BookshelfView.jsx` | `/shelves` tiered shelves, drag/drop plus keyboard modal alternative, create-shelf dialog. |
| `src/screens/Settings.jsx` | `/settings` accessibility controls, watched-folder management, keyboard guide, voice controls. |
| `src/screens/scan-folders-modal/ScanFoldersModal.jsx` | Zero-typing file/folder upload, Electron/manual folder paths, scan progress and summary. |
| `src/screens/MoveToShelfModal.jsx` | One-click move dialog and inline create-and-move flow. |
| `src/screens/BookDetails.jsx` | Legacy details page, not mounted by `App.jsx`. |

## Contexts and State

### Accessibility

`AccessibilityContext` exposes `fontScale`, `setFontScale`, `increaseFont`, `decreaseFont`, `highContrast`, `toggleHighContrast`, `dyslexicFont`, and `toggleDyslexicFont`.

- Values clamp to `90–150` in steps of `10`; default is `100`.
- Settings persist in `localStorage` under `folio-accessibility-settings`.
- `AccessibilityProvider` writes `--folio-font-scale` to `document.documentElement` and synchronizes body classes: `scale-90`…`scale-150` (omitted at 100), `high-contrast`, `comfort-dark`, and `dyslexic-font`. Root typography uses the inline variable; matching body scale classes remain for reader/content calculations.
- `highContrast` currently toggles **both** `high-contrast` and `comfort-dark`; there is no separate theme switch.
- `AccessibilityPopover` provides A-/A+ controls, Comfort Dark and dyslexia-font switches, and a link to `/settings`.
- The reader has its own page/document zoom (`50%–350%`) independent of the global text scale.

### Library

`LibraryProvider` loads books and shelves, derives search/language-filtered books, exposes modal/drawer controls (`openScanModal`, `openMoveModal`, `openDetailsDrawer`, etc.), announcements, and mutations. `updateBookProgress`, `updateBookMetadata`, shelf moves/creation, and library refreshes update local state and invalidate API caches. `BookDetailsDrawer` and `MoveToShelfModal` read the selected book from this context.

## Language and Direction

- `BOOK_LANGUAGE`: `ar` → `rtl`; `fr`/`en` → `ltr`.
- Root UI defaults to Arabic RTL. Components use logical properties/classes (`start`/`end`, `dir`, `lang-ar`, `lang-latin`) where direction changes matter.
- Reader EPUB typography uses Amiri for Arabic and Merriweather for Latin languages; UI uses Cairo.
- The reader sets `dir`, `lang`, font class, alignment, page labels, TTS locale (`ar-SA`, `fr-FR`, `en-US`), and arrow icon orientation from the active language.
- Shelf direction comes from shelf metadata; book cards in `BookshelfView` align title/author metadata per book language.

## Design Tokens and Themes

Defined as Tailwind v4 `@theme` variables in `src/index.css`.

| Role | Light (Warm Archival) | Comfort Dark / `high-contrast` |
| :--- | :--- | :--- |
| `primary` | `#0b4b63` | `#7dd3fc` |
| `on-primary` | `#ffffff` | `#0f172a` |
| `primary-hover` | `#083d50` | `#bae6fd` |
| `primary-container` | `#f3fafc` | `#102733` |
| `on-primary-container` | `#0b3b4f` | `#e0f2fe` |
| `surface` | `#f8f6f0` | `#14171d` |
| `on-surface` | `#1e293b` | `#f8fafc` |
| `surface-card` | `#ffffff` | `#1e222b` |
| `surface-container` | `#f2efe8` | `#262b36` |
| `surface-container-high` | `#e5e0d5` | `#2e3440` |
| `on-surface-muted` | `#364152` | `#cbd5e1` |
| `outline` / `outline-strong` | `#3b4654` / `#1e293b` | `#cbd5e1` / `#e2e8f0` |
| `success` / `on-success` | `#14532d` / `#ffffff` | `#4ade80` / `#052e22` |
| `success-hover` | `#0f3f22` | `#6ee7b7` |
| `hc-accent` / `hc-on-accent` | — | `#fbbf24` / `#14171d` |
| `hc-muted` / `hc-border` | — | `#cbd5e1` / `#2e3440` (`#94a3b8` in `high-contrast`) |

Related `arch-*` and `--set-*` variables mirror this palette for the warm paper/shelf and Settings surfaces, with matching dark overrides. `.tz-shell` scopes its own `--tz-*` and `--color-*` overrides for the library layout.

Computable contrast checks for key pairs (all ≥ 7:1):

- Light: white on `primary` `9.54:1`; `primary` on `surface` `8.83:1`; `on-surface` on `surface` `13.54:1`; muted on `surface` `9.55:1`; muted on `surface-container-high` `7.84:1`; `outline` on `surface` `8.87:1`; `outline` on `surface-container-high` `7.29:1`; white on `success` `9.11:1`; amber on `surface` `8.67:1`.
- Comfort Dark: `on-surface` on `surface` `17.15:1`; muted on `surface` `12.09:1`; `primary` on `surface` `10.76:1`; `on-primary` on `primary` `10.71:1`; `hc-accent` on `surface` `10.75:1` on `surface-container-high` `7.48:1`.
- Reader chrome (`.rpdf-shell`): ink `#f1f1f1` on toolbar `#38383d` `10.32:1`; muted `#d4d4dc` on toolbar `7.91:1`; accent `#80d5fc` on toolbar `7.13:1`; page-muted `#475569` on white pages `7.58:1`. Dark-canvas status text uses `.rpdf-muted`, not `.rpdf-page-muted`.

These checks cover token pairs used for text and focus/active accents; they do not automatically verify third-party PDF page imagery, publisher EPUB artwork, or all browser-native control rendering.

## Typography, Scaling, and Focus

- `html` sets `font-size: calc(112.5% * var(--folio-font-scale, 1))` (18px at the browser's 16px default and 100% scale; 90%–150% user scaling) and `body` is `1rem`. Typography tokens are rem-based and start at `1rem` (18px at 100%): `text-body-md`, `text-title-md`, `text-label-md`, `text-label-lg`, `text-mono-badge`, and `text-latin-body`; larger tokens are `text-body-lg` 1.125rem, `text-title-lg`/`text-latin-title` 1.25rem, `text-headline-lg` 1.5rem, `text-display-lg-mobile` 1.75rem, and `text-display-lg` 2rem. At 150% the base is 27px and the display token is 54px.
- `@theme` sets `--spacing: 4px`, so numeric spacing and target utilities remain in fixed px while typography and rem-based layout text scale. Explicit 48px target utilities use px and do not grow/shrink with root font size.
- `font-body`/`font-title`/`font-headline` use Cairo, `font-mono` uses Source Code Pro, and reader prose has dedicated Amiri/Merriweather families.
- `.dyslexic-font` selects a dyslexia-friendly font stack and increases reader prose spacing/line height.
- Reader prose uses `calc(22px * var(--reader-scale) * var(--folio-font-scale))` (26px in accessible mode) over the root scale, so reader zoom and global text scale compose. `.kindle-reading-copy` follows the same formula.
- Global base rules give `button`, `[role="button"]`, and `select` `min-width`/`min-height` 48px, and give visible text inputs/textareas `min-height: 48px` (checkbox, radio, file, and hidden inputs are excluded). Links and custom controls explicitly use `min-h-[48px]`/`min-w-[48px]`; checkbox/radio targets are wrapped in 48×48px labels. The reader sidebar is fixed at 272px from `top: 48px`, with `100vh - 48px` height; reader toolbar controls are 48px square/height with label text wrapping where needed.
- Focus styles use visible `outline-4` with offsets; skip links use logical `start-4` positioning so RTL and LTR mirror correctly. High-contrast mode strengthens borders to `#94a3b8`.
- Utility classes `arch-teal-btn`, `arch-outline-btn`, `arch-card`, `arch-soft-pill`, `arch-ink`, `arch-ink-muted`, `hc-card`, `hc-text`, and related classes bridge the warm palette and dark theme.

## HOF Usage

Shared higher-order functions are documented with full contracts in [`06-HOF-ARCHITECTURE.md`](./06-HOF-ARCHITECTURE.md).

- `withAsyncPipeline`: wraps book/shelf/content reads (30s TTL, retries, mock/local fallbacks), creates/moves/updates, scan/upload requests, and cache invalidation.
- `collectionPipelines`: `pipe` builds filtered book lists and shelf sections; `createTierPartitioner(5)` splits each shelf's books into five-book tiers.
- `withKeyboardNavigation`: `EbookReader` maps physical arrows according to RTL/LTR; `BookDetailsDrawer`, `ScanFoldersModal`, `MoveToShelfModal`, `BookshelfView` create-shelf dialog, `AccessibilityPopover`, `EbookReader` TOC, and `BookshelfView` keyboard context use `onClose`; `BookDetailsDrawer` and `ScanFoldersModal` pass `trapFocusRef`. Inputs/textareas/selects/contentEditable targets are excluded from arrow paging.
- `createFormatPipeline` is backend-only; see `backend/services/metadataParser.js` and the backend reference.

## Reader (`/reader/:id`)

`EbookReader` loads the book, fetches `/books/:id/content`, and branches on `format === 'PDF'`.

### Content and Modes

- **PDF:** `usePdfRenderer` loads `getBookFileUrl(book.id)` (`/api/books/:id/file`) into PDF.js. `pdfMode` starts as `original` and renders the page canvas; switching to `accessible` shows extracted page text in the reader prose layout. Outline entries populate the TOC before falling back to chapter/generated entries.
- **EPUB/non-PDF:** `/content` chapters supply title, sanitized HTML (`sanitizeReaderHtml`), and plain text. `accessibleMode` switches between sanitized HTML and accessible paragraph flow. Missing/empty API content falls back to sample preview paragraphs (`BOOK_CONTENT`) so the reader UI remains inspectable.
- `parsedParagraphs` supplies the TTS text. Loading, resume notices, reader live messages, and errors use status/live regions.

### Zoom and Fit Width

- `MIN_ZOOM = 0.5`, `MAX_ZOOM = 3.5`, `ZOOM_STEP = 0.25`; initial zoom is `DEFAULT_PDF_ZOOM` (100%).
- Zoom buttons clamp to 50%–350%, show the current percentage, and expose `aria-pressed`/labels. The reader sets `--reader-scale` and passes `zoom` to `usePdfRenderer`.
- **Fit Width** is an `aria-pressed` toggle. When enabled, the paper/container expands to `width: 95vw; maxWidth: 95vw` and the layout drops its fixed reading-width cap so the canvas can scale to the available horizontal space. `.reader-canvas-wrap` scrolls horizontally and vertically when zoomed content exceeds the viewport.
- In Comfort Dark, the inline warm-paper style is omitted so dark theme tokens apply.

### TTS and Keyboard

`useTextToSpeech({ text, lang, rate, onStart, onEnd, onError })` returns `{ isSupported, isSpeaking, start, stop }`. The reader toggles TTS for the current page/chapter text, stops speech on mode/page/language changes, and announces unsupported browsers or empty text via the live region.

- ArrowRight/ArrowLeft move next/previous for LTR/RTL respectively (physical arrow mapping handled by `useKeyboardNavigation`); editable targets are ignored.
- TOC and reader overlays close on Escape; the reader skips to `#reading-page`.
- Progress saves on page changes, debounced scroll (600ms), `pagehide`, `visibilitychange`, and unmount: `updateBookProgress(book.id, { progress, currentPage, lastLocation: { page, chapterIndex, scrollRatio } })`. Resume restores page and scroll ratio when content is available.

## Screens and Components

- **`Navbar`:** search input with voice-search microphone (Web Speech recognition when supported, with status announcements), language filter, font controls, contrast control, `/shelves` and `/` links, and scan status. Unsupported speech APIs degrade to typed search.
- **`LibraryDashboard`:** one-column-to-four-column responsive grid of `BookCard`s, plus distinct no-search-results and empty-library panels. Cards open details/move through `LibraryContext`; clicking a card opens the reader.
- **`BookCard` / `ShelfBookCard`:** cover, language/format badges, progress, and actions. Shelf cards support drag/drop with keyboard-accessible move alternative.
- **`BookDetailsDrawer`:** global modal-style detail view with focus trap, metadata display/edit via `updateBookMetadata`, TTS for description, move action, and reader navigation.
- **`BookshelfView`:** `buildShelfSections` + tier partitioner produce five-book tiers with oak ledges. Drag/drop moves books; the move modal and `MoveToShelfModal` provide the non-drag path. The create-shelf dialog uses `useKeyboardNavigation` for Escape and an autofocus name input. Empty shelves and shelves with no search matches have explicit states.
- **`MoveToShelfModal`:** lists shelves as one-click buttons and supports inline create-and-move; closes on Escape/backdrop.
- **`ScanFoldersModal`:** see upload flow below; progress/summary/error/offline states are announced.
- **`Settings`:** font-scale presets `[90, 100, 120, 140]`, Comfort Dark and dyslexia toggles, local watched-folder management, keyboard guide, and voice settings. Browser folder selection lacks a native absolute-path picker; the scan modal offers browser file/folder upload instead.

## Zero-Typing Upload and Scanning

`ScanFoldersModal` merges several paths:

1. **File upload:** an `<input type="file" multiple accept=".epub,.pdf,application/pdf,application/epub+zip">` calls `uploadBooks(files)` immediately. The form sends one `files` multipart field per file to `POST /api/books/upload`.
2. **Browser folder upload:** an `<input type="file" webkitdirectory>` filters `.epub`/`.pdf` selections and uploads them through the same helper.
3. **Electron/manual folders:** `window.electronAPI.selectFolders()` supplies local paths that are merged into a scan list; paths can also be entered in the advanced section. These call `scanFolders(folders)` → `POST /api/scan`.
4. **Feedback:** accepted uploads return uploaded/added/duplicate/error counts and indexed book objects; partial per-file errors and offline failures are displayed and announced. Uploaded duplicates are skipped by SHA-256 indexing but are not deleted from disk.

`uploadBooks` uses the upload wrapper with `timeout: 120_000`, `retries: 0`, a unique cache key per request, and a non-throwing offline fallback. The default API timeout is 8 seconds.

## API Layer

- Base URL: `API_BASE_URL` = `/api` under `API_ORIGIN`; in dev, `VITE_API_ORIGIN` (default `http://127.0.0.1:5000`), otherwise `window.location.origin`.
- Axios defaults: JSON `Content-Type`, `timeout: 8000`. Upload overrides the timeout to 120s.
- Exports: `API_ORIGIN`, `API_BASE_URL`, `getBookFileUrl`, `fetchBooks`, `fetchShelves`, `fetchBook`, `fetchBookContent`, `createShelf`, `uploadBooks`, `scanFolders`, `moveBookToShelf`, `updateProgress`, `updateBookMetadata`, plus mock fixtures and default Axios client.
- `normalizeBook` converts author arrays, resolves covers, clamps progress, parses `lastLocation` JSON, derives `currentPage` from `lastLocation.page`, and defaults language/format.
- Read wrappers cache successful results for 30 seconds and retry; `updateProgress` sends both `reading_progress` and `progress` plus optional `last_location`; `updateBookMetadata` returns a normalized book or `null`; scan/upload fallbacks return structured offline results rather than throwing.

## Known Gaps and Caveats

- No frontend automated test suite is configured; verification is lint/build plus any backend smoke tests and manual/browser checks.
- TTS depends on `speechSynthesis` voices/locales and voice search on browser `SpeechRecognition`; both degrade with announcements, not full feature parity.
- CSS tokens and base control rules now target 7:1 text contrast, an 18px minimum `1rem` typography base with 90%–150% scaling, and 48×48px interactive targets (including reader zoom/Fit Width controls). This is not a claim of full WCAG 2.2 AAA conformance: there is no automated axe/browser/screen-reader suite, manual keyboard/focus-order, responsive reflow at 320px and 150% text, RTL/LTR mirroring, and real TTS/voice behavior still require human verification. Third-party PDF page imagery and embedded EPUB artwork are outside UI token guarantees; use the reader's accessible text/contrast modes where available.
- Focus trapping is passed only by `BookDetailsDrawer` and `ScanFoldersModal`; other Escape/arrow consumers do not trap Tab, and the reader TOC is a popover rather than a modal.
- Browser-directory scanning cannot supply arbitrary absolute paths; upload is the browser path, and native Electron folder selection requires `window.electronAPI`.
- The legacy `BookDetails.jsx` remains in `src/screens/` but is not routed; do not link to `/book/:id`.
- `sanitizeReaderHtml` is a client-side allowlist sanitizer and is not a substitute for server-side sanitization when rendering untrusted EPUB HTML.
