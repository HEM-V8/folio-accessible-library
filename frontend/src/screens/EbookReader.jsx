import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useParams } from 'react-router-dom'
import AppIcon from '../components/AppIcon'
import ReaderSidebar from '../components/ReaderSidebar'
import { useLibrary } from '../context/LibraryContext'
import usePdfOutline from '../hooks/usePdfOutline'
import { DEFAULT_PDF_ZOOM } from '../hooks/usePdfRenderer'
import { getBookFileUrl } from '../services/api'
import { formatBookTitle } from '../utils/bookTitle'
import { pdfLoader } from '../utils/hof/createPdfLoader'
import {
  isRenderCancellation,
  renderPageToCanvas,
} from '../utils/hof/renderPageToCanvas'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.5
const ZOOM_STEP = 0.25
const ZOOM_PRESETS = [75, 100, 125, 150, 200]
const PROGRESS_SAVE_DELAY_MS = 400
const PAGE_WINDOW_RADIUS = 2
const PAGE_GAP = 24
const PAGE_COLUMN_PADDING_Y = 24
const SCROLL_READING_OFFSET = PAGE_COLUMN_PADDING_Y + 1
const FALLBACK_PAGE_SIZE = { width: 612, height: 792 }
const READER_PAGE_LABEL_PREFIX = 'صفحة '
const SEARCH_DEBOUNCE_MS = 250
const MAX_SEARCH_RESULTS = 500

const TOOLBAR_BUTTON_CLASS =
  'inline-flex h-12 min-h-12 min-w-12 shrink-0 items-center justify-center rounded-md font-label text-label-md font-semibold text-[#F1F1F1] transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

const HEADER_CONTROL_CLASS =
  'inline-flex h-8 min-h-8! min-w-8! shrink-0 items-center justify-center gap-1.5 rounded-md font-label text-label-md font-semibold leading-none text-[#F1F1F1] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-40'

const HEADER_ICON_BUTTON_CLASS = `${HEADER_CONTROL_CLASS} relative w-8 min-w-8 px-0 after:absolute after:-inset-2 after:content-[''] hover:bg-white/10 aria-pressed:bg-white/15 aria-pressed:hover:bg-white/20 aria-expanded:bg-white/15 aria-expanded:hover:bg-white/20`

const SEARCH_CONTROL_CLASS = `${HEADER_ICON_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent`

const VIEW_MENU_ITEM_CLASS =
  'flex min-h-12 w-full min-w-0 items-center gap-2 rounded-sm px-2.5 text-start font-label text-label-md font-semibold text-[#F1F1F1] transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#F1F1F1]'

function clampPage(page, total) {
  const max = Math.max(1, Number(total) || 1)
  const value = Math.round(Number(page) || 1)
  return Math.min(max, Math.max(1, value))
}

function clampZoom(value) {
  const stepped = Math.round(value / ZOOM_STEP) * ZOOM_STEP
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(stepped * 100) / 100))
}

function getSavedPage(book) {
  const savedPage = Number(book?.lastLocation?.page)
  if (Number.isFinite(savedPage) && savedPage > 0) return Math.round(savedPage)
  const currentPage = Number(book?.currentPage)
  if (Number.isFinite(currentPage) && currentPage > 0) {
    return Math.round(currentPage)
  }
  return 1
}

function getScaledPageSize(
  baseSize,
  containerWidth,
  zoom,
  fitWidth,
  fitPage = false,
  containerHeight = 0,
) {
  const baseWidth = Math.max(1, Number(baseSize?.width) || 1)
  const baseHeight = Math.max(1, Number(baseSize?.height) || 1)
  const availableWidth = Math.max(
    280,
    (containerWidth || 960) - (fitWidth || fitPage ? 0 : 8),
  )
  const fitToWidthScale = availableWidth / baseWidth
  let scale
  if (fitPage) {
    const availableHeight = Math.max(
      240,
      (containerHeight || 720) - PAGE_COLUMN_PADDING_Y * 2,
    )
    scale = Math.max(
      0.25,
      Math.min(fitToWidthScale, availableHeight / baseHeight),
    )
  } else {
    scale = Math.max(0.4, fitToWidthScale * zoom)
  }
  return {
    scale,
    width: baseWidth * scale,
    height: baseHeight * scale,
  }
}

function getPreferredScrollBehavior() {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return 'auto'
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
}

function BackToLibraryLink({ compact = false }) {
  return (
    <Link
      to="/"
      aria-label="العودة للمكتبة"
      title="العودة للمكتبة"
      className={
        compact
          ? `${HEADER_ICON_BUTTON_CLASS} xl:w-auto xl:px-2.5`
          : `${TOOLBAR_BUTTON_CLASS} gap-2 px-3`
      }
    >
      <AppIcon name="arrow_forward" size={compact ? 16 : 20} />
      <span
        className={
          compact ? 'hidden whitespace-nowrap xl:inline' : 'whitespace-nowrap'
        }
      >
        العودة للمكتبة
      </span>
    </Link>
  )
}

function PageButton({ label, icon, onClick, disabled }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`${HEADER_CONTROL_CLASS} relative w-8 min-w-8 bg-white/10 px-0 after:absolute after:-inset-2 after:content-[''] hover:bg-white/20`}
    >
      <AppIcon name={icon} size={16} />
    </button>
  )
}

function ReaderMessage({ children }) {
  return (
    <main
      dir="rtl"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#1E1E20] p-6 text-center font-body text-[#F1F1F1]"
    >
      <p role="status" className="text-body-lg">
        {children}
      </p>
      <BackToLibraryLink />
    </main>
  )
}

function ActivePdfPage({
  pdfDoc,
  pageNumber,
  totalPages,
  displayTitle,
  containerWidth,
  containerHeight,
  zoom,
  fitWidth,
  fitPage,
  onPageSize,
  isCurrent,
}) {
  const canvasRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function renderPage() {
      setLoading(true)
      setError('')
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return
        const baseViewport = page.getViewport({ scale: 1 })
        onPageSize?.(pageNumber, baseViewport.width, baseViewport.height)
        const canvas = canvasRef.current
        if (!canvas) return
        const { scale } = getScaledPageSize(
          { width: baseViewport.width, height: baseViewport.height },
          containerWidth,
          zoom,
          fitWidth,
          fitPage,
          containerHeight,
        )
        await renderPageToCanvas(page, canvas, {
          scale,
          dpr: globalThis.devicePixelRatio || 1,
          signal: controller.signal,
        })
      } catch (renderError) {
        if (!cancelled && !isRenderCancellation(renderError)) {
          setError(renderError?.message || 'Unable to render PDF page')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    renderPage()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    pdfDoc,
    pageNumber,
    containerWidth,
    containerHeight,
    zoom,
    fitWidth,
    fitPage,
    onPageSize,
  ])

  return (
    <div className="relative h-full w-full overflow-hidden rounded-sm">
      <canvas
        ref={canvasRef}
        dir="ltr"
        role="img"
        aria-label={`صفحة PDF ${pageNumber} من ${totalPages} من كتاب ${displayTitle}`}
        className="block rounded-sm bg-white"
      />
      {loading ? (
        <span
          role={isCurrent ? 'status' : undefined}
          aria-hidden={isCurrent ? undefined : 'true'}
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-sm bg-[#38383D] p-4 text-center font-body text-body-lg text-[#F1F1F1]"
        >
          جارٍ تحميل الصفحة...
        </span>
      ) : null}
      {error ? (
        <span
          role={isCurrent ? 'alert' : undefined}
          aria-hidden={isCurrent ? undefined : 'true'}
          className="absolute inset-0 flex items-center justify-center rounded-sm bg-[#38383D] p-4 text-center font-body text-body-lg text-[#F1F1F1]"
        >
          {error}
        </span>
      ) : null}
    </div>
  )
}

export default function EbookReader() {
  const { id } = useParams()
  const { books, isLoading } = useLibrary()
  const book = books.find((item) => String(item.id) === String(id))
  const isPdf = String(book?.format || '').toUpperCase() === 'PDF'

  if (!book) {
    return (
      <ReaderMessage>
        {isLoading ? 'جارٍ تحميل الكتاب...' : 'تعذّر العثور على الكتاب.'}
      </ReaderMessage>
    )
  }

  if (!isPdf) {
    return <ReaderMessage>هذا العارض يدعم ملفات PDF فقط.</ReaderMessage>
  }

  return <ReaderContent key={book.id} book={book} />
}

function ReaderContent({ book }) {
  const { updateBookProgress, toggleFavorite } = useLibrary()
  const initialPage = getSavedPage(book)
  const [zoom, setZoom] = useState(DEFAULT_PDF_ZOOM)
  const [zoomMode, setZoomMode] = useState('custom')
  const [currentPage, setCurrentPage] = useState(initialPage)
  const [pageDraft, setPageDraft] = useState(null)
  const [pdfDoc, setPdfDoc] = useState(null)
  const [numPages, setNumPages] = useState(0)
  const [pdfLoading, setPdfLoading] = useState(true)
  const [pdfError, setPdfError] = useState('')
  const [pageSizes, setPageSizes] = useState({})
  const [containerWidth, setContainerWidth] = useState(0)
  const [containerHeight, setContainerHeight] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchIndex, setSearchIndex] = useState(-1)
  const [searchLoading, setSearchLoading] = useState(false)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const containerRef = useRef(null)
  const viewMenuRef = useRef(null)
  const searchToggleRef = useRef(null)
  const searchInputRef = useRef(null)
  const saveTimerRef = useRef(null)
  const pendingProgressRef = useRef(null)
  const lastSavedPageRef = useRef(initialPage)
  const initialScrollDoneRef = useRef(false)
  const programmaticScrollRef = useRef(null)
  const zoomAnchorRef = useRef(null)

  const fitWidth = zoomMode === 'fit-width'
  const fitPage = zoomMode === 'fit-page'

  const handlePageSize = useCallback((pageNumber, width, height) => {
    if (!(width > 0) || !(height > 0)) return
    setPageSizes((previous) => {
      const existing = previous[pageNumber]
      if (
        existing &&
        Math.abs(existing.width - width) < 0.01 &&
        Math.abs(existing.height - height) < 0.01
      ) {
        return previous
      }
      return { ...previous, [pageNumber]: { width, height } }
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    let lease = null

    async function loadPdf() {
      try {
        const loadedLease = await pdfLoader.load(getBookFileUrl(book.id))
        if (cancelled) {
          loadedLease.release()
          return
        }
        lease = loadedLease
        const doc = loadedLease.pdfDoc
        if (!doc) throw new Error('Unable to load PDF file')
        const firstPage = await doc.getPage(1)
        if (cancelled) return
        const baseViewport = firstPage.getViewport({ scale: 1 })
        handlePageSize(1, baseViewport.width, baseViewport.height)
        setPdfDoc(doc)
        setNumPages(doc.numPages || 0)
        setCurrentPage((previous) => clampPage(previous, doc.numPages))
      } catch (loadError) {
        if (!cancelled) {
          setPdfError(loadError?.message || 'Unable to load PDF file')
        }
      } finally {
        if (!cancelled) setPdfLoading(false)
      }
    }

    loadPdf()
    return () => {
      cancelled = true
      if (lease) lease.release()
    }
  }, [book.id, handlePageSize])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return undefined

    function updateContainerSize() {
      const styles = window.getComputedStyle(element)
      const horizontalPadding =
        (Number.parseFloat(styles.paddingLeft) || 0) +
        (Number.parseFloat(styles.paddingRight) || 0)
      const verticalPadding =
        (Number.parseFloat(styles.paddingTop) || 0) +
        (Number.parseFloat(styles.paddingBottom) || 0)
      setContainerWidth(Math.max(0, element.clientWidth - horizontalPadding))
      setContainerHeight(Math.max(0, element.clientHeight - verticalPadding))
    }

    updateContainerSize()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateContainerSize)
      return () => window.removeEventListener('resize', updateContainerSize)
    }
    const observer = new ResizeObserver(updateContainerSize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function syncFullscreen() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    syncFullscreen()
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () =>
      document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  useEffect(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    if (!searchOpen || !pdfDoc || !query) return undefined
    let cancelled = false
    const timeout = window.setTimeout(async () => {
      if (cancelled) return
      setSearchLoading(true)
      const results = []
      try {
        const pageCount = pdfDoc.numPages || 0
        for (
          let pageNumber = 1;
          pageNumber <= pageCount && results.length < MAX_SEARCH_RESULTS;
          pageNumber += 1
        ) {
          if (cancelled) return
          const page = await pdfDoc.getPage(pageNumber)
          const textContent = await page.getTextContent()
          if (cancelled) return
          const text = (textContent.items || [])
            .map((item) => (typeof item?.str === 'string' ? item.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .toLocaleLowerCase()
          let fromIndex = 0
          while (text && (fromIndex = text.indexOf(query, fromIndex)) !== -1) {
            results.push({ pageNumber })
            fromIndex += Math.max(1, query.length)
            if (results.length >= MAX_SEARCH_RESULTS) break
          }
        }
        if (!cancelled) {
          setSearchResults(results)
          setSearchIndex(-1)
        }
      } catch {
        if (!cancelled) {
          setSearchResults([])
          setSearchIndex(-1)
        }
      } finally {
        if (!cancelled) setSearchLoading(false)
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [pdfDoc, searchOpen, searchQuery])

  const totalPages = Math.max(1, Number(numPages) || Number(book.pages) || 1)
  const outline = usePdfOutline(pdfDoc, {
    enabled: sidebarOpen,
    totalPages,
    pageLabelPrefix: READER_PAGE_LABEL_PREFIX,
  })
  const defaultPageSize = pageSizes[1] || FALLBACK_PAGE_SIZE

  const pageLayouts = useMemo(() => {
    const layouts = []
    let top = PAGE_COLUMN_PADDING_Y
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const baseSize = pageSizes[pageNumber] || defaultPageSize
      const scaledSize = getScaledPageSize(
        baseSize,
        containerWidth,
        zoom,
        fitWidth,
        fitPage,
        containerHeight,
      )
      layouts.push({
        pageNumber,
        top,
        width: scaledSize.width,
        height: scaledSize.height,
      })
      top += scaledSize.height + PAGE_GAP
    }
    return layouts
  }, [
    containerWidth,
    containerHeight,
    defaultPageSize,
    fitWidth,
    fitPage,
    pageSizes,
    totalPages,
    zoom,
  ])

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current
    zoomAnchorRef.current = null
    if (!anchor || !pageLayouts[anchor.pageNumber - 1]) return
    const container = containerRef.current
    if (!container) return
    const pageEl = container.querySelector(`[data-page="${anchor.pageNumber}"]`)
    if (!pageEl || pageEl.offsetHeight <= 0) return
    const viewportMid = container.clientHeight / 2
    const targetScrollTop =
      pageEl.offsetTop +
      anchor.verticalRatio * pageEl.offsetHeight -
      viewportMid
    const maxScrollTop = Math.max(
      0,
      container.scrollHeight - container.clientHeight,
    )
    container.scrollTop = Math.min(
      maxScrollTop,
      Math.max(0, targetScrollTop),
    )
    const actualScrollTop = container.scrollTop

    if (anchor.horizontalRatio !== null && pageEl.offsetWidth > 0) {
      const targetScrollLeft =
        pageEl.offsetLeft +
        anchor.horizontalRatio * pageEl.offsetWidth -
        container.clientWidth / 2
      const maxScrollLeft = Math.max(
        0,
        container.scrollWidth - container.clientWidth,
      )
      container.scrollLeft = Math.min(
        maxScrollLeft,
        Math.max(0, targetScrollLeft),
      )
    }

    programmaticScrollRef.current = {
      pageNumber: anchor.pageNumber,
      scrollTop: actualScrollTop,
      smooth: false,
    }
  }, [pageLayouts])

  const saveProgress = useCallback(
    (page, total) => {
      const safeTotal = Math.max(1, Number(total) || 1)
      const safePage = clampPage(page, safeTotal)
      updateBookProgress(book.id, {
        progress: Math.round((safePage / safeTotal) * 100),
        currentPage: safePage,
        lastLocation: {
          page: safePage,
          chapterIndex: safePage - 1,
          scrollRatio: 0,
        },
      })
    },
    [book.id, updateBookProgress],
  )

  useEffect(() => {
    const page = clampPage(currentPage, totalPages)
    if (page === lastSavedPageRef.current) {
      pendingProgressRef.current = null
      return undefined
    }
    pendingProgressRef.current = { page, totalPages }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      const pending = pendingProgressRef.current
      pendingProgressRef.current = null
      if (!pending) return
      lastSavedPageRef.current = pending.page
      saveProgress(pending.page, pending.totalPages)
    }, PROGRESS_SAVE_DELAY_MS)
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
    }
  }, [currentPage, totalPages, saveProgress])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      const pending = pendingProgressRef.current
      if (!pending) return
      pendingProgressRef.current = null
      lastSavedPageRef.current = pending.page
      saveProgress(pending.page, pending.totalPages)
    }
  }, [saveProgress])

  const captureZoomAnchor = useCallback(() => {
    const container = containerRef.current
    if (!container) return null
    const pageNumber = clampPage(currentPage, totalPages)
    const pageEl = container.querySelector(`[data-page="${pageNumber}"]`)
    if (!pageEl || pageEl.offsetHeight <= 0) return null
    const viewportMid = container.clientHeight / 2
    const verticalRatio =
      (container.scrollTop + viewportMid - pageEl.offsetTop) /
      pageEl.offsetHeight
    const horizontalRatio =
      container.scrollWidth > container.clientWidth + 1 &&
      pageEl.offsetWidth > 0
        ? (container.scrollLeft +
            container.clientWidth / 2 -
            pageEl.offsetLeft) /
          pageEl.offsetWidth
        : null
    return { pageNumber, verticalRatio, horizontalRatio }
  }, [currentPage, totalPages])

  const applyZoom = useCallback(
    (mode, nextZoom) => {
      if (mode === zoomMode && nextZoom === zoom) {
        zoomAnchorRef.current = null
        return
      }
      zoomAnchorRef.current = captureZoomAnchor()
      setZoomMode(mode)
      setZoom(nextZoom)
    },
    [captureZoomAnchor, zoom, zoomMode],
  )

  const changeZoom = useCallback(
    (delta) => {
      applyZoom('custom', clampZoom(zoom + delta))
    },
    [applyZoom, zoom],
  )

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        changeZoom(ZOOM_STEP)
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault()
        changeZoom(-ZOOM_STEP)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [changeZoom])

  useEffect(() => {
    if (!viewMenuOpen) return undefined
    function handlePointerDown(event) {
      if (!viewMenuRef.current?.contains(event.target)) {
        setViewMenuOpen(false)
      }
    }
    function handleViewMenuKeyDown(event) {
      if (event.key !== 'Escape') return
      setViewMenuOpen(false)
      document.getElementById('reader-view-menu-trigger')?.focus()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleViewMenuKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleViewMenuKeyDown)
    }
  }, [viewMenuOpen])

  const displayTitle = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const isFavorite = Boolean(book.isFavorite)
  const zoomPercent = Math.round(zoom * 100)
  const zoomPresets = ZOOM_PRESETS.includes(zoomPercent)
    ? ZOOM_PRESETS
    : [...ZOOM_PRESETS, zoomPercent].sort((left, right) => left - right)
  const zoomSelectValue = fitWidth
    ? 'fit-width'
    : fitPage
      ? 'fit-page'
      : String(zoomPercent)
  const searchStatus = searchLoading
    ? '…'
    : `${searchIndex >= 0 ? searchIndex + 1 : 0} من ${searchResults.length}`
  const clampedPage = clampPage(currentPage, totalPages)
  const activeStart = Math.max(1, clampedPage - PAGE_WINDOW_RADIUS)
  const activeEnd = Math.min(totalPages, clampedPage + PAGE_WINDOW_RADIUS)

  const scrollToPage = useCallback(
    (pageNumber, { smooth = false } = {}) => {
      const container = containerRef.current
      const layout = pageLayouts[pageNumber - 1]
      if (!container || !layout) return
      const targetScrollTop =
        pageNumber === 1
          ? 0
          : Math.max(0, layout.top - PAGE_COLUMN_PADDING_Y)
      const behavior = smooth ? getPreferredScrollBehavior() : 'auto'

      if (behavior === 'smooth') {
        const maxScrollTop = Math.max(
          0,
          container.scrollHeight - container.clientHeight,
        )
        const boundedTarget = Math.min(targetScrollTop, maxScrollTop)
        if (Math.abs(boundedTarget - container.scrollTop) <= 1) {
          programmaticScrollRef.current = null
          return
        }
        programmaticScrollRef.current = {
          pageNumber,
          scrollTop: boundedTarget,
          smooth: true,
        }
        container.scrollTo({ top: boundedTarget, behavior: 'smooth' })
        return
      }

      const previousScrollTop = container.scrollTop
      container.scrollTop = targetScrollTop
      const actualScrollTop = container.scrollTop
      if (Math.abs(actualScrollTop - previousScrollTop) > 1) {
        programmaticScrollRef.current = {
          pageNumber,
          scrollTop: actualScrollTop,
          smooth: false,
        }
      } else {
        programmaticScrollRef.current = null
      }
    },
    [pageLayouts],
  )

  const handleSidebarPageSelect = useCallback(
    (pageNumber) => {
      const nextPage = clampPage(pageNumber, totalPages)
      setPageDraft(null)
      setCurrentPage(nextPage)
      scrollToPage(nextPage, { smooth: true })
    },
    [scrollToPage, totalPages],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container || totalPages <= 1) return undefined
    let frameId = 0

    function cancelProgrammaticScroll() {
      if (!programmaticScrollRef.current) return
      programmaticScrollRef.current = null
      container.scrollTo({ top: container.scrollTop, behavior: 'auto' })
    }

    function updatePageFromScroll() {
      frameId = 0
      const pending = programmaticScrollRef.current
      if (pending) {
        if (Math.abs(container.scrollTop - pending.scrollTop) <= 1) {
          programmaticScrollRef.current = null
          setCurrentPage((previous) =>
            previous === pending.pageNumber ? previous : pending.pageNumber,
          )
          return
        }
        if (pending.smooth) return
        programmaticScrollRef.current = null
      }
      const maxScrollTop = container.scrollHeight - container.clientHeight
      let nextPage = totalPages
      if (!(maxScrollTop > 0 && container.scrollTop >= maxScrollTop - 1)) {
        const anchor = container.scrollTop + SCROLL_READING_OFFSET
        const match = pageLayouts.find(
          (layout) => layout.top + layout.height > anchor,
        )
        nextPage = match?.pageNumber || 1
      }
      setCurrentPage((previous) =>
        previous === nextPage ? previous : nextPage,
      )
    }

    function handleScroll() {
      if (frameId) return
      frameId = window.requestAnimationFrame(updatePageFromScroll)
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    container.addEventListener('wheel', cancelProgrammaticScroll, {
      passive: true,
    })
    container.addEventListener('touchstart', cancelProgrammaticScroll, {
      passive: true,
    })
    container.addEventListener('pointerdown', cancelProgrammaticScroll, {
      passive: true,
    })
    return () => {
      container.removeEventListener('scroll', handleScroll)
      container.removeEventListener('wheel', cancelProgrammaticScroll)
      container.removeEventListener('touchstart', cancelProgrammaticScroll)
      container.removeEventListener('pointerdown', cancelProgrammaticScroll)
      if (frameId) window.cancelAnimationFrame(frameId)
    }
  }, [pageLayouts, totalPages])

  useEffect(() => {
    if (!pdfDoc || initialScrollDoneRef.current) return
    if (!pageLayouts.length) return
    initialScrollDoneRef.current = true
    scrollToPage(clampedPage)
  }, [clampedPage, pageLayouts, pdfDoc, scrollToPage])

  function goToPage(page) {
    const nextPage = clampPage(page, totalPages)
    setPageDraft(null)
    setCurrentPage(nextPage)
    scrollToPage(nextPage)
  }

  function changePage(delta) {
    goToPage(clampedPage + delta)
  }

  function commitPageDraft() {
    if (pageDraft === null) return
    const parsed = Number.parseInt(pageDraft, 10)
    setPageDraft(null)
    if (!Number.isFinite(parsed)) return
    goToPage(parsed)
  }

  function handlePageInputChange(event) {
    setPageDraft(event.target.value.replace(/\D/g, '').slice(0, 6))
  }

  function handlePageInputKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitPageDraft()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setPageDraft(null)
    }
  }

  function handleZoomSelectChange(event) {
    const value = event.target.value
    if (value === 'fit-width' || value === 'fit-page') {
      applyZoom(value, 1)
      return
    }
    const next = Number(value) / 100
    if (!Number.isFinite(next)) return
    applyZoom('custom', clampZoom(next))
  }

  function handleViewPreset(mode) {
    applyZoom(mode, 1)
    setViewMenuOpen(false)
  }

  async function toggleFullscreen() {
    setViewMenuOpen(false)
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.()
        return
      }
      await document.documentElement.requestFullscreen?.()
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
  }

  function handleSearchQueryChange(event) {
    const value = event.target.value
    setSearchQuery(value)
    setSearchIndex(-1)
    setSearchResults([])
    setSearchLoading(Boolean(value.trim()) && Boolean(pdfDoc))
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      stepSearch(event.shiftKey ? -1 : 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeSearch()
    }
  }

  function stepSearch(direction) {
    if (searchLoading || searchResults.length === 0) return
    const nextIndex =
      searchIndex < 0
        ? direction > 0
          ? 0
          : searchResults.length - 1
        : (searchIndex + direction + searchResults.length) %
          searchResults.length
    const result = searchResults[nextIndex]
    setSearchIndex(nextIndex)
    if (result.pageNumber !== clampedPage) goToPage(result.pageNumber)
  }

  function closeSearch() {
    setSearchOpen(false)
    setSearchLoading(false)
    window.requestAnimationFrame(() => searchToggleRef.current?.focus())
  }

  function toggleSearch() {
    if (searchOpen) {
      closeSearch()
      return
    }
    setSearchOpen(true)
    if (searchQuery.trim() && pdfDoc) setSearchLoading(true)
    window.requestAnimationFrame(() => searchInputRef.current?.focus())
  }

  return (
    <div
      dir="rtl"
      className={`relative grid h-screen grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-[#1E1E20] font-body text-[#F1F1F1] antialiased ${
        sidebarOpen
          ? 'grid-cols-[210px_minmax(0,1fr)]'
          : 'grid-cols-[minmax(0,1fr)]'
      }`}
    >
      <header
        role="toolbar"
        aria-label="شريط أدوات القارئ"
        className="col-span-full h-11 shrink-0 border-b border-white/10 bg-[#2B2B2E] text-[#F1F1F1]"
      >
        <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center gap-3 px-3">
          <div className="flex min-w-0 items-center gap-4">
            <BackToLibraryLink compact />

            <button
              type="button"
              aria-label="إظهار أو إخفاء المصغرات"
              aria-pressed={sidebarOpen}
              aria-controls="reader-sidebar"
              title="المصغرات"
              onClick={() => setSidebarOpen((previous) => !previous)}
              className={HEADER_ICON_BUTTON_CLASS}
            >
              <AppIcon name="dock_to_right" size={17} />
            </button>

            <div
              role="group"
              aria-label="التنقل بين الصفحات"
              className="flex items-center gap-2"
            >
              <PageButton
                label="الصفحة السابقة"
                icon="arrow_forward"
                onClick={() => changePage(-1)}
                disabled={clampedPage <= 1}
              />

              <div
                dir="rtl"
                className="flex h-8 min-h-8 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 font-mono text-label-md font-semibold leading-none text-[#F1F1F1] tabular-nums focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#F1F1F1]"
              >
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  aria-label={`الانتقال إلى صفحة، الصفحة الحالية ${clampedPage} من ${totalPages}`}
                  title="أدخل رقم الصفحة ثم اضغط Enter"
                  value={pageDraft ?? String(clampedPage)}
                  onChange={handlePageInputChange}
                  onBlur={commitPageDraft}
                  onKeyDown={handlePageInputKeyDown}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-12 w-12 min-w-0 border-0 bg-transparent p-0 text-center font-mono text-label-md font-semibold text-[#F1F1F1] outline-none"
                />
                <span className="whitespace-nowrap font-label text-label-md">
                  من {totalPages}
                </span>
              </div>

              <PageButton
                label="الصفحة التالية"
                icon="arrow_back"
                onClick={() => changePage(1)}
                disabled={clampedPage >= totalPages}
              />
            </div>
          </div>

          <h1
            dir="auto"
            title={displayTitle}
            className="min-w-0 max-w-[min(20rem,26vw)] truncate text-center font-headline text-title-md font-bold text-white"
          >
            {displayTitle}
          </h1>

          <div
            ref={viewMenuRef}
            role="group"
            aria-label="أدوات العرض"
            className="relative flex min-w-0 items-center justify-end gap-4"
          >
            <div
              dir="ltr"
              className="group relative flex h-12 w-auto min-w-[7.75rem] shrink-0 items-center px-3"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 h-8 -translate-y-1/2 rounded-md border border-white/15 bg-white/10 transition-colors group-hover:bg-white/15"
              />
              <select
                aria-label="مستوى التكبير"
                title="مستوى التكبير"
                value={zoomSelectValue}
                onChange={handleZoomSelectChange}
                className="relative z-10 h-12 min-h-12 w-full cursor-pointer appearance-none rounded-md bg-transparent ps-2.5 pe-6 text-center font-label text-xs font-semibold leading-none text-[#F1F1F1] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#F1F1F1]"
              >
                {zoomPresets.map((preset) => (
                  <option key={preset} value={String(preset)}>
                    {preset}%
                  </option>
                ))}
                <option value="fit-page">ملاءمة الصفحة</option>
                <option value="fit-width">ملاءمة العرض</option>
              </select>
              <AppIcon
                name="expand_more"
                size={14}
                className="pointer-events-none absolute inset-e-2 z-10 text-[#D4D4DC]"
              />
            </div>

            <button
              type="button"
              aria-label={
                isFavorite
                  ? `إزالة ${displayTitle} من المفضلة`
                  : `إضافة ${displayTitle} إلى المفضلة`
              }
              aria-pressed={isFavorite}
              title={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
              onClick={() => toggleFavorite(book.id)}
              className={HEADER_ICON_BUTTON_CLASS}
            >
              <AppIcon
                name="bookmark"
                size={17}
                fill={isFavorite ? 'currentColor' : 'none'}
                className={isFavorite ? 'text-[#FBBF24]' : undefined}
              />
            </button>

            <button
              ref={searchToggleRef}
              type="button"
              aria-label="إظهار أو إخفاء البحث في الكتاب"
              aria-pressed={searchOpen}
              aria-expanded={searchOpen}
              aria-controls="reader-search-bar"
              title="البحث في الكتاب"
              onClick={toggleSearch}
              className={HEADER_ICON_BUTTON_CLASS}
            >
              <AppIcon name="search" size={17} />
            </button>

            <button
              id="reader-view-menu-trigger"
              type="button"
              aria-label="قائمة العرض"
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
              aria-controls={viewMenuOpen ? 'reader-view-menu' : undefined}
              title="خيارات العرض"
              onClick={() => setViewMenuOpen((previous) => !previous)}
              className={HEADER_ICON_BUTTON_CLASS}
            >
              <AppIcon name="menu" size={18} />
            </button>

            {viewMenuOpen ? (
              <div
                id="reader-view-menu"
                role="menu"
                aria-label="خيارات العرض"
                className="absolute inset-e-0 top-[calc(100%+2px)] z-50 w-56 rounded-md border border-white/15 bg-[#232326] p-1 shadow-[0_12px_30px_rgba(0,0,0,0.35)]"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={zoomMode === 'fit-width'}
                  onClick={() => handleViewPreset('fit-width')}
                  className={VIEW_MENU_ITEM_CLASS}
                >
                  <AppIcon name="fit_screen" size={16} />
                  <span className="flex-1">ملاءمة العرض</span>
                  {zoomMode === 'fit-width' ? (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-[#80D5FC]"
                    />
                  ) : null}
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={zoomMode === 'fit-page'}
                  onClick={() => handleViewPreset('fit-page')}
                  className={VIEW_MENU_ITEM_CLASS}
                >
                  <AppIcon name="fit_page" size={16} />
                  <span className="flex-1">ملاءمة الصفحة</span>
                  {zoomMode === 'fit-page' ? (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-[#80D5FC]"
                    />
                  ) : null}
                </button>
                <div role="separator" className="my-1 h-px bg-white/10" />
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={isFullscreen}
                  onClick={toggleFullscreen}
                  className={VIEW_MENU_ITEM_CLASS}
                >
                  <AppIcon
                    name={isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
                    size={16}
                  />
                  <span className="flex-1">
                    {isFullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {searchOpen ? (
        <div
          id="reader-search-bar"
          role="search"
          aria-label="البحث داخل الكتاب"
          className="reader-search-card absolute left-4 top-11 z-40 mt-2 w-95 max-w-[calc(100%-2rem)] rounded-lg border border-white/15 bg-[#242427] p-2 shadow-xl"
        >
          <div className="flex items-center gap-1.5">
            <div className="relative flex h-8 min-w-0 flex-1 items-center rounded-md border border-white/15 bg-[#2B2B2E] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#F1F1F1]">
              <AppIcon
                name="search"
                size={16}
                className="pointer-events-none absolute inset-s-2.5 top-1/2 -translate-y-1/2 text-[#D4D4DC]"
              />
              <label htmlFor="reader-search-input" className="sr-only">
                ابحث داخل الكتاب
              </label>
              <input
                ref={searchInputRef}
                id="reader-search-input"
                type="search"
                dir="auto"
                value={searchQuery}
                onChange={handleSearchQueryChange}
                onKeyDown={handleSearchKeyDown}
                placeholder="ابحث داخل الكتاب..."
                className="h-12 w-full min-w-0 rounded-md border-0 bg-transparent ps-8 pe-2 font-body text-body-md text-[#F1F1F1] outline-none placeholder:text-[#D4D4DC]"
              />
            </div>
            <span
              id="reader-search-count"
              role="status"
              className="shrink-0 whitespace-nowrap px-1 font-mono text-xs text-[#D4D4DC] tabular-nums"
            >
              {searchStatus}
            </span>
            <button
              type="button"
              aria-label="النتيجة السابقة"
              title="النتيجة السابقة"
              onClick={() => stepSearch(-1)}
              disabled={searchLoading || searchResults.length === 0}
              className={SEARCH_CONTROL_CLASS}
            >
              <AppIcon name="arrow_upward" size={17} />
            </button>
            <button
              type="button"
              aria-label="النتيجة التالية"
              title="النتيجة التالية"
              onClick={() => stepSearch(1)}
              disabled={searchLoading || searchResults.length === 0}
              className={SEARCH_CONTROL_CLASS}
            >
              <AppIcon name="arrow_downward" size={17} />
            </button>
            <button
              type="button"
              aria-label="إغلاق البحث"
              title="إغلاق البحث"
              onClick={closeSearch}
              className={SEARCH_CONTROL_CLASS}
            >
              <AppIcon name="close" size={17} />
            </button>
          </div>
        </div>
      ) : null}

      {sidebarOpen ? (
        <ReaderSidebar
          dir="rtl"
          pdfDoc={pdfDoc}
          pdfLoading={pdfLoading}
          totalPages={totalPages}
          currentPage={clampedPage}
          pageLabelPrefix={READER_PAGE_LABEL_PREFIX}
          tocItems={outline.items}
          tocLoading={outline.loading || (sidebarOpen && pdfLoading)}
          onSelectPage={handleSidebarPageSelect}
        />
      ) : null}

      <main
        ref={containerRef}
        aria-label="صفحة الكتاب"
        aria-busy={pdfLoading}
        className="relative min-h-0 min-w-0 overflow-auto bg-[#1E1E20] px-6"
      >
        <div className="flex w-max min-w-full flex-col items-center gap-6 py-6">
          {pageLayouts.map((layout) => {
            const { pageNumber } = layout
            const isActive =
              pageNumber >= activeStart && pageNumber <= activeEnd
            return (
              <div
                key={pageNumber}
                data-page={pageNumber}
                aria-hidden={isActive ? undefined : 'true'}
                className="relative shrink-0 overflow-hidden rounded-sm bg-[#38383D] shadow-2xl"
                style={{
                  width: `${layout.width}px`,
                  height: `${layout.height}px`,
                }}
              >
                {isActive && pdfDoc ? (
                  <ActivePdfPage
                    pdfDoc={pdfDoc}
                    pageNumber={pageNumber}
                    totalPages={totalPages}
                    displayTitle={displayTitle}
                    containerWidth={containerWidth}
                    containerHeight={containerHeight}
                    zoom={zoom}
                    fitWidth={fitWidth}
                    fitPage={fitPage}
                    onPageSize={handlePageSize}
                    isCurrent={pageNumber === clampedPage}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center font-mono text-label-md font-semibold text-[#F1F1F1]"
                  >
                    {pageNumber}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {pdfLoading ? (
          <p
            role="status"
            className="pointer-events-none absolute inset-0 flex items-center justify-center font-body text-body-lg text-[#F1F1F1]"
          >
            جارٍ تحميل الصفحة...
          </p>
        ) : null}

        {pdfError ? (
          <p
            role="alert"
            className="absolute inset-0 flex items-center justify-center p-6 text-center font-body text-body-lg text-[#F1F1F1]"
          >
            {pdfError}
          </p>
        ) : null}
      </main>
    </div>
  )
}
