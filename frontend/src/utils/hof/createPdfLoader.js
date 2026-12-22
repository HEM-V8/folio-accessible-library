import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

function resolvePdfjsAssetBaseUrl() {
  if (import.meta.env.DEV) {
    const baseUrl = import.meta.env.BASE_URL || '/'
    const normalizedBase = String(baseUrl).replace(/\/?$/, '/')
    return new URL(`${normalizedBase}pdfjs/`, window.location.origin).href
  }
  const relativePdfjsDir = '../pdfjs/'
  return new URL(relativePdfjsDir, import.meta.url).href
}

const PDFJS_ASSET_BASE_URL = resolvePdfjsAssetBaseUrl()

export const PDFJS_ASSET_URLS = Object.freeze({
  cmaps: `${PDFJS_ASSET_BASE_URL}cmaps/`,
  standardFonts: `${PDFJS_ASSET_BASE_URL}standard_fonts/`,
  wasm: `${PDFJS_ASSET_BASE_URL}wasm/`,
  iccs: `${PDFJS_ASSET_BASE_URL}iccs/`,
})

export const MANDATORY_PDF_LOADER_OPTIONS = Object.freeze({
  cMapUrl: PDFJS_ASSET_URLS.cmaps,
  cMapPacked: true,
  standardFontDataUrl: PDFJS_ASSET_URLS.standardFonts,
  useSystemFonts: true,
  disableFontFace: false,
  wasmUrl: PDFJS_ASSET_URLS.wasm,
  iccUrl: PDFJS_ASSET_URLS.iccs,
})

let pdfjsModulePromise = null

export function loadPdfjs() {
  pdfjsModulePromise ??= import('pdfjs-dist')
    .then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      return pdfjs
    })
    .catch((error) => {
      pdfjsModulePromise = null
      throw error
    })
  return pdfjsModulePromise
}

function normalizeDocumentUrl(url) {
  const value =
    typeof url === 'string'
      ? url.trim()
      : typeof URL !== 'undefined' && url instanceof URL
        ? url.toString()
        : ''
  if (!value) {
    throw new TypeError('createPdfLoader requires a non-empty document URL')
  }
  return value
}

function createDisposedError() {
  const error = new Error('PDF document loading was cancelled')
  error.name = 'AbortError'
  return error
}

function safelyDestroyLoadingTask(task) {
  if (!task || typeof task.destroy !== 'function') return Promise.resolve()
  try {
    return Promise.resolve(task.destroy()).catch(() => {})
  } catch {
    return Promise.resolve()
  }
}

function safelyDestroyDocument(pdfDoc) {
  if (!pdfDoc || typeof pdfDoc.destroy !== 'function') return Promise.resolve()
  try {
    return Promise.resolve(pdfDoc.destroy()).catch(() => {})
  } catch {
    return Promise.resolve()
  }
}

export function createPdfLoader(baseOptions = {}) {
  if (baseOptions != null && typeof baseOptions !== 'object') {
    throw new TypeError('createPdfLoader expects a base options object')
  }
  const staticOptions = baseOptions || {}
  const cache = new Map()
  const disposalPromises = new WeakMap()

  function buildDocumentOptions(url, overrides = {}) {
    const callOptions =
      overrides && typeof overrides === 'object' ? overrides : {}
    return {
      ...staticOptions,
      ...callOptions,
      ...MANDATORY_PDF_LOADER_OPTIONS,
      url,
    }
  }

  function createEntry(url, overrides) {
    const entry = {
      url,
      refCount: 0,
      pdfDoc: null,
      loadingTask: null,
      disposed: false,
      promise: null,
    }
    entry.promise = (async () => {
      try {
        const pdfjs = await loadPdfjs()
        if (entry.disposed) throw createDisposedError()
        const loadingTask = pdfjs.getDocument(buildDocumentOptions(url, overrides))
        entry.loadingTask = loadingTask
        const pdfDoc = await loadingTask.promise
        if (entry.disposed) {
          await safelyDestroyDocument(pdfDoc)
          throw createDisposedError()
        }
        entry.loadingTask = null
        entry.pdfDoc = pdfDoc
        return pdfDoc
      } catch (error) {
        if (cache.get(url) === entry) cache.delete(url)
        if (!entry.disposed) {
          entry.disposed = true
          const task = entry.loadingTask
          entry.loadingTask = null
          await safelyDestroyLoadingTask(task)
        }
        throw error
      }
    })()
    entry.promise.catch(() => {})
    cache.set(url, entry)
    return entry
  }

  function disposeEntry(entry) {
    const existingDisposal = disposalPromises.get(entry)
    if (existingDisposal) return existingDisposal
    entry.disposed = true
    if (cache.get(entry.url) === entry) cache.delete(entry.url)
    const disposal = (async () => {
      const task = entry.loadingTask
      entry.loadingTask = null
      await safelyDestroyLoadingTask(task)
      const pdfDoc = entry.pdfDoc
      entry.pdfDoc = null
      await safelyDestroyDocument(pdfDoc)
    })()
    disposalPromises.set(entry, disposal)
    return disposal
  }

  function releaseEntry(entry) {
    entry.refCount = Math.max(0, entry.refCount - 1)
    if (entry.refCount > 0) return Promise.resolve()
    return disposeEntry(entry)
  }

  function acquire(url, options = {}) {
    let key
    try {
      key = normalizeDocumentUrl(url)
    } catch (error) {
      return Promise.reject(error)
    }
    let entry = cache.get(key)
    if (!entry) entry = createEntry(key, options)
    entry.refCount += 1
    let released = false
    const release = () => {
      if (released) return Promise.resolve()
      released = true
      return releaseEntry(entry)
    }
    const lease = {
      url: key,
      pdfDoc: null,
      release,
      destroy: release,
    }
    return entry.promise.then(
      (pdfDoc) => {
        lease.pdfDoc = pdfDoc
        return lease
      },
      (error) => {
        if (!released) {
          released = true
          releaseEntry(entry)
        }
        throw error
      },
    )
  }

  function release(url) {
    let key
    try {
      key = normalizeDocumentUrl(url)
    } catch {
      return Promise.resolve()
    }
    const entry = cache.get(key)
    if (!entry) return Promise.resolve()
    return releaseEntry(entry)
  }

  async function destroy(url) {
    const entries =
      url == null
        ? [...cache.values()]
        : [cache.get(normalizeDocumentUrl(url))].filter(Boolean)
    cache.clear()
    await Promise.all(entries.map((entry) => disposeEntry(entry)))
  }

  function getCached(url) {
    try {
      return cache.get(normalizeDocumentUrl(url))?.pdfDoc ?? null
    } catch {
      return null
    }
  }

  return {
    load: acquire,
    acquire,
    release,
    getCached,
    destroy,
  }
}

export const pdfLoader = createPdfLoader()

export default createPdfLoader
