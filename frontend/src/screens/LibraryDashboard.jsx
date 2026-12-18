import Navbar from '../components/Navbar'
import BookCard from '../components/BookCard'
import { useLibrary } from '../context/LibraryContext'

export default function LibraryDashboard() {
  const { filteredBooks, books, viewMode, setLanguageFilter, setSearchQuery, announce } =
    useLibrary()

  const isEmptySearch = books.length > 0 && filteredBooks.length === 0

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#library-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى مكتبة الكتب
      </a>

      <Navbar />

      <main id="library-main" className="max-w-[1360px] mx-auto px-page-margin py-gutter-xl">
        <h2 className="sr-only">مجموعة الكتب الإلكترونية متعددة اللغات</h2>

        {filteredBooks.length > 0 ? (
          <section
            id="book-collection"
            aria-label="مجموعة الكتب"
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch'
                : 'grid grid-cols-1 gap-gutter-md'
            }
          >
            {filteredBooks.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </section>
        ) : null}

        {isEmptySearch ? (
          <div className="hc-card bg-surface-card border-2 border-outline-strong rounded-md p-gutter-xl text-center max-w-xl mx-auto mt-gutter-xl flex flex-col items-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-on-surface hc-text-muted"
              style={{ fontSize: '48px' }}
              aria-hidden="true"
            >
              search_off
            </span>
            <h3 className="font-title text-title-lg text-on-surface hc-text-muted">
              لم يتم العثور على كتب مطابقة
            </h3>
            <p className="font-body text-body-md text-on-surface-muted hc-text-muted">
              جرّب البحث بعنوان آخر أو اختر «الكل» لعرض جميع الكتب.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setLanguageFilter('ALL')
                announce('تم عرض جميع الكتب.')
              }}
              className="hc-primary-btn inline-flex items-center justify-center min-h-[48px] px-gutter-lg py-2 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              عرض جميع الكتب
            </button>
          </div>
        ) : null}

        {books.length === 0 ? (
          <div className="hc-card bg-surface-card border-2 border-outline-strong rounded-md p-gutter-xl text-center max-w-xl mx-auto mt-gutter-xl flex flex-col items-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-on-surface hc-text-muted"
              style={{ fontSize: '48px' }}
              aria-hidden="true"
            >
              library_books
            </span>
            <h3 className="font-title text-title-lg text-on-surface hc-text-muted">
              مكتبتك فارغة حاليًا
            </h3>
            <p className="font-body text-body-md text-on-surface-muted hc-text-muted">
              ابدأ بفحص مجلدات الحاسوب لإضافة كتبك الإلكترونية بصيغتي EPUB و PDF.
            </p>
          </div>
        ) : null}
      </main>
    </div>
  )
}
