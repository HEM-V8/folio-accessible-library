import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLibrary } from '../context/LibraryContext'
import { fetchBookContent, updateProgress } from '../services/api'

const BOOK_CONTENT = {
  ar: {
    dir: 'rtl',
    lang: 'ar',
    fontClass: 'font-reading-ar',
    alignClass: 'text-right',
    badgeText: '[AR] RTL — Amiri',
    badgeClasses: 'bg-badge-ar-bg text-badge-ar-text border-badge-ar-border',
    ttsText: 'استمع بالعربية',
    ttsLang: 'ar-SA',
    meta: 'يد الظلام اليسرى — أورسولا ك. لي غوين',
    chapter: 'الفصل الأول: موكب في إيرهنرانغ',
    paragraphs: [
      'سأروي حكايتي كما لو كنت أقف على عتبة فصل الشتاء الطويل، حين تكسو الثلوج البيضاء أسطح مدينة إيرهنرانغ الحجرية وتصمت الرياح الباردة فوق الميناء القديم. لم يكن وصولي إلى هذا العالم سهلاً، فقد استغرق الأمر شهورًا من التأمل والإنصات قبل أن أبدأ بفهم إيقاع الحياة هنا.',
      'في صباح ذلك اليوم الصافي، تجمّع الناس على طول الجسر العتيق المطل على الخليج المتجمد. كانت الأعلام المنسوجة بألوان هادئة ترفرف ببطء في الهواء النقي، بينما تعالت أصوات الأبواق النحاسية لتعلن بداية الاحتفال السنوي الذي ينتظره الجميع بصبر ووقار.',
      'توقفتُ قليلًا لأتأمل الوجوه من حولي؛ كان الهدوء يغمر المكان رغم كثرة الحضور، وكأن كل فرد يعرف دوره تمامًا دون عجلة أو صخب. أدركتُ حينها أن الصبر ليس مجرد فضيلة في هذا الكوكب، بل هو أسلوب حياة يربط بين السكان وطبيعة أرضهم القاسية.',
    ],
    prevLabel: 'الصفحة السابقة',
    nextLabel: 'الصفحة التالية',
    prevArrow: 'arrow_forward',
    nextArrow: 'arrow_back',
    pagePrefix: 'صفحة ',
    pageOf: ' من ',
  },
  fr: {
    dir: 'ltr',
    lang: 'fr',
    fontClass: 'font-reading-latin',
    alignClass: 'text-left',
    badgeText: '[FR] LTR — Merriweather',
    badgeClasses: 'bg-badge-latin-bg text-badge-latin-text border-badge-latin-border',
    ttsText: 'Écouter en français',
    ttsLang: 'fr-FR',
    meta: 'La Main gauche de la nuit — Ursula K. Le Guin',
    chapter: 'Chapitre 1 : Une parade à Erhenrang',
    paragraphs: [
      'Je vais faire mon rapport comme si je me tenais sur le seuil du long hiver, alors que la neige blanche recouvre les toits de pierre d’Erhenrang et que le vent glacé s’apaise au-dessus du vieux port. Mon arrivée sur ce monde ne fut pas simple ; il me fallut des mois d’écoute avant d’en saisir le rythme.',
      'En ce matin limpide, la foule s’était rassemblée le long du pont ancien qui domine la baie gelée. Des bannières tissées aux teintes calmes flottaient lentement dans l’air pur, tandis que les trompettes de cuivre annonçaient l’ouverture de la cérémonie annuelle.',
      'Je m’arrêtai un instant pour observer les visages autour de moi ; une sérénité profonde régnait malgré l’affluence, comme si chacun connaissait exactement sa place sans hâte ni tumulte.',
    ],
    prevLabel: 'Page précédente',
    nextLabel: 'Page suivante',
    prevArrow: 'arrow_back',
    nextArrow: 'arrow_forward',
    pagePrefix: 'Page ',
    pageOf: ' sur ',
  },
  en: {
    dir: 'ltr',
    lang: 'en',
    fontClass: 'font-reading-latin',
    alignClass: 'text-left',
    badgeText: '[EN] LTR — Merriweather',
    badgeClasses: 'bg-badge-latin-bg text-badge-latin-text border-badge-latin-border',
    ttsText: 'Listen in English',
    ttsLang: 'en-US',
    meta: 'The Left Hand of Darkness — Ursula K. Le Guin',
    chapter: 'Chapter 1: A Parade in Erhenrang',
    paragraphs: [
      'I shall make my report as if I stood at the threshold of the long winter, when white snow settles across the stone rooftops of Erhenrang and the cold wind grows quiet above the old harbor. My arrival on this world was never simple; it took months of patient listening before I understood its rhythm.',
      'On that crisp morning, crowds gathered along the ancient bridge overlooking the frozen bay. Woven banners in calm colors drifted slowly in the clear air while brass horns announced the beginning of the yearly ceremony.',
      'I paused for a moment to watch the faces around me; a deep stillness filled the square despite the numbers, as though every person knew their part without haste or noise.',
    ],
    prevLabel: 'Previous Page',
    nextLabel: 'Next Page',
    prevArrow: 'arrow_back',
    nextArrow: 'arrow_forward',
    pagePrefix: 'Page ',
    pageOf: ' of ',
  },
}

const SPEEDS = [
  { label: '0.75x', rate: 0.75 },
  { label: '1.0x', rate: 1 },
  { label: '1.25x', rate: 1.25 },
  { label: '1.5x', rate: 1.5 },
]

const LANGUAGES = [
  { key: 'ar', label: 'العربية (RTL)' },
  { key: 'fr', label: 'Français (LTR)' },
  { key: 'en', label: 'English (LTR)' },
]

function optionButtonClass(isActive) {
  return `flex-1 min-h-[48px] px-3 border-2 border-outline-strong rounded-sm font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    isActive ? 'bg-primary text-on-primary' : 'bg-surface-card text-on-surface'
  }`
}

export default function EbookReader() {
  const { id } = useParams()
  const { books, isLoading } = useLibrary()
  const book = books.find((item) => String(item.id) === String(id))

  if (!book) {
    return (
      <main className="min-h-screen bg-surface text-on-surface font-body flex items-center justify-center p-page-margin">
        <section className="max-w-lg w-full bg-surface-card border-2 border-outline-strong rounded-md p-gutter-xl flex flex-col items-center gap-gutter-md text-center">
          <span
            className="material-symbols-outlined text-primary"
            style={{ fontSize: '48px' }}
            aria-hidden="true"
          >
            {isLoading ? 'hourglass_top' : 'menu_book'}
          </span>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {isLoading ? 'جارٍ تحميل الكتاب...' : 'تعذّر العثور على الكتاب'}
          </h1>
          <p role="status" aria-live="polite" className="font-body text-body-lg text-on-surface-muted">
            {isLoading ? 'يرجى الانتظار لحظات.' : 'قد يكون الكتاب غير موجود في المكتبة.'}
          </p>
          {!isLoading ? (
            <Link
              to="/"
              className="inline-flex items-center justify-center min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              العودة إلى المكتبة
            </Link>
          ) : null}
        </section>
      </main>
    )
  }

  return <ReaderContent key={book.id} book={book} />
}

function ReaderContent({ book }) {
  const { announce } = useLibrary()
  const [currentLang, setCurrentLang] = useState(
    BOOK_CONTENT[book.language] ? book.language : 'ar',
  )
  const [currentPage, setCurrentPage] = useState(book.currentPage || 1)
  const [chapters, setChapters] = useState(null)
  const [tocOpen, setTocOpen] = useState(false)
  const [textPanelOpen, setTextPanelOpen] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speedIndex, setSpeedIndex] = useState(1)
  const [textSize, setTextSize] = useState('default')
  const [lineSpacing, setLineSpacing] = useState('normal')
  const [readerDyslexia, setReaderDyslexia] = useState(false)
  const [theme, setTheme] = useState('cream')
  const [liveMessage, setLiveMessage] = useState('')
  const speechRef = useRef(null)

  const activeLang = chapters
    ? BOOK_CONTENT[book.language]
      ? book.language
      : 'ar'
    : currentLang
  const cfg = BOOK_CONTENT[activeLang]
  const totalPages = chapters ? Math.max(1, chapters.length) : book.pages || 280
  const apiChapter = chapters
    ? chapters[Math.min(Math.max(currentPage - 1, 0), chapters.length - 1)]
    : null
  const chapterParagraphs = apiChapter?.text
    ? apiChapter.text
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
    : []
  const paragraphs =
    chapterParagraphs.length > 0 ? chapterParagraphs : cfg.paragraphs
  const chapterTitle = apiChapter?.title || cfg.chapter

  useEffect(() => {
    let cancelled = false
    async function loadContent() {
      try {
        const content = await fetchBookContent(book.id)
        if (cancelled || content.chapters.length === 0) return
        setChapters(content.chapters)
        setCurrentPage((prev) => Math.min(prev, content.chapters.length))
      } catch (error) {
        console.warn(
          '[reader] content unavailable, using preview text:',
          error.message,
        )
      }
    }
    loadContent()
    return () => {
      cancelled = true
    }
  }, [book.id])

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  function stopSpeech() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    speechRef.current = null
    setIsPlaying(false)
  }

  function handleLanguageChange(langKey) {
    stopSpeech()
    setCurrentLang(langKey)
    setLiveMessage(`${BOOK_CONTENT[langKey].ttsText} — ${BOOK_CONTENT[langKey].badgeText}`)
  }

  function handleTtsToggle() {
    if (!('speechSynthesis' in window)) {
      setLiveMessage('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      announce('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      return
    }
    if (isPlaying) {
      stopSpeech()
      setLiveMessage('تم إيقاف القراءة الصوتية مؤقتًا.')
      return
    }
    const utterance = new SpeechSynthesisUtterance(paragraphs.join(' '))
    utterance.lang = cfg.ttsLang
    utterance.rate = SPEEDS[speedIndex].rate
    utterance.onend = () => setIsPlaying(false)
    utterance.onerror = () => setIsPlaying(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    speechRef.current = utterance
    setIsPlaying(true)
    setLiveMessage(`${cfg.ttsText} (${SPEEDS[speedIndex].label})`)
  }

  function changeSpeed() {
    const next = (speedIndex + 1) % SPEEDS.length
    setSpeedIndex(next)
    setLiveMessage(`سرعة القراءة الصوتية: ${SPEEDS[next].label}`)
    if (isPlaying) {
      stopSpeech()
      const utterance = new SpeechSynthesisUtterance(paragraphs.join(' '))
      utterance.lang = cfg.ttsLang
      utterance.rate = SPEEDS[next].rate
      utterance.onend = () => setIsPlaying(false)
      window.speechSynthesis.speak(utterance)
      speechRef.current = utterance
      setIsPlaying(true)
    }
  }

  function goToPage(page) {
    const next = Math.max(1, Math.min(totalPages, page))
    setCurrentPage(next)
    const nextPercent = Math.round((next / totalPages) * 100)
    setLiveMessage(`${cfg.pagePrefix}${next}${cfg.pageOf}${totalPages} — ${nextPercent}%`)
    updateProgress(book.id, nextPercent)
  }

  function changePage(delta) {
    goToPage(currentPage + delta)
  }

  const tocItems = chapters
    ? chapters.map((chapter, index) => ({
        page: index + 1,
        label: chapter.title || `القسم ${index + 1}`,
      }))
    : [1, 2, 3].map((chapter) => ({
        page: chapter,
        label: `Chapter ${chapter} / الفصل ${chapter === 1 ? 'الأول' : chapter === 2 ? 'الثاني' : 'الثالث'}`,
      }))

  const percent = Math.round((currentPage / totalPages) * 100)
  const readerClasses = [
    'reader-page min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col',
    theme === 'sepia' ? 'theme-sepia' : '',
    theme === 'dark' ? 'theme-dark' : '',
    textSize === 'lg' ? 'reader-size-lg' : '',
    textSize === 'xl' ? 'reader-size-xl' : '',
    lineSpacing === 'relaxed' ? 'reader-spacing-relaxed' : '',
    readerDyslexia ? 'reader-dyslexia' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={readerClasses}>
      <a
        href="#reading-page"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى نص القراءة
      </a>

      <header className="reader-surface bg-surface-card border-b-2 border-outline-strong sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Link
                to={`/book/${book.id}`}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  arrow_forward
                </span>
                العودة إلى المكتبة
              </Link>

              <button
                type="button"
                aria-expanded={tocOpen}
                aria-controls="toc-panel"
                onClick={() => {
                  setTocOpen((prev) => !prev)
                  setTextPanelOpen(false)
                }}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  toc
                </span>
                فهرس المحتويات
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                aria-expanded={textPanelOpen}
                aria-controls="text-settings-panel"
                onClick={() => {
                  setTextPanelOpen((prev) => !prev)
                  setTocOpen(false)
                }}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  text_fields
                </span>
                إعدادات النص
              </button>

              <div className="flex items-center gap-gutter-xs" role="group" aria-label="التحكم في القراءة الصوتية">
                <button
                  type="button"
                  aria-pressed={isPlaying}
                  onClick={handleTtsToggle}
                  className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
                    {isPlaying ? 'pause' : 'volume_up'}
                  </span>
                  {isPlaying ? 'إيقاف مؤقت' : cfg.ttsText}
                </button>

                <button
                  type="button"
                  aria-label={`سرعة القراءة الصوتية: ${SPEEDS[speedIndex].label}`}
                  onClick={changeSpeed}
                  className="inline-flex items-center justify-center min-w-[64px] min-h-[52px] px-3 bg-primary-container hover:bg-surface-container text-on-primary-container border-2 border-outline-strong rounded-md font-mono text-mono-badge tabular-nums transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span dir="ltr">{SPEEDS[speedIndex].label}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-surface-container-high">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-md text-on-surface-muted reader-muted">
                اتجاه الكتاب واللغة المكتشفة:
              </span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-sm border font-mono text-mono-badge ${cfg.badgeClasses}`}
              >
                {cfg.badgeText}
              </span>
            </div>

            {chapters ? (
              <p className="font-label text-label-md text-on-surface-muted reader-muted">
                النص مستخرج من الملف الأصلي بلغته المكتشفة.
              </p>
            ) : (
              <nav aria-label="تبديل معاينة لغة الكتاب" className="flex flex-wrap items-center gap-gutter-xs">
                {LANGUAGES.map((language) => {
                  const isActive = currentLang === language.key
                  return (
                    <button
                      key={language.key}
                      type="button"
                      data-book-lang={language.key}
                      aria-pressed={isActive}
                      onClick={() => handleLanguageChange(language.key)}
                      className={`inline-flex items-center justify-center min-h-[48px] px-4 py-2 border-2 border-outline-strong rounded-full font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        language.key === 'ar' ? 'lang-ar' : 'font-ui-latin'
                      } ${isActive ? 'bg-primary text-on-primary' : 'bg-surface-card hover:bg-primary-container text-on-surface'}`}
                    >
                      {language.label}
                    </button>
                  )
                })}
              </nav>
            )}
          </div>
        </div>

        {tocOpen ? (
          <div
            id="toc-panel"
            className="max-w-[1360px] mx-auto px-page-margin pb-gutter-lg border-t border-surface-container-high pt-gutter-md"
          >
            <h2 className="font-title text-title-lg text-on-surface mb-gutter-sm">فصول الكتاب</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              {tocItems.map((item) => {
                const isActive = chapters
                  ? item.page === currentPage
                  : item.page === 1
                return (
                  <li key={item.page}>
                    <button
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        if (chapters) {
                          goToPage(item.page)
                        } else {
                          setLiveMessage(`تم الانتقال إلى الفصل ${item.page}.`)
                        }
                      }}
                      className={`w-full text-start min-h-[48px] px-gutter-md py-2 border-2 rounded-md font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        isActive
                          ? 'bg-primary-container text-on-primary-container border-primary'
                          : 'bg-surface-container hover:bg-primary-container text-on-surface border-outline-strong'
                      }`}
                    >
                      {item.label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}

        {textPanelOpen ? (
          <div
            id="text-settings-panel"
            className="max-w-[1360px] mx-auto px-page-margin pb-gutter-lg border-t border-surface-container-high pt-gutter-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">حجم الخط</span>
                <div className="flex items-center gap-gutter-xs">
                  {[
                    { key: 'default', label: 'عادي' },
                    { key: 'lg', label: 'كبير' },
                    { key: 'xl', label: 'ضخم' },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={textSize === option.key}
                      onClick={() => setTextSize(option.key)}
                      className={optionButtonClass(textSize === option.key)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">تباعد الأسطر</span>
                <div className="flex items-center gap-gutter-xs">
                  {[
                    { key: 'normal', label: 'مريح' },
                    { key: 'relaxed', label: 'واسع جدًا' },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={lineSpacing === option.key}
                      onClick={() => setLineSpacing(option.key)}
                      className={optionButtonClass(lineSpacing === option.key)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">خط عسر القراءة</span>
                <button
                  type="button"
                  aria-pressed={readerDyslexia}
                  onClick={() => setReaderDyslexia((prev) => !prev)}
                  className={optionButtonClass(readerDyslexia)}
                >
                  {readerDyslexia ? 'إيقاف التباعد الميسّر' : 'تفعيل التباعد الميسّر'}
                </button>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">سمة الصفحة</span>
                <div className="flex items-center gap-gutter-xs">
                  {[
                    { key: 'cream', label: 'كريمي' },
                    { key: 'sepia', label: 'دافئ' },
                    { key: 'dark', label: 'داكن' },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={theme === option.key}
                      onClick={() => setTheme(option.key)}
                      className={optionButtonClass(theme === option.key)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main
        id="reading-page"
        className="flex-1 w-full max-w-3xl mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-lg"
      >
        <article
          dir={cfg.dir}
          lang={cfg.lang}
          className={`reader-surface ${cfg.fontClass} ${cfg.alignClass} bg-surface-card border-2 border-surface-container-high rounded-md p-gutter-xl flex flex-col gap-gutter-lg`}
        >
          <header className="flex flex-col gap-gutter-xs pb-gutter-md border-b border-surface-container-high">
            <span className="reader-muted font-label text-label-md text-on-surface-muted">
              {book.title} — {book.author}
            </span>
            <h1 className="font-headline text-headline-lg text-on-surface">{chapterTitle}</h1>
          </header>

          <div className="reader-prose text-on-surface flex flex-col gap-gutter-md text-pretty">
            {paragraphs.map((paragraph, index) => (
              <p key={`${apiChapter?.id || activeLang}-${index}`}>{paragraph}</p>
            ))}
          </div>
        </article>

        <p role="status" aria-live="polite" className="sr-only">
          {liveMessage}
        </p>
      </main>

      <footer className="reader-surface bg-surface-card border-t-2 border-outline-strong sticky bottom-0 z-30">
        <div
          dir={cfg.dir}
          className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md"
        >
          <button
            type="button"
            onClick={() => changePage(-1)}
            disabled={currentPage <= 1}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-xl py-3 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
              {cfg.prevArrow}
            </span>
            {cfg.prevLabel}
          </button>

          <div className="flex-1 flex flex-col gap-gutter-xs px-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-md text-on-surface tabular-nums">
                {cfg.pagePrefix}
                {currentPage}
                {cfg.pageOf}
                {totalPages}
              </span>
              <span className="font-title text-title-md text-on-surface tabular-nums">{percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="تقدم القراءة"
              aria-valuenow={currentPage}
              aria-valuemin={1}
              aria-valuemax={totalPages}
              className="w-full h-5 bg-surface-container border-2 border-outline-strong rounded-full overflow-hidden p-0.5"
            >
              <div className="h-full bg-primary rounded-full" style={{ width: `${percent}%` }} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => changePage(1)}
            disabled={currentPage >= totalPages}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-xl py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong disabled:opacity-50"
          >
            {cfg.nextLabel}
            <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
              {cfg.nextArrow}
            </span>
          </button>
        </div>
      </footer>
    </div>
  )
}
