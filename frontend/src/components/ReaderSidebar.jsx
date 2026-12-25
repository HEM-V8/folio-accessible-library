import { useEffect, useMemo, useRef, useState } from 'react'
import {
  isRenderCancellation,
  renderPageToCanvas,
} from '../utils/hof/renderPageToCanvas'

const THUMBNAIL_ROOT_MARGIN = '120px 0px'
const SIDEBAR_TABS = [
  {
    key: 'thumbs',
    label: 'مصغرات الصفحات',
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
      className="grid grid-cols-2 border-b border-arch-border"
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
            className={`min-h-[48px] min-w-[48px] px-2 py-2 border-b-2 font-label text-label-md lang-ar whitespace-normal text-center transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-[-4px] focus-visible:outline-primary ${
              isActive
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-transparent text-on-surface-muted hover:bg-surface-container hover:text-on-surface'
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
      <span className="block h-1 w-8 rounded-full bg-primary/35" />
      <span className="block h-1 w-12 rounded-full bg-surface-container-high" />
      <span className="block h-1 w-10 rounded-full bg-surface-container-high" />
      <span className="block h-1 w-11 rounded-full bg-surface-container-high" />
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
        aria-hidden="true"
        className={`block h-full w-full object-contain transition-opacity duration-state-change ease-state-change ${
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
      className="group flex flex-col items-center gap-1.5 rounded-sm focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span
        data-active={isActive ? 'true' : 'false'}
        className="reader-thumb-card relative block aspect-[3/4] w-full overflow-hidden rounded-sm p-1.5"
      >
        {isVisible ? (
          <ThumbnailCanvas pdfDoc={pdfDoc} pageNumber={pageNumber} />
        ) : (
          <ThumbnailSkeleton />
        )}
      </span>
      <span
        className={`font-mono text-mono-badge tabular-nums transition-colors duration-state-change ease-state-change ${
          isActive ? 'font-bold text-primary' : 'text-on-surface-muted'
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
  isPdf,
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
    activeCard?.scrollIntoView?.({ block: 'nearest' })
  }, [active, currentPage, pdfDoc])

  function renderBody() {
    if (!pdfDoc) {
      return (
        <p role="status" className="font-body text-body-md text-on-surface-muted">
          {loading
            ? 'جارٍ تحميل مصغرات الصفحات...'
            : isPdf
              ? 'تعذّر تحميل مصغرات الصفحات.'
              : 'مصغرات الصفحات متاحة لملفات PDF فقط.'}
        </p>
      )
    }
    if (pages.length === 0) {
      return (
        <p role="status" className="font-body text-body-md text-on-surface-muted">
          لا تتوفر صفحات لعرض مصغراتها.
        </p>
      )
    }
    return (
      <div ref={gridRef} className="grid grid-cols-2 gap-3">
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
      className="flex-1 overflow-y-auto p-3"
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
      className="flex-1 overflow-y-auto p-3 flex flex-col gap-1"
    >
      {items.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const hasPage = Number.isInteger(item.page) && item.page > 0
            const isActive = hasPage && item.page === currentPage
            const depth = Math.max(0, Number(item.depth) || 0)
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  disabled={!hasPage}
                  onClick={() => {
                    if (hasPage) onSelectPage?.(item.page)
                  }}
                  style={{
                    paddingInlineStart: `${12 + depth * 16}px`,
                    paddingInlineEnd: '12px',
                  }}
                  className={`w-full text-start min-h-[48px] py-2 rounded-sm font-body text-body-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-70 ${
                    isActive
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span dir="auto" className="block text-start">
                    {item.label}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p role="status" className="font-body text-body-md text-on-surface-muted">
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
  bookTitle = '',
  pdfDoc = null,
  isPdf = false,
  pdfLoading = false,
  totalPages = 0,
  currentPage = 1,
  pageLabelPrefix = 'Page ',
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
      className="reader-sidebar fixed md:sticky top-12 start-0 md:start-auto z-40 md:z-auto flex h-[calc(100vh-48px)] w-[272px] shrink-0 flex-col overflow-hidden border-e border-arch-border bg-surface text-on-surface shadow-xl md:shadow-none"
    >
      <header className="border-b border-arch-border px-4 py-3">
        <h2
          dir="auto"
          className="truncate font-title text-title-md text-on-surface"
          title={bookTitle}
        >
          {bookTitle}
        </h2>
      </header>
      <SidebarTabs activeTab={activeTab} onChange={setActiveTab} />
      <ThumbnailPanel
        active={activeTab === 'thumbs'}
        pdfDoc={pdfDoc}
        isPdf={isPdf}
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
    </aside>
  )
}
