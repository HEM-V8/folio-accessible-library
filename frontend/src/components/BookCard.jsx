import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLibrary } from '../context/LibraryContext'

export default function BookCard({ book, onMove, onDetails, priority = false }) {
  const navigate = useNavigate()
  const { announce } = useLibrary()
  const [imageFailed, setImageFailed] = useState(false)

  const progress =
    book.progress > 0 ? Math.min(100, Math.max(0, Number(book.progress))) : 0
  const isRtl = book.language === 'ar'
  const showCover = Boolean(book.cover) && !imageFailed
  const title = book.title || 'كتاب بلا عنوان'
  const author = book.author || 'مؤلف غير معروف'

  function openReader() {
    announce(`جارٍ فتح كتاب «${title}» في القارئ.`)
    navigate(`/reader/${encodeURIComponent(book.id)}`)
  }

  return (
    <article className="arch-grid-card h-full bg-surface-card rounded-md border border-surface-container-high shadow-[0_2px_6px_rgba(30,41,59,0.05)] hover:shadow-[0_16px_26px_rgba(30,41,59,0.11)] transition-all duration-state-change ease-state-change overflow-hidden flex flex-col group">
      <div className="relative aspect-[2/3] overflow-hidden bg-arch-oak-light">
        <button
          type="button"
          onClick={openReader}
          aria-label={`اقرأ «${title}»${author ? ` للمؤلف ${author}` : ''} — ${progress}% مكتمل`}
          className="block w-full h-full text-right focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-primary"
        >
          {showCover ? (
            <img
              src={book.cover}
              alt={`غلاف كتاب ${title}`}
              loading="lazy"
              decoding="async"
              fetchPriority={priority ? 'high' : undefined}
              onError={() => setImageFailed(true)}
              className="archive-photo w-full h-full object-cover"
            />
          ) : (
            <span
              className="archive-photo w-full h-full flex flex-col items-center justify-center text-center p-3 bg-gradient-to-br from-arch-oak-light via-surface-container-low to-arch-oak-light"
              aria-hidden="true"
            >
              <span className="font-headline text-display-sm text-secondary/70">
                {title.trim().charAt(0)}
              </span>
              <span className="font-label text-label-sm arch-ink-muted mt-1">
                {book.format}
              </span>
            </span>
          )}
        </button>

        <span className="absolute top-2 right-2 inline-flex items-center px-2 py-0.5 rounded-full bg-surface-card/95 arch-ink font-label text-label-sm border border-surface-container-high pointer-events-none">
          {book.format}
        </span>

        {progress > 0 ? (
          <span className="absolute bottom-0 right-0 left-0 h-1.5 bg-black/40 pointer-events-none">
            <span
              className="block h-full bg-arch-teal"
              style={{ width: `${progress}%` }}
            />
          </span>
        ) : null}

        <button
          type="button"
          aria-label={`خيارات كتاب ${title}`}
          aria-haspopup="dialog"
          onClick={() => onDetails?.(book)}
          className="arch-more-btn absolute top-2 left-2 min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center bg-surface-card/95 arch-ink hover:bg-primary hover:text-on-primary transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
            more_horiz
          </span>
        </button>
      </div>

      <div className="p-3 pt-2.5 flex flex-col flex-1 gap-1">
        <h3
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`font-title text-title-sm arch-ink leading-snug line-clamp-2 ${
            isRtl ? 'lang-ar' : 'lang-latin'
          }`}
        >
          {title}
        </h3>
        <p
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`font-body text-label-sm arch-ink-muted truncate ${
            isRtl ? 'lang-ar' : 'lang-latin'
          }`}
        >
          {author}
        </p>

        <div className="mt-auto pt-2 flex items-center justify-between gap-2">
          <span className="font-mono text-mono-badge arch-ink-muted tabular-nums">
            {progress}%
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openReader}
              aria-label={`اقرأ ${title}`}
              className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full text-primary hover:bg-primary-container transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                menu_book
              </span>
            </button>
            <button
              type="button"
              onClick={() => onMove?.(book)}
              aria-label={`نقل «${title}» إلى رف`}
              className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full arch-ink-muted hover:bg-surface-container hover:text-primary transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                swap_horiz
              </span>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
