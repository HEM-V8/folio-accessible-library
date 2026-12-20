import path from 'node:path'

function normalizeExtension(extension) {
  const value = String(extension || '').trim().toLowerCase()
  if (!value) return ''
  return value.startsWith('.') ? value : `.${value}`
}

export function pipeAsync(...stages) {
  const steps = stages.flat().filter((stage) => typeof stage === 'function')
  return async (input, context) => {
    let value = input
    for (const stage of steps) {
      value = await stage(value, context)
    }
    return value
  }
}

export function createFormatPipeline({
  formatByExtension = {},
  fallbackFormat = 'EPUB',
  fallbackHandler = null,
  onError = null,
} = {}) {
  const extractors = new Map()
  const extensionFormats = new Map()
  let fallback = typeof fallbackHandler === 'function' ? fallbackHandler : null
  let errorHandler = typeof onError === 'function' ? onError : null

  for (const [extension, format] of Object.entries(formatByExtension)) {
    const normalized = normalizeExtension(extension)
    if (normalized) extensionFormats.set(normalized, String(format).toUpperCase())
  }

  function registerFormat(format, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('Format handler must be a function')
    }
    extractors.set(String(format).toUpperCase(), handler)
    return pipeline
  }

  function registerExtension(extension, format) {
    const normalized = normalizeExtension(extension)
    if (normalized) extensionFormats.set(normalized, String(format).toUpperCase())
    return pipeline
  }

  function resolveFormat(filePath) {
    const extension = path.extname(String(filePath || '')).toLowerCase()
    return extensionFormats.get(extension) || fallbackFormat
  }

  function supportsExtension(extension) {
    return extensionFormats.has(normalizeExtension(extension))
  }

  function getSupportedExtensions() {
    return new Set(extensionFormats.keys())
  }

  function setFallback(handler) {
    fallback = typeof handler === 'function' ? handler : null
    return pipeline
  }

  function setErrorHandler(handler) {
    errorHandler = typeof handler === 'function' ? handler : null
    return pipeline
  }

  async function extract(filePath, context = {}) {
    const format = context.format
      ? String(context.format).toUpperCase()
      : resolveFormat(filePath)
    const effectiveContext = { ...context, format }
    const handler = extractors.get(format)
    try {
      if (!handler) {
        if (fallback) return await fallback(filePath, effectiveContext)
        throw new Error(`No metadata extractor registered for format: ${format}`)
      }
      return await handler(filePath, effectiveContext)
    } catch (error) {
      errorHandler?.(error, { filePath, format, context: effectiveContext })
      if (fallback) {
        return fallback(filePath, { ...effectiveContext, error })
      }
      throw error
    }
  }

  const pipeline = {
    registerFormat,
    registerExtension,
    resolveFormat,
    supportsExtension,
    getSupportedExtensions,
    setFallback,
    setErrorHandler,
    extract,
  }
  return pipeline
}

export default createFormatPipeline
