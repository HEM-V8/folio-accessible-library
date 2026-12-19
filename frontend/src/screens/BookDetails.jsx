import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLibrary } from '../context/LibraryContext'

const TTS_LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' }

export default function BookDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { books, isLoading } = useLibrary()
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
        <p className="font-body text-body-lg">جارٍ تحميل تفاصيل الكتاب...</p>
      </div>
    )
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-surface text-on-surface font-body flex flex-col items-center justify-center gap-gutter-md p-gutter-xl">
        <h1 className="font-display text-display-lg-mobile text-on-surface">
          لم يتم العثور على هذا الكتاب
        </h1>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg"
        >
          العودة إلى المكتبة
        </Link>
      </div>
    )
  }

  const isArabic = book.language === 'ar'
  const formatLabel = book.format === 'EPUB' ? 'EPUB (نص قابل لإعادة التدفق)' : 'PDF (تنسيق ثابت)'
  const progress = Math.min(100, Math.max(0, Number(book.progress) || 0))
  const currentPage = Number(book.currentPage) > 0 ? Number(book.currentPage) : 1
  const totalPages = Number(book.pages) > 0 ? Number(book.pages) : 1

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
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى تفاصيل الكتاب
      </a>

      <header className="bg-surface-card border-b-2 border-outline-strong sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                arrow_forward
              </span>
              العودة إلى المكتبة
            </Link>
            <span className="font-title text-title-lg text-on-surface-muted hidden sm:inline">
              تفاصيل الكتاب
            </span>
          </div>
          <span className="font-label text-label-md text-on-surface-muted">مكتبة فوليو المحلية</span>
        </div>
      </header>

      <main id="book-details-main" className="max-w-[1360px] mx-auto px-page-margin py-gutter-xl">
        <div className="bg-surface-card border-2 border-outline-strong rounded-xl p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-md aspect-[3/4] bg-surface-container rounded-lg overflow-hidden border-2 border-outline-strong">
              <img
                src={book.cover}
                alt={`غلاف كتاب ${book.title} للكاتب ${book.author}`}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            <header className="flex flex-col gap-gutter-sm pb-gutter-md border-b-2 border-surface-container-high">
              <div className="flex items-center gap-gutter-sm">
                <span className="inline-flex items-center px-3.5 py-1.5 rounded-sm bg-badge-epub-bg text-badge-epub-text border-2 border-primary font-mono text-mono-badge">
                  {book.format}
                </span>
                <span className="inline-flex items-center px-3.5 py-1.5 rounded-sm bg-badge-latin-bg text-badge-latin-text border-2 border-badge-latin-border font-mono text-mono-badge">
                  [{book.language.toUpperCase()}]
                </span>
              </div>
              <h1
                dir={isArabic ? 'rtl' : 'ltr'}
                className={`font-display text-display-lg text-on-surface text-balance ${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'}`}
              >
                {book.title}
              </h1>
            </header>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md bg-surface rounded-lg border-2 border-surface-container-high p-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-muted">المؤلف</dt>
                <dd
                  dir={isArabic ? 'rtl' : 'ltr'}
                  className={`font-title text-title-lg text-on-surface ${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'}`}
                >
                  {book.author}
                </dd>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-muted">سنة النشر</dt>
                <dd className="font-title text-title-lg text-on-surface tabular-nums">{book.year}</dd>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-muted">الصيغة</dt>
                <dd className="font-title text-title-lg text-on-surface">{formatLabel}</dd>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <dt className="font-label text-label-md text-on-surface-muted">حجم الملف</dt>
                <dd dir="ltr" className="font-title text-title-lg text-on-surface tabular-nums text-end">
                  {book.fileSize}
                </dd>
              </div>
            </dl>

            <p className="font-body text-body-lg text-on-surface-muted max-w-prose text-pretty">
              {book.description}
            </p>

            <section
              aria-label={`تقدم قراءة كتاب ${book.title}`}
              className="bg-surface rounded-lg border-2 border-surface-container-high p-gutter-lg flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface-muted">تقدم القراءة</span>
                  <span className="font-title text-title-md text-on-surface tabular-nums">
                    {progress > 0
                      ? `آخر موضع: الصفحة ${currentPage} من ${totalPages}`
                      : 'لم تبدأ القراءة بعد'}
                  </span>
                </div>
                <span className="font-mono text-mono-badge text-on-surface tabular-nums" dir="ltr">
                  {Math.round(progress)}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="نسبة تقدم القراءة"
                aria-valuenow={Math.round(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-5 bg-surface-container border-2 border-outline-strong rounded-full overflow-hidden p-0.5"
              >
                <div
                  className="h-full bg-primary rounded-full transition-[width] duration-state-change ease-state-change"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </section>

            {statusMessage ? (
              <div
                role="status"
                aria-live="polite"
                className="bg-primary-container text-on-primary-container border-2 border-primary rounded-md px-gutter-lg py-gutter-md flex items-center gap-gutter-sm"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  info
                </span>
                <p className="font-body text-body-lg">{statusMessage}</p>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-gutter-md pt-gutter-sm">
              <button
                type="button"
                onClick={() => navigate(`/reader/${book.id}`)}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-xl py-3.5 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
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
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg py-3.5 bg-primary-container hover:bg-surface-container text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  {isSpeaking ? 'pause_circle' : 'volume_up'}
                </span>
                {isSpeaking ? 'إيقاف القراءة الصوتية' : 'استمع / قراءة صوتية'}
              </button>

              <button
                type="button"
                onClick={() => setStatusMessage('وضع تعديل البيانات جاهز — اختر أي حقل لتحديثه.')}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg py-3.5 bg-surface-card hover:bg-surface-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  edit
                </span>
                تعديل البيانات
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
