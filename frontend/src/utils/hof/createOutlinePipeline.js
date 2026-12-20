export const MAX_OUTLINE_ITEMS = 500
export const MAX_FALLBACK_PAGES = 500

const DEFAULT_IDLE_TIMEOUT_MS = 50
const MAX_HEADING_LENGTH = 180
const MAX_HEADING_WORDS = 20
const ARABIC_HEADING_PATTERN =
  /^(?:الفصل|الباب|المبحث|غزوة|الجزء|المقدمة|الخاتمة)(?=$|[\s:：\-–—0-9٠-٩])/u
const LATIN_HEADING_PATTERN = /^(?:chapter|section)\b/i
const ARABIC_TOC_PATTERN = /(?:^|\s)(?:الفهرس|المحتويات)(?=$|[\s:：\-–—])/u
const LATIN_TOC_PATTERN =
  /(?:^|\s)(?:table\s+of\s+contents|contents)(?=$|[\s:：\-–—])/i
const TOC_ENTRY_PATTERN =
  /^(.*?)(?:\s*(?:\.{2,}|…{2,}|·{2,}|_{2,}|-{2,})\s*|\s+)([0-9٠-٩]{1,4})\s*$/u
const LEADING_HEADING_NOISE_PATTERN =
  /^(?:[0-9٠-٩]{1,4}[.)\-–—:]?\s+|[\s•·\-–—]+)/u
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const DIGIT_TRANSLATION = new Map([
  ...ARABIC_INDIC_DIGITS.split('').map((digit, index) => [digit, String(index)]),
  ...EASTERN_ARABIC_DIGITS.split('').map((digit, index) => [digit, String(index)]),
])

function normalizeOutlineTitle(title, fallback = '') {
  const text =
    typeof title === 'string'
      ? title
          .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      : ''
  return text || fallback
}

function createTitleKey(title) {
  return normalizeOutlineTitle(title)
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
}

function parseLocalizedPageNumber(token) {
  let normalized = ''
  for (const character of String(token ?? '')) {
    if (character >= '0' && character <= '9') {
      normalized += character
      continue
    }
    const mapped = DIGIT_TRANSLATION.get(character)
    if (mapped === undefined) return null
    normalized += mapped
  }
  if (!normalized) return null
  const value = Number.parseInt(normalized, 10)
  return Number.isFinite(value) && value > 0 ? value : null
}

function getItemYCoordinate(item) {
  const transform = item?.transform
  if (!Array.isArray(transform) || transform.length < 6) return null
  const y = Number(transform[5])
  return Number.isFinite(y) ? y : null
}

function cleanupLine(text) {
  return text
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripArabicDiacritics(text) {
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
}

export function textContentToLines(textContent) {
  const items = Array.isArray(textContent?.items) ? textContent.items : []
  const lines = []
  let buffer = ''
  let lastY = null

  function flush() {
    const text = cleanupLine(buffer)
    if (text) lines.push(text)
    buffer = ''
  }

  for (const item of items) {
    if (typeof item?.str !== 'string') continue
    const y = getItemYCoordinate(item)
    if (lastY != null && y != null && Math.abs(y - lastY) > 3) flush()
    const segments = item.str.split(/\r\n|\r|\n/)
    segments.forEach((segment, index) => {
      if (index > 0) flush()
      if (segment) buffer += segment
    })
    if (item.hasEOL) {
      flush()
      lastY = null
    } else if (y != null) {
      lastY = y
    }
  }
  flush()
  return lines
}

function isTocHeadingLine(line) {
  if (!line || line.length > 80) return false
  const matchText = stripArabicDiacritics(line)
  return ARABIC_TOC_PATTERN.test(matchText) || LATIN_TOC_PATTERN.test(matchText)
}

function isTocPage(lines) {
  return lines.slice(0, 12).some(isTocHeadingLine)
}

function parseTocEntry(line) {
  const text = cleanupLine(line)
  if (!text || text.length > MAX_HEADING_LENGTH || isTocHeadingLine(text)) {
    return null
  }
  const match = text.match(TOC_ENTRY_PATTERN)
  if (!match) return null
  const title = normalizeOutlineTitle(match[1])
    .replace(/[.…·_-]+$/u, '')
    .trim()
  const pageNumber = parseLocalizedPageNumber(match[2])
  if (!title || pageNumber == null) return null
  return { title, pageNumber }
}

function extractHeadingTitle(line) {
  const text = cleanupLine(line)
  if (!text || text.length > MAX_HEADING_LENGTH) return ''
  if (/(?:\.{2,}|…{2,}|·{2,})/u.test(text)) return ''
  const candidate = text.replace(LEADING_HEADING_NOISE_PATTERN, '').trim()
  if (!candidate) return ''
  if (candidate.split(/\s+/).length > MAX_HEADING_WORDS) return ''
  if (/[.!?؟]$/u.test(candidate)) return ''
  const matchText = stripArabicDiacritics(candidate)
  if (
    !ARABIC_HEADING_PATTERN.test(matchText) &&
    !LATIN_HEADING_PATTERN.test(matchText)
  ) {
    return ''
  }
  return normalizeOutlineTitle(candidate)
}

function scheduleIdleChunk(callback) {
  if (typeof globalThis.requestIdleCallback === 'function') {
    const handle = globalThis.requestIdleCallback(callback, {
      timeout: DEFAULT_IDLE_TIMEOUT_MS,
    })
    return () => globalThis.cancelIdleCallback?.(handle)
  }
  const handle = globalThis.setTimeout(callback, 0)
  return () => globalThis.clearTimeout(handle)
}

function waitForIdle(schedule = scheduleIdleChunk) {
  return new Promise((resolve) => {
    if (typeof schedule === 'function') schedule(() => resolve())
    else resolve()
  })
}

export async function resolveDestinationPageNumber(pdfDoc, destination) {
  if (!pdfDoc || destination == null) return null
  let resolved = destination
  if (
    resolved &&
    typeof resolved === 'object' &&
    !Array.isArray(resolved) &&
    typeof resolved.name === 'string'
  ) {
    resolved = resolved.name
  }
  if (typeof resolved === 'string') {
    try {
      resolved = await pdfDoc.getDestination(resolved)
    } catch {
      return null
    }
  }
  if (!Array.isArray(resolved) || resolved.length === 0) return null
  const pageRef = resolved[0]
  if (typeof pageRef === 'number' && Number.isFinite(pageRef)) {
    return Math.max(0, Math.trunc(pageRef)) + 1
  }
  if (typeof pageRef !== 'object' || pageRef === null) return null
  try {
    const pageIndex = await pdfDoc.getPageIndex(pageRef)
    if (!Number.isFinite(pageIndex) || pageIndex < 0) return null
    return Math.trunc(pageIndex) + 1
  } catch {
    return null
  }
}

function firstDescendantPage(nodes) {
  for (const node of nodes) {
    if (Number.isInteger(node.pageNumber) && node.pageNumber > 0) {
      return node.pageNumber
    }
    const nested = firstDescendantPage(node.children)
    if (nested != null) return nested
  }
  return null
}

export async function extractEmbeddedOutline(
  pdfDoc,
  { maxItems = MAX_OUTLINE_ITEMS } = {},
) {
  if (!pdfDoc || typeof pdfDoc.getOutline !== 'function') return []
  let rawOutline
  try {
    rawOutline = await pdfDoc.getOutline()
  } catch {
    return []
  }
  if (!Array.isArray(rawOutline) || rawOutline.length === 0) return []

  let itemCount = 0
  let sequence = 0

  async function mapEntries(entries) {
    const nodes = []
    for (const entry of entries) {
      if (itemCount >= maxItems) break
      if (!entry || typeof entry !== 'object') continue
      const children = Array.isArray(entry.items)
        ? await mapEntries(entry.items)
        : []
      const ownPage = await resolveDestinationPageNumber(pdfDoc, entry.dest)
      const pageNumber = ownPage ?? firstDescendantPage(children)
      const hasTitle =
        typeof entry.title === 'string' && entry.title.trim().length > 0
      if (pageNumber == null && children.length === 0 && !hasTitle) continue
      itemCount += 1
      sequence += 1
      nodes.push({
        id: `outline-${sequence}`,
        title: normalizeOutlineTitle(
          entry.title,
          pageNumber != null ? `Page ${pageNumber}` : 'Section',
        ),
        pageNumber,
        children,
      })
    }
    return nodes
  }

  return mapEntries(rawOutline)
}

export async function extractHeuristicArabicAndLatinHeadings(
  pdfDoc,
  {
    numPages,
    maxItems = MAX_OUTLINE_ITEMS,
    maxPages,
    schedule = scheduleIdleChunk,
    signal,
  } = {},
) {
  if (!pdfDoc || typeof pdfDoc.getPage !== 'function') {
    return []
  }

  const declaredPages = Math.max(
    0,
    Math.floor(Number(numPages ?? pdfDoc.numPages) || 0),
  )
  const pageLimit =
    Number.isFinite(maxPages) && Number(maxPages) > 0
      ? Math.min(declaredPages, Math.floor(Number(maxPages)))
      : declaredPages
  if (pageLimit <= 0) return []

  const itemLimit = Math.max(1, Math.floor(Number(maxItems) || MAX_OUTLINE_ITEMS))
  const tocEntries = []
  const headingEntries = []

  for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
    if (signal?.aborted) return []
    await waitForIdle(schedule)
    if (signal?.aborted) return []

    let page
    try {
      page = await pdfDoc.getPage(pageNumber)
    } catch {
      continue
    }
    if (!page || typeof page.getTextContent !== 'function') continue

    let textContent
    try {
      textContent = await page.getTextContent()
    } catch {
      continue
    }
    const lines = textContentToLines(textContent)
    if (lines.length === 0) continue

    if (isTocPage(lines)) {
      for (const line of lines) {
        const entry = parseTocEntry(line)
        if (entry && tocEntries.length < itemLimit) tocEntries.push(entry)
      }
      continue
    }

    for (const line of lines) {
      const title = extractHeadingTitle(line)
      if (title && headingEntries.length < itemLimit) {
        headingEntries.push({ title, pageNumber })
      }
    }

    if (tocEntries.length + headingEntries.length >= itemLimit * 2) break
  }

  const seenTitles = new Set()
  const items = []
  for (const entry of [...tocEntries, ...headingEntries]) {
    if (items.length >= itemLimit) break
    const title = normalizeOutlineTitle(entry.title)
    const key = createTitleKey(title)
    if (!title || !key || seenTitles.has(key)) continue
    seenTitles.add(key)
    items.push({
      id: `heuristic-${items.length + 1}`,
      title,
      pageNumber: entry.pageNumber,
      depth: 0,
    })
  }
  return items
}

export function createPageFallbackOutline(
  totalPages,
  { pageLabelPrefix = 'Page ', maxPages = MAX_FALLBACK_PAGES } = {},
) {
  const count = Math.min(
    Math.max(0, Math.floor(Number(totalPages) || 0)),
    maxPages,
  )
  return Array.from({ length: count }, (_, index) => {
    const pageNumber = index + 1
    return {
      id: `page-${pageNumber}`,
      title: `${pageLabelPrefix}${pageNumber}`,
      pageNumber,
      depth: 0,
    }
  })
}

export function flattenOutlineTree(nodes, depth = 0) {
  return (nodes || []).flatMap((node) => [
    {
      id: node.id,
      title: node.title,
      pageNumber: node.pageNumber,
      depth,
    },
    ...flattenOutlineTree(node.children, depth + 1),
  ])
}

function normalizeOutlineResult(result) {
  if (!Array.isArray(result) || result.length === 0) {
    return { tree: [], items: [] }
  }
  if (result.every((node) => Array.isArray(node?.children))) {
    return { tree: result, items: flattenOutlineTree(result) }
  }
  const items = result
    .filter((item) => item && typeof item === 'object' && item.pageNumber != null)
    .map((item, index) => ({
      id: item.id || `outline-item-${index + 1}`,
      title: normalizeOutlineTitle(item.title, `Page ${item.pageNumber}`),
      pageNumber: item.pageNumber,
      depth: Math.max(0, Number(item.depth) || 0),
    }))
  return { tree: [], items }
}

export function pipeAsync(...stages) {
  const steps = stages.flat().filter((stage) => typeof stage === 'function')
  return async (input, ...args) => {
    let value = input
    for (const stage of steps) {
      value = await stage(value, ...args)
    }
    return value
  }
}

function createOutlineStage(strategy) {
  const stage = async (state, context) => {
    if (state.result || context?.signal?.aborted) return state
    let output
    try {
      output = await strategy(context, state)
    } catch {
      output = []
    }
    const normalized = normalizeOutlineResult(output)
    if (normalized.items.length === 0) return state
    return {
      ...state,
      result: {
        tree: normalized.tree,
        items: normalized.items,
        source: strategy.source || 'outline',
      },
    }
  }
  return stage
}

export function composeOutlineStrategies(...strategies) {
  const stages = strategies
    .flat()
    .filter((strategy) => typeof strategy === 'function')
    .map(createOutlineStage)
  const runChain = pipeAsync(...stages)

  return async function runOutlinePipeline(context = {}) {
    const finalState = await runChain(
      { result: null },
      context,
    )
    return (
      finalState.result || {
        tree: [],
        items: [],
        source: null,
      }
    )
  }
}

function createNamedStrategy(source, extract) {
  const strategy = (context) => extract(context)
  strategy.source = source
  return strategy
}

const runOutlinePipeline = composeOutlineStrategies(
  createNamedStrategy('embedded', ({ pdfDoc, maxItems }) =>
    extractEmbeddedOutline(pdfDoc, { maxItems }),
  ),
  createNamedStrategy(
    'heuristic',
    ({
      pdfDoc,
      numPages,
      maxItems,
      maxPages,
      schedule,
      signal,
    }) =>
      extractHeuristicArabicAndLatinHeadings(pdfDoc, {
        numPages,
        maxItems,
        maxPages,
        schedule,
        signal,
      }),
  ),
  createNamedStrategy(
    'fallback',
    ({ numPages, pageLabelPrefix, maxPages }) =>
      createPageFallbackOutline(numPages, { pageLabelPrefix, maxPages }),
  ),
)

export async function extractPdfOutline(input, options = {}) {
  const isDocument =
    input &&
    (typeof input.getOutline === 'function' ||
      typeof input.getPage === 'function')
  const context = isDocument
    ? { ...options, pdfDoc: input }
    : input && typeof input === 'object'
      ? input
      : { ...options, pdfDoc: input }

  return runOutlinePipeline(context)
}

export default extractPdfOutline
