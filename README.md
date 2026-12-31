<p align="center">
  <img src="build/icon.png" alt="Folio Accessible Library glossy app icon" width="160" height="160">
</p>

<h1 align="center">Folio Accessible Library<br><span dir="rtl">مكتبة فوليو للكتب الرقمية</span></h1>

<p align="center">
  <strong>Local-first, offline, accessible e-book library for Arabic, French, and English.</strong><br>
  <span dir="rtl"><strong>مكتبة إلكترونية محلية تعمل دون اتصال، مصممة للوصول الشامل بالعربية والفرنسية والإنجليزية.</strong></span>
</p>

<p align="center">
  <a href="https://hem-v8.github.io/folio-accessible-library/"><strong>Live Showcase | المعرض المباشر</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/HEM-V8/folio-accessible-library/releases/latest"><strong>Releases | الإصدارات</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/HEM-V8/folio-accessible-library"><strong>GitHub</strong></a>
</p>

<p align="center">
  <sub>Showcase hosted on GitHub Pages (<a href="https://github.io">https://github.io</a>) at <a href="https://hem-v8.github.io/folio-accessible-library/">https://hem-v8.github.io/folio-accessible-library/</a></sub>
</p>

---

## Overview | نظرة عامة

**English:** Folio Accessible Library centralizes, deduplicates, and organizes local e-books (`.epub`, `.pdf`, `.mobi`, `.azw3`) in a private, offline-first workspace. It ships as a **Web SPA** (`frontend/` + `backend/`) and a **multi-OS desktop app** (Electron) with a bilingual Arabic/English showcase page in `landing/`. Reading and browser upload are implemented for EPUB and PDF; MOBI/AZW3 currently receive filename-derived metadata and no content extraction. Accessibility is treated as a product requirement and WCAG 2.2 AAA is the design target; known gaps are documented in the frontend guide instead of claiming full conformance.

**العربية:** تجمع **مكتبة فوليو** كتبك الإلكترونية المحلية (`.epub` و`.pdf` و`.mobi` و`.azw3`) وتنظّمها وتزيل تكرارها داخل مساحة عمل خاصة تعمل دون اتصال. يأتي المشروع كتطبيق ويب أحادي الصفحة (`frontend/` + `backend/`) وتطبيق سطح مكتب متعدد الأنظمة (Electron)، مع صفحة عرض تعريفية باللغتين في `landing/`. القراءة والرفع من المتصفح مدعومان لصيغتي EPUB وPDF، أما MOBI/AZW3 فتحصل حاليًا على بيانات وصفية مشتقة من اسم الملف دون استخراج للمحتوى. سهولة الوصول متطلب أساسي، ومعيار WCAG 2.2 AAA هو الهدف التصميمي، مع توثيق الفجوات المتبقية في دليل الواجهة بدل ادعاء المطابقة الكاملة.

> **Repository scope | نطاق المستودع:** Web SPA, Electron desktop shell, landing showcase, icons in `build/`, workflows, docs, and verification scripts are tracked. Build outputs under `release/`, dependency folders, local runtime databases/covers/uploads, and environment files remain gitignored.

---

## Download | التحميل

Direct one-click installers from the latest GitHub Release. The landing page also binds every download button to the exact `asset.browser_download_url` returned by the GitHub Releases API, with `releases/latest/download/...` URLs and the release page as fallbacks.

| النظام / OS | الملف / Installer | التحميل المباشر / Direct Download |
| :--- | :--- | :--- |
| Linux (Ubuntu / Debian, x64) | `.deb` | [folio-accessible-library_1.0.0_amd64.deb](https://github.com/HEM-V8/folio-accessible-library/releases/latest/download/folio-accessible-library_1.0.0_amd64.deb) |
| Linux (portable, x64) | `.AppImage` | [Folio Accessible Library-1.0.0.AppImage](https://github.com/HEM-V8/folio-accessible-library/releases/latest/download/Folio%20Accessible%20Library-1.0.0.AppImage) |
| Windows 10 / 11 (64-bit) | `.exe` (NSIS installer) | [Folio Accessible Library Setup 1.0.0.exe](https://github.com/HEM-V8/folio-accessible-library/releases/latest/download/Folio%20Accessible%20Library%20Setup%201.0.0.exe) |
| macOS (Apple Silicon, arm64) | `.dmg` | [Folio Accessible Library-1.0.0-arm64.dmg](https://github.com/HEM-V8/folio-accessible-library/releases/latest/download/Folio%20Accessible%20Library-1.0.0-arm64.dmg) |

All assets, including the Windows portable `.exe`, macOS `.zip`, and builds for other architectures when available, are published on the [Releases page](https://github.com/HEM-V8/folio-accessible-library/releases/latest). The desktop app uses the glossy icon at `build/icon.png` (with generated `.ico` and `.icns` variants for Windows and macOS).

---

## Features | المميزات

| Feature | الميزة | Details |
| :--- | :--- | :--- |
| **Offline SQLite / FTS5** | **عمل محلي دون اتصال مع SQLite / FTS5** | Embedded SQLite 3 database in a normalized 3NF schema (`books`, `authors`, `book_authors`, `tags`, `book_tags`, `shelves`, `shelf_books`) with FTS5 full-text search. No external database server, cloud account, or network dependency is required to use the library. |
| **Vertical PDF Reader + Thumbnails** | **قارئ PDF عمودي + مصغرات الصفحات** | Dark, focused reading workspace with vertically stacked PDF pages, lazy page rendering, a thumbnail sidebar for every page, table of contents, in-book search, zoom controls, Fit Width, and saved reading position. |
| **Favorites + Daily Knowledge Reminders** | **المفضلة + إشعارات العلم اليومية** | Dedicated favorites view with recent/title/progress sorting, selection actions, and a daily rotating knowledge strip featuring Qur'an, Hadith, companions, and scholars reminders with next/collapse controls and screen-reader announcements. |
| **WCAG AAA Accessibility** | **إمكانية وصول WCAG AAA** | Designed against WCAG 2.2 AAA: 7:1 contrast tokens, 18px base typography, 90%–150% text scaling, dyslexia-friendly font toggle, 48×48px targets, complete keyboard navigation, visible focus indicators, live-region announcements, TTS, voice search with typed fallback, and a non-drag "Move to Shelf" dialog. Remaining gaps are tracked in [docs/04-FRONTEND-GUIDE.md](docs/04-FRONTEND-GUIDE.md). |
| **EPUB Reader + TTS** | **قارئ EPUB + القراءة الصوتية** | Warm-paper EPUB reading mode with accessible text rendering, language-aware RTL/LTR typography, progress persistence, and text-to-speech that degrades gracefully when unsupported. |
| **Local Ingestion + SHA-256 Deduplication** | **فهرسة محلية + منع التكرار بـ SHA-256** | Recursive folder scans, `chokidar` watcher support, single/multiple/folder browser uploads, and cryptographic deduplication using SHA-256 (`file_hash` UNIQUE, NIST FIPS 180-4). Original files are never deleted by the scanner or deduplication flow. |
| **Smart Library Management** | **إدارة مكتبة ذكية** | Metadata drawer and editing, virtual shelves with drag-and-drop plus keyboard-accessible move modal, voice search fallback, cover optimization, and bilingual Arabic/French/English interface content with RTL/LTR direction driven by language. |
| **Multi-OS Desktop + Showcase** | **تطبيق سطح مكتب متعدد الأنظمة + معرض ويب** | Electron desktop app for Linux, Windows, and macOS with tray integration, native folder picker, zoom controls, and a GitHub Pages landing page with an OS-aware download CTA and live download counter. |

---

## Quick Start (Web SPA) | التشغيل السريع

**Prerequisites | المتطلبات:** Node.js 20+ and npm. Desktop packaging additionally needs the native build prerequisites for the target OS.

```bash
# 1. Install dependencies | تثبيت الاعتماديات
npm --prefix backend install
npm --prefix frontend install

# 2. Development | التشغيل للتطوير
# Terminal 1 — Express API on http://127.0.0.1:5000
npm --prefix backend run dev

# Terminal 2 — Vite dev server on http://localhost:5173
npm --prefix frontend run dev
```

The frontend talks to `http://127.0.0.1:5000` by default. Override it at build/dev time with `VITE_API_ORIGIN`.

### Production SPA | نسخة الإنتاج

```bash
npm --prefix frontend run build
npm --prefix backend start
```

The backend serves `frontend/dist` when it exists, including SPA fallback routing, and exposes the API under `/api`. Open `http://127.0.0.1:5000`.

### Backend environment variables | متغيرات بيئة الخادم

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5000` | HTTP port. |
| `USER_DATA_PATH` | Unset → `backend/data/` | Directory for the SQLite database plus extracted covers and uploaded files (`covers/`, `uploads/`). |
| `LIBRARY_DB_PATH` | `<data dir>/library.db` | Explicit SQLite database path. |
| `FRONTEND_DIST` | `frontend/dist` | Built SPA directory served by Express. |

`COVERS_DIR` and `UPLOADS_DIR` are derived paths exported by `backend/db/database.js`, not environment variables.

---

## Verification | التحقق

Run the full quality gate from the repository root:

```bash
npm run verify
```

**What `npm run verify` checks | ماذا يتحقق الأمر:**

1. JavaScript syntax (`node --check`) across `backend/`, `electron/`, and `scripts/`.
2. Frontend ESLint (`frontend/`).
3. Backend smoke test (`npm --prefix backend test`) against a temporary SQLite database.
4. Frontend production build (`frontend/dist/`).
5. Offline asset audit: confirms required `fonts/` and `pdfjs/` assets exist and no forbidden `googleapis.com`/`gstatic.com` references appear in the built app.

The smoke test boots the Express API on an ephemeral port with a temporary `USER_DATA_PATH` and verifies the 3NF tables, FTS5 index, health/static serving, PDF/EPUB metadata, Range file streaming, progress/metadata updates, and multipart uploads. It does not exercise frontend behavior; there is no frontend automated test script. Install dependencies before running verification, and use the same `pnpm install --frozen-lockfile --prod=false` setup as CI if you use pnpm workspaces.

Individual checks:

```bash
node --check backend/server.js
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

---

## Desktop Packaging & Releases | حزم سطح المكتب والإصدارات

The Electron shell lives in `electron/`, with packaging configured in the root `package.json` and icons in `build/`.

```bash
npm --prefix frontend run build
npm run dist
```

Outputs are written to `release/` (gitignored). On Linux, electron-builder produces:

- `release/Folio Accessible Library-1.0.0.AppImage`
- `release/folio-accessible-library_1.0.0_amd64.deb`
- `release/linux-unpacked/` for unpacked smoke testing

The release workflow in [`.github/workflows/release.yml`](.github/workflows/release.yml) runs on version tags matching `v*.*.*` and on manual `workflow_dispatch`. It:

1. Runs the `npm run verify` quality gate.
2. Builds Linux (`.deb`, `.AppImage`), Windows (NSIS installer and portable `.exe`), and macOS (`.dmg`, `.zip`) artifacts on native runners.
3. Downloads all installer artifacts into a single release job.
4. Creates a draft GitHub Release with the assets, or uploads to an existing release with `gh release upload --clobber`. Existing-release uploads retry up to 3 times with short backoff so transient GitHub API HTTP 500 errors do not fail an otherwise successful multi-OS build.

The minimal Arabic summary: يبني مسار الإصدار حزم Linux وWindows وmacOS ثم ينشئ مسودة إصدار على GitHub، مع إعادة محاولة رفع الملفات ثلاث مرات عند حدوث أخطاء مؤقتة من واجهة GitHub.

---

## CI/CD | التكامل المستمر والنشر

| Workflow | Trigger | What it does |
| :--- | :--- | :--- |
| [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) | Push/PR to `main`, manual | Runs backend smoke/API checks, frontend lint/build, uploads the SPA artifact, and optionally deploys the SPA to GitHub Pages when `ENABLE_PAGES=true`. |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Push touching `landing/**`, manual | Publishes `landing/` to GitHub Pages as the public showcase page. |
| [`.github/workflows/release.yml`](.github/workflows/release.yml) | Version tag `v*.*.*`, manual | Runs the full verify gate, builds installers on Linux/Windows/macOS, and creates or updates a draft GitHub Release with retrying asset uploads. |

For GitHub Pages SPA deployment, set **Settings → Pages → Source** to **GitHub Actions** and create the repository variable `ENABLE_PAGES=true`. For the landing showcase, deploy from the `Deploy Landing to GitHub Pages` workflow.

---

## Database | قاعدة البيانات

Core tables: `books`, `authors`, `book_authors`, `tags`, `book_tags`, `shelves`, `shelf_books`, and `watched_folders`. `books_fts` is an FTS5 virtual table synchronized by triggers. The schema is normalized (3NF) and lives in `backend/db/schema.sql`; do not modify it without planning migration impact for existing databases.

The database file (`backend/data/*.db*`), extracted covers (`backend/covers/*`), and uploaded books (`backend/uploads/*`) are local runtime data and are gitignored. See [docs/02-DATABASE-SCHEMA.md](docs/02-DATABASE-SCHEMA.md) for the full reference.

---

## Repository Layout | هيكل المستودع

```text
accessible-ebook-library/
├── .github/workflows/
│   ├── ci-cd.yml               # Web SPA tests/build + optional Pages deploy
│   ├── pages.yml               # Landing showcase deployment
│   └── release.yml             # Multi-OS desktop build + draft GitHub Release
├── backend/
│   ├── db/
│   │   ├── database.js         # SQLite connection, schema bootstrap, FTS5 sync
│   │   └── schema.sql          # 3NF relational schema
│   ├── routes/                 # books, scan, shelves REST endpoints
│   ├── scripts/smoke-test.js   # API/schema/FTS/streaming/upload smoke test
│   ├── services/               # scanner, metadata parser, watcher, cover optimizer
│   ├── utils/hof/              # format pipeline registry
│   ├── package.json
│   └── server.js               # Express API + static SPA serving
├── build/
│   ├── icon.png                # Glossy 512×512 application icon
│   ├── icon.ico                # Windows icon
│   └── icon.icns               # macOS icon
├── electron/                   # Main process, preload, tray and native folder picker
├── frontend/
│   ├── public/                 # Local fonts, favicon, mock covers
│   ├── src/
│   │   ├── components/         # cards, navbar, reader sidebar, accessibility popover
│   │   ├── context/            # accessibility and library/RTL/LTR state
│   │   ├── data/               # daily knowledge reminders
│   │   ├── hooks/              # PDF outline/render, text-to-speech
│   │   ├── screens/            # library, shelves, favorites, reader, settings, modals
│   │   ├── services/api.js     # API client and HOF wrappers
│   │   └── utils/hof/          # async, collection, keyboard, PDF helpers
│   ├── package.json
│   └── vite.config.js
├── landing/index.html          # Bilingual showcase with OS-aware direct downloads
├── scripts/
│   ├── generate-icons.js       # Generates .ico/.icns from build/icon.png
│   └── verify-all.js           # Root `npm run verify` quality gate
├── docs/                       # architecture, schema, API, frontend, handbook, HOF
├── package.json                # Root scripts + electron-builder configuration
└── README.md
```

---

## Documentation | التوثيق

| Document | What it covers |
| :--- | :--- |
| [System Architecture & Lifecycle](docs/01-ARCHITECTURE.md) | Process model, startup/shutdown, data paths, ingestion flows, and packaging layout. |
| [SQLite 3NF & FTS5 Reference](docs/02-DATABASE-SCHEMA.md) | ERD, tables, indexes, triggers, FTS5 behavior, and seeding. |
| [API & IPC Reference](docs/03-API-AND-IPC-REFERENCE.md) | REST endpoints, request/response shapes, static/SPA serving, and Electron IPC. |
| [Frontend Developer Guide](docs/04-FRONTEND-GUIDE.md) | Routing, contexts, RTL/LTR behavior, themes, reader features, uploads, screens, and accessibility gaps. |
| [Developer Handbook](docs/05-DEVELOPER-HANDBOOK.md) | Setup, workflows, environment variables, debugging, packaging, and troubleshooting. |
| [HOF Architecture](docs/06-HOF-ARCHITECTURE.md) | Async pipelines, collection/keyboard HOFs, parser registry, contracts, and extension checklist. |

---

## Standards & Compliance | المعايير

- **ISO/IEC/IEEE 29148:2018** — requirements engineering.
- **ISO/IEC/IEEE 42010:2022** — architecture description.
- **ISO 15836-1:2017 (Dublin Core)** — bibliographic metadata.
- **NIST FIPS PUB 180-4** — SHA-256 file identity and deduplication.
- **W3C WCAG 2.2 (Level AAA)** — accessibility target and design reference; see the documented implementation gaps before claiming conformance.
- **ISO 9241-171** — ergonomics of human-system interaction guidance.

---

## License | الترخيص

Distributed under the **MIT License**. See `LICENSE` for more information.
