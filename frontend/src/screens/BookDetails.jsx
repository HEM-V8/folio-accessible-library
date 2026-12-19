import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLibrary } from '../context/LibraryContext'

const TTS_LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' }

export default function BookDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { books, shelves, isLoading } = useLibrary()
  const [statusMessage, setStatusMessage] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)

  const book = books.find((item) => String(item.id) === String(id))

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  if (isLoading && !book) {
    return (
      <div className="min-h-screen bg-surface text-on-surface font-body flex items-center justify-center p-gutter-xl">
        <p className="font-body text-body-lg arch-ink">جارٍ تحميل تفاصيل الكتاب...</p>
      </div>
    )
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-surface text-on-surface font-body flex flex-col items-center justify-center gap-gutter-md p-gutter-xl">
        <h1 className="font-display text-display-lg-mobile arch-ink">
          لم يتم العثور على هذا الكتاب
        </h1>
        <Link
          to="/"
          className="arch-teal-btn inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg"
        >
          العودة إلى المكتبة
        </Link>
      </div>
    )
  }

  const isArabic = book.language === 'ar'
  const shelfName =
    shelves.find((shelf) => String(shelf.id) === String(book.shelfId))?.name || 'مكتبة فوليو'
  const progress = Math.min(100, Math.max(0, Number(book.progress) || 0))
  const currentPage = Number(book.currentPage) > 0 ? Number(book.currentPage) : 1
  const totalPages = Number(book.pages) > 0 ? Number(book.pages) : 1
  const languageBadge =
    book.language === 'ar'
      ? 'bg-badge-ar-bg text-badge-ar-text'
      : 'bg-badge-latin-bg text-badge-latin-text'

  function toggleReadAloud() {
    if (!('speechSynthesis' in window)) {
      setStatusMessage('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      return
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel()
      setIsSpeaking(false)
      setStatusMessage('تم إيقاف القراءة الصوتية مؤقتًا.')
      return
    }
    const utterance = new SpeechSynthesisUtterance(`${book.title}. ${book.description}`)
    utterance.lang = TTS_LANG[book.language] || 'ar-SA'
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => {
      setIsSpeaking(false)
      setStatusMessage('تعذّرت القراءة الصوتية لهذا الكتاب.')
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setIsSpeaking(true)
    setStatusMessage('بدأت القراءة الصوتية.')
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#book-details-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 arch-teal-btn focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى تفاصيل الكتاب
      </a>

      <header className="bg-surface/95 backdrop-blur border-b border-surface-container-high sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
          <Link
            to="/"
            className="arch-outline-btn inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-5 py-2 rounded-full font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
              arrow_forward
            </span>
            العودة إلى المكتبة
          </Link>

          <nav
            aria-label="مسار الكتاب"
            className="hidden sm:flex items-center gap-2 font-body text-body-md arch-ink-muted"
          >
            <span>مكتبة فوليو</span>
            <span aria-hidden="true">/</span>
            <span>{shelfName}</span>
            <span aria-hidden="true">/</span>
            <span className="arch-ink font-semibold">{book.title}</span>
          </nav>
        </div>
      </header>

      <main id="book-details-main" className="max-w-[1360px] mx-auto px-page-margin py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 flex justify-center lg:justify-start">
            <div className="editorial-cover-frame">
              <img
                src={book.cover}
                alt={`غلاف كتاب ${book.title} للكاتب ${book.author}`}
                className="w-full h-full object-cover"
              />
              <div className="editorial-spine-shadow" aria-hidden="true" />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md text-primary">
                {shelfName} · {book.format === 'EPUB' ? 'كتاب إلكتروني' : 'مستند ثابت'}
              </span>
              <h1
                dir={isArabic ? 'rtl' : 'ltr'}
                className={`font-display text-display-lg arch-ink text-balance ${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'}`}
              >
                {book.title}
              </h1>
              <p
                dir={isArabic ? 'rtl' : 'ltr'}
                className={`font-title text-title-lg arch-ink-muted ${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'}`}
              >
                {book.author}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm" aria-label="بيانات الملف">
              <span
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-mono text-mono-badge ${languageBadge}`}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                  translate
                </span>
                [{book.language.toUpperCase()}]
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-container-high arch-ink font-mono text-mono-badge">
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                  book
                </span>
                {book.format}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-container-high arch-ink font-mono text-mono-badge tabular-nums">
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                  hard_drive
                </span>
                {book.fileSize}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-container-high arch-ink font-mono text-mono-badge tabular-nums">
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                  pages
                </span>
                {totalPages} صفحة
              </span>
              {book.year ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-container-high arch-ink font-mono text-mono-badge tabular-nums">
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                    calendar_month
                  </span>
                  {book.year}
                </span>
              ) : null}
            </div>

            <section aria-label={`تقدم قراءة كتاب ${book.title}`} className="flex flex-col gap-1 pt-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-md font-label text-label-md">
                <span className="arch-ink">
                  {progress > 0
                    ? `آخر موضع: الصفحة ${currentPage} من ${totalPages}`
                    : 'لم تبدأ القراءة بعد'}
                </span>
                <span className="font-mono text-mono-badge text-primary tabular-nums" dir="ltr">
                  {Math.round(progress)}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="نسبة تقدم القراءة"
                aria-valuenow={Math.round(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="arch-progress-track w-full h-2.5 rounded-full overflow-hidden"
              >
                <div
                  className="arch-progress-fill h-full rounded-full transition-[width] duration-state-change ease-state-change"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </section>

            {statusMessage ? (
              <div
                role="status"
                aria-live="polite"
                className="bg-primary-container text-on-primary-container border border-primary/30 rounded-md px-gutter-lg py-gutter-md flex items-center gap-gutter-sm"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  info
                </span>
                <p className="font-body text-body-lg">{statusMessage}</p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
              <button
                type="button"
                onClick={() => navigate(`/reader/${book.id}`)}
                className="arch-teal-btn inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  menu_book
                </span>
                {progress > 0 ? 'متابعة القراءة' : 'اقرأ الآن'}
              </button>

              <button
                type="button"
                aria-pressed={isSpeaking}
                onClick={toggleReadAloud}
                className="arch-tinted-btn inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  {isSpeaking ? 'pause_circle' : 'volume_up'}
                </span>
                {isSpeaking ? 'إيقاف الاستماع الصوتي' : 'استماع صوتي (TTS)'}
              </button>

              <button
                type="button"
                onClick={() => setStatusMessage('وضع تعديل البيانات جاهز — اختر أي حقل لتحديثه.')}
                className="arch-outline-btn inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  edit
                </span>
                تعديل البيانات
              </button>
            </div>

            <section
              aria-labelledby="synopsis-heading"
              className="pt-gutter-lg mt-gutter-xs border-t border-surface-container-high flex flex-col gap-gutter-sm"
            >
              <h2 id="synopsis-heading" className="font-headline text-title-md arch-ink">
                نبذة عن الكتاب
              </h2>
              <p className="font-body text-body-lg arch-ink-muted max-w-prose text-pretty">
                {book.description || 'لا يوجد وصف متاح لهذا الكتاب بعد. يمكنك تعديل البيانات لإضافة نبذة عنه.'}
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}
