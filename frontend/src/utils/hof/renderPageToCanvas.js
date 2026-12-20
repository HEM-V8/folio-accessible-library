const MAX_CANVAS_AREA = 16_777_216
const MIN_OUTPUT_SCALE = 0.25

export function resolveCanvasOutputScale(viewport, dpr) {
  const requestedDpr = Math.max(Number(dpr) || 1, 1)
  const width = Number(viewport?.width)
  const height = Number(viewport?.height)
  const area = width * height
  if (!(area > 0)) return requestedDpr
  const areaScale = Math.sqrt(MAX_CANVAS_AREA / area)
  return Math.min(requestedDpr, Math.max(areaScale, MIN_OUTPUT_SCALE))
}

export function isRenderCancellation(error) {
  return (
    error?.name === 'RenderingCancelledException' ||
    error?.name === 'AbortError'
  )
}

function applyCanvasBackingStore(canvas, viewport, outputScale) {
  const width = Math.max(1, Math.floor(viewport.width * outputScale))
  const height = Math.max(1, Math.floor(viewport.height * outputScale))
  canvas.width = width
  canvas.height = height
  return { width, height }
}

function applyViewportStyles(canvas, viewport) {
  if (!canvas.style) return
  canvas.style.width = `${viewport.width}px`
  canvas.style.height = 'auto'
  canvas.style.maxWidth = 'none'
  canvas.style.aspectRatio = `${viewport.width} / ${viewport.height}`
}

export async function renderPageToCanvas(
  page,
  canvas,
  {
    scale = 1,
    dpr = globalThis.devicePixelRatio || 1,
    signal,
    applyViewportSize = true,
  } = {},
) {
  if (!page || typeof page.getViewport !== 'function') {
    throw new TypeError('renderPageToCanvas requires a PDF page')
  }
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('renderPageToCanvas requires a canvas element')
  }

  const viewport = page.getViewport({ scale })
  const outputScale = resolveCanvasOutputScale(viewport, dpr)
  const { width, height } = applyCanvasBackingStore(canvas, viewport, outputScale)
  if (applyViewportSize) applyViewportStyles(canvas, viewport)

  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Unable to acquire a 2D canvas context')
  }

  const renderTask = page.render({
    canvasContext: context,
    viewport,
    transform:
      outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
  })

  const cancelRender = () => {
    try {
      renderTask.cancel()
    } catch {
      /* render already finished */
    }
  }

  if (signal) {
    if (signal.aborted) cancelRender()
    else signal.addEventListener('abort', cancelRender, { once: true })
  }

  try {
    await renderTask.promise
    return { viewport, outputScale, width, height, canvas }
  } finally {
    signal?.removeEventListener('abort', cancelRender)
  }
}

export default renderPageToCanvas
