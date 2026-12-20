import { useCallback, useEffect, useRef, useState } from 'react'
import { pdfLoader } from '../utils/hof/createPdfLoader'
import {
  isRenderCancellation,
  renderPageToCanvas,
} from '../utils/hof/renderPageToCanvas'

export const DEFAULT_PDF_ZOOM = 1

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

function getDevicePixelRatio() {
  return globalThis.devicePixelRatio || 1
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
  const [pageText, setPageText] = useState({ page: 0, text: '' })
  const [containerWidth, setContainerWidth] = useState(0)
  const onLoadedRef = useRef(onLoaded)
  const activeRenderRef = useRef(null)

  useEffect(() => {
    onLoadedRef.current = onLoaded
  }, [onLoaded])

  useEffect(() => {
    if (!enabled || !url) return undefined
    let cancelled = false
    let lease = null

    async function loadPdf() {
      setLoading(true)
      setError('')
      try {
        const loadedLease = await pdfLoader.load(url)
        if (cancelled) {
          loadedLease.release()
          return
        }
        lease = loadedLease
        const doc = loadedLease.pdfDoc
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
      if (lease) lease.release()
    }
  }, [enabled, url])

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
    const controller = new AbortController()
    const pageNumber = clampPage(currentPage, pdfDoc.numPages)

    async function cancelActiveRender() {
      const active = activeRenderRef.current
      if (!active) return
      activeRenderRef.current = null
      active.controller.abort()
      if (!active.promise) return
      try {
        await active.promise
      } catch {
        /* cancellation rejection is expected */
      }
    }

    async function renderPage() {
      let attempt = null
      try {
        await cancelActiveRender()
        if (cancelled || controller.signal.aborted) return
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled || controller.signal.aborted) return
        const baseViewport = page.getViewport({ scale: 1 })
        const available = Math.max(
          280,
          (containerWidth || 960) - (fitWidth ? 0 : 8),
        )
        const fitToWidthScale = available / baseViewport.width
        const scale = Math.max(0.4, fitToWidthScale * zoom)
        const canvas = canvasRef.current
        if (!canvas || cancelled || controller.signal.aborted) return
        attempt = { controller, promise: null }
        activeRenderRef.current = attempt
        attempt.promise = renderPageToCanvas(page, canvas, {
          scale,
          dpr: getDevicePixelRatio(),
          signal: controller.signal,
        })
        await attempt.promise
      } catch (renderError) {
        if (!cancelled && !isRenderCancellation(renderError)) {
          setError(renderError?.message || 'Unable to render PDF page')
        }
      } finally {
        if (attempt && activeRenderRef.current === attempt) {
          activeRenderRef.current = null
        }
      }
    }

    renderPage()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    enabled,
    mode,
    pdfDoc,
    currentPage,
    zoom,
    fitWidth,
    containerWidth,
    canvasRef,
  ])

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
    setPageText({ page: 0, text: '' })
    setError('')
  }, [])

  return {
    pdfDoc,
    numPages,
    loading,
    error,
    pageText,
    reset,
  }
}
