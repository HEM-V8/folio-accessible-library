import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppIcon from '../components/AppIcon'
import { useLibrary } from '../context/LibraryContext'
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

const TOOLBAR_BUTTON_CLASS =
  'inline-flex h-12 min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-md font-label text-label-md font-semibold text-[#F1F1F1] transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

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

function getScaledPageSize(baseSize, containerWidth, zoom, fitWidth) {
  const baseWidth = Math.max(1, Number(baseSize?.width) || 1)
  const baseHeight = Math.max(1, Number(baseSize?.height) || 1)
  const available = Math.max(
    280,
    (containerWidth || 960) - (fitWidth ? 0 : 8),
  )
  const fitToWidthScale = available / baseWidth
  const scale = Math.max(0.4, fitToWidthScale * zoom)
  return {
    scale,
    width: baseWidth * scale,
    height: baseHeight * scale,
  }
}

function BackToLibraryLink() {
  return (
    <Link
      to="/"
      aria-label="العودة للمكتبة"
      title="العودة للمكتبة"
      className={`${TOOLBAR_BUTTON_CLASS} gap-2 px-3`}
    >
      <AppIcon name="arrow_forward" size={20} />
      <span className="whitespace-nowrap">العودة للمكتبة</span>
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
      className="group inline-flex h-12 min-h-[48px] w-12 min-w-[48px] shrink-0 items-center justify-center rounded-md bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-[#F1F1F1] transition-colors group-hover:bg-white/20">
        <AppIcon name={icon} size={20} />
      </span>
    </button>
  )
}

function ReaderMessage({ children }) {
  return (
    <main
      dir="rtl"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#2A2A2E] p-6 text-center font-body text-[#F1F1F1]"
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
  zoom,
  fitWidth,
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
    zoom,
    fitWidth,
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
  const { updateBookProgress } = useLibrary()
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
  const containerRef = useRef(null)
  const saveTimerRef = useRef(null)
  const pendingProgressRef = useRef(null)
  const lastSavedPageRef = useRef(initialPage)
  const initialScrollDoneRef = useRef(false)
  const programmaticScrollRef = useRef(null)

  const fitWidth = zoomMode === 'fit-width'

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

    function updateContainerWidth() {
      const styles = window.getComputedStyle(element)
      const horizontalPadding =
        (Number.parseFloat(styles.paddingLeft) || 0) +
        (Number.parseFloat(styles.paddingRight) || 0)
      setContainerWidth(Math.max(0, element.clientWidth - horizontalPadding))
    }

    updateContainerWidth()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateContainerWidth)
      return () => window.removeEventListener('resize', updateContainerWidth)
    }
    const observer = new ResizeObserver(updateContainerWidth)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const totalPages = Math.max(1, Number(numPages) || Number(book.pages) || 1)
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
    defaultPageSize,
    fitWidth,
    pageSizes,
    totalPages,
    zoom,
  ])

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

  const changeZoom = useCallback(
    (delta) => {
      setZoomMode('custom')
      setZoom((previous) => clampZoom(previous + delta))
    },
    [setZoomMode],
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

  const displayTitle = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const zoomPercent = Math.round(zoom * 100)
  const zoomPresets = ZOOM_PRESETS.includes(zoomPercent)
    ? ZOOM_PRESETS
    : [...ZOOM_PRESETS, zoomPercent].sort((left, right) => left - right)
  const zoomSelectValue = fitWidth ? 'fit-width' : String(zoomPercent)
  const clampedPage = clampPage(currentPage, totalPages)
  const activeStart = Math.max(1, clampedPage - PAGE_WINDOW_RADIUS)
  const activeEnd = Math.min(totalPages, clampedPage + PAGE_WINDOW_RADIUS)

  const scrollToPage = useCallback(
    (pageNumber) => {
      const container = containerRef.current
      const layout = pageLayouts[pageNumber - 1]
      if (!container || !layout) return
      const targetScrollTop =
        pageNumber === 1
          ? 0
          : Math.max(0, layout.top - PAGE_COLUMN_PADDING_Y)
      const previousScrollTop = container.scrollTop
      container.scrollTop = targetScrollTop
      const actualScrollTop = container.scrollTop
      if (Math.abs(actualScrollTop - previousScrollTop) > 1) {
        programmaticScrollRef.current = {
          pageNumber,
          scrollTop: actualScrollTop,
        }
      } else {
        programmaticScrollRef.current = null
      }
    },
    [pageLayouts],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container || totalPages <= 1) return undefined
    let frameId = 0

    function updatePageFromScroll() {
      frameId = 0
      const pending = programmaticScrollRef.current
      if (pending) {
        programmaticScrollRef.current = null
        if (Math.abs(container.scrollTop - pending.scrollTop) <= 1) {
          setCurrentPage((previous) =>
            previous === pending.pageNumber ? previous : pending.pageNumber,
          )
          return
        }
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
    return () => {
      container.removeEventListener('scroll', handleScroll)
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
    if (value === 'fit-width') {
      setZoomMode('fit-width')
      setZoom(1)
      return
    }
    const next = Number(value) / 100
    if (!Number.isFinite(next)) return
    setZoomMode('custom')
    setZoom(clampZoom(next))
  }

  return (
    <div
      dir="rtl"
      className="flex h-screen flex-col overflow-hidden bg-[#2A2A2E] font-body text-[#F1F1F1] antialiased"
    >
      <header
        role="toolbar"
        aria-label="شريط أدوات القارئ"
        className="h-12 shrink-0 bg-[#38383D] text-[#F1F1F1]"
      >
        <div className="grid h-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <BackToLibraryLink />
            <h1
              dir="auto"
              title={displayTitle}
              className="min-w-0 truncate font-headline text-title-md"
            >
              {displayTitle}
            </h1>
          </div>

          <div
            dir="ltr"
            role="group"
            aria-label="التحكم في التكبير"
            className="flex items-center justify-center gap-1"
          >
            <button
              type="button"
              aria-label="تصغير حجم الصفحة"
              title="تصغير (-)"
              onClick={() => changeZoom(-ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              className={`${TOOLBAR_BUTTON_CLASS} w-12`}
            >
              <span
                aria-hidden="true"
                className="font-mono text-title-lg font-bold leading-none"
              >
                -
              </span>
            </button>

            <select
              aria-label="مستوى التكبير"
              title="مستوى التكبير"
              value={zoomSelectValue}
              onChange={handleZoomSelectChange}
              className="h-12 min-h-[48px] min-w-[132px] cursor-pointer rounded-md border border-white/20 bg-white/10 px-2 font-label text-label-md font-semibold text-[#F1F1F1] outline-none focus-visible:border-[#F1F1F1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1]"
            >
              {zoomPresets.map((preset) => (
                <option key={preset} value={String(preset)}>
                  {preset}%
                </option>
              ))}
              <option value="fit-width">ملاءمة العرض / Fit Width</option>
            </select>

            <button
              type="button"
              aria-label="تكبير حجم الصفحة"
              title="تكبير (+)"
              onClick={() => changeZoom(ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              className={`${TOOLBAR_BUTTON_CLASS} w-12`}
            >
              <span
                aria-hidden="true"
                className="font-mono text-title-lg font-bold leading-none"
              >
                +
              </span>
            </button>
          </div>

          <div
            role="group"
            aria-label="التنقل بين الصفحات"
            className="flex min-w-0 items-center justify-end gap-1"
          >
            <PageButton
              label="الصفحة السابقة"
              icon="arrow_forward"
              onClick={() => changePage(-1)}
              disabled={clampedPage <= 1}
            />

            <div className="flex h-12 items-center gap-1">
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
                className="h-12 w-14 min-w-[48px] rounded-md border border-white/20 bg-white/10 px-1 text-center font-mono text-label-md font-semibold tabular-nums text-[#F1F1F1] outline-none focus-visible:border-[#F1F1F1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F1F1F1]"
              />
              <span className="whitespace-nowrap font-label text-label-md text-[#F1F1F1] tabular-nums">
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
      </header>

      <main
        ref={containerRef}
        aria-label="صفحة الكتاب"
        aria-busy={pdfLoading}
        className="relative flex-1 min-h-0 overflow-auto bg-[#2A2A2E] px-6"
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
                    zoom={zoom}
                    fitWidth={fitWidth}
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
