import { useCallback, useEffect, useRef, useState } from 'react'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export const DEFAULT_PDF_ZOOM = 1

const PDFJS_ASSET_BASE_URL = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}pdfjs/`
const MAX_CANVAS_AREA = 16_777_216

let pdfjsModulePromise = null

function loadPdfjs() {
  pdfjsModulePromise ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
    return pdfjs
  })
  return pdfjsModulePromise
}

function clampPage(page, total) {
  const max = Math.max(1, Number(total) || 1)
  const value = Math.round(Number(page) || 1)
  return Math.min(max, Math.max(1, value))
}

function measureContentWidth(element) {
  if (!element) return 0
  const styles = window.getComputedStyle(element)
  const horizontalPadding =
    (Number.parseFloat(styles.paddingLeft) || 0) +
    (Number.parseFloat(styles.paddingRight) || 0)
  return Math.max(0, element.clientWidth - horizontalPadding)
}

function resolveOutputScale(viewport) {
  const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3)
  const area = viewport.width * viewport.height
  if (!(area > 0)) return pixelRatio
  return Math.min(pixelRatio, Math.max(Math.sqrt(MAX_CANVAS_AREA / area), 0.25))
}

export default function usePdfRenderer({
  enabled = false,
  url = '',
  currentPage = 1,
  zoom = DEFAULT_PDF_ZOOM,
  fitWidth = false,
  mode = 'original',
  containerRef,
  canvasRef,
  onLoaded,
}) {
  const [pdfDoc, setPdfDoc] = useState(null)
  const [numPages, setNumPages] = useState(0)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState('')
  const [outline, setOutline] = useState([])
  const [pageText, setPageText] = useState({ page: 0, text: '' })
  const [containerWidth, setContainerWidth] = useState(0)
  const onLoadedRef = useRef(onLoaded)
  const renderTaskRef = useRef(null)

  useEffect(() => {
    onLoadedRef.current = onLoaded
  }, [onLoaded])

  useEffect(() => {
    if (!enabled || !url) return undefined
    let cancelled = false
    let loadingTask = null
    async function loadPdf() {
      setLoading(true)
      setError('')
      try {
        const pdfjs = await loadPdfjs()
        if (cancelled) return
        loadingTask = pdfjs.getDocument({
          url,
          cMapUrl: `${PDFJS_ASSET_BASE_URL}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${PDFJS_ASSET_BASE_URL}standard_fonts/`,
          wasmUrl: `${PDFJS_ASSET_BASE_URL}wasm/`,
          iccUrl: `${PDFJS_ASSET_BASE_URL}iccs/`,
        })
        const doc = await loadingTask.promise
        if (cancelled) {
          loadingTask.destroy().catch(() => {})
          return
        }
        setPdfDoc(doc)
        setNumPages(doc.numPages || 0)
        onLoadedRef.current?.(doc)
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || 'Unable to load PDF file')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadPdf()
    return () => {
      cancelled = true
      if (loadingTask) loadingTask.destroy().catch(() => {})
    }
  }, [enabled, url])

  useEffect(() => {
    if (!enabled || !pdfDoc) return undefined
    let cancelled = false
    async function loadOutline() {
      try {
        const rawOutline = await pdfDoc.getOutline()
        if (!rawOutline || rawOutline.length === 0) {
          if (!cancelled) setOutline([])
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
        await collect(rawOutline)
        if (!cancelled) setOutline(items)
      } catch {
        if (!cancelled) setOutline([])
      }
    }
    loadOutline()
    return () => {
      cancelled = true
    }
  }, [enabled, pdfDoc])

  useEffect(() => {
    if (!enabled || mode !== 'original') return undefined
    const element = containerRef?.current
    if (!element) return undefined
    const update = () => setContainerWidth(measureContentWidth(element))
    update()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [enabled, mode, containerRef, fitWidth])

  useEffect(() => {
    if (!enabled || mode !== 'original' || !pdfDoc || !canvasRef?.current) {
      return undefined
    }
    let cancelled = false
    let renderTask = null
    const pageNumber = clampPage(currentPage, pdfDoc.numPages)

    async function cancelActiveRender() {
      const activeTask = renderTaskRef.current
      if (!activeTask) return
      renderTaskRef.current = null
      try {
        activeTask.cancel()
      } catch {
        /* render already finished */
      }
      try {
        await activeTask.promise
      } catch {
        /* cancellation rejection is expected */
      }
    }

    async function renderPage() {
      try {
        await cancelActiveRender()
        if (cancelled) return
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return
        const baseViewport = page.getViewport({ scale: 1 })
        const available = Math.max(280, (containerWidth || 960) - (fitWidth ? 0 : 8))
        const fitToWidthScale = available / baseViewport.width
        const scale = Math.max(0.4, fitToWidthScale * zoom)
        const viewport = page.getViewport({ scale })
        const canvas = canvasRef.current
        if (!canvas || cancelled) return
        const outputScale = resolveOutputScale(viewport)
        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale))
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale))
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = 'auto'
        canvas.style.maxWidth = 'none'
        canvas.style.aspectRatio = `${viewport.width} / ${viewport.height}`
        const context = canvas.getContext('2d')
        if (!context) return
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
        })
        renderTaskRef.current = renderTask
        await renderTask.promise
      } catch (renderError) {
        if (!cancelled && renderError?.name !== 'RenderingCancelledException') {
          setError(renderError?.message || 'Unable to render PDF page')
        }
      } finally {
        if (renderTaskRef.current === renderTask) renderTaskRef.current = null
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
  }, [enabled, mode, pdfDoc, currentPage, zoom, fitWidth, containerWidth, canvasRef])

  useEffect(() => {
    if (!enabled || !pdfDoc) return undefined
    let cancelled = false
    async function loadPageText() {
      const pageNumber = clampPage(currentPage, pdfDoc.numPages)
      try {
        const page = await pdfDoc.getPage(pageNumber)
        const textContent = await page.getTextContent()
        if (cancelled) return
        let text = ''
        for (const item of textContent.items || []) {
          if (typeof item.str === 'string') text += item.str
          if (item.hasEOL) text += '\n'
        }
        setPageText({
          page: pageNumber,
          text: text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
        })
      } catch {
        if (!cancelled) setPageText({ page: pageNumber, text: '' })
      }
    }
    loadPageText()
    return () => {
      cancelled = true
    }
  }, [enabled, pdfDoc, currentPage])

  const reset = useCallback(() => {
    setPdfDoc(null)
    setNumPages(0)
    setOutline([])
    setPageText({ page: 0, text: '' })
    setError('')
  }, [])

  return {
    pdfDoc,
    numPages,
    loading,
    error,
    outline,
    pageText,
    reset,
  }
}
