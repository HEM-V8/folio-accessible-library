import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppIcon from '../components/AppIcon'
import BookCard from '../components/BookCard'
import { useLibrary } from '../context/LibraryContext'
import { formatBookTitle } from '../utils/bookTitle'

function isInProgress(book) {
  const progress = Number(book.progress) || 0
  return progress > 0 && progress < 100
}

function pickContinueReadingBook(books) {
  const candidates = books.filter(isInProgress)
  if (candidates.length === 0) return null
  return candidates.reduce((selected, book) => {
    const selectedTime = Number(selected.lastLocation?.updatedAt) || 0
    const bookTime = Number(book.lastLocation?.updatedAt) || 0
    if (selectedTime !== bookTime) return bookTime > selectedTime ? book : selected
    const selectedProgress = Number(selected.progress) || 0
    const bookProgress = Number(book.progress) || 0
    return bookProgress > selectedProgress ? book : selected
  })
}

function ContinueReadingCard({ book, onContinue }) {
  const [coverFailed, setCoverFailed] = useState(false)
  const title = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const author = book.author || 'مؤلف غير معروف'
  const progress = Math.min(99, Math.max(0, Math.round(Number(book.progress) || 0)))
  const isArabic = book.language === 'ar'
  const showCover = Boolean(book.cover) && !coverFailed

  return (
    <section
      aria-label="متابعة القراءة"
      className="tz-resume-banner px-4 py-2.5 flex items-center justify-between gap-6"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onContinue}
          aria-label={`متابعة قراءة كتاب ${title}`}
          className="w-12 min-w-[48px] min-h-[48px] aspect-[2/3] rounded-sm overflow-hidden bg-surface-container shrink-0 shadow-sm focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
        >
          {showCover ? (
            <img
              src={book.cover}
              alt={`غلاف كتاب ${title}`}
              loading="eager"
              decoding="async"
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-surface-container font-headline text-headline-lg tz-muted"
            >
              {title.trim().charAt(0)}
            </span>
          )}
        </button>

        <div className="flex flex-col gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-label text-label-md tz-teal-text shrink-0">
              آخر ما كنت تقرأه
            </span>
            <span className="tz-muted shrink-0" aria-hidden="true">
              •
            </span>
            <h2
              dir={isArabic ? 'rtl' : 'ltr'}
              title={title}
              className="font-title text-title-md tz-ink clamp-1 min-w-0"
            >
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-4 min-w-0">
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className="font-body text-body-md tz-muted clamp-1 shrink-0"
            >
              {author}
            </p>
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <div
                role="progressbar"
                aria-label={`تقدم قراءة ${title}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                className="flex-1 h-1.5 rounded-full bg-surface-card border border-surface-container-high overflow-hidden"
              >
                <div
                  className="h-full rounded-full tz-teal-btn"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span
                dir="ltr"
                className="font-mono text-mono-badge tz-muted shrink-0"
              >
                {progress}%
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="tz-teal-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full font-label text-label-md shrink-0 shadow-sm transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
      >
        <AppIcon name="menu_book" size={20} />
        <span>متابعة القراءة</span>
      </button>
    </section>
  )
}

export default function LibraryDashboard() {
  const {
    filteredBooks,
    books,
    searchQuery,
    setSearchQuery,
    formatFilter,
    setFormatFilter,
    announce,
    openDetailsDrawer,
    openMoveModal,
    isSelectionMode,
  } = useLibrary()
  const navigate = useNavigate()

  const continueBook = useMemo(
    () => (searchQuery.trim() ? null : pickContinueReadingBook(books)),
    [books, searchQuery],
  )

  const gridBooks = useMemo(
    () =>
      continueBook
        ? filteredBooks.filter(
            (book) => String(book.id) !== String(continueBook.id),
          )
        : filteredBooks,
    [continueBook, filteredBooks],
  )

  const activeSearch = searchQuery.trim()
  const hasActiveFormatFilter = formatFilter !== 'all'
  const hasNoResults = books.length > 0 && filteredBooks.length === 0

  function handleContinue(book) {
    const title = formatBookTitle(book.title) || 'كتاب بلا عنوان'
    announce(`متابعة قراءة كتاب «${title}».`)
    navigate(`/reader/${encodeURIComponent(book.id)}`)
  }

  function handleResetResults() {
    setSearchQuery('')
    if (hasActiveFormatFilter) setFormatFilter('all')
    announce(
      activeSearch && hasActiveFormatFilter
        ? 'تم مسح البحث وإلغاء تصفية الصيغة وعرض جميع الكتب.'
        : hasActiveFormatFilter
          ? 'تم إلغاء تصفية الصيغة وعرض جميع الكتب.'
          : 'تم مسح البحث وعرض جميع الكتب.',
    )
  }

  return (
    <>
      <a
        href="#tz-main-canvas"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:inline-flex focus:items-center focus:justify-center focus:min-h-[48px] focus:min-w-[48px] focus:px-4 focus:py-2 tz-teal-btn focus:rounded-md focus:font-label focus:text-label-md focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى شبكة الكتب
      </a>

      <main
        id="tz-main-canvas"
        className="flex-1 px-8 py-5 flex flex-col gap-5"
      >
        {continueBook ? (
          <ContinueReadingCard
            book={continueBook}
            onContinue={() => handleContinue(continueBook)}
          />
        ) : null}

        <h1
          id="all-books-heading"
          className="font-headline text-headline-lg font-bold tz-ink"
        >
          جميع الكتب ({filteredBooks.length})
        </h1>

        <section
          id="tz-book-grid"
          dir="rtl"
          aria-labelledby="all-books-heading"
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-6 items-stretch ${
            isSelectionMode ? 'tz-selection-active' : ''
          }`}
        >
          {gridBooks.map((book, index) => (
            <BookCard
              key={book.id}
              book={book}
              priority={index === 0}
              onDetails={openDetailsDrawer}
              onMove={openMoveModal}
            />
          ))}
        </section>

        {hasNoResults ? (
          <div className="tz-book-card p-8 max-w-xl mx-auto text-center flex flex-col items-center gap-4">
            <AppIcon name="search_off" size={48} className="tz-muted" />
            <h3 className="font-title text-title-md tz-ink">
              لم يتم العثور على كتب مطابقة
            </h3>
            <p className="font-body text-body-md tz-muted">
              {activeSearch
                ? `لا توجد نتائج مطابقة لـ «${activeSearch}». جرّب عبارة بحث أخرى.`
                : hasActiveFormatFilter
                  ? `لا توجد كتب بصيغة ${formatFilter} في المكتبة.`
                  : 'لم يتم العثور على كتب مطابقة.'}
            </p>
            <button
              type="button"
              onClick={handleResetResults}
              className="tz-teal-btn inline-flex items-center justify-center min-h-[48px] px-5 rounded-full font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              عرض جميع الكتب
            </button>
          </div>
        ) : null}

        {books.length === 0 ? (
          <div className="tz-book-card p-8 max-w-xl mx-auto text-center flex flex-col items-center gap-4">
            <AppIcon name="library_books" size={48} className="tz-muted" />
            <h3 className="font-title text-title-md tz-ink">
              مكتبتك فارغة حاليًا
            </h3>
            <p className="font-body text-body-md tz-muted">
              ابدأ بفحص مجلدات الحاسوب لإضافة كتبك الإلكترونية بصيغتي EPUB و PDF.
            </p>
          </div>
        ) : null}
      </main>
    </>
  )
}
