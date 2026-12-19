const DEFAULT_RETRY_DELAY_MS = 100

function stableSerialize(value, seen = new WeakSet()) {
  if (value === undefined) return 'undefined'
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'function') return `[function:${value.name || 'anonymous'}]`
    if (typeof value === 'bigint') return `${value.toString()}n`
    if (typeof value === 'symbol') return value.toString()
    return JSON.stringify(value)
  }
  if (seen.has(value)) return '"[circular]"'
  seen.add(value)
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item, seen)).join(',')}]`
  }
  const keys = Object.keys(value).sort()
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key], seen)}`)
    .join(',')}}`
}

function serializeArgs(args) {
  try {
    return stableSerialize(args)
  } catch {
    return String(args)
  }
}

export class AsyncPipelineError extends Error {
  constructor(error) {
    const source = error && typeof error === 'object' ? error : { message: String(error) }
    const details = source.response?.data ?? source.details ?? null
    const serverMessage =
      typeof details === 'string'
        ? details
        : details?.error || details?.message || null
    super(serverMessage || source.message || 'Request failed')
    this.name = 'AsyncPipelineError'
    this.status = source.response?.status ?? source.status ?? null
    this.code = source.code ?? null
    this.details = details
    this.cause = error
    this.originalError = error
  }
}

export function normalizePipelineError(error) {
  return error instanceof AsyncPipelineError ? error : new AsyncPipelineError(error)
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function withAsyncPipeline(
  asyncFn,
  {
    cacheTtlMs = 0,
    retries = 0,
    fallbackValue,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    cacheKey,
    onError,
  } = {},
) {
  if (typeof asyncFn !== 'function') {
    throw new TypeError('withAsyncPipeline expects an async function')
  }
  const ttl = Math.max(0, Number(cacheTtlMs) || 0)
  const retryLimit = Math.max(0, Math.floor(Number(retries) || 0))
  const baseRetryDelay = Math.max(0, Number(retryDelayMs) || 0)
  const cache = new Map()
  const inFlight = new Map()
  const resolveKey =
    typeof cacheKey === 'function' ? (...args) => String(cacheKey(...args)) : serializeArgs

  async function runWithRetries(args) {
    let attempt = 0
    let lastError
    while (attempt <= retryLimit) {
      try {
        return await asyncFn(...args)
      } catch (error) {
        lastError = error
        if (attempt >= retryLimit) break
        attempt += 1
        await wait(baseRetryDelay * 2 ** (attempt - 1))
      }
    }
    throw lastError
  }

  async function execute(...args) {
    const key = resolveKey(...args)
    if (ttl > 0) {
      const cached = cache.get(key)
      if (cached && cached.expiresAt > Date.now()) return cached.value
      if (cached) cache.delete(key)
    }
    if (inFlight.has(key)) return inFlight.get(key)

    const request = (async () => {
      try {
        const value = await runWithRetries(args)
        if (ttl > 0) {
          cache.set(key, { value, expiresAt: Date.now() + ttl })
        }
        return value
      } catch (error) {
        const normalized = normalizePipelineError(error)
        onError?.(normalized, ...args)
        if (fallbackValue !== undefined) {
          return typeof fallbackValue === 'function'
            ? await fallbackValue(normalized, ...args)
            : fallbackValue
        }
        throw normalized
      } finally {
        inFlight.delete(key)
      }
    })()

    inFlight.set(key, request)
    return request
  }

  execute.clearCache = () => cache.clear()
  execute.invalidate = (...args) => cache.delete(resolveKey(...args))
  execute.hasCached = (...args) => {
    const cached = cache.get(resolveKey(...args))
    return Boolean(cached && cached.expiresAt > Date.now())
  }
  return execute
}

export default withAsyncPipeline
