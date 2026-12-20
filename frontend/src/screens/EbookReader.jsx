import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'
import { useLibrary } from '../context/LibraryContext'
import ReaderSidebar from '../components/ReaderSidebar'
import usePdfOutline from '../hooks/usePdfOutline'
import usePdfRenderer, { DEFAULT_PDF_ZOOM } from '../hooks/usePdfRenderer'
import useTextToSpeech from '../hooks/useTextToSpeech'
import { API_ORIGIN, fetchBookContent, getBookFileUrl } from '../services/api'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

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

const LANGUAGES = [
  { key: 'ar', label: 'العربية (RTL)' },
  { key: 'fr', label: 'Français (LTR)' },
  { key: 'en', label: 'English (LTR)' },
]

const MIN_ZOOM = 0.5
const MAX_ZOOM = 3.5
const ZOOM_STEP = 0.25

const TOPBAR_TOOL_CLASS =
  'kindle-tool-btn inline-flex items-center justify-center gap-1.5 min-w-[48px] min-h-[48px] px-2 sm:px-2.5 rounded-lg font-label text-label-md shrink-0 whitespace-nowrap focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

const ZOOM_CONTROL_CLASS =
  'kindle-tool-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] px-2 rounded-md font-mono text-title-md font-bold shrink-0 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-40 disabled:cursor-not-allowed'

const FIT_WIDTH_TOOL_CLASS =
  'kindle-tool-btn inline-flex items-center justify-center gap-1.5 min-h-[48px] px-2 sm:px-2.5 rounded-md font-label text-label-md shrink-0 whitespace-nowrap focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

const TOPBAR_LABEL_CLASS = 'hidden xl:inline whitespace-nowrap'

const HERITAGE_PAPER_BORDER = '#DFD7C8'
const HERITAGE_PAPER_BACKGROUND = '#FCFBF7'
const HERITAGE_DESK_BACKGROUND = '#EFECE4'
const HERITAGE_TOPBAR_BACKGROUND = '#F8F6F0'

function getHeritagePaperStyle(dir) {
  const isRtl = dir === 'rtl'
  const edgeDirection = isRtl ? -1 : 1
  const crease = isRtl
    ? 'inset -22px 0 30px -24px rgba(92, 74, 48, 0.24), inset -2px 0 4px rgba(255, 255, 255, 0.75)'
    : 'inset 22px 0 30px -24px rgba(92, 74, 48, 0.24), inset 2px 0 4px rgba(255, 255, 255, 0.75)'
  const stackedEdges = [
    `${edgeDirection * 5}px 5px 0 -1px #F5F1E6`,
    `${edgeDirection * 5}px 5px 0 0 #DDD5C5`,
    `${edgeDirection * 10}px 10px 0 -2px #ECE6D9`,
    `${edgeDirection * 10}px 10px 0 -1px #D5CCB9`,
  ].join(', ')

  return {
    backgroundColor: HERITAGE_PAPER_BACKGROUND,
    borderColor: HERITAGE_PAPER_BORDER,
    boxShadow: `${crease}, ${stackedEdges}, 0 24px 48px -16px rgba(30, 41, 59, 0.14)`,
  }
}

function absolutizeCoverUrls(doc) {
  const origin = API_ORIGIN.replace(/\/$/, '')
  doc.querySelectorAll('[src], [href], image').forEach((element) => {
    for (const attr of ['src', 'href', 'xlink:href']) {
      const value = element.getAttribute(attr)
      if (value && value.startsWith('/covers/')) {
        element.setAttribute(attr, `${origin}${value}`)
      }
    }
  })
}

function sanitizeReaderHtml(rawHtml) {
  if (!rawHtml) return ''
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html')
    doc
      .querySelectorAll(
        'script, style, iframe, object, embed, form, input, button, textarea, select, link, meta, base',
      )
      .forEach((node) => node.remove())
    doc.querySelectorAll('*').forEach((element) => {
      for (const attr of Array.from(element.attributes)) {
        const name = attr.name.toLowerCase()
        if (name.startsWith('on') || name === 'srcdoc' || name === 'srcset') {
          element.removeAttribute(attr.name)
          continue
        }
        if (
          (name === 'href' || name === 'src' || name === 'xlink:href') &&
          /^\s*javascript:/i.test(attr.value)
        ) {
          element.removeAttribute(attr.name)
        }
      }
      if (element.tagName === 'A') {
        const href = element.getAttribute('href')
        if (href && !href.startsWith('#')) element.removeAttribute('href')
      }
    })
    absolutizeCoverUrls(doc)
    return doc.body ? doc.body.innerHTML : ''
  } catch {
    return ''
  }
}

function clampPage(page, total) {
  const max = Math.max(1, Number(total) || 1)
  const value = Math.round(Number(page) || 1)
  return Math.min(max, Math.max(1, value))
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
              to="/shelves"
              className="inline-flex items-center justify-center min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              العودة إلى الأرفف
            </Link>
          ) : null}
        </section>
      </main>
    )
  }

  return <ReaderContent key={book.id} book={book} />
}

function ReaderContent({ book }) {
  const { announce, updateBookProgress } = useLibrary()
  const { highContrast } = useAccessibility()
  const isPdf = String(book.format || '').toUpperCase() === 'PDF'
  const savedLocation =
    book.lastLocation && typeof book.lastLocation === 'object'
      ? book.lastLocation
      : null
  const savedPage = useMemo(() => {
    const fromLocation = Number(savedLocation?.page)
    if (Number.isFinite(fromLocation) && fromLocation > 0) return Math.round(fromLocation)
    const fromProgress = Number(book.currentPage)
    return Number.isFinite(fromProgress) && fromProgress > 0 ? Math.round(fromProgress) : 1
  }, [savedLocation, book.currentPage])
  const savedScrollRatio = Number(savedLocation?.scrollRatio)
  const initialScrollRatio = Number.isFinite(savedScrollRatio)
    ? Math.min(1, Math.max(0, savedScrollRatio))
    : 0

  const [currentLang, setCurrentLang] = useState(
    BOOK_CONTENT[book.language] ? book.language : 'ar',
  )
  const [currentPage, setCurrentPage] = useState(savedPage)
  const [content, setContent] = useState(null)
  const [contentLoading, setContentLoading] = useState(true)
  const [contentError, setContentError] = useState('')
  const [pdfMode, setPdfMode] = useState('original')
  const [accessibleMode, setAccessibleMode] = useState(false)
  const [zoom, setZoom] = useState(DEFAULT_PDF_ZOOM)
  const [fitWidth, setFitWidth] = useState(false)
  const [resumeNotice, setResumeNotice] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [pageDraft, setPageDraft] = useState(null)
  const [liveMessage, setLiveMessage] = useState('')

  const canvasRef = useRef(null)
  const pageInputRef = useRef(null)
  const canvasWrapRef = useRef(null)
  const scrollRatioRef = useRef(initialScrollRatio)
  const initialPageRef = useRef(savedPage)
  const initialProgressRef = useRef(Number(book.progress) || 0)
  const scrollTimerRef = useRef(null)
  const latestRef = useRef({
    page: savedPage,
    total: 1,
    scrollRatio: initialScrollRatio,
  })

  const handlePdfLoaded = useCallback(
    (doc) => {
      const target = clampPage(initialPageRef.current, doc.numPages || 1)
      setCurrentPage(target)
      if (target > 1 || initialProgressRef.current > 0) {
        const message = `تمت المتابعة من الصفحة ${target} / Resumed at Page ${target}`
        setResumeNotice(message)
        announce(message)
      }
    },
    [announce],
  )

  const {
    pdfDoc,
    numPages: pdfNumPages,
    loading: pdfLoading,
    error: pdfError,
    pageText: pdfPageText,
  } = usePdfRenderer({
    enabled: isPdf,
    url: getBookFileUrl(book.id),
    currentPage,
    zoom,
    fitWidth,
    mode: pdfMode,
    containerRef: canvasWrapRef,
    canvasRef,
    onLoaded: handlePdfLoaded,
  })

  const pdfOutline = usePdfOutline(pdfDoc, {
    enabled: isPdf && Boolean(pdfDoc),
    totalPages: isPdf && pdfDoc ? pdfNumPages : 0,
    pageLabelPrefix: (BOOK_CONTENT[book.language] || BOOK_CONTENT.en).pagePrefix,
  })

  const chapters = useMemo(() => content?.chapters || [], [content])
  const totalPages = isPdf
    ? Math.max(1, pdfNumPages || Number(book.pages) || chapters.length || 280)
    : Math.max(1, chapters.length || Number(book.pages) || 280)
  const clampedPage = clampPage(currentPage, totalPages)
  const hasRealContent = isPdf ? Boolean(pdfDoc) : chapters.length > 0
  const activeLang = hasRealContent ? book.language : currentLang
  const cfg = BOOK_CONTENT[activeLang] || BOOK_CONTENT.en
  const effectiveMode = isPdf
    ? pdfMode
    : accessibleMode
      ? 'accessible'
      : 'original'
  const paperStyle = highContrast ? undefined : getHeritagePaperStyle(cfg.dir)
  const paperLayoutStyle = fitWidth
    ? {
        ...(paperStyle || {}),
        width: sidebarOpen ? '100%' : '95vw',
        maxWidth: sidebarOpen ? '100%' : '95vw',
      }
    : paperStyle

  const apiChapter = !isPdf ? chapters[clampedPage - 1] : null
  const pdfFallbackChapter = isPdf ? chapters[clampedPage - 1] : null
  const apiChapterHtml = apiChapter?.html || ''
  const activePdfPageText = pdfPageText.page === clampedPage ? pdfPageText.text : ''
  const chapterTitle = isPdf
    ? `${cfg.pagePrefix}${clampedPage}`
    : apiChapter?.title || cfg.chapter
  const sanitizedChapterHtml = useMemo(
    () => (apiChapterHtml ? sanitizeReaderHtml(apiChapterHtml) : ''),
    [apiChapterHtml],
  )
  const parsedParagraphs = useMemo(() => {
    if (isPdf) {
      const text = activePdfPageText || pdfFallbackChapter?.text || ''
      return text
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
    }
    const text = apiChapter?.text || ''
    const fromText = text
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
    return fromText.length > 0 ? fromText : cfg.paragraphs
  }, [isPdf, activePdfPageText, pdfFallbackChapter, apiChapter, cfg.paragraphs])

  const readableText = parsedParagraphs.join(' ')

  const tts = useTextToSpeech({
    text: readableText,
    lang: cfg.ttsLang,
    rate: 1,
    onEnd: () => setLiveMessage('تمت القراءة الصوتية.'),
    onError: () => setLiveMessage('تعذّرت القراءة الصوتية لهذا الكتاب.'),
  })

  useEffect(() => {
    let cancelled = false
    async function loadContent() {
      setContentLoading(true)
      setContentError('')
      try {
        const result = await fetchBookContent(book.id)
        if (cancelled) return
        setContent(result)
        if (!isPdf && result.chapters.length > 0) {
          const target = clampPage(initialPageRef.current, result.chapters.length)
          setCurrentPage(target)
          if (target > 1 || initialProgressRef.current > 0) {
            const message = `تمت المتابعة من الصفحة ${target} / Resumed at Page ${target}`
            setResumeNotice(message)
            announce(message)
          }
          const ratio = scrollRatioRef.current
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const max = document.documentElement.scrollHeight - window.innerHeight
              if (max > 0 && ratio > 0) window.scrollTo(0, max * ratio)
            })
          })
        }
      } catch (error) {
        if (cancelled) return
        setContentError(error.message || 'content unavailable')
        console.warn('[reader] content unavailable, using preview text:', error.message)
      } finally {
        if (!cancelled) setContentLoading(false)
      }
    }
    loadContent()
    return () => {
      cancelled = true
    }
  }, [book.id, isPdf, announce])

  useEffect(() => {
    if (!resumeNotice) return undefined
    const timer = setTimeout(() => setResumeNotice(''), 6500)
    return () => clearTimeout(timer)
  }, [resumeNotice])

  useEffect(() => {
    latestRef.current = {
      page: clampedPage,
      total: totalPages,
      scrollRatio: scrollRatioRef.current,
    }
  })

  const saveProgress = useCallback(
    (overrides = {}) => {
      const base = latestRef.current
      const total = Math.max(1, Number(overrides.total ?? base.total) || 1)
      const page = clampPage(overrides.page ?? base.page, total)
      const progress = Math.round((page / total) * 100)
      const scrollRatio =
        typeof overrides.scrollRatio === 'number'
          ? Math.min(1, Math.max(0, overrides.scrollRatio))
          : base.scrollRatio
      const lastLocation = {
        page,
        chapterIndex: page - 1,
        scrollRatio,
      }
      latestRef.current = { page, total, scrollRatio }
      updateBookProgress(book.id, {
        progress,
        currentPage: page,
        lastLocation,
      })
    },
    [book.id, updateBookProgress],
  )

  useEffect(() => {
    if (isPdf || chapters.length === 0) return undefined
    function handleScroll() {
      const max = document.documentElement.scrollHeight - window.innerHeight
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      scrollRatioRef.current = ratio
      latestRef.current = { ...latestRef.current, scrollRatio: ratio }
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null
        saveProgress({ scrollRatio: ratio })
      }, 600)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current)
        scrollTimerRef.current = null
        if (scrollRatioRef.current > 0) saveProgress({ scrollRatio: scrollRatioRef.current })
      }
    }
  }, [isPdf, chapters.length, saveProgress])

  useEffect(() => {
    function handlePageHide() {
      saveProgress()
    }
    function handleVisibility() {
      if (document.visibilityState === 'hidden') saveProgress()
    }
    window.addEventListener('pagehide', handlePageHide)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      document.removeEventListener('visibilitychange', handleVisibility)
      saveProgress()
    }
  }, [saveProgress])

  function handleLanguageChange(langKey) {
    if (tts.isSpeaking) tts.stop()
    setCurrentLang(langKey)
    setLiveMessage(`${BOOK_CONTENT[langKey].ttsText} — ${BOOK_CONTENT[langKey].badgeText}`)
  }

  function setReadingMode(nextMode) {
    if (tts.isSpeaking) tts.stop()
    if (isPdf) {
      setPdfMode(nextMode)
    } else {
      setAccessibleMode(nextMode === 'accessible')
    }
    setLiveMessage(
      nextMode === 'accessible'
        ? 'تم تفعيل وضع النص الميسر.'
        : isPdf
          ? 'تمت العودة إلى عرض صفحة PDF الأصلية.'
          : 'تمت العودة إلى عرض الصفحة الأصلي.',
    )
  }

  function handleTtsToggle() {
    if (!tts.isSupported) {
      setLiveMessage('القراءة الصوتية غير مدعومة في هذا المتصفح.')
      return
    }
    if (tts.isSpeaking) {
      tts.stop()
      setLiveMessage('تم إيقاف القراءة الصوتية مؤقتًا.')
      return
    }
    if (!readableText.trim()) {
      setLiveMessage('لا يوجد نص متاح للقراءة الصوتية في هذا الموضع.')
      return
    }
    const started = tts.start()
    if (started) setLiveMessage(cfg.ttsText)
  }

  const { isSpeaking: isTtsSpeaking, stop: stopTts } = tts

  const goToPage = useCallback(
    (page) => {
      const next = clampPage(page, totalPages)
      if (isTtsSpeaking) stopTts()
      setCurrentPage(next)
      if (!isPdf) {
        scrollRatioRef.current = 0
        window.scrollTo(0, 0)
      }
      const nextPercent = Math.round((next / totalPages) * 100)
      setLiveMessage(`${cfg.pagePrefix}${next}${cfg.pageOf}${totalPages} — ${nextPercent}%`)
      saveProgress({
        page: next,
        total: totalPages,
        scrollRatio: isPdf ? latestRef.current.scrollRatio : 0,
      })
    },
    [
      cfg.pageOf,
      cfg.pagePrefix,
      isPdf,
      isTtsSpeaking,
      saveProgress,
      stopTts,
      totalPages,
    ],
  )

  const changePage = useCallback(
    (delta) => {
      goToPage(clampedPage + delta)
    },
    [clampedPage, goToPage],
  )

  function handlePageInputChange(event) {
    setPageDraft(event.target.value.replace(/\D/g, '').slice(0, 6))
  }

  function resetPageDraft() {
    setPageDraft(null)
  }

  function handlePageInputKeyDown(event) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    setPageDraft(null)
    pageInputRef.current?.blur()
  }

  function handlePageJumpSubmit(event) {
    event.preventDefault()
    const rawValue = pageDraft ?? String(clampedPage)
    const parsed = Number.parseInt(rawValue, 10)
    if (!Number.isFinite(parsed)) {
      setPageDraft(null)
      return
    }
    const target = clampPage(parsed, totalPages)
    setPageDraft(null)
    goToPage(target)
  }

  useKeyboardNavigation({
    target: 'window',
    isRtl: cfg.dir === 'rtl',
    onNext: () => changePage(1),
    onPrev: () => changePage(-1),
  })

  function adjustZoom(delta) {
    const nextZoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.round((zoom + delta) * 100) / 100),
    )
    setZoom(nextZoom)
    setLiveMessage(`مستوى التكبير ${Math.round(nextZoom * 100)}%`)
  }

  function toggleFitWidth() {
    const next = !fitWidth
    setFitWidth(next)
    setLiveMessage(
      next
        ? 'تم تفعيل ملء العرض بنسبة 95% من عرض الشاشة.'
        : 'تم إيقاف ملء العرض.',
    )
  }

  const tocItems = useMemo(() => {
    if (isPdf) {
      return pdfOutline.items.map((item) => ({
        key: item.id,
        page: item.pageNumber,
        label: item.title,
        depth: item.depth || 0,
      }))
    }
    if (chapters.length > 0) {
      return chapters.map((chapter, index) => ({
        key: `chapter-${index + 1}`,
        page: index + 1,
        label: chapter.title || `القسم ${index + 1}`,
        depth: 0,
      }))
    }
    return [1, 2, 3].map((chapter) => ({
      key: `preview-${chapter}`,
      page: chapter,
      label: `Chapter ${chapter} / الفصل ${chapter === 1 ? 'الأول' : chapter === 2 ? 'الثاني' : 'الثالث'}`,
      depth: 0,
    }))
  }, [isPdf, pdfOutline.items, chapters])

  const tocLoading = isPdf
    ? tocItems.length === 0 &&
      (pdfOutline.loading || (pdfLoading && !pdfDoc))
    : contentLoading && tocItems.length === 0

  const percent = Math.round((clampedPage / totalPages) * 100)
  const textLoading = isPdf
    ? (pdfLoading || contentLoading) && parsedParagraphs.length === 0
    : contentLoading && chapters.length === 0

  return (
    <div
      dir={cfg.dir}
      style={{ '--reader-scale': zoom, backgroundColor: HERITAGE_DESK_BACKGROUND }}
      className="kindle-shell min-h-screen font-body antialiased flex flex-col"
    >
      <a
        href="#reading-page"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 arch-teal-btn focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى نص القراءة
      </a>

      {resumeNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[60px] left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-gutter-lg py-3 arch-teal-btn rounded-md shadow-lg flex items-center gap-gutter-sm font-label text-label-md text-center"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
            bookmark_added
          </span>
          <span dir="auto">{resumeNotice}</span>
        </div>
      ) : null}

      <header
        className="kindle-topbar sticky top-0 z-30 flex items-center"
        style={{
          backgroundColor: HERITAGE_TOPBAR_BACKGROUND,
          borderBottomColor: HERITAGE_PAPER_BORDER,
        }}
      >
        <div className="w-full h-full px-2 sm:px-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1 shrink-0">
            <Link
              to="/shelves"
              aria-label="العودة للرف"
              className="kindle-tool-btn inline-flex items-center justify-center gap-1.5 min-w-[48px] min-h-[48px] px-2.5 rounded-lg font-label text-label-md lang-ar shrink-0 whitespace-nowrap focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                {cfg.dir === 'rtl' ? 'arrow_forward' : 'arrow_back'}
              </span>
              <span className="hidden sm:inline">العودة للرف</span>
            </Link>

            <button
              type="button"
              aria-expanded={sidebarOpen}
              aria-controls="reader-sidebar"
              aria-label="إظهار أو إخفاء الشريط الجانبي"
              title="الشريط الجانبي"
              onClick={() => setSidebarOpen((previous) => !previous)}
              className={`${TOPBAR_TOOL_CLASS} min-w-[48px] px-0`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                dock_to_right
              </span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 sm:gap-3 px-1 sm:px-3 min-w-0">
            <h1
              dir="auto"
              className="font-title text-title-md arch-ink hc-text min-w-0 truncate"
            >
              {book.title}
            </h1>

            <form
              onSubmit={handlePageJumpSubmit}
              dir="ltr"
              className="inline-flex h-12 shrink-0 items-center rounded-full border border-arch-border bg-surface-card px-1 font-mono text-mono-badge arch-ink shadow-[0_1px_4px_rgba(30,41,59,0.08)] transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-inset focus-within:ring-primary/25"
            >
              <label htmlFor="reader-page-jump" className="sr-only">
                الانتقال إلى صفحة
              </label>
              <input
                ref={pageInputRef}
                id="reader-page-jump"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                aria-label={`الانتقال السريع إلى صفحة، الصفحة الحالية ${clampedPage} من ${totalPages}`}
                title="أدخل رقم الصفحة ثم اضغط Enter"
                value={pageDraft ?? String(clampedPage)}
                onChange={handlePageInputChange}
                onBlur={resetPageDraft}
                onKeyDown={handlePageInputKeyDown}
                onFocus={(event) => event.currentTarget.select()}
                className="h-full w-[5ch] min-w-[48px] border-0 bg-transparent px-1 text-center font-mono text-mono-badge font-bold arch-ink outline-none focus:ring-0"
              />
              <span aria-hidden="true" className="arch-ink-muted">
                /
              </span>
              <span className="pr-2 tabular-nums arch-ink-muted">{totalPages}</span>
            </form>
          </div>

          <nav
            aria-label="أدوات القارئ"
            className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0"
          >
            <div
              dir="ltr"
              role="group"
              aria-label="التحكم في التكبير"
              className="hidden md:inline-flex items-center gap-0.5 rounded-lg border border-arch-border bg-surface-card px-0.5 shrink-0"
            >
              <button
                type="button"
                aria-label="تصغير حجم الصفحة (-)"
                title="تصغير"
                onClick={() => adjustZoom(-ZOOM_STEP)}
                disabled={zoom <= MIN_ZOOM}
                className={ZOOM_CONTROL_CLASS}
              >
                <span aria-hidden="true" className="font-mono text-[24px] font-bold leading-none">
                  -
                </span>
              </button>
              <span
                aria-label="مستوى التكبير الحالي"
                className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] px-1 font-mono text-mono-badge font-bold arch-ink hc-text whitespace-nowrap tabular-nums"
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="تكبير حجم الصفحة (+)"
                title="تكبير"
                onClick={() => adjustZoom(ZOOM_STEP)}
                disabled={zoom >= MAX_ZOOM}
                className={ZOOM_CONTROL_CLASS}
              >
                <span aria-hidden="true" className="font-mono text-[24px] font-bold leading-none">
                  +
                </span>
              </button>
              <span className="w-px h-5 bg-surface-container-high mx-0.5" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={fitWidth}
                aria-label="ملء العرض / Fit Width"
                title="ملء العرض / Fit Width"
                onClick={toggleFitWidth}
                className={FIT_WIDTH_TOOL_CLASS}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                  fit_screen
                </span>
                <span className="hidden lg:inline whitespace-nowrap">ملء العرض</span>
              </button>
            </div>

            <button
              type="button"
              aria-pressed={tts.isSpeaking}
              aria-label={tts.isSpeaking ? 'إيقاف الاستماع الصوتي TTS' : 'استماع TTS'}
              title="استماع TTS"
              onClick={handleTtsToggle}
              className={TOPBAR_TOOL_CLASS}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                {tts.isSpeaking ? 'stop_circle' : 'volume_up'}
              </span>
              <span className={TOPBAR_LABEL_CLASS}>
                {tts.isSpeaking ? 'إيقاف TTS' : 'استماع TTS'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={effectiveMode === 'accessible'}
              aria-label="تبديل وضع النص / التباين"
              title="وضع النص / التباين"
              onClick={() =>
                setReadingMode(effectiveMode === 'accessible' ? 'original' : 'accessible')
              }
              className={TOPBAR_TOOL_CLASS}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                {effectiveMode === 'accessible' ? 'contrast' : 'auto_stories'}
              </span>
              <span className={TOPBAR_LABEL_CLASS}>النص / التباين</span>
            </button>
          </nav>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 w-full">
        {sidebarOpen ? (
          <ReaderSidebar
            dir={cfg.dir}
            pdfDoc={pdfDoc}
            isPdf={isPdf}
            pdfLoading={pdfLoading}
            totalPages={totalPages}
            currentPage={clampedPage}
            pageLabelPrefix={cfg.pagePrefix}
            tocItems={tocItems}
            tocLoading={tocLoading}
            onSelectPage={goToPage}
          />
        ) : null}

        <main
          id="reading-page"
          className={`flex-1 min-w-0 w-full mx-auto py-6 flex flex-col gap-gutter-lg items-center ${
            fitWidth ? 'max-w-none px-2 sm:px-4' : 'max-w-[860px] px-page-margin'
          }`}
        >
        {isPdf && pdfError && !pdfDoc ? (
          <div
            role="alert"
            className="w-full max-w-[820px] bg-primary-container text-on-primary-container border border-primary/30 rounded-md px-gutter-lg py-gutter-md font-body text-body-lg"
          >
            تعذّر فتح ملف PDF الأصلي: {pdfError}. يمكنك التبديل إلى وضع النص الميسر إن توفر النص.
          </div>
        ) : null}

        {isPdf && pdfMode === 'original' ? (
          <section
            aria-label={`صفحة PDF ${clampedPage} من ${totalPages}`}
            className="flex flex-col gap-gutter-md items-center w-full"
          >
            <div
              ref={canvasWrapRef}
              className="reader-canvas-wrap kindle-page-sheet w-full rounded-sm p-3 sm:p-5 flex items-start justify-start"
              style={paperLayoutStyle}
            >
              {pdfLoading && !pdfDoc ? (
                <p
                  role="status"
                  className="text-center font-body text-body-lg arch-ink-muted hc-text-muted py-gutter-xl"
                >
                  جارٍ تحميل صفحات PDF الأصلية...
                </p>
              ) : null}
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`صفحة ${clampedPage} من ${totalPages} من كتاب ${book.title}`}
                className="mx-auto block shrink-0 rounded-sm bg-white"
                style={{ display: pdfDoc ? 'block' : 'none' }}
              />
            </div>
            <p role="status" aria-live="polite" className="sr-only">
              {`صفحة ${clampedPage} من ${totalPages}`}
            </p>
          </section>
        ) : (
          <article
            dir={cfg.dir}
            lang={cfg.lang}
            style={paperLayoutStyle}
            className={`reader-surface ${cfg.fontClass} ${cfg.alignClass} kindle-page-sheet min-h-[82vh] rounded-sm px-6 sm:px-14 lg:px-20 py-10 sm:py-14 w-full flex flex-col gap-gutter-lg`}
          >
            <header className="flex flex-col gap-1 pb-gutter-md border-b border-surface-container-high">
              <span className="reader-muted font-body text-body-md arch-ink-muted hc-text-muted">
                {book.title} — {book.author}
              </span>
              <h1 className="font-headline text-headline-lg arch-ink hc-text">{chapterTitle}</h1>
            </header>

            {textLoading ? (
              <p role="status" className="font-body text-body-lg arch-ink-muted hc-text-muted">
                {isPdf ? 'جارٍ استخراج نص الصفحة...' : 'جارٍ تحميل محتوى الكتاب...'}
              </p>
            ) : isPdf ? (
              parsedParagraphs.length > 0 ? (
                <div className="reader-prose kindle-reading-copy accessible-mode arch-ink hc-text flex flex-col gap-gutter-lg text-pretty">
                  {parsedParagraphs.map((paragraph, index) => (
                    <p key={`pdf-${clampedPage}-${index}`}>{paragraph}</p>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-lg arch-ink-muted hc-text-muted">
                  لا يوجد نص قابل للقراءة في هذه الصفحة. يمكنك العودة إلى عرض الصفحة الأصلية لرؤية
                  الصورة الكاملة.
                </p>
              )
            ) : accessibleMode || !sanitizedChapterHtml ? (
              <div
                className={`reader-prose kindle-reading-copy ${
                  accessibleMode ? 'accessible-mode' : ''
                } arch-ink hc-text flex flex-col gap-gutter-lg text-pretty`}
              >
                {parsedParagraphs.map((paragraph, index) => (
                  <p key={`${apiChapter?.id || activeLang}-${index}`}>{paragraph}</p>
                ))}
              </div>
            ) : (
              <div
                className="reader-prose kindle-reading-copy epub-rich arch-ink hc-text text-pretty"
                dangerouslySetInnerHTML={{ __html: sanitizedChapterHtml }}
              />
            )}

            <footer className="mt-auto pt-gutter-md border-t border-surface-container-high flex items-center justify-between gap-gutter-md font-mono text-mono-badge arch-ink-muted hc-text-muted">
              <span className="truncate">{chapterTitle}</span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">
                {clampedPage} / {totalPages}
              </span>
            </footer>
          </article>
        )}

        {!isPdf && contentError && chapters.length === 0 ? (
          <p role="status" className="font-label text-label-md arch-ink-muted hc-text-muted">
            تعذّر تحميل محتوى الكتاب الأصلي — يُعرض نص معاينة مؤقت.
          </p>
        ) : null}

        {!hasRealContent ? (
          <nav
            aria-label="تبديل معاينة لغة الكتاب"
            className="flex flex-wrap items-center justify-center gap-gutter-xs"
          >
            {LANGUAGES.map((language) => {
              const isActive = currentLang === language.key
              return (
                <button
                  key={language.key}
                  type="button"
                  data-book-lang={language.key}
                  aria-pressed={isActive}
                  onClick={() => handleLanguageChange(language.key)}
                  className={`inline-flex items-center justify-center min-h-[48px] px-4 py-2 rounded-full border font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    language.key === 'ar' ? 'lang-ar' : 'font-ui-latin'
                  } ${isActive ? 'arch-teal-btn border-transparent' : 'arch-outline-btn bg-surface-card'}`}
                >
                  {language.label}
                </button>
              )
            })}
          </nav>
        ) : null}
        </main>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>

      <nav
        aria-label="التنقل بين الصفحات"
        data-sidebar-open={sidebarOpen ? 'true' : 'false'}
        className="reader-side-nav pointer-events-none fixed inset-x-0 top-1/2 z-20 flex -translate-y-1/2 items-center justify-between"
      >
        <button
          type="button"
          aria-label={cfg.prevLabel}
          title={cfg.prevLabel}
          onClick={() => changePage(-1)}
          disabled={clampedPage <= 1}
          className="hc-control-btn reader-page-turn pointer-events-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-arch-border bg-surface-card text-arch-ink shadow-[0_6px_18px_-6px_rgba(30,41,59,0.16)] transition-colors duration-state-change ease-state-change hover:border-primary hover:bg-white hover:text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
            {cfg.prevArrow}
          </span>
        </button>

        <button
          type="button"
          aria-label={cfg.nextLabel}
          title={cfg.nextLabel}
          onClick={() => changePage(1)}
          disabled={clampedPage >= totalPages}
          className="hc-control-btn reader-page-turn pointer-events-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-arch-border bg-surface-card text-arch-ink shadow-[0_6px_18px_-6px_rgba(30,41,59,0.16)] transition-colors duration-state-change ease-state-change hover:border-primary hover:bg-white hover:text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
            {cfg.nextArrow}
          </span>
        </button>
      </nav>

      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label={`تقدم القراءة ${percent} بالمئة`}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-1"
      >
        <div className="kindle-progress-track h-full w-full overflow-hidden">
          <div className="kindle-progress-fill h-full" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  )
}
