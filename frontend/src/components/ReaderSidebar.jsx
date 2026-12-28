import { useEffect, useMemo, useRef, useState } from 'react'
import {
  isRenderCancellation,
  renderPageToCanvas,
} from '../utils/hof/renderPageToCanvas'

const THUMBNAIL_ROOT_MARGIN = '120px 0px'
const SIDEBAR_TABS = [
  {
    key: 'thumbs',
    label: 'المصغرات',
    tabId: 'reader-sidebar-tab-thumbs',
    panelId: 'reader-sidebar-panel-thumbs',
  },
  {
    key: 'toc',
    label: 'الفهرس',
    tabId: 'reader-sidebar-tab-toc',
    panelId: 'reader-sidebar-panel-toc',
  },
]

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

function createPageNumbers(totalPages) {
  const count = Math.max(0, Math.floor(Number(totalPages) || 0))
  return Array.from({ length: count }, (_, index) => index + 1)
}

function SidebarTabs({ activeTab, onChange }) {
  const tabRefs = useRef([])
  const activeIndex = Math.max(
    0,
    SIDEBAR_TABS.findIndex((tab) => tab.key === activeTab),
  )

  function handleKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? SIDEBAR_TABS.length - 1
          : (activeIndex + 1) % SIDEBAR_TABS.length
    const nextTab = SIDEBAR_TABS[nextIndex]
    onChange(nextTab.key)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label="تبديل عرض الشريط الجانبي"
      className="grid shrink-0 grid-cols-2 border-t border-white/10 bg-[#242427]"
    >
      {SIDEBAR_TABS.map((tab, index) => {
        const isActive = tab.key === activeTab
        return (
          <button
            key={tab.key}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            id={tab.tabId}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={tab.panelId}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.key)}
            onKeyDown={handleKeyDown}
            className={`min-h-12 border-t-2 px-2 py-2 text-center font-label text-label-md whitespace-normal transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#80D5FC] ${
              isActive
                ? 'border-[#80D5FC] bg-[#80D5FC]/10 text-[#80D5FC]'
                : 'border-transparent text-[#D4D4DC] hover:bg-white/10 hover:text-[#F1F1F1]'
            }`}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

function ThumbnailSkeleton() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2"
    >
      <span className="block h-1 w-8 rounded-full bg-[#80D5FC]/40" />
      <span className="block h-1 w-12 rounded-full bg-white/15" />
      <span className="block h-1 w-10 rounded-full bg-white/15" />
      <span className="block h-1 w-11 rounded-full bg-white/15" />
    </span>
  )
}

function ThumbnailCanvas({ pdfDoc, pageNumber }) {
  const canvasRef = useRef(null)
  const [rendered, setRendered] = useState(null)
  const isReady =
    rendered?.pdfDoc === pdfDoc && rendered?.pageNumber === pageNumber

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function renderThumbnail() {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return
        const canvas = canvasRef.current
        if (!canvas) return
        await renderPageToCanvas(page, canvas, {
          scale: 0.25,
          dpr: globalThis.devicePixelRatio || 1,
          signal: controller.signal,
          applyViewportSize: false,
        })
        if (!cancelled) setRendered({ pdfDoc, pageNumber })
      } catch (error) {
        if (!cancelled && !isRenderCancellation(error)) {
          setRendered(null)
        }
      }
    }

    renderThumbnail()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [pdfDoc, pageNumber])

  return (
    <span className="absolute inset-1.5 flex items-center justify-center">
      <canvas
        ref={canvasRef}
        dir="ltr"
        aria-hidden="true"
        className={`block h-full w-full bg-white object-contain transition-opacity duration-state-change ease-state-change ${
          isReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {!isReady ? <ThumbnailSkeleton /> : null}
    </span>
  )
}

function PageThumbnail({
  pdfDoc,
  pageNumber,
  isActive,
  isVisible,
  pageLabelPrefix,
  onSelectPage,
}) {
  return (
    <button
      type="button"
      data-thumb-page={pageNumber}
      data-page={pageNumber}
      aria-label={`${pageLabelPrefix}${pageNumber}`}
      aria-current={isActive ? 'page' : undefined}
      onClick={() => onSelectPage?.(pageNumber)}
      className="group flex w-full flex-col items-center gap-1.5 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80D5FC]"
    >
      <span
        data-active={isActive ? 'true' : 'false'}
        className={`relative block aspect-[3/4] w-full overflow-hidden rounded-sm border p-1.5 transition-colors duration-state-change ease-state-change ${
          isActive
            ? 'border-[#80D5FC] bg-[#323236] shadow-[0_0_0_3px_rgba(128,213,252,0.22)]'
            : 'border-white/15 bg-[#323236] group-hover:border-[#80D5FC]/70'
        }`}
      >
        {isVisible ? (
          <ThumbnailCanvas pdfDoc={pdfDoc} pageNumber={pageNumber} />
        ) : (
          <ThumbnailSkeleton />
        )}
      </span>
      <span
        className={`w-full text-center font-mono text-mono-badge tabular-nums transition-colors duration-state-change ease-state-change ${
          isActive
            ? 'font-bold text-[#80D5FC]'
            : 'text-[#D4D4DC] group-hover:text-[#F1F1F1]'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  )
}

function ThumbnailPanel({
  active,
  pdfDoc,
  loading,
  totalPages,
  currentPage,
  pageLabelPrefix,
  onSelectPage,
}) {
  const scrollRef = useRef(null)
  const gridRef = useRef(null)
  const pages = useMemo(() => createPageNumbers(totalPages), [totalPages])
  const [visiblePages, setVisiblePages] = useState(() => new Set())
  const supportsIntersectionObserver =
    typeof IntersectionObserver !== 'undefined'

  useEffect(() => {
    if (
      !active ||
      !pdfDoc ||
      !supportsIntersectionObserver ||
      !gridRef.current ||
      !scrollRef.current
    ) {
      return undefined
    }
    const cards = gridRef.current.querySelectorAll('[data-thumb-page]')
    if (cards.length === 0) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        setVisiblePages((previous) => {
          let changed = false
          const next = new Set(previous)
          for (const entry of entries) {
            const pageNumber = Number(
              entry.target.getAttribute('data-thumb-page'),
            )
            if (!Number.isFinite(pageNumber)) continue
            if (entry.isIntersecting) {
              if (!next.has(pageNumber)) {
                next.add(pageNumber)
                changed = true
              }
            } else if (next.delete(pageNumber)) {
              changed = true
            }
          }
          return changed ? next : previous
        })
      },
      {
        root: scrollRef.current,
        rootMargin: THUMBNAIL_ROOT_MARGIN,
        threshold: 0.01,
      },
    )
    cards.forEach((card) => observer.observe(card))
    return () => observer.disconnect()
  }, [active, pdfDoc, pages, supportsIntersectionObserver])

  useEffect(() => {
    if (!active || !pdfDoc) return
    const activeCard = scrollRef.current?.querySelector(
      `[data-thumb-page="${currentPage}"]`,
    )
    activeCard?.scrollIntoView?.({
      block: 'nearest',
      behavior: getPreferredScrollBehavior(),
    })
  }, [active, currentPage, pdfDoc])

  function renderBody() {
    if (!pdfDoc) {
      return (
        <p
          role="status"
          className="p-3 font-body text-body-md text-[#D4D4DC]"
        >
          {loading
            ? 'جارٍ تحميل مصغرات الصفحات...'
            : 'تعذّر تحميل مصغرات الصفحات.'}
        </p>
      )
    }
    if (pages.length === 0) {
      return (
        <p
          role="status"
          className="p-3 font-body text-body-md text-[#D4D4DC]"
        >
          لا تتوفر صفحات لعرض مصغراتها.
        </p>
      )
    }
    return (
      <div ref={gridRef} className="grid grid-cols-2 gap-3 p-3">
        {pages.map((pageNumber) => (
          <PageThumbnail
            key={pageNumber}
            pdfDoc={pdfDoc}
            pageNumber={pageNumber}
            isActive={pageNumber === currentPage}
            isVisible={
              active &&
              (!supportsIntersectionObserver || visiblePages.has(pageNumber))
            }
            pageLabelPrefix={pageLabelPrefix}
            onSelectPage={onSelectPage}
          />
        ))}
      </div>
    )
  }

  return (
    <div
      id="reader-sidebar-panel-thumbs"
      role="tabpanel"
      aria-labelledby="reader-sidebar-tab-thumbs"
      hidden={!active}
      tabIndex={0}
      ref={scrollRef}
      className="min-h-0 flex-1 overflow-y-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#80D5FC]"
    >
      {renderBody()}
    </div>
  )
}

function OutlinePanel({ active, items, loading, currentPage, onSelectPage }) {
  return (
    <nav
      id="reader-sidebar-panel-toc"
      role="tabpanel"
      aria-labelledby="reader-sidebar-tab-toc"
      hidden={!active}
      tabIndex={0}
      className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#80D5FC]"
    >
      {items.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const hasPage =
              Number.isInteger(item.pageNumber) && item.pageNumber > 0
            const isActive = hasPage && item.pageNumber === currentPage
            const depth = Math.max(0, Number(item.depth) || 0)
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  disabled={!hasPage}
                  onClick={() => {
                    if (hasPage) onSelectPage?.(item.pageNumber)
                  }}
                  style={{
                    paddingInlineStart: `${12 + depth * 16}px`,
                    paddingInlineEnd: '12px',
                  }}
                  className={`flex min-h-12 w-full min-w-0 items-center rounded-md py-2 text-start font-body text-body-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#80D5FC] disabled:cursor-default disabled:opacity-60 ${
                    isActive
                      ? 'bg-[#80D5FC]/15 font-semibold text-[#80D5FC]'
                      : 'text-[#F1F1F1] hover:bg-white/10'
                  }`}
                >
                  <span
                    dir="auto"
                    className="block min-w-0 text-start whitespace-normal break-words"
                  >
                    {item.title}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p role="status" className="font-body text-body-md text-[#D4D4DC]">
          {loading
            ? 'جارٍ تحميل فهرس الملف...'
            : 'لا يتوفر فهرس لهذا الملف؛ استخدم مصغرات الصفحات للتنقل.'}
        </p>
      )}
    </nav>
  )
}

export default function ReaderSidebar({
  dir = 'rtl',
  pdfDoc = null,
  pdfLoading = false,
  totalPages = 0,
  currentPage = 1,
  pageLabelPrefix = 'صفحة ',
  tocItems = [],
  tocLoading = false,
  onSelectPage,
}) {
  const [activeTab, setActiveTab] = useState('thumbs')

  return (
    <aside
      id="reader-sidebar"
      dir={dir}
      aria-label="مصغرات الصفحات والفهرس"
      className="flex min-h-0 min-w-0 flex-col overflow-hidden border-e border-white/10 bg-[#242427] text-[#F1F1F1]"
    >
      <ThumbnailPanel
        active={activeTab === 'thumbs'}
        pdfDoc={pdfDoc}
        loading={pdfLoading}
        totalPages={totalPages}
        currentPage={currentPage}
        pageLabelPrefix={pageLabelPrefix}
        onSelectPage={onSelectPage}
      />
      <OutlinePanel
        active={activeTab === 'toc'}
        items={tocItems}
        loading={tocLoading}
        currentPage={currentPage}
        onSelectPage={onSelectPage}
      />
      <SidebarTabs activeTab={activeTab} onChange={setActiveTab} />
    </aside>
  )
}
