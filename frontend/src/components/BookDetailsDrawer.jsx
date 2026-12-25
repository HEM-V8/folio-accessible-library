import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'
import { formatBookTitle } from '../utils/bookTitle'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const LANGUAGE_LABELS = {
  ar: 'العربية',
  fr: 'الفرنسية',
  en: 'الإنجليزية',
}

const TTS_LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' }

const fieldClass =
  'w-full min-h-[48px] rounded-sm border border-surface-container-high bg-surface-card px-3 py-2 arch-ink font-body text-body-md focus:outline focus:outline-4 focus:outline-primary focus:outline-offset-1'

const labelClass = 'font-label text-label-md arch-ink-muted lang-ar'

function clampProgress(value) {
  return Math.min(100, Math.max(0, Number(value) || 0))
}

export default function BookDetailsDrawer() {
  const {
    detailsBook,
    closeDetailsDrawer,
    openMoveModal,
    openRemoveConfirm,
    updateBookMetadata,
    announce,
  } = useLibrary()

  if (!detailsBook) return null

  return (
    <DrawerPanel
      key={detailsBook.id}
      book={detailsBook}
      closeDetailsDrawer={closeDetailsDrawer}
      openMoveModal={openMoveModal}
      openRemoveConfirm={openRemoveConfirm}
      updateBookMetadata={updateBookMetadata}
      announce={announce}
    />
  )
}

function DrawerPanel({
  book,
  closeDetailsDrawer,
  openMoveModal,
  openRemoveConfirm,
  updateBookMetadata,
  announce,
}) {
  const navigate = useNavigate()
  const [imageFailed, setImageFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [form, setForm] = useState(() => ({
    title: formatBookTitle(book.title) || '',
    author: book.author || '',
    language: book.language || 'ar',
    year: book.year ?? '',
    isbn: book.isbn || '',
    description: book.description || '',
  }))
  const panelRef = useRef(null)
  const closeRef = useRef(null)
  const titleInputRef = useRef(null)
  const restoreFocusOnCloseRef = useRef(true)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousFocus = document.activeElement
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0)

    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      if (
        restoreFocusOnCloseRef.current &&
        previousFocus instanceof HTMLElement
      ) {
        previousFocus.focus()
      }
    }
  }, [])

  useKeyboardNavigation({
    onClose: closeDetailsDrawer,
    trapFocusRef: panelRef,
  })

  useEffect(() => {
    if (editing) titleInputRef.current?.focus()
  }, [editing])

  const title = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const author = book.author || 'مؤلف غير معروف'
  const isRtl = book.language === 'ar'
  const progress = clampProgress(book.progress)
  const totalPages = Number(book.pages) > 0 ? Number(book.pages) : 1
  const currentPage = Math.min(
    totalPages,
    Math.max(1, Number(book.currentPage) || 1),
  )
  const languageLabel = LANGUAGE_LABELS[book.language] || book.language || 'غير محددة'
  const showCover = Boolean(book.cover) && !imageFailed

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function handleRequestClose() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    closeDetailsDrawer()
  }

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget) handleRequestClose()
  }

  function handleRead() {
    if (isSpeaking && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    handleRequestClose()
    navigate(`/reader/${encodeURIComponent(book.id)}`)
  }

  function handleMove() {
    if (isSpeaking && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    restoreFocusOnCloseRef.current = false
    closeDetailsDrawer()
    openMoveModal(book)
  }

  function handleRemove() {
    if (isSpeaking && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    closeDetailsDrawer()
    openRemoveConfirm(book)
  }

  function toggleListen() {
    if (!('speechSynthesis' in window)) {
      setStatusMessage('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      announce('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      return
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel()
      setIsSpeaking(false)
      setStatusMessage('تم إيقاف القراءة الصوتية مؤقتًا.')
      return
    }
    const text = book.description
      ? `${title}. ${book.description}`
      : title
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = TTS_LANG[book.language] || 'ar-SA'
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => {
      setIsSpeaking(false)
      setStatusMessage('تعذّرت القراءة الصوتية لهذا الكتاب.')
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setIsSpeaking(true)
    setStatusMessage('بدأت القراءة الصوتية لوصف الكتاب.')
  }

  async function handleSave(event) {
    event.preventDefault()
    const titleValue = form.title.trim()
    if (!titleValue) {
      setStatusMessage('عنوان الكتاب مطلوب.')
      titleInputRef.current?.focus()
      return
    }
    const yearValue = form.year === '' ? null : Number(form.year)
    if (yearValue !== null && (!Number.isInteger(yearValue) || yearValue < 0 || yearValue > 3000)) {
      setStatusMessage('سنة النشر يجب أن تكون سنة صحيحة.')
      return
    }
    setSaving(true)
    setStatusMessage('جارٍ حفظ بيانات الكتاب...')
    const updated = await updateBookMetadata(book.id, {
      title: titleValue,
      author: form.author.trim(),
      language: form.language,
      year: yearValue,
      isbn: form.isbn.trim(),
      description: form.description.trim(),
    })
    setSaving(false)
    if (updated) {
      setEditing(false)
      setStatusMessage('تم حفظ بيانات الكتاب.')
    } else {
      setStatusMessage('تعذّر حفظ بيانات الكتاب. حاول مرة أخرى.')
    }
  }

  return (
    <div className="fixed inset-0 z-50" dir="rtl">
      <div
        className="drawer-backdrop fixed inset-0 bg-on-surface/25 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={handleBackdropClick}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-book-title"
        style={{ backgroundColor: 'var(--color-arch-paper)' }}
        className="book-details-drawer fixed inset-y-0 end-0 z-50 w-[420px] max-w-full border-s border-surface-container-high shadow-[0_0_60px_-15px_rgba(30,41,59,0.18)] flex flex-col overflow-y-auto p-gutter-md sm:p-gutter-xl"
      >
        <header className="flex items-center justify-between gap-gutter-sm pb-gutter-md border-b border-surface-container-high">
          <button
            type="button"
            aria-pressed={editing}
            disabled={saving}
            onClick={() => {
              setStatusMessage('')
              setEditing((prev) => !prev)
            }}
            className="inline-flex items-center gap-1.5 min-h-[48px] px-3 rounded-sm arch-ink-muted hover:text-primary hover:bg-surface-container/70 font-label text-label-md lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary disabled:opacity-50"
          >
            <AppIcon name={editing ? 'close' : 'edit'} size={20} />
            <span>{editing ? 'إلغاء التعديل' : 'تعديل البيانات'}</span>
          </button>

          <button
            ref={closeRef}
            type="button"
            aria-label="إغلاق تفاصيل الكتاب"
            onClick={handleRequestClose}
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full arch-ink hover:bg-surface-container transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <AppIcon name="close" size={22} />
          </button>
        </header>

        {editing ? (
          <form onSubmit={handleSave} className="flex-1 flex flex-col gap-gutter-md py-gutter-lg">
            <h2 id="drawer-book-title" className="font-headline text-headline-lg font-bold arch-ink lang-ar">
              تعديل بيانات الكتاب
            </h2>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-book-title" className={labelClass}>
                عنوان الكتاب
              </label>
              <input
                ref={titleInputRef}
                id="edit-book-title"
                name="title"
                type="text"
                required
                value={form.title}
                onChange={handleChange}
                className={fieldClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-book-author" className={labelClass}>
                المؤلف
              </label>
              <input
                id="edit-book-author"
                name="author"
                type="text"
                value={form.author}
                onChange={handleChange}
                className={fieldClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-book-language" className={labelClass}>
                  اللغة
                </label>
                <select
                  id="edit-book-language"
                  name="language"
                  value={form.language}
                  onChange={handleChange}
                  className={fieldClass}
                >
                  <option value="ar">العربية (RTL)</option>
                  <option value="fr">الفرنسية (LTR)</option>
                  <option value="en">الإنجليزية (LTR)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-book-year" className={labelClass}>
                  سنة النشر
                </label>
                <input
                  id="edit-book-year"
                  name="year"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="3000"
                  value={form.year}
                  onChange={handleChange}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-book-isbn" className={labelClass}>
                ISBN
              </label>
              <input
                id="edit-book-isbn"
                name="isbn"
                type="text"
                dir="ltr"
                value={form.isbn}
                onChange={handleChange}
                className={fieldClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-book-description" className={labelClass}>
                الوصف
              </label>
              <textarea
                id="edit-book-description"
                name="description"
                rows="4"
                value={form.description}
                onChange={handleChange}
                className={`${fieldClass} min-h-[120px] resize-y`}
              />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="submit"
                disabled={saving}
                aria-busy={saving}
                className="arch-teal-btn min-h-[48px] px-4 rounded-md inline-flex items-center justify-center gap-2 font-label text-label-md lang-ar disabled:opacity-60 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                <AppIcon name="save" size={20} />
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setStatusMessage('')
                  setEditing(false)
                }}
                className="arch-outline-btn min-h-[48px] px-4 rounded-md inline-flex items-center justify-center gap-2 font-label text-label-md lang-ar disabled:opacity-60 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
              >
                إلغاء
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex-1 flex flex-col items-center justify-center gap-gutter-lg py-gutter-lg text-center">
              <div className="relative w-[168px] h-[252px] shrink-0">
                <div className="arch-cover-frame w-full h-full">
                  {showCover ? (
                    <img
                      src={book.cover}
                      alt={`غلاف كتاب ${title}`}
                      loading="lazy"
                      decoding="async"
                      onError={() => setImageFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full flex flex-col items-center justify-center bg-surface-container text-on-surface-muted" aria-hidden="true">
                      <span className="font-headline text-display-lg-mobile">
                        {title.trim().charAt(0)}
                      </span>
                      <span className="font-label text-label-md mt-1">{book.format}</span>
                    </span>
                  )}
                </div>
                <div className="arch-spine-crease" aria-hidden="true" />
              </div>

              <div className="flex flex-col items-center gap-1.5 w-full">
                <h2
                  id="drawer-book-title"
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`font-headline text-headline-lg font-bold arch-ink leading-snug ${
                    isRtl ? 'lang-ar' : 'lang-latin'
                  }`}
                >
                  {title}
                </h2>
                <p
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`font-body text-body-md arch-ink-muted ${
                    isRtl ? 'lang-ar' : 'lang-latin'
                  }`}
                >
                  {author}
                </p>
              </div>

              <div className="w-full flex flex-col gap-1.5">
                <div className="flex items-center justify-between font-mono text-mono-badge arch-ink-muted">
                  <span className="lang-ar">
                    صفحة {currentPage} من {totalPages}
                  </span>
                  <span className="tabular-nums">{progress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label={`تقدم القراءة ${progress} بالمئة`}
                  className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container font-mono text-mono-badge arch-ink-muted">
                  {book.format}
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container font-label text-label-md arch-ink-muted lang-ar">
                  {languageLabel}
                </span>
                <span dir="ltr" className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container font-mono text-mono-badge arch-ink-muted">
                  {book.fileSize}
                </span>
                {book.year ? (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container font-mono text-mono-badge arch-ink-muted">
                    {book.year}
                  </span>
                ) : null}
              </div>
            </div>

            <footer className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-surface-container-high">
              <button
                type="button"
                onClick={handleRead}
                className="arch-teal-btn w-full min-h-[48px] px-4 rounded-md inline-flex items-center justify-center gap-2 font-label text-label-md lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                <AppIcon name="menu_book" size={20} />
                <span>متابعة القراءة</span>
              </button>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  aria-pressed={isSpeaking}
                  onClick={toggleListen}
                  className="arch-outline-btn min-h-[48px] px-3 rounded-md inline-flex items-center justify-center gap-1.5 font-label text-label-md lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  <AppIcon name={isSpeaking ? 'stop_circle' : 'volume_up'} size={20} />
                  <span>{isSpeaking ? 'إيقاف الاستماع' : 'استماع صوتي'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleMove}
                  className="arch-outline-btn min-h-[48px] px-3 rounded-md inline-flex items-center justify-center gap-1.5 font-label text-label-md lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  <AppIcon name="drive_file_move" size={20} />
                  <span>نقل إلى رف</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleRemove}
                className="arch-outline-btn w-full min-h-[48px] px-4 rounded-md inline-flex items-center justify-center gap-2 font-label text-label-md lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
              >
                <AppIcon name="warning" size={20} />
                <span>إزالة من المكتبة</span>
              </button>
            </footer>
          </>
        )}

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {statusMessage}
        </div>
      </aside>
    </div>
  )
}
