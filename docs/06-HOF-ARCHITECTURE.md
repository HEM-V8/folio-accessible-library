# Higher-Order Functions (HOF) Architecture

> Source of truth: `frontend/src/utils/hof/` and `backend/utils/hof/`. Related guides: [API & IPC Reference](./03-API-AND-IPC-REFERENCE.md), [Frontend Guide](./04-FRONTEND-GUIDE.md), [Developer Handbook](./05-DEVELOPER-HANDBOOK.md).

This project uses higher-order functions to centralize cross-cutting behavior instead of repeating it in screens and routes:

- **Async requests:** caching, in-flight deduplication, retries, error normalization, and offline fallbacks.
- **Format parsing:** extension resolution, parser registration, fallback handlers, and parser error reporting.
- **Collections:** small data pipelines and repeated predicates.
- **Keyboard navigation:** RTL/LTR paging, Escape handling, and modal focus trapping.

The browser HOFs live under `frontend/src/utils/hof/`; the backend format registry lives under `backend/utils/hof/`. `withKeyboardNavigation.js` imports React hooks, so it is client-only. The other modules are framework-agnostic.

## Module Map

| Module | Exports | Production consumers |
| :--- | :--- | :--- |
| [`withAsyncPipeline.js`](../frontend/src/utils/hof/withAsyncPipeline.js) | `withAsyncPipeline` (default and named), `AsyncPipelineError`, `normalizePipelineError` | `frontend/src/services/api.js` |
| [`collectionPipelines.js`](../frontend/src/utils/hof/collectionPipelines.js) | `pipe`, `composePredicates`, `createTierPartitioner` | `LibraryContext.jsx`, `BookshelfView.jsx` |
| [`withKeyboardNavigation.js`](../frontend/src/utils/hof/withKeyboardNavigation.js) | `handleKeyboardEvent`, `withKeyboardNavigation` (default and named), `useKeyboardNavigation` | `EbookReader.jsx`, `BookshelfView.jsx`, `ScanFoldersModal.jsx`, `MoveToShelfModal.jsx`, and other keyboard-operable overlays |
| [`createFormatPipeline.js`](../backend/utils/hof/createFormatPipeline.js) | `createFormatPipeline` (default and named), `pipeAsync` | `backend/services/metadataParser.js` |

---

## 1. `withAsyncPipeline`

Wraps an async function with optional TTL caching, promise sharing, retries, uniform errors, and a fallback value.

### Signature

```js
import withAsyncPipeline, {
  AsyncPipelineError,
  normalizePipelineError,
} from '../utils/hof/withAsyncPipeline'

const execute = withAsyncPipeline(asyncFn, {
  cacheTtlMs = 0,
  retries = 0,
  fallbackValue,
  retryDelayMs = 100,
  cacheKey,
  onError,
} = {})
```

`asyncFn` must be a function or `withAsyncPipeline` throws `TypeError('withAsyncPipeline expects an async function')`. `execute(...args)` returns a promise and exposes `.clearCache()`, `.invalidate(...args)`, and `.hasCached(...args)`.

### Options

| Option | Default | Contract |
| :--- | :--- | :--- |
| `cacheTtlMs` | `0` | Non-negative number; `0` disables result caching. Positive values cache successful values until `Date.now() + ttl`. |
| `retries` | `0` | Non-negative integer count of **additional** attempts after the first failure. Floored; invalid/negative values become `0`. |
| `retryDelayMs` | `100` | Base delay in milliseconds. Retry `n` waits `retryDelayMs * 2 ** (n - 1)` (100 ms, 200 ms, 400 ms, …). Non-negative; invalid/negative values become `0`. |
| `fallbackValue` | `undefined` | A value, or a function `(normalizedError, ...args) => value | Promise<value>`. Used only after retries are exhausted. If the fallback function throws or returns a rejected promise, that failure propagates. Fallback results are not cached. |
| `cacheKey` | stable serialization of args | `(...args) => key`. The return value is converted with `String(...)`. Without it, args are serialized with sorted object keys and circular-reference protection. |
| `onError` | none | Called once per final failure as `onError(normalizedError, ...args)`, before the fallback is evaluated. Retry failures do not call it. Errors thrown by `onError` propagate. |

### Execution Order (`execute(...args)`)

1. Compute `key` from `cacheKey(...args)` or the stable serialization of `args`.
2. If `cacheTtlMs > 0`, return an unexpired cached value (`expiresAt > Date.now()`); delete expired entries.
3. If an identical request is already in flight for `key`, return that same promise. This happens even when TTL caching is off.
4. Run `asyncFn(...args)`; on rejection, retry up to `retries` times with exponential backoff.
5. On success, cache `{ value, expiresAt }` when TTL is positive, then resolve.
6. On final failure, wrap the error, call `onError`, return `fallbackValue` (awaiting it when it is a function), or throw the normalized error. The in-flight entry is removed in `finally` for both success and failure.

### Error Normalization

`normalizePipelineError(error)` returns the argument unchanged if it is already an `AsyncPipelineError`; otherwise it constructs one.

`new AsyncPipelineError(error)` sets:

| Property | Source |
| :--- | :--- |
| `name` | Always `'AsyncPipelineError'`. |
| `message` | Server body string, or `response.data.error` / `response.data.message`, then `source.message`, or `'Request failed'`. |
| `status` | `source.response?.status ?? source.status ?? null`. |
| `code` | `source.code ?? null`. |
| `details` | `source.response?.data ?? source.details ?? null`. |
| `cause`, `originalError` | The original input, suitable for logging/debugging. |

### Example

```js
const fetchBook = withAsyncPipeline(
  async (id) => {
    const { data } = await api.get(`/books/${encodeURIComponent(id)}`)
    return normalizeBook(data)
  },
  {
    cacheTtlMs: 30_000,
    retries: 1,
    onError: (error) => console.warn('[api] fetchBook failed:', error.message),
    fallbackValue: (error, id) => {
      const mock = MOCK_BOOKS.find((book) => String(book.id) === String(id))
      return mock ? normalizeBook(mock) : Promise.reject(error)
    },
  },
)

const book = await fetchBook(1)
fetchBook.invalidate(1)
```

### Project Usage

- `fetchBooks` and `fetchShelves`: 30-second TTL, 2 retries, mock fallbacks.
- `fetchBook`, `fetchBookContent`: 30-second TTL, 1 retry.
- `createShelf`, `moveBookToShelf`, `updateProgress`, `updateBookMetadata`: mutating wrappers with fallbacks that return `null`, `{ success: false, offline: true }`, or the same failure-shaped object. Callers handle those results optimistically.
- `requestBookUpload` (called by `uploadBooks`): no retries, no TTL fallback-cached modes, unique per-request cache key (`upload-<sequence>`) to avoid sharing results between separate selections, 120-second timeout, and an offline failure summary. Because `cacheTtlMs` is `0`, successful uploads are not TTL-cached; the unique key still isolates concurrent requests. `uploadBooks(files)` converts an array or iterable to an array and returns an empty-selection error summary without calling the network wrapper.
- `LibraryContext.refreshLibrary()` calls `fetchBooks.clearCache()` and `fetchShelves.clearCache()` before re-fetching so server-side scan/upload changes are visible immediately.

---

## 2. `createFormatPipeline`

Creates a backend metadata-extraction registry keyed by file extension and normalized format name.

### Signature

```js
import { createFormatPipeline, pipeAsync } from '../utils/hof/createFormatPipeline.js'

const formatPipeline = createFormatPipeline({
  formatByExtension = {},
  fallbackFormat = 'EPUB',
  fallbackHandler = null,
  onError = null,
} = {})
```

`pipeAsync(...stages)` flattens one level, keeps only functions, and returns `async (input, context) => value`, awaiting each stage in order with `(value, context)`.

### Options

| Option | Default | Contract |
| :--- | :--- | :--- |
| `formatByExtension` | `{}` | Object mapping extensions to formats. Extensions are trimmed, lowercased, and prefixed with `.` when missing; formats are uppercased. |
| `fallbackFormat` | `'EPUB'` | Format returned by `resolveFormat()` when the file extension is not registered. It is not automatically registered as a handler. |
| `fallbackHandler` | `null` | `(filePath, context) => metadata`; used when a format has no handler or when a registered handler throws. |
| `onError` | `null` | `(error, { filePath, format, context }) => void`; called before falling back or rethrowing a handler failure. |

### Returned Object

| Member | Contract |
| :--- | :--- |
| `registerFormat(format, handler)` | Registers an extractor under an uppercased format name. Throws `TypeError('Format handler must be a function')` for a non-function. Returns the pipeline for chaining. Registering the same format replaces its handler. |
| `registerExtension(extension, format)` | Maps a normalized extension to an uppercased format. Returns the pipeline. |
| `resolveFormat(filePath)` | Uses `path.extname(filePath).toLowerCase()`, returns the registered format or `fallbackFormat`. |
| `supportsExtension(extension)` | Returns a boolean for the normalized extension. |
| `getSupportedExtensions()` | Returns a new `Set` of registered extensions. |
| `setFallback(handler)` | Replaces the fallback handler (non-functions clear it). Returns the pipeline. |
| `setErrorHandler(handler)` | Replaces `onError` (non-functions clear it). Returns the pipeline. |
| `extract(filePath, context = {})` | Async extraction. Format is `context.format` uppercased when supplied, otherwise `resolveFormat(filePath)`. Handler receives `(filePath, { ...context, format })`. Missing handler uses `fallbackHandler`, or throws `No metadata extractor registered for format: <FORMAT>`. Handler errors call `onError`, then use `fallbackHandler` with the augmented context (including `error`), or rethrow. |

### Example

```js
const formatPipeline = createFormatPipeline({
  formatByExtension: { '.epub': 'EPUB', '.pdf': 'PDF' },
  fallbackFormat: 'EPUB',
  fallbackHandler: parseGenericFormat,
  onError: (error, { filePath }) =>
    console.warn(`[metadata] ${filePath}: ${error.message}`),
})
  .registerFormat('EPUB', parseEpub)
  .registerFormat('PDF', parsePdf)
  .registerExtension('.epub', 'EPUB')
  .registerExtension('.pdf', 'PDF')

const metadata = await formatPipeline.extract('/books/sample.epub', {
  fileHash,
  coversDir,
})
```

### Project Usage

`backend/services/metadataParser.js` registers `EPUB`, `PDF`, `MOBI`, and `AZW3`, derives scan extensions from `FORMAT_BY_EXTENSION` via `formatPipeline.resolveFormat()`, and exports `extractMetadata(filePath, { fileHash, coversDir })` as the pipeline entry point. The scanner derives its supported extension set from the same map. ISBN/format-specific parsing stays in the extractor functions; routes and scanner code do not branch on format.

The format pipeline is used for metadata only. `extractBookContent()` has its own EPUB/PDF branches; adding a new format requires both metadata and content work. The HTTP upload route also accepts only `.epub` and `.pdf` today, even though scanning can index all four extensions. See the parser checklist in [Developer Handbook](./05-DEVELOPER-HANDBOOK.md#4-adding-a-new-format-parser-end-to-end).

---

## 3. Collection Pipelines (`collectionPipelines.js`)

### `pipe(...stages)`

Flattens one level of arguments, removes non-functions, and returns `(input, ...args) => value`. Each stage receives `(currentValue, ...args)` and its return value becomes the next stage input.

```js
const normalizeTitles = pipe(
  (books) => books.filter((book) => book.title),
  (books) => books.sort((a, b) => a.title.localeCompare(b.title)),
)

const sorted = normalizeTitles(books)
```

### `composePredicates(...predicates)`

Flattens one level, removes non-functions, and returns `(item, ...args) => boolean` using `Array.prototype.every` (short-circuiting on the first false result). With no predicates it returns `true` for every item.

```js
const isArabicPdf = composePredicates(
  (book) => book.language === 'ar',
  (book) => book.format === 'PDF',
)
```

`LibraryContext.jsx` uses this to build one case-insensitive substring predicate across `title`, `author`, `format`, and `language`, then applies it to `books` through `pipe`. Search remains client-side.

### `createTierPartitioner(itemsPerTier = 5)`

Clamps the tier size to `Math.max(1, Math.floor(Number(itemsPerTier) || 1))` and returns a callable `partition` function with helper properties:

| Member | Result |
| :--- | :--- |
| `partition(items = [])` | Array of slices of at most `tierSize` items. Non-array input is treated as `[]`. |
| `partition.partition` / `partition.chunk` | Aliases of `partition`. |
| `partition.tierSize` | Normalized number of items per tier. |
| `partition.visible(items = [], expanded = true)` | `{ tiers, visibleTiers }`; `visibleTiers` is every tier when `expanded` is true, otherwise only the first tier. |

`BookshelfView.jsx` calls `createTierPartitioner(5)` at module scope, builds shelf sections with `pipe`, and passes `visibleTiers` to the renderer for expand/collapse. Tiering is a display grouping only; it does not sort or reorder books.

---

## 4. Keyboard Navigation (`withKeyboardNavigation.js`)

Keyboard behavior is implemented as small event handlers and a React hook, so screens share RTL-aware paging and focus-trap rules instead of duplicating `keydown` logic.

### Signatures

```js
import withKeyboardNavigation, {
  handleKeyboardEvent,
  useKeyboardNavigation,
} from '../utils/hof/withKeyboardNavigation'

handleKeyboardEvent(event, {
  onNext,
  onPrev,
  onClose,
  isRtl = false,
  trapFocusRef = null,
  preventDefaultOnEscape = true,
} = {})

const handler = withKeyboardNavigation(options)

useKeyboardNavigation({
  enabled = true,
  target = 'document',
  capture = false,
  onNext,
  onPrev,
  onClose,
  isRtl = false,
  trapFocusRef = null,
  preventDefaultOnEscape = true,
} = {})
```

### Behavior

1. **Escape** — if `event.key === 'Escape'` and `onClose` is a function, prevent default when `preventDefaultOnEscape` is true, call `onClose(event)`, and return.
2. **Tab focus trap** — if `event.key === 'Tab'` and `trapFocusRef.current` exists, query visible, non-`aria-hidden` focusable descendants (`a[href]`, enabled buttons/inputs/selects/textareas, `[tabindex]:not([tabindex="-1"])`). With no focusables it does nothing; otherwise Tab from the last or outside the panel wraps to the first, and Shift+Tab from the first or outside wraps to the last. Filled focusable elements have no implicit Tab handling beyond those boundaries.
3. **Page arrows** — arrow keys are ignored when the event was already prevented, a modifier (`altKey`, `ctrlKey`, `metaKey`) is held, or the target is an editable `HTMLInputElement`/`HTMLTextAreaElement`/`HTMLSelectElement`/contentEditable. In RTL, Left maps to `onNext` and Right to `onPrev`; in LTR, Right maps to `onNext` and Left to `onPrev`. Only a matching callback results in `event.preventDefault()` and invocation.

`handleKeyboardEvent` returns `undefined`. `withKeyboardNavigation(options)` returns an event handler. `useKeyboardNavigation` keeps callbacks/options in a ref so the attached listener does not re-register on every render; `enabled`, `target`, and `capture` control attachment. `target` accepts `'document'` (default), `'window'`, or an event target with `addEventListener`/`removeEventListener`. The returned callback always passes the latest options.

### Example

```jsx
function Reader() {
  useKeyboardNavigation({
    target: 'window',
    isRtl: book.language === 'ar',
    onNext: () => changePage(1),
    onPrev: () => changePage(-1),
  })

  return <article dir={book.language === 'ar' ? 'rtl' : 'ltr'}>…</article>
}
```

`EbookReader` also attaches a second hook for Escape when its table of contents is open. `ScanFoldersModal` passes its focus-container ref for a Tab trap. Modal-specific focus restoration and inert background handling are not supplied by this module; callers implement any additional dialog access behavior they need.

---

## End-to-End Flows

### Request and Book File Flow

```mermaid
flowchart LR
    subgraph Browser["Browser — React SPA"]
        UI["Screen or component"]
        Runner["withAsyncPipeline executor<br/>cache, in-flight, retries, fallback"]
        Axios["Axios instance<br/>8s default / 120s upload"]
        Renderer["usePdfRenderer<br/>canvas, zoom, Fit Width"]
        Keys["Page / Escape / Tab keydown"]
        Nav["withKeyboardNavigation<br/>RTL/LTR, focus trap"]
        Keys --> Nav --> UI
    end

    subgraph ExpressApp["Express backend"]
        ApiPost["POST /api/books/upload"]
        ApiFile["GET /api/books/:id/file"]
        ApiContent["GET /api/books/:id/content"]
        Multer["multer diskStorage<br/>UPLOADS_DIR · 500 files · 512 MiB"]
        Scanner["scanner.indexFile<br/>SHA-256 file_hash dedup"]
        Format["createFormatPipeline.extract<br/>EPUB · PDF · MOBI · AZW3"]
        Content["extractBookContent<br/>EPUB/PDF text or HTML"]
        Database[("SQLite 3NF<br/>+ FTS5")]
        SendFile["res.sendFile<br/>Accept-Ranges: bytes"]
    end

    UI --> Runner --> Axios
    Axios -->|"network request"| ApiPost
    ApiPost --> Multer --> Scanner
    Scanner -->|"metadata extraction"| Format
    Format --> Scanner
    Scanner -->|"insert new books"| Database
    Database -->|"book JSON"| Runner
    Runner -->|"cache hit / shared promise / fallbackValue"| UI

    UI -->|"open reader"| Renderer
    Renderer -->|"GET /file"| ApiFile
    Database --> ApiFile --> SendFile
    SendFile -->|"200 / 206 byte ranges"| Renderer

    UI -->|"EPUB text or fallback"| ApiContent
    Database --> ApiContent --> Content
    Content -->|"chapters"| Runner --> UI
```

Key points in this flow:

- The browser request passes through `withAsyncPipeline` before Axios. Failures can be retried; exhausted retries become an `AsyncPipelineError`, trigger `onError`, and resolve to the configured fallback where present.
- Upload uses multipart disk storage before `indexFile()`; the metadata step passes through `createFormatPipeline`. A duplicate hash keeps the uploaded file on disk and reports `duplicatesSkipped`.
- PDF reading requests the original file endpoint with HTTP range support and renders it through `usePdfRenderer`; EPUB chapters use `/content`. Upload currently filters to `.epub` and `.pdf` only.
- Reader page arrows, Escape, and modal Tab handling go through `withKeyboardNavigation`.

---

## Extension Checklist

1. **Adding an async API operation:** wrap it with `withAsyncPipeline`, choose retry/caching values deliberately, and return a structured offline fallback matching the live response shape. Give upload-like operations a unique `cacheKey` and zero retries. Test timeout/error paths with a stopped backend.
2. **Adding a metadata format:** register extension and format mappings through `createFormatPipeline` in `metadataParser.js`, or follow the full [parser checklist](./05-DEVELOPER-HANDBOOK.md#4-adding-a-new-format-parser-end-to-end) when a new stored format or schema value is involved. Never modify `backend/db/schema.sql` without explicit human confirmation.
3. **Adding a list transformation:** prefer `pipe`/`composePredicates` for small pure stages and `createTierPartitioner` for grouped display. Avoid hiding I/O or mutation inside predicates.
4. **Adding keyboard behavior:** use `useKeyboardNavigation` for document/window shortcuts and `trapFocusRef` for modal focus containment; preserve an editable-target escape hatch and verify both RTL and LTR arrow mappings plus Escape.
5. **Verify:** run `npm --prefix frontend run lint`, `npm --prefix frontend run build`, `npm --prefix backend test`, and `node --check` on every modified backend `.js` file. Frontend changes cannot be claimed verified from lint alone without exercising the affected interaction.
