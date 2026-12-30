import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'
import { formatBookTitle } from '../utils/bookTitle'

export default function BookCard({ book, onMove, onDetails, priority = false }) {
  const navigate = useNavigate()
  const {
    announce,
    isBookSelected,
    toggleBookSelection,
    openRemoveConfirm,
    isSelectionMode,
    toggleFavorite,
  } = useLibrary()
  const [imageFailed, setImageFailed] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuContainerRef = useRef(null)
  const menuButtonRef = useRef(null)

  const progress =
    book.progress > 0 ? Math.min(100, Math.max(0, Number(book.progress))) : 0
  const isRtl = book.language === 'ar'
  const showCover = Boolean(book.cover) && !imageFailed
  const title = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const author = book.author || 'مؤلف غير معروف'
  const isSelected = isBookSelected(book.id)
  const isFavorite = Boolean(book.isFavorite)
  const showSelectionCheckbox = isSelectionMode || isSelected

  useEffect(() => {
    if (!isMenuOpen) return undefined
    function handlePointerDown(event) {
      if (!menuContainerRef.current?.contains(event.target)) {
        setIsMenuOpen(false)
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  useEffect(() => {
    if (!isMenuOpen) return undefined
    const firstItem = menuContainerRef.current?.querySelector('[role="menuitem"]')
    firstItem?.focus()
    return undefined
  }, [isMenuOpen])

  function openReader() {
    announce(`جارٍ فتح كتاب «${title}» في القارئ.`)
    navigate(`/reader/${encodeURIComponent(book.id)}`)
  }

  function handleToggleSelection() {
    toggleBookSelection(book.id)
    announce(
      isSelected
        ? `تم إلغاء تحديد كتاب «${title}».`
        : `تم تحديد كتاب «${title}».`,
    )
  }

  function handleDetailsClick() {
    setIsMenuOpen(false)
    onDetails?.(book)
  }

  function handleMoveClick() {
    setIsMenuOpen(false)
    onMove?.(book)
  }

  function handleRemoveClick() {
    setIsMenuOpen(false)
    openRemoveConfirm(book)
  }

  function handleMenuKeyDown(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const items = Array.from(
      menuContainerRef.current?.querySelectorAll('[role="menuitem"]') ?? [],
    )
    if (items.length === 0) return
    event.preventDefault()
    const currentIndex = items.indexOf(document.activeElement)
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex =
      (currentIndex + direction + items.length) % items.length
    items[nextIndex]?.focus()
  }

  return (
    <article
      className={`tz-book-card h-full p-3.5 flex flex-col justify-between gap-3 ${
        isSelected ? 'is-selected' : ''
      }`}
    >
      <div className="flex flex-col gap-3">
        <div className="relative w-full aspect-[2/3] rounded-md overflow-hidden bg-surface-container">
          <button
            type="button"
            onClick={openReader}
            aria-label={`اقرأ «${title}»${author ? ` للمؤلف ${author}` : ''} — ${progress}% مكتمل`}
            className="block w-full h-full focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-primary"
          >
            {showCover ? (
              <img
                src={book.cover}
                alt={`غلاف كتاب ${title}`}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={priority ? 'high' : undefined}
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span
                className="w-full h-full flex flex-col items-center justify-center text-center p-3 bg-surface-container"
                aria-hidden="true"
              >
                <span className="font-headline text-display-lg-mobile tz-muted">
                  {title.trim().charAt(0)}
                </span>
                <span className="font-label text-label-md tz-muted mt-1">
                  {book.format}
                </span>
              </span>
            )}
          </button>

          <span className="pointer-events-none absolute top-2.5 right-2.5 px-2 py-0.5 rounded-sm bg-surface-card/95 text-on-surface border border-surface-container-high font-mono text-mono-badge shadow-sm">
            {book.format}
          </span>

          {showSelectionCheckbox ? null : (
            <button
              type="button"
              aria-label={
                isFavorite
                  ? `إزالة ${title} من المفضلة`
                  : `إضافة ${title} إلى المفضلة`
              }
              aria-pressed={isFavorite}
              title={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
              onClick={() => toggleFavorite(book.id)}
              className="tz-fav-toggle absolute left-2 top-2 z-10 inline-flex h-10 w-10 min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full border border-surface-container-high bg-white/95 shadow-sm transition-transform after:absolute after:-inset-1 after:content-[''] hover:scale-105 focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
            >
              <AppIcon
                name="bookmark"
                size={20}
                fill={isFavorite ? 'currentColor' : 'none'}
                className={isFavorite ? 'text-[#D97706]' : 'text-[#475569]'}
              />
            </button>
          )}

          {showSelectionCheckbox ? (
            <label className="tz-card-check-wrap absolute left-1 top-1 z-20 w-12 h-12 min-w-[48px] min-h-[48px] flex items-center justify-center cursor-pointer">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={handleToggleSelection}
                aria-label={
                  isSelected
                    ? `إلغاء تحديد كتاب ${title}`
                    : `تحديد كتاب ${title}`
                }
                className="tz-card-checkbox w-5 h-5 rounded border-2 border-outline bg-surface-card text-primary accent-primary focus:ring-2 focus:ring-primary cursor-pointer shadow-sm"
              />
            </label>
          ) : null}
        </div>

        <div className="flex flex-col gap-1">
          <h2
            dir={isRtl ? 'rtl' : 'ltr'}
            className="font-title text-title-md tz-ink clamp-2"
          >
            <button
              type="button"
              onClick={openReader}
              className="text-start hover:text-primary transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm"
            >
              {title}
            </button>
          </h2>
          <p
            dir={isRtl ? 'rtl' : 'ltr'}
            className="font-body text-body-md tz-muted clamp-1"
          >
            {author}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
            <div
              className="h-full rounded-full tz-teal-btn"
              style={{ width: `${progress}%` }}
            />
          </div>
          {progress > 0 ? (
            <span className="font-mono text-mono-badge tz-muted">
              {progress}%
            </span>
          ) : null}
        </div>

        <div
          ref={menuContainerRef}
          className="relative pt-2 border-t border-surface-container-high flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={openReader}
            aria-label={`اقرأ ${title}`}
            className="group inline-flex items-center min-h-[48px] rounded-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center gap-1.5 h-10 px-2 rounded-md font-label text-label-md tz-teal-text group-hover:bg-surface-container transition-colors"
            >
              <AppIcon name="menu_book" size={18} />
              <span>قراءة</span>
            </span>
          </button>

          <button
            ref={menuButtonRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label={`خيارات كتاب ${title}`}
            onClick={() => setIsMenuOpen((open) => !open)}
            className="group inline-flex items-center justify-center w-12 h-12 min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full tz-muted group-hover:text-primary group-hover:bg-surface-container transition-colors"
            >
              <AppIcon name="more_horiz" size={20} />
            </span>
          </button>

          {isMenuOpen ? (
            <div
              role="menu"
              aria-label={`خيارات كتاب ${title}`}
              onKeyDown={handleMenuKeyDown}
              className="tz-card-menu absolute bottom-12 start-0 z-30 w-44 rounded-md bg-surface-card border border-surface-container-high shadow-lg p-1.5 flex flex-col gap-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleDetailsClick}
                className="tz-nav-item w-full flex items-center gap-2.5 px-3 min-h-[48px] font-label text-label-md text-start cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
              >
                <AppIcon name="info" size={18} />
                <span>تفاصيل</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleMoveClick}
                className="tz-nav-item w-full flex items-center gap-2.5 px-3 min-h-[48px] font-label text-label-md text-start cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
              >
                <AppIcon name="shelves" size={18} />
                <span>نقل إلى رف</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleRemoveClick}
                className="tz-danger-text w-full rounded-md flex items-center gap-2.5 px-3 min-h-[48px] font-label text-label-md text-start hover:bg-surface-container transition-colors cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
              >
                <AppIcon name="delete_outline" size={18} />
                <span>إزالة</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}
