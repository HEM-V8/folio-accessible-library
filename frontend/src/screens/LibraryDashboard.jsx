import BookCard from '../components/BookCard'
import { useLibrary } from '../context/LibraryContext'

export default function LibraryDashboard() {
  const {
    filteredBooks,
    books,
    searchQuery,
    setSearchQuery,
    announce,
    openDetailsDrawer,
    openMoveModal,
  } = useLibrary()

  const isEmptySearch = books.length > 0 && filteredBooks.length === 0

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#library-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 arch-teal-btn focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى مكتبة الكتب
      </a>

      <main id="library-main" className="max-w-[1360px] mx-auto px-page-margin py-gutter-xl">
        <h2 className="sr-only">مجموعة الكتب الإلكترونية متعددة اللغات</h2>

        {filteredBooks.length > 0 ? (
          <section
            id="book-collection"
            aria-label="شبكة الكتب"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch"
          >
            {filteredBooks.map((book, index) => (
              <BookCard
                key={book.id}
                book={book}
                priority={index < 4}
                onDetails={openDetailsDrawer}
                onMove={openMoveModal}
              />
            ))}
          </section>
        ) : null}

        {isEmptySearch ? (
          <div className="hc-card arch-card bg-surface-card rounded-md p-gutter-xl text-center max-w-xl mx-auto mt-gutter-xl flex flex-col items-center gap-gutter-md">
            <span
              className="material-symbols-outlined arch-ink-muted hc-text-muted"
              style={{ fontSize: '48px' }}
              aria-hidden="true"
            >
              search_off
            </span>
            <h3 className="font-title text-title-lg arch-ink hc-text-muted">
              لم يتم العثور على كتب مطابقة
            </h3>
            <p className="font-body text-body-md arch-ink-muted hc-text-muted">
              {searchQuery.trim()
                ? `لا توجد نتائج مطابقة لـ «${searchQuery.trim()}». جرّب عبارة بحث أخرى.`
                : 'لم يتم العثور على كتب مطابقة.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                announce('تم مسح البحث وعرض جميع الكتب.')
              }}
              className="hc-primary-btn arch-teal-btn inline-flex items-center justify-center min-h-[48px] px-gutter-lg py-2 rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              عرض جميع الكتب
            </button>
          </div>
        ) : null}

        {books.length === 0 ? (
          <div className="hc-card arch-card bg-surface-card rounded-md p-gutter-xl text-center max-w-xl mx-auto mt-gutter-xl flex flex-col items-center gap-gutter-md">
            <span
              className="material-symbols-outlined arch-ink-muted hc-text-muted"
              style={{ fontSize: '48px' }}
              aria-hidden="true"
            >
              library_books
            </span>
            <h3 className="font-title text-title-lg arch-ink hc-text-muted">
              مكتبتك فارغة حاليًا
            </h3>
            <p className="font-body text-body-md arch-ink-muted hc-text-muted">
              ابدأ بفحص مجلدات الحاسوب لإضافة كتبك الإلكترونية بصيغتي EPUB و PDF.
            </p>
          </div>
        ) : null}
      </main>
    </div>
  )
}
