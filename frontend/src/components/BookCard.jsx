import { useNavigate } from 'react-router-dom'
import { useLibrary } from '../context/LibraryContext'

const LANGUAGE_BADGES = {
  ar: 'bg-badge-ar-bg text-badge-ar-text border-badge-ar-border',
  fr: 'bg-badge-latin-bg text-badge-latin-text border-badge-latin-border',
  en: 'bg-badge-latin-bg text-badge-latin-text border-badge-latin-border',
}

const FORMAT_BADGES = {
  EPUB: 'bg-badge-epub-bg text-badge-epub-text border-primary',
  PDF: 'bg-badge-pdf-bg text-badge-pdf-text border-outline-strong',
}

export default function BookCard({ book, forceGrid = false }) {
  const navigate = useNavigate()
  const { viewMode, openMoveModal } = useLibrary()
  const isArabic = book.language === 'ar'
  const dir = isArabic ? 'rtl' : 'ltr'
  const isList = !forceGrid && viewMode === 'list'
  const progress = Math.min(100, Math.max(0, Number(book.progress) || 0))
  const currentPage = Number(book.currentPage) > 0 ? Number(book.currentPage) : 1
  const totalPages = Number(book.pages) > 0 ? Number(book.pages) : 1

  return (
    <article
      data-lang={book.language}
      data-title={book.title}
      data-author={book.author}
      data-format={book.format}
      className={`book-card hc-card h-full bg-surface-card border-2 border-surface-container-high hover:border-outline-strong rounded-md p-gutter-lg flex ${
        isList ? 'flex-col lg:flex-row lg:items-center' : 'flex-col justify-between'
      } gap-gutter-md transition-colors duration-state-change ease-state-change`}
    >
      <div
        className={`book-card-body flex gap-gutter-md ${
          isList ? 'flex-col lg:flex-row lg:items-center lg:flex-1' : 'flex-col'
        }`}
      >
        <div
          className={`book-cover-wrap bg-surface-container rounded-md overflow-hidden border border-surface-container-high ${
            isList ? 'w-full lg:w-24 lg:shrink-0 aspect-[3/4]' : 'w-full aspect-[3/4]'
          }`}
        >
          <img
            src={book.cover}
            alt={`غلاف كتاب ${book.title}${isArabic ? '' : ` للكاتب ${book.author}`}`}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        </div>
        <header dir={dir} className={`${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'} flex flex-col gap-gutter-xs`}>
          <div className="flex items-center justify-between gap-gutter-sm">
            <span
              className={`hc-badge inline-flex items-center px-3 py-1 rounded-sm border font-mono text-mono-badge ${LANGUAGE_BADGES[book.language]}`}
            >
              [{book.language.toUpperCase()}]
            </span>
            <span
              className={`hc-badge inline-flex items-center px-3 py-1 rounded-sm border font-mono text-mono-badge ${FORMAT_BADGES[book.format] || FORMAT_BADGES.EPUB}`}
            >
              {book.format}
            </span>
          </div>
          <h3
            className={`scalable-title text-on-surface hc-text-muted text-balance ${
              isArabic ? 'font-title text-title-lg' : 'text-latin-title'
            }`}
          >
            {book.title}
          </h3>
          <p
            className={`scalable-body text-on-surface-muted hc-text-muted ${
              isArabic ? 'font-body text-body-md' : 'text-latin-body'
            }`}
          >
            {book.author}
          </p>
        </header>
      </div>
      <footer
        className={`book-card-footer pt-gutter-xs flex flex-col gap-gutter-sm ${
          isList ? 'lg:w-48 lg:shrink-0' : ''
        }`}
      >
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface-muted">
              {progress > 0 ? `الصفحة ${currentPage} من ${totalPages}` : 'لم تبدأ القراءة'}
            </span>
            <span className="font-mono text-mono-badge text-on-surface tabular-nums" dir="ltr">
              {Math.round(progress)}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`تقدم قراءة كتاب ${book.title}`}
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-4 bg-surface-container border-2 border-outline-strong rounded-full overflow-hidden p-0.5"
          >
            <div
              className="h-full bg-primary rounded-full transition-[width] duration-state-change ease-state-change"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/book/${book.id}`)}
          className="open-book-btn hc-primary-btn w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-md py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
            menu_book
          </span>
          فتح الكتاب
        </button>
        <button
          type="button"
          onClick={() => openMoveModal(book)}
          className="hc-control-btn w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-md py-2 bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
            drive_file_move
          </span>
          نقل إلى رف
        </button>
      </footer>
    </article>
  )
}
