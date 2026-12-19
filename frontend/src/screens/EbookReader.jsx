import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useLibrary } from '../context/LibraryContext'
import { API_ORIGIN, fetchBookContent, getBookFileUrl } from '../services/api'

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

const MIN_ZOOM = 0.5
const MAX_ZOOM = 3
const ZOOM_STEP = 0.25

let pdfjsModulePromise = null

function loadPdfjs() {
  pdfjsModulePromise ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
    return pdfjs
  })
  return pdfjsModulePromise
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

function optionButtonClass(isActive) {
  return `flex-1 min-h-[48px] px-3 border-2 border-outline-strong rounded-sm font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    isActive ? 'bg-primary text-on-primary' : 'bg-surface-card text-on-surface'
  }`
}

function modeButtonClass(isActive) {
  return `inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    isActive
      ? 'bg-primary hover:bg-primary-hover text-on-primary'
      : 'bg-surface-card hover:bg-primary-container text-on-surface'
  }`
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
  const { announce, updateBookProgress } = useLibrary()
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
  const [pdfDoc, setPdfDoc] = useState(null)
  const [pdfNumPages, setPdfNumPages] = useState(0)
  const [pdfLoading, setPdfLoading] = useState(isPdf)
  const [pdfError, setPdfError] = useState('')
  const [pdfPageText, setPdfPageText] = useState({ page: 0, text: '' })
  const [pdfMode, setPdfMode] = useState('original')
  const [pdfOutline, setPdfOutline] = useState([])
  const [zoom, setZoom] = useState(1)
  const [invertCanvas, setInvertCanvas] = useState(false)
  const [containerWidth, setContainerWidth] = useState(0)
  const [resumeNotice, setResumeNotice] = useState('')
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
  const canvasRef = useRef(null)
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

  const chapters = useMemo(() => content?.chapters || [], [content])
  const totalPages = isPdf
    ? Math.max(1, pdfNumPages || Number(book.pages) || chapters.length || 280)
    : Math.max(1, chapters.length || Number(book.pages) || 280)
  const clampedPage = clampPage(currentPage, totalPages)
  const hasRealContent = isPdf ? Boolean(pdfDoc) : chapters.length > 0
  const activeLang = hasRealContent ? book.language : currentLang
  const cfg = BOOK_CONTENT[activeLang] || BOOK_CONTENT.en

  const apiChapter = !isPdf ? chapters[clampedPage - 1] : null
  const pdfFallbackChapter = isPdf ? chapters[clampedPage - 1] : null
  const apiChapterHtml = apiChapter?.html || ''
  const activePdfPageText = pdfPageText.page === clampedPage ? pdfPageText.text : ''
  const chapterTitle = isPdf ? `Page ${clampedPage}` : apiChapter?.title || cfg.chapter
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
    if (!isPdf) return undefined
    let cancelled = false
    let loadingTask = null
    async function loadPdf() {
      setPdfLoading(true)
      setPdfError('')
      try {
        const pdfjs = await loadPdfjs()
        if (cancelled) return
        loadingTask = pdfjs.getDocument({ url: getBookFileUrl(book.id) })
        const doc = await loadingTask.promise
        if (cancelled) {
          loadingTask.destroy().catch(() => {})
          return
        }
        setPdfDoc(doc)
        setPdfNumPages(doc.numPages || 0)
        const target = clampPage(initialPageRef.current, doc.numPages || 1)
        setCurrentPage(target)
        if (target > 1 || initialProgressRef.current > 0) {
          const message = `تمت المتابعة من الصفحة ${target} / Resumed at Page ${target}`
          setResumeNotice(message)
          announce(message)
        }
      } catch (error) {
        if (cancelled) return
        setPdfError(error?.message || 'Unable to load PDF file')
      } finally {
        if (!cancelled) setPdfLoading(false)
      }
    }
    loadPdf()
    return () => {
      cancelled = true
      if (loadingTask) loadingTask.destroy().catch(() => {})
    }
  }, [book.id, isPdf, announce])

  useEffect(() => {
    if (!isPdf || !pdfDoc) return undefined
    let cancelled = false
    async function loadOutline() {
      try {
        const outline = await pdfDoc.getOutline()
        if (!outline || outline.length === 0) {
          if (!cancelled) setPdfOutline([])
          return
        }
        const items = []
        async function resolvePage(dest) {
          let explicit = dest
          if (typeof explicit === 'string') explicit = await pdfDoc.getDestination(explicit)
          if (!Array.isArray(explicit) || explicit.length === 0) return null
          const ref = explicit[0]
          if (typeof ref === 'number') return Math.round(ref) + 1
          try {
            return (await pdfDoc.getPageIndex(ref)) + 1
          } catch {
            return null
          }
        }
        async function collect(entries) {
          for (const entry of entries) {
            if (!entry || items.length >= 100) continue
            const page = await resolvePage(entry.dest)
            if (page) items.push({ page, label: entry.title || `Page ${page}` })
            if (Array.isArray(entry.items) && entry.items.length > 0) {
              await collect(entry.items)
            }
          }
        }
        await collect(outline)
        if (!cancelled) setPdfOutline(items)
      } catch {
        if (!cancelled) setPdfOutline([])
      }
    }
    loadOutline()
    return () => {
      cancelled = true
    }
  }, [isPdf, pdfDoc])

  useEffect(() => {
    if (!resumeNotice) return undefined
    const timer = setTimeout(() => setResumeNotice(''), 6500)
    return () => clearTimeout(timer)
  }, [resumeNotice])

  useEffect(() => {
    if (!isPdf) return undefined
    const element = canvasWrapRef.current
    if (!element) return undefined
    const update = () => setContainerWidth(element.clientWidth)
    update()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [isPdf])

  useEffect(() => {
    if (!isPdf || pdfMode !== 'original' || !pdfDoc || !canvasRef.current) {
      return undefined
    }
    let cancelled = false
    let renderTask = null
    const pageNumber = clampPage(currentPage, pdfDoc.numPages)
    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return
        const baseViewport = page.getViewport({ scale: 1 })
        const available = Math.max(280, (containerWidth || 960) - 8)
        const fitScale = available / baseViewport.width
        const scale = Math.max(0.4, fitScale * zoom)
        const viewport = page.getViewport({ scale })
        const canvas = canvasRef.current
        if (!canvas || cancelled) return
        const outputScale = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3)
        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale))
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale))
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`
        const context = canvas.getContext('2d')
        if (!context) return
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
        })
        await renderTask.promise
      } catch (error) {
        if (!cancelled && error?.name !== 'RenderingCancelledException') {
          setPdfError(error?.message || 'Unable to render PDF page')
        }
      }
    }
    renderPage()
    return () => {
      cancelled = true
      if (renderTask) {
        try {
          renderTask.cancel()
        } catch {
          /* render already finished */
        }
      }
    }
  }, [isPdf, pdfMode, pdfDoc, currentPage, zoom, containerWidth])

  useEffect(() => {
    if (!isPdf || !pdfDoc) return undefined
    let cancelled = false
    async function loadPageText() {
      try {
        const page = await pdfDoc.getPage(clampPage(currentPage, pdfDoc.numPages))
        const textContent = await page.getTextContent()
        if (cancelled) return
        let text = ''
        for (const item of textContent.items || []) {
          if (typeof item.str === 'string') text += item.str
          if (item.hasEOL) text += '\n'
        }
        setPdfPageText({
          page: clampedPage,
          text: text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
        })
      } catch {
        if (!cancelled) setPdfPageText({ page: clampedPage, text: '' })
      }
    }
    loadPageText()
    return () => {
      cancelled = true
    }
  }, [isPdf, pdfDoc, currentPage, clampedPage])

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
    const text = readableText.trim()
    if (!text) {
      setLiveMessage('لا يوجد نص متاح للقراءة الصوتية في هذا الموضع.')
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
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
      const text = readableText.trim()
      if (text) {
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = cfg.ttsLang
        utterance.rate = SPEEDS[next].rate
        utterance.onend = () => setIsPlaying(false)
        utterance.onerror = () => setIsPlaying(false)
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(utterance)
        speechRef.current = utterance
        setIsPlaying(true)
      }
    }
  }

  function goToPage(page) {
    const next = clampPage(page, totalPages)
    if (isPlaying) stopSpeech()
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
  }

  function changePage(delta) {
    goToPage(clampedPage + delta)
  }

  function adjustZoom(delta) {
    setZoom((prev) =>
      Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((prev + delta) * 100) / 100)),
    )
  }

  const tocItems = useMemo(() => {
    if (isPdf) {
      if (pdfOutline.length > 0) return pdfOutline
      return chapters.slice(0, 100).map((chapter, index) => ({
        page: index + 1,
        label: chapter.title || `Page ${index + 1}`,
      }))
    }
    if (chapters.length > 0) {
      return chapters.map((chapter, index) => ({
        page: index + 1,
        label: chapter.title || `القسم ${index + 1}`,
      }))
    }
    return [1, 2, 3].map((chapter) => ({
      page: chapter,
      label: `Chapter ${chapter} / الفصل ${chapter === 1 ? 'الأول' : chapter === 2 ? 'الثاني' : 'الثالث'}`,
    }))
  }, [isPdf, pdfOutline, chapters])

  const percent = Math.round((clampedPage / totalPages) * 100)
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

      {resumeNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-gutter-lg py-3 bg-primary text-on-primary border-2 border-outline-strong rounded-md shadow-lg flex items-center gap-gutter-sm font-label text-label-md text-center"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
            bookmark_added
          </span>
          <span dir="auto">{resumeNotice}</span>
        </div>
      ) : null}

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

          {isPdf ? (
            <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-surface-container-high">
              <div role="group" aria-label="وضع قراءة ملف PDF" className="flex flex-wrap items-stretch gap-gutter-sm">
                <button
                  type="button"
                  aria-pressed={pdfMode === 'original'}
                  onClick={() => setPdfMode('original')}
                  className={modeButtonClass(pdfMode === 'original')}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                    picture_as_pdf
                  </span>
                  عرض الصفحة الأصلية / Original Page (Visual &amp; Charts)
                </button>
                <button
                  type="button"
                  aria-pressed={pdfMode === 'accessible'}
                  onClick={() => setPdfMode('accessible')}
                  className={modeButtonClass(pdfMode === 'accessible')}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                    accessibility_new
                  </span>
                  وضع القراءة الميسرة / Accessible Text &amp; TTS
                </button>
              </div>

              {pdfMode === 'original' ? (
                <div role="group" aria-label="تكبير الصفحة وعرضها" className="flex flex-wrap items-center gap-gutter-xs">
                  <button
                    type="button"
                    aria-label="تصغير الصفحة"
                    onClick={() => adjustZoom(-ZOOM_STEP)}
                    disabled={zoom <= MIN_ZOOM}
                    className="inline-flex items-center justify-center min-w-[52px] min-h-[52px] px-3 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
                      zoom_out
                    </span>
                  </button>
                  <span
                    aria-live="polite"
                    className="inline-flex items-center justify-center min-w-[64px] min-h-[52px] px-3 bg-surface-container text-on-surface border-2 border-outline-strong rounded-md font-mono text-mono-badge tabular-nums"
                  >
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="تكبير الصفحة"
                    onClick={() => adjustZoom(ZOOM_STEP)}
                    disabled={zoom >= MAX_ZOOM}
                    className="inline-flex items-center justify-center min-w-[52px] min-h-[52px] px-3 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
                      zoom_in
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={invertCanvas}
                    onClick={() => setInvertCanvas((prev) => !prev)}
                    className={`inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-md py-3 border-2 border-outline-strong rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      invertCanvas
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-card hover:bg-primary-container text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                      contrast
                    </span>
                    عكس الألوان / Invert
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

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

            {hasRealContent ? (
              <p className="font-label text-label-md text-on-surface-muted reader-muted">
                {isPdf
                  ? 'ملف PDF الأصلي يُعرض بصفحاته الحقيقية مع دعم الوضع الميسر.'
                  : 'النص والصور مستخرجة من ملف EPUB الأصلي بلغته المكتشفة.'}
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
            <h2 className="font-title text-title-lg text-on-surface mb-gutter-sm">فهرس الكتاب</h2>
            {tocItems.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm max-h-80 overflow-y-auto pe-1">
                {tocItems.map((item) => {
                  const isActive = item.page === clampedPage
                  return (
                    <li key={`${item.page}-${item.label}`}>
                      <button
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => {
                          if (hasRealContent || isPdf) {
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
            ) : (
              <p className="font-body text-body-md text-on-surface-muted">
                لا يتوفر فهرس لهذا الملف؛ استخدم أزرار الصفحات للتنقل.
              </p>
            )}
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

      {isPdf ? (
        <main
          id="reading-page"
          className="flex-1 w-full max-w-[1200px] mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-lg"
        >
          {pdfMode === 'original' ? (
            <section
              aria-label={`صفحة PDF ${clampedPage} من ${totalPages}`}
              className="flex flex-col gap-gutter-md items-center"
            >
              {pdfError && !pdfDoc ? (
                <div
                  role="alert"
                  className="w-full bg-primary-container text-on-primary-container border-2 border-outline-strong rounded-md px-gutter-lg py-gutter-md font-body text-body-lg"
                >
                  تعذّر فتح ملف PDF الأصلي: {pdfError}. يمكنك التبديل إلى وضع القراءة الميسرة إن
                  توفر النص.
                </div>
              ) : null}
              <div
                ref={canvasWrapRef}
                className="reader-canvas-wrap w-full bg-surface-card border-2 border-outline-strong rounded-md p-gutter-md"
              >
                {pdfLoading && !pdfDoc ? (
                  <p role="status" className="text-center font-body text-body-lg text-on-surface-muted py-gutter-xl">
                    جارٍ تحميل صفحات PDF الأصلية...
                  </p>
                ) : null}
                <canvas
                  ref={canvasRef}
                  role="img"
                  aria-label={`صفحة ${clampedPage} من ${totalPages} من كتاب ${book.title}`}
                  className="mx-auto block max-w-none rounded-sm bg-white"
                  style={{
                    filter: invertCanvas ? 'invert(1) hue-rotate(180deg)' : undefined,
                    display: pdfDoc ? 'block' : 'none',
                  }}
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
              className={`reader-surface ${cfg.fontClass} ${cfg.alignClass} bg-surface-card border-2 border-surface-container-high rounded-md p-gutter-xl flex flex-col gap-gutter-lg`}
            >
              <header className="flex flex-col gap-gutter-xs pb-gutter-md border-b border-surface-container-high">
                <span className="reader-muted font-label text-label-md text-on-surface-muted">
                  {book.title} — {book.author}
                </span>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  {isPdf ? `${cfg.pagePrefix}${clampedPage}` : chapterTitle}
                </h1>
              </header>

              <div className="reader-prose text-on-surface flex flex-col gap-gutter-md text-pretty">
                {contentLoading && parsedParagraphs.length === 0 ? (
                  <p role="status" className="font-body text-body-lg text-on-surface-muted">
                    جارٍ استخراج نص الصفحة...
                  </p>
                ) : parsedParagraphs.length > 0 ? (
                  parsedParagraphs.map((paragraph, index) => (
                    <p key={`pdf-${clampedPage}-${index}`}>{paragraph}</p>
                  ))
                ) : (
                  <p className="font-body text-body-lg text-on-surface-muted">
                    لا يوجد نص قابل للقراءة في هذه الصفحة. يمكنك العودة إلى العرض الأصلي لرؤية
                    الصورة الكاملة.
                  </p>
                )}
              </div>
            </article>
          )}
        </main>
      ) : (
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

            {contentLoading && chapters.length === 0 ? (
              <p role="status" className="font-body text-body-lg text-on-surface-muted">
                جارٍ تحميل محتوى الكتاب...
              </p>
            ) : sanitizedChapterHtml ? (
              <div
                className="reader-prose epub-rich text-on-surface text-pretty"
                dangerouslySetInnerHTML={{ __html: sanitizedChapterHtml }}
              />
            ) : (
              <div className="reader-prose text-on-surface flex flex-col gap-gutter-md text-pretty">
                {parsedParagraphs.map((paragraph, index) => (
                  <p key={`${apiChapter?.id || activeLang}-${index}`}>{paragraph}</p>
                ))}
              </div>
            )}
          </article>

          {contentError && chapters.length === 0 ? (
            <p role="status" className="font-label text-label-md text-on-surface-muted">
              تعذّر تحميل محتوى الكتاب الأصلي — يُعرض نص معاينة مؤقت.
            </p>
          ) : null}
        </main>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>

      <footer className="reader-surface bg-surface-card border-t-2 border-outline-strong sticky bottom-0 z-30">
        <div
          dir={cfg.dir}
          className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md"
        >
          <button
            type="button"
            onClick={() => changePage(-1)}
            disabled={clampedPage <= 1}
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
                {clampedPage}
                {cfg.pageOf}
                {totalPages}
              </span>
              <span className="font-title text-title-md text-on-surface tabular-nums">{percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="تقدم القراءة"
              aria-valuenow={clampedPage}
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
            disabled={clampedPage >= totalPages}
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
