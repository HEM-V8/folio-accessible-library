# Frontend Developer Guide

> Source of truth: `frontend/`. React 19 + Vite 8 + Tailwind CSS v4 (plain JSX, no TypeScript).

The frontend is a single-page React application that runs either inside the Electron shell (loaded from the local Express server) or in a browser during development. The default page language is Arabic (`lang="ar" dir="rtl"`), while book and shelf content switches direction and typography based on language metadata. Accessibility is a first-class concern: large controls, visible focus rings, keyboard alternatives to drag-and-drop, live-region announcements, high-contrast mode, text scaling, reader controls, and Web Speech fallbacks are built into the components.

## Architecture at a Glance

```mermaid
flowchart TD
    HTML["index.html (lang=ar, dir=rtl)"] --> Main["main.jsx (StrictMode)"]
    Main --> Router["BrowserRouter"]
    Router --> A11y["AccessibilityProvider"]
    A11y --> Library["LibraryProvider"]
    Library --> App["App.jsx"]
    App --> Routes["Routes"]
    Routes --> Dashboard["LibraryDashboard /"]
    Routes --> Empty["LibraryEmpty /empty"]
    Routes --> Details["BookDetails /book/:id"]
    Routes --> Reader["EbookReader /reader/:id"]
    Routes --> Settings["Settings /settings"]
    Routes --> Shelves["BookshelfView /shelves"]
    App --> ScanModal["ScanFoldersModal (global overlay)"]
    App --> MoveModal["MoveToShelfModal (global overlay)"]
    Library -.-> API["services/api.js (axios, 8s timeout)"]
    Library -.-> Local["localStorage (accessibility settings)"]
    Dashboard --> Navbar["Navbar"]
    Empty --> Navbar
```

- **Composition root:** `src/main.jsx` renders `StrictMode` → `BrowserRouter` → `AccessibilityProvider` → `LibraryProvider` → `App`.
- **State ownership:** `AccessibilityProvider` owns persisted reading-comfort settings; `LibraryProvider` owns books, shelves, filters, view mode, modal state, announcements, and move/create-shelf operations.
- **Routing:** screens are route components. Only `LibraryDashboard` and `LibraryEmpty` render the shared `Navbar`; `BookDetails`, `EbookReader`, `BookshelfView`, and `Settings` build their own headers with a back link.
- **Global overlays:** both modals are rendered by `App` on every route. They return `null` when inactive.
- **Data access:** all backend calls go through `src/services/api.js`. Several read paths have local mock/offline fallbacks; write paths report failures in return values that callers generally do not surface beyond optimistic UI/announcements.

## File Map

| Path | Responsibility |
| :--- | :--- |
| `frontend/index.html` | HTML shell, Arabic `lang`/`dir`, Google Fonts + Material Symbols links, root mount node. |
| `frontend/vite.config.js` | Vite config with `@vitejs/plugin-react` and `@tailwindcss/vite`. |
| `frontend/eslint.config.js` | ESLint flat config (`js.recommended`, React Hooks, React Refresh, browser globals). |
| `src/main.jsx` | Providers, `BrowserRouter`, root render. |
| `src/App.jsx` | Route table + global modals; unknown paths redirect to `/`. |
| `src/index.css` | Tailwind v4 `@theme` tokens, typography/scale/high-contrast/reader/shelf CSS. |
| `src/context/AccessibilityContext.jsx` | Persisted font scale, high contrast, dyslexic spacing state and helpers. |
| `src/context/LibraryContext.jsx` | Book/shelf loading, derived filtering, modal state, announcements, optimistic mutations. |
| `src/services/api.js` | Axios instance, origin resolution, normalizers, REST wrappers, mock data/fallbacks. |
| `src/components/Navbar.jsx` | Global header, search + voice search, language filters, A-/A+, contrast, shelf/view links, status banner. |
| `src/components/BookCard.jsx` | Book card for grid/list views with cover, badges, open + move buttons. |
| `src/screens/LibraryDashboard.jsx` | `/` dashboard: grid/list results, no-results panel, empty-library panel. |
| `src/screens/LibraryEmpty.jsx` | `/empty` onboarding/empty-state screen. |
| `src/screens/BookDetails.jsx` | `/book/:id` metadata view, TTS summary playback, READ NOW button. |
| `src/screens/EbookReader.jsx` | `/reader/:id` reader with extracted content, pagination, TOC, themes, TTS, settings. |
| `src/screens/BookshelfView.jsx` | `/shelves` virtual wooden shelves, drag/drop, selection, create-shelf dialog, grid toggle. |
| `src/screens/Settings.jsx` | `/settings` accessibility controls, keyboard guide, placeholder voice/folder controls. |
| `src/screens/ScanFoldersModal.jsx` (under `scan-folders-modal/`) | Folder selection (native picker or manual), scan request, summary/progress/errors. |
| `src/screens/MoveToShelfModal.jsx` | Accessible one-click move dialog and inline create-and-move flow. |

## Routing Table

| Route | Screen | Notes |
| :--- | :--- | :--- |
| `/` | `LibraryDashboard` | Main library; `Navbar` above results. |
| `/empty` | `LibraryEmpty` | Direct onboarding route; can be opened manually, not auto-redirected from `/`. |
| `/book/:id` | `BookDetails` | Finds the book in `LibraryContext` by string-compared ID. |
| `/reader/:id` | `EbookReader` | Finds the book in context; loads extracted content by ID. |
| `/settings` | `Settings` | Uses `AccessibilityContext` for visual settings. |
| `/shelves` | `BookshelfView` | Shelf and grid views, drag/drop, create shelf. |
| `*` | — | `<Navigate to="/" replace />`. |

Because the backend serves `frontend/dist/index.html` for non-API GET routes, any of these paths can be reloaded directly in Electron or a browser attached to the backend. Unknown paths are redirected client-side to `/`.

## Context Reference

### `useAccessibility()` — `AccessibilityContext.jsx`

Persists settings under the localStorage key **`folio-accessibility-settings`**. On load, values are parsed defensively: `fontScale` clamped to `100–150` (not rounded), booleans coerced from stored values; invalid JSON falls back to defaults. Writes are wrapped in `try/catch`, so storage failures leave settings in memory only.

| Value / Method | Type | Behavior |
| :--- | :--- | :--- |
| `fontScale` | number | Default `100`; range `100–150` in steps of `10`. |
| `highContrast` | boolean | Toggles `body.high-contrast`. |
| `dyslexicFont` | boolean | Toggles `body.dyslexic-font` (spacing mode). |
| `setFontScale(value)` | function | Clamps and rounds to nearest 10. |
| `increaseFont()` / `decreaseFont()` | function | Step ±10 within `100–150`. |
| `toggleHighContrast()` | function | Flips `highContrast`. |
| `toggleDyslexicFont()` | function | Flips `dyslexicFont`. |

A `useEffect` on `settings` clears all `scale-110`…`scale-150` classes from `document.body`, adds the current `scale-*` class when `fontScale !== 100`, toggles `high-contrast` and `dyslexic-font`, and writes localStorage. Components consume scale through the `.scalable-title` and `.scalable-body` classes or `body`-level overrides.

### `useLibrary()` — `LibraryContext.jsx`

On mount, `LibraryProvider` calls `fetchBooks()` and `fetchShelves()` together, stores results, and sets `isLoading = false` in both success and fallback paths (the API layer resolves mock data on read failure). `refreshLibrary()` repeats the same fetch pair and is awaited by the scan modal after a successful scan.

| State / Method | Notes |
| :--- | :--- |
| `books`, `shelves`, `isLoading` | Unfiltered data loaded from `api.js` (or mock fallback). |
| `refreshLibrary()` | Re-fetches books + shelves and clears loading. |
| `languageFilter`, `setLanguageFilter` | `ALL`, `ar`, `fr`, `en`; used only for client-side filtering. |
| `searchQuery`, `setSearchQuery` | Free text used only for client-side filtering. |
| `viewMode`, `setViewMode` | `'grid'` or `'list'` for dashboard cards. |
| `filteredBooks` | Derived `useMemo`: language equality + case-insensitive substring match against `title`, `author`, `format`, and `language`. No backend query is sent. |
| `booksByShelf(shelfId)` | Filters `books` by string-compared `shelfId`; preserves the global book order (not `position`). |
| `isScanModalOpen`, `openScanModal`, `closeScanModal` | Controlled by `Navbar`/`LibraryEmpty` and `ScanFoldersModal`. |
| `moveModalBook`, `openMoveModal(book)`, `closeMoveModal()` | Controlled by cards/bookshelf and `MoveToShelfModal`. |
| `moveBookToShelf(bookId, shelfId)` | Optimistic: updates `book.shelfId` locally, closes the move modal, announces the target shelf name, then awaits the API. API failure is swallowed; state is not rolled back. Does not update `shelves[].bookCount`. No `position` is sent, so the backend appends the book to the target shelf. |
| `addShelf(name)` | Trims/ignores empty names, calls `createShelf`, returns the shelf or `null` (and announces a failure message if null), and appends to local `shelves` on success. |
| `announcement`, `announce(message)`, `dismissAnnouncement()` | One shared status message rendered in the `Navbar` banner (`role="status" aria-live="polite"`). When the navbar is absent, some screens keep their own status message. |

> `fetchBook()` is exported from `api.js` but is not used by `BookDetails`/`EbookReader`; those screens read the already-loaded book from `LibraryContext` and rely on the initial library fetch. A direct link to a book whose context load has failed and fallen back to mock data will only resolve for mock IDs.

## Language and RTL/LTR Behavior

- `frontend/index.html` sets `<html lang="ar" dir="rtl">`; the application chrome, labels, announcements, and default typography are Arabic and RTL.
- `body` and most utility classes use Tailwind logical properties (`ps-*`, `pe-*`, `text-start`, `text-end`, `ms-*`), so layouts mirror automatically with direction.
- Book-specific direction is computed from `book.language === 'ar'` in `BookCard` (header `dir`), `BookDetails` (title/author `dir`), `MoveToShelfModal` (selected-book summary), and `EbookReader` (`BOOK_CONTENT` config drives article `dir`/`lang`, alignment, font, labels, and arrow icons).
- Shelf direction comes from `shelf.direction` (`rtl`/`ltr`) in `BookshelfView` headings and `MoveToShelfModal` shelf names, and from the `colorTheme`/direction metadata returned by `/api/shelves`.
- `EbookReader` mirrors navigation affordances: Arabic uses `arrow_forward` for Previous and `arrow_back` for Next; French/English use `arrow_back` for Previous and `arrow_forward` for Next. The footer container itself uses `dir={cfg.dir}`.
- Language-aware CSS helpers in `index.css`: `.lang-ar` (Cairo), `.lang-latin` / `.font-ui-latin` (Inter), `.font-reading-ar` (Amiri, fallback Cairo, serif), `.font-reading-latin` (Merriweather, fallback Inter, serif). `.material-symbols-outlined` is forced to `direction: ltr` so icons do not mirror unintentionally.
- There is no UI locale switcher; non-Arabic support currently means content direction/fonts and some per-language reader labels, not full translation of interface strings.

## Typography and Accessibility Design System

### Design Tokens (`src/index.css`)

Tailwind CSS v4 is loaded with `@import "tailwindcss"` and configured in CSS using `@theme`.

| Token Group | Values |
| :--- | :--- |
| Core colors | `primary #0369a1`, `primary-hover #004b74`, `on-primary #ffffff`, `primary-container #e7f2ff`, `on-primary-container #001d32` |
| Surfaces | `surface #faf9f6` (warm cream), `surface-card #ffffff`, `surface-container #f1f1ee`, `surface-container-high #e3e2e0` |
| Text/outline | `on-surface #111827`, `on-surface-muted #2f312f`, `outline #585f67`, `outline-strong #111827` |
| High contrast | `hc-surface #000000`, `hc-on-surface #ffffff`, `hc-card #141414`, `hc-accent #ffe600`, `hc-on-accent #000000` |
| Badges | Arabic badge teal (`#ccfbf1` / `#115e59` / `#0f766e`), Latin badge indigo (`#e0e7ff` / `#312e81` / `#3730a3`), EPUB blue, PDF warm orange |
| Success | `success #166534`, `success-hover #14532d`, `success-container #dcfce7`, `on-success-container #14532d` |
| Fonts | `Cairo` display/headline/title/body/label; `Inter` Latin UI; `Amiri` Arabic reading; `Merriweather` Latin reading; `Source Code Pro` mono; Material Symbols Outlined icons |
| Type scale | `display-lg 36/48 700`, `display-lg-mobile 28/38 700`, `headline-lg 26/36 700`, `title-lg 20/30 700`, `title-md 18/28 700`, `body-lg 18/30 400`, `body-md 16/26 400`, `label-lg 18/26 600`, `label-md 15/22 600`, `mono-badge 14/20 700`, Latin title/body sizes |
| Spacing/radius | Gutter XS/S/M/L/XL `4/8/16/24/32px`, section `40px`, page margin `32px`; radii `8px` and `12px` families |
| Motion | `ease-state-change` (`ease-out`, 120ms), `ease-surface-enter` (`cubic-bezier(0.2,0,0,1)`, 200ms) |

### Scaling, High Contrast, and Dyslexia Mode

- **Text scaling:** `body.scale-110` … `body.scale-150` set `--folio-font-scale`. `.scalable-title` computes `20px * scale`; `.scalable-body` computes `18px * scale`. Used on `BookCard` title/author; the Settings slider and Navbar A-/A+ buttons both drive the same context state. The reader has its own local text-size classes (`.reader-size-lg` 25px, `.reader-size-xl` 29px) and spacing classes in addition to the global scaling.
- **High contrast:** `body.high-contrast` overrides surfaces to black/`#141414`, text to white, primary buttons to yellow-on-black, pressed controls to yellow-on-black, badges to yellow-on-black, and inputs/search boxes to black with yellow borders. Components carry `hc-*` utility markers (`hc-surface-panel`, `hc-panel`, `hc-card`, `hc-text`, `hc-text-muted`, `hc-primary-btn`, `hc-control-btn`, `hc-search-box`, `hc-search-input`, `hc-badge`) so the cascade applies consistently.
- **Dyslexia-friendly mode:** `body.dyslexic-font` increases letter-spacing (`0.035em`) and word-spacing (`0.12em`) and sets `.reader-prose` line-height to `2.15`. The Settings label calls it a “font”; the implementation is a spacing adjustment over existing fonts, not a separate typeface. The reader also has a local `reader-dyslexia` class with `0.04em` letter-spacing and `0.12em` word spacing.
- **Reader themes:** reader-local classes `theme-sepia` and `theme-dark` restyle `.reader-page` and `.reader-surface`; `cream` is the default surface styling. Reader text controls (size, spacing, dyslexia spacing, theme) are component state only and are not persisted.

### Interaction and Keyboard Conventions in Code

- Repeated Tailwind focus-visible patterns provide `outline-4` with offsets on buttons, links, search inputs, and cards; most controls use `min-h-[48px]`/`[52px]` and icon buttons are at least `48×48px` (several primary actions are `56–104px` tall).
- Each major screen includes a skip link as the first focusable element pointing to the `<main>` ID (e.g., `#library-main`, `#book-details-main`, `#reading-page`, `#bookshelf-main`, `#settings-main`, `#empty-library-main`).
- `Navbar` uses a `<form role="search">`, an `aria-label` on the search input, `aria-pressed` on filter/view/voice toggles, `role="group"` around related controls, and a dismissible `role="status" aria-live="polite"` banner.
- Modals use `role="dialog"` + `aria-modal="true"` + labelled/described headings, close on `Escape` (`ScanFoldersModal`, `MoveToShelfModal`), and present a close button. They do **not** currently trap focus or set `inert` on the background.
- `BookshelfView` provides the required non-drag alternative: click/Enter/Space selects a book, then the card’s **نقل إلى رف** button opens `MoveToShelfModal`. A banner explains both drag and keyboard paths. Each shelf contains a live-count status and an accessible progress/expand toggle.
- `Settings` uses `role="switch"` + `aria-checked` + `aria-labelledby` for switches, a labelled range input for text size, semantic sections with `aria-labelledby`, and a `<kbd>`/list keyboard guide.
- `EbookReader` exposes `aria-expanded`/`aria-controls` for TOC and text panels, `aria-pressed` on toggles, `aria-current="page"` on the active TOC item, a `role="progressbar"` with min/max/now, a hidden `role="status" aria-live="polite"` region for page/language/TTS messages, and disabled prev/next buttons at pagination bounds.

> **Accessibility caveat for maintainers:** measure contrast whenever tokens change. With the current palette, `#ffffff` on `#0369a1` (primary button normal state) computes to **5.93:1**, and `#0369a1` text on cream is **5.64:1** — below the 7:1 AAA target for normal-size text, though large/bold labels and high-contrast mode help. High-contrast mode measures 21:1 for white-on-black and 16.57:1 for black-on-`#FFE600`. Some supporting tokens are below 18px (e.g., `label-md` 15px, `mono-badge` 14px, `body-md` 16px), and the small settings switch is 40px tall. These are code-level gaps to address in accessibility passes; do not claim full AAA conformance from the current tokens alone.

## Web Speech APIs

All speech features degrade gracefully when browser APIs are absent. No polyfill or external speech service is used.

### Voice Search (`components/Navbar.jsx`)

- Feature detection: `window.SpeechRecognition || window.webkitSpeechRecognition`.
- If unsupported: announces `البحث الصوتي غير مدعوم في هذا المتصفح. يمكنك الكتابة في حقل البحث.` and returns.
- Clicking while listening calls `recognition.stop()` and sets local state false; clicking again starts a new recognition.
- Configuration: `lang = 'ar-SA'`, `interimResults = false`, `maxAlternatives = 1`.
- `onresult` takes the top transcript, sets `LibraryContext.searchQuery` (client-side filtering), and announces the transcript. `onerror` announces a permissions/start failure; `onend` clears `isListening`.
- This is search by transcript only; it does not implement a full voice-command grammar. The Settings switch for “voice commands” is not connected to this or any other code path.

### Book Summary TTS (`screens/BookDetails.jsx`)

- Feature detection: `'speechSynthesis' in window`; unsupported text is shown in the local status banner.
- Speaks `"${book.title}. ${book.description}"` with `utterance.lang` mapped by `TTS_LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' }`.
- Button toggles: pressing while speaking calls `window.speechSynthesis.cancel()` and sets state false; pressing again cancels any queue, speaks, and sets `isSpeaking = true`. `onend` resets the flag; `onerror` shows an error status. Unmount cancels speech.
- Status/errors use a `role="status" aria-live="polite"` panel; the button reflects state via `aria-pressed`.

### Reader TTS (`screens/EbookReader.jsx`)

- Speaks the current chapter’s paragraphs joined by spaces (`paragraphs.join(' ')`), using `cfg.ttsLang` and the current speed from `SPEEDS = [0.75x, 1.0x, 1.25x, 1.5x]`.
- The speed button cycles through speeds and announces the new speed; if currently playing, it stops and restarts with the new rate. Language changes call `stopSpeech()` first.
- Handles unsupported `speechSynthesis` by showing a live message and announcing it via `LibraryContext`.
- TTS reads the current chapter only; it does not auto-advance to the next chapter when an utterance ends, and changing pages does not restart speech automatically. If real chapters are unavailable it speaks the static preview paragraphs.
- Unmount stops speech; errors reset `isPlaying` without a dedicated error status in the reader.

## Screen and Component Behavior

### `Navbar`

- Brand link to `/` with `aria-label`; bilingual brand text (`مكتبة فوليو` / description).
- Search form with voice toggle, language filter pills (`الكل`, `العربية`, `Français`, `English`) that call `setLanguageFilter` and announce, and a live counter “عرض filtered من total”.
- Font size group (`A-`, `A+`) disabled at bounds, high-contrast toggle with announcement, link to `/shelves`, grid/list mode toggles, `+ فحص المجلدات` button, and link to `/settings`.
- The top-level banner displays `LibraryContext.announcement`; this is the only place the shared announcement renders until dismissed or replaced.

### `LibraryDashboard` and `LibraryEmpty`

- `LibraryDashboard` renders `filteredBooks` as responsive grid (`1/2/4` columns) or list (`grid-cols-1` with horizontal `BookCard` at `lg`), and shows a “no matching books” panel with a reset button (`setSearchQuery('')`, `setLanguageFilter('ALL')`). If `books.length === 0`, it shows an empty-library hint; the dedicated `/empty` screen is not automatically linked from here.
- `LibraryEmpty` shows an illustration, heading, description emphasizing that original files are untouched, and a large CTA that opens the scan modal and announces an onboarding message.
- Empty-state images and mock covers reference remote Google-hosted “aida” URLs in the current code; without network they simply fail to display (alt text remains). Covers returned by the backend are relative `/covers/...` URLs resolved against the API origin.

### `BookCard`

- Displays cover (lazy-loaded, alt text includes title/author depending on language), language badge and format badge (unknown formats get EPUB styling), title/author with language-specific `dir` and fonts, open button (`navigate('/book/:id')`), and move button (`openMoveModal(book)`).
- `forceGrid` is used by the shelf grid view to display the correct vertical layout while ignoring dashboard `viewMode`.
- List mode changes card/body layout at `lg`, including cover width and footer width; card wrapper remains semantic `<article>`.

### `BookDetails`

- Resolves the book from context by `id`. Shows a loading message while `isLoading` and missing; otherwise a not-found panel with a back link.
- Displays large cover, format badge, language badge, title, author, year, format label, file size, description, and actions: **اقرأ الآن** → `/reader/:id`; listen button toggling summary TTS; **تعديل البيانات** button that only shows an informational status message (placeholder — no edit API exists).
- Format label logic treats exactly `'EPUB'` as reflowable EPUB and every other format as fixed-layout PDF text; `MOBI`/`AZW3` therefore display an incorrect format description in this panel until extended.
- No Navbar; local header with back link + TTS status banner; skip link included.

### `EbookReader`

- `EbookReader` locates the book and mounts a keyed `ReaderContent` per `book.id` so local reader state resets when navigating between books.
- On mount, `fetchBookContent(book.id)` is awaited. If `chapters.length > 0`, `chapters` is set and the current page is clamped to the chapter count; if empty or failed, the hard-coded `BOOK_CONTENT` preview for the book’s language is used. `BOOK_CONTENT` has previews for `ar`, `fr`, `en` (Left Hand of Darkness-themed sample text/chapter names).
- Page model: before chapters load, `totalPages = book.pages || 280`; after real chapters load, each chapter is one page and `totalPages = chapters.length`. `goToPage()` clamps, updates local page, writes a live message, and fires `updateProgress(book.id, roundedPercent)` (PATCH; failures ignored). Local `LibraryContext.books` progress is not updated, so navigating back to the dashboard/details within the session shows the old progress/currentPage until a refresh/reload.
- Navigation: previous button disabled at page 1; next disabled at the last page; RTL/LTR arrow mapping comes from `BOOK_CONTENT[lang]`. A visible footer shows page `X of N` and percent plus an accessible progress bar.
- TOC: when real chapters exist, entries map each chapter title (fallback `القسم N`) to page N and call `goToPage`; in preview mode, three placeholder entries (`Chapter N / الفصل ...`) only update the live message. The TOC panel toggles with `aria-expanded`.
- Text settings panel: three font-size options (default/large/xlarge → 21px/25px/29px `.reader-prose`), two spacing options (`normal`, `relaxed` → 2.25 line-height), local dyslexia spacing toggle, and theme buttons (`cream`, `sepia`, `dark`). These are local to the component and reset on unmount/navigation.
- Language preview: before real chapters load, a language nav (`ar`/`fr`/`en`) lets users preview typography, direction, labels, and arrow mapping; once chapters load, the nav disappears and the active language is fixed to the book’s stored language (or `ar` if unrecognized). `book.language === 'ar'` drives RTL; `fr`/`en` use LTR.
- Reader TTS and live regions are described above. There is no user-editable progress slider in the reader; progress changes only via page navigation.

### `BookshelfView`

- Top header with back link, display mode toggle (`عرض الأرفف` / `عرض الشبكة`), and `+ رف جديد` button. A status banner explains drag + button alternatives; a visually hidden live region announces selected book instructions or the shared announcement.
- Shelf view computes `shelfBooks = booksByShelf(shelf.id)`, then `tiers = chunk(shelfBooks, BOOKS_PER_TIER)` with `BOOKS_PER_TIER = 5`. Each tier renders a responsive grid (`1/2/3/5` columns) with `ShelfBookCard` items and an `.wooden-shelf-plank` visual shelf underneath.
- Shelves are expanded by default (`expandedShelves[id] !== false`). When `tiers.length > 1`, an expand/collapse button (`aria-expanded`, `aria-controls`) hides all but the first tier and a badge reports `N طوابق · 5 لكل صف`. Even collapsed, counts reflect all books on the shelf.
- Empty shelf shows a dashed empty-state panel with drag/drop instructions.
- Drag-and-drop: `ShelfBookCard` is `draggable`; drag start records `book.id` in `dataTransfer` and local dragging state; each shelf section is a drop target highlighting on drag over (with containment-aware drag leave); drop calls `moveBookToShelf(bookId, shelf.id)` (append, no position).
- Keyboard alternative: cards have `tabIndex={0}`, Enter/Space toggles selection, and the **نقل إلى رف** button (inside each card, stops propagation) opens `MoveToShelfModal`. Selected cards get a visible border/ring and a “محدد” badge.
- Grid view renders all books (`books.map`) with `BookCard forceGrid`; it ignores shelf assignment.
- Create-shelf dialog is a local overlay form (`role="dialog" aria-modal="true"`) with required name input, cancel/create buttons, and `addShelf` submit handling. It does not add Escape handling/focus trap.
- Ordering note: tiers are built from `booksByShelf`, which preserves the global `books` order returned by `GET /api/books` (`added_at`/relevance), not `shelf_books.position`. Position values are persisted by the backend only when callers supply them; the frontend never supplies `position`.

### `MoveToShelfModal`

- Global overlay driven by `LibraryContext.moveModalBook`. When a book is selected, renders a book summary (cover, badges, title, author, current shelf name or “بدون رف”) and a `role="radiogroup"` of shelf buttons (`role="radio"`, `aria-checked` for current shelf). Clicking a shelf calls `moveBookToShelf` and closes the modal; the current shelf can be selected again (re-appends via backend).
- Escape closes the modal via a window keydown listener mounted only while open; close button and Cancel button also close. A visually hidden live region announces that the dialog opened.
- **+ رف جديد** expands an inline form for creating a shelf and moving the current book in one submit: `addShelf(name)` then `moveBookToShelf(book.id, shelf.id)`, resetting the form on success.
- The modal does not trap focus or render the rest of the app inert; after closing, focus return is not explicitly managed.

### `ScanFoldersModal`

- Global overlay driven by `LibraryContext.isScanModalOpen`; returns `null` when closed. Selecting folders before scanning and closing does not clear `selectedFolders`, so reopening the modal retains the previous selection; closing clears only `isScanning`/`result` and increments the request guard.
- Folder sources:
  - **Native picker (Electron):** feature-detects `window.electronAPI?.selectFolders`. If present, shows a large **استعراض المجلدات / Browse Folders** button that invokes the preload bridge; selected paths are merged into the list; cancel announces “لم يتم اختيار أي مجلد.”; errors announce manual-entry fallback.
  - **Manual entry (always available):** text input (`dir="ltr"`) splits input on newlines and commas, trims, ignores empties, and merges unique paths. In browsers without the native bridge, the top card focuses the input when clicked.
  - `mergeFolders()` filters strings, trims, drops blanks, deduplicates against existing and within the batch, clears any prior result, and announces the count added or that all were already selected. Selected folder chips can be removed individually, clearing the previous result.
- Escape handling while open: increments `requestIdRef`, resets scanning/result, and closes the modal. Because the request ID changes, an in-flight scan response that arrives later is ignored by the modal (the backend scan still runs); the Scan button is also guarded by `if (isScanning) return`.
- `handleScan()` sets local empty-folder error feedback if none selected (focuses input); otherwise generates a request ID, sets scanning, clears prior result, announces start, awaits `scanFolders(selectedFolders)`, refreshes the library when `scanned > 0 || added > 0`, checks the request ID, then stores the summary and announces completion/errors.
- Progress UI is simulated: during scanning the bar animates at 50% width with `aria-busy` and `aria-valuetext="جارٍ فحص المجلدات"`; completed scans show 100% (green full bar when no errors, orange full bar with errors). The API returns a single final summary, not streaming progress.
- Result summary cards show `found` (books found = `added + duplicatesSkipped` from the API wrapper), `duplicatesSkipped` labeled SHA-256, and `ready` (`added`). Errors render in an `role="alert"` list with the first error announced. Error/failure handling from offline requests is covered under `api.js` below.
- Footer: **بدء الفحص** disabled while scanning; **تم** closes and announces closure. Native picker adds improve discoverability but manual path entry remains required as a fallback for browser environments.

### `Settings`

- Header with back link to `/` and subtitle; status banner (`role="status"`).
- **Visual comfort section:** font-size range slider `100–150` step `10` with percentage badge and announcement; high-contrast `Switch`; dyslexia-friendly `Switch`. All three update `AccessibilityContext` and persist.
- **Interaction section:** “voice commands” switch is local `useState(true)` only; it toggles/announces but is not consumed by `Navbar` voice search, the reader, or any command parser. The keyboard guide lists `Tab`, `Enter`, `/` (focus search), and `Esc`; `Escape` is implemented in the two global modals, but there is no global `/` shortcut handler in the current source. Treat the guide as UI copy, not a complete implementation contract.
- **Storage section:** `watchedFolders` is seeded from local placeholder paths `['~/Documents/Books', '~/Downloads/Reading']`; removal mutates local state only, and **+ إضافة مجلد للمراقبة** only announces a placeholder message. These controls are not connected to `watched_folders`, `POST /api/scan`, or the Electron picker. Use the Navbar/empty-state scan modal to actually add folders.
- The `Switch` helper supports `size="large"` (`76×48px` hit area, 32px knob) and `size="small"` (`72×40px`) used for the voice-command switch; the small variant is below the project’s 48px target-height rule.

## API Layer (`src/services/api.js`)

### Origin and HTTP Client

```js
const DEV_API_ORIGIN = import.meta.env.VITE_API_ORIGIN || 'http://127.0.0.1:5000'
const API_ORIGIN = import.meta.env.DEV ? DEV_API_ORIGIN : window.location.origin
const API_BASE_URL = `${API_ORIGIN}/api`
```

- In Vite dev (`import.meta.env.DEV`) the backend is expected at `127.0.0.1:5000` or `VITE_API_ORIGIN`.
- In production builds (served by Electron or the standalone backend) API/covers use the page origin.
- The axios instance has a **8000ms timeout** and JSON content type; cover URL resolution passes through `http(s):`, `data:`, and `blob:` URLs and prefixes other strings with `API_ORIGIN`.
- A scan of a large directory can exceed the 8-second axios timeout; the backend continues processing and persists results, but the renderer receives a client-side timeout/offline result. See the developer handbook for guidance.

### Normalizers

- `normalizeBook(raw)`: preserves extra fields, derives `author` from `authors` when missing, ensures `authors` array, resolves `cover`, validates language against `ar/fr/en` (default `en`), defaults format `EPUB`, description `''`, year `null`, fileSize `'0 KB'`, isbn `''`, numeric progress/pages/currentPage, and `shelfId ?? null`.
- `normalizeShelf(raw)`: `id`, `name`, direction coerced to `rtl` only if exactly `'rtl'` else `ltr`, `colorTheme` accepts camelCase or snake_case fallback `blue`, `bookCount` numeric.

### Exported Functions

| Function | Request | Success behavior | Failure / fallback behavior |
| :--- | :--- | :--- | :--- |
| `fetchBooks({ lang = 'ALL', q = '' } = {})` | `GET /books` with `lang` unless `ALL`, `q.trim()` if present | Returns `normalizeBook` array from `data.books` (or array body) | Logs warning, waits 120ms, returns normalized `MOCK_BOOKS`. |
| `fetchShelves()` | `GET /shelves` | Returns normalized shelf array | Logs warning, waits 80ms, returns normalized `MOCK_SHELVES`. |
| `fetchBook(id)` | `GET /books/:id` | Returns normalized book | Tries mock lookup by ID; if missing, rethrows. (Currently unused by screens.) |
| `fetchBookContent(id)` | `GET /books/:id/content` | Returns `{bookId,title,language,format,totalPages,chapters}` with safe defaults | Throws (no mock fallback); reader catches and shows preview text. |
| `createShelf(name)` | `POST /shelves {name}` after trim | Returns normalized created shelf | HTTP error response → logs and returns `null` (e.g., duplicate name). Network error → logs and returns a local optimistic shelf with ID `shelf-<timestamp>`, Arabic-name auto direction, `colorTheme: 'blue'`, `bookCount: 0`, `offline: true`. Empty name returns `null` without request. |
| `scanFolders(folders)` | `POST /scan {folders}` | Returns API summary augmented with `found = added + duplicatesSkipped`, `duplicates`, `ready = added`, normalized counts/errors, `offline: false` | Empty input returns local summary with error `لم يتم تحديد أي مجلد للفحص.` and `offline: false`. Request failure returns zeroed summary with `errors: [message]` and `offline: true` (status server errors use `error.response.data.error`; network/timeouts use `error.message`). |
| `moveBookToShelf(bookId, shelfId)` | `PUT /shelves/:shelfId/move {bookId}` (no position) | Returns backend JSON | On any error logs warning and returns `{success:false, bookId, shelfId, error, offline:true}`; `LibraryContext` ignores the result after optimistic update. |
| `updateProgress(bookId, progress)` | `PATCH /books/:id/progress {progress}` | Returns backend JSON | Logs warning and returns `{success:false, bookId, progress, error, offline:true}`; reader ignores the return value. |
| `api` (default) | Axios instance | — | — |

`MOCK_BOOKS` (17 sample records across `ar`, `fr`, `en`, EPUB/PDF) and `MOCK_SHELVES` (4 sample shelves with string IDs like `currently-reading`, `arabic-novels`) are exported from `api.js` for browser/offline development. Mock covers use remote `https://lh3.googleusercontent.com/aida/...` URLs and mock book IDs are strings; once the real backend is reachable, shelf IDs/books are numeric SQLite IDs. Mock shelves do not necessarily match seeded DB shelves (for example, the browser mock has four shelves while the DB seeds three).

## Known Gaps and Extension Points

These are implementation facts that matter when extending the frontend; they are documented here rather than treated as existing behavior:

1. **Client-side filtering only.** `LibraryContext.filteredBooks` filters the loaded array (`title`, `author`, `format`, `language`) and ignores backend FTS (`q`, `lang`). To use FTS ranking and server filtering, wire `fetchBooks({ lang, q })` with debouncing and a server request/cancellation strategy; the backend endpoint is ready.
2. **Offline mocks and optimistic writes.** Read failures silently return sample data. Move/create-shelf/progress operations are optimistic or local-only on failure and generally do not roll back or surface errors in the UI. `shelves[].bookCount` is not recomputed after moves. If online/offline distinction becomes user-facing, propagate `{success:false, offline:true}` results and reconcile via `refreshLibrary()`.
3. **Scan timeout and progress.** `POST /api/scan` is synchronous and axios times out at 8s; there is no progress endpoint/stream yet. The modal’s progress bar is simulated. For large libraries, consider increasing the scan timeout or adding an async job/progress protocol.
4. **Settings placeholders.** Watched-folder list/add, voice-command switch, and the `/` keyboard shortcut are not wired to real state or APIs. The actual watched-folder creation path is the scan modal (`POST /api/scan` inserts into `watched_folders`). Replace placeholder state with API/Electron bridge calls when implementing those controls.
5. **BookDetails edit and data loading.** **تعديل البيانات** only shows an info message; no metadata PATCH route exists. `BookDetails`/`EbookReader` rely on context instead of `fetchBook`, so direct/refreshed routes depend on the library list being loaded; `fetchBook` is available but unused. `BookDetails` treats all non-EPUB formats as PDF in its format description.
6. **Reader persistence and progression.** Reader theme/text settings are local state only; fallback preview text (`BOOK_CONTENT`) is hard-coded sample content, not extracted from the user’s file; language preview controls disappear once chapters load; TTS reads only the current chapter; local progress state is not updated in `LibraryContext` after PATCH.
7. **Shelf position is not used for ordering.** The UI groups books by shelf while preserving the API’s global book order; drag/drop and the move modal append without sending `position`; there is no reorder or batch-move UI. Because `shelf_books.position` is stored but unread, implement an ordered shelf read (or sort by `position`) before exposing manual ordering.
8. **Accessibility follow-ups.** Normal-mode primary/white and primary/cream contrasts are below 7:1; several small text tokens and the small 40px switch are below the project’s stated minima; modals lack focus traps/inert background/focus restoration; some live announcements duplicate/miss state changes. These should be addressed in dedicated accessibility work with contrast/axe/keyboard verification.
9. **TTS environment variance.** Voice availability, quality, and sometimes locale support depend on OS/browser `speechSynthesis` voices. The app does not list/select voices or handle missing specific locales beyond `onerror`; the fallback messaging is the graceful degradation path.
10. **External assets and CSP.** `index.html` fetches Google Fonts/Material Symbols and mock data uses remote images; no Content-Security-Policy is configured. Offline font fallbacks rely on system sans-serif/monospace rather than bundled webfonts.
