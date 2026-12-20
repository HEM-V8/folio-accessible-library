import { useEffect, useState } from 'react'
import {
  MAX_FALLBACK_PAGES,
  MAX_OUTLINE_ITEMS,
  extractEmbeddedOutline,
  extractPdfOutline,
} from '../utils/hof/createOutlinePipeline'

export {
  MAX_FALLBACK_PAGES,
  MAX_OUTLINE_ITEMS,
  createPageFallbackOutline,
  extractEmbeddedOutline,
  flattenOutlineTree,
  resolveDestinationPageNumber,
} from '../utils/hof/createOutlinePipeline'

export const extractPdfOutlineTree = extractEmbeddedOutline

const EMPTY_RESULT = Object.freeze({ tree: [], items: [] })

export default function usePdfOutline(
  pdfDoc,
  { enabled = true, totalPages = 0, pageLabelPrefix = 'Page ' } = {},
) {
  const [outlineState, setOutlineState] = useState({
    pdfDoc: null,
    result: EMPTY_RESULT,
    loading: false,
    loaded: false,
  })

  useEffect(() => {
    if (!enabled || !pdfDoc) return undefined
    let cancelled = false
    const controller = new AbortController()
    const numPages = Math.max(
      0,
      Math.floor(Number(totalPages) || Number(pdfDoc.numPages) || 0),
    )

    async function loadOutline() {
      setOutlineState({
        pdfDoc,
        result: EMPTY_RESULT,
        loading: true,
        loaded: false,
      })
      try {
        const result = await extractPdfOutline({
          pdfDoc,
          numPages,
          pageLabelPrefix,
          maxItems: MAX_OUTLINE_ITEMS,
          maxPages: MAX_FALLBACK_PAGES,
          signal: controller.signal,
        })
        if (!cancelled) {
          setOutlineState({
            pdfDoc,
            result,
            loading: false,
            loaded: true,
          })
        }
      } catch {
        if (!cancelled) {
          setOutlineState({
            pdfDoc,
            result: EMPTY_RESULT,
            loading: false,
            loaded: true,
          })
        }
      }
    }

    loadOutline()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [enabled, pdfDoc, totalPages, pageLabelPrefix])

  const current =
    outlineState.pdfDoc === pdfDoc
      ? outlineState
      : {
          pdfDoc,
          result: EMPTY_RESULT,
          loading: Boolean(enabled && pdfDoc),
          loaded: false,
        }
  const { result, loading, loaded } = current
  const tree = result?.tree || EMPTY_RESULT.tree
  const items = result?.items || EMPTY_RESULT.items

  return {
    tree,
    items,
    loading,
    isFallback:
      loaded && result?.source === 'fallback' && items.length > 0,
  }
}
