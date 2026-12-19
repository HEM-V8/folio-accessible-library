import crypto from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { createFormatPipeline } from '../utils/hof/createFormatPipeline.js'

let epubModulePromise = null
let pdfParseModulePromise = null

async function loadEPub() {
  epubModulePromise ??= import('epub2')
  const { EPub } = await epubModulePromise
  return EPub
}

async function loadPDFParse() {
  pdfParseModulePromise ??= import('pdf-parse')
  const { PDFParse } = await pdfParseModulePromise
  return PDFParse
}

export const FORMAT_BY_EXTENSION = {
  '.epub': 'EPUB',
  '.pdf': 'PDF',
  '.mobi': 'MOBI',
  '.azw3': 'AZW3',
}

const SUPPORTED_LANGUAGES = new Set(['ar', 'fr', 'en'])
const LANGUAGE_ALIASES = new Map([
  ['ar', 'ar'],
  ['ara', 'ar'],
  ['arabic', 'ar'],
  ['العربية', 'ar'],
  ['عربي', 'ar'],
  ['fr', 'fr'],
  ['fra', 'fr'],
  ['fre', 'fr'],
  ['french', 'fr'],
  ['français', 'fr'],
  ['francais', 'fr'],
  ['en', 'en'],
  ['eng', 'en'],
  ['english', 'en'],
])
const ARABIC_LETTER_RE =
  /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g
const LATIN_LETTER_RE = /[A-Za-z\u00C0-\u024F]/g
const GENERIC_TITLES = new Set(['untitled', 'title', 'document', 'document1', 'book'])
const GENERIC_AUTHORS = new Set([
  'unknown',
  'unknown author',
  'anonymous',
  'مؤلف غير معروف',
  'مجهول',
])

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

const COVER_PALETTES = {
  ar: { accent: '#0F5C5C', tint: '#E4F1EF' },
  fr: { accent: '#3B2F7A', tint: '#ECE9F7' },
  en: { accent: '#1F4E79', tint: '#E7EFF7' },
}

function cleanText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim()
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
}

function htmlToText(html) {
  if (!html) return ''
  return decodeEntities(
    String(html)
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|tr|section|article|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
}

function stripHtml(html) {
  if (!html) return ''
  return cleanText(htmlToText(html))
}

function cleanIsbn(value) {
  if (!value) return null
  const raw = String(value).replace(/^ISBN(?:-1[03])?:?\s*/i, '').trim()
  const match = raw.match(/(?:97[89][\d\s-]{10,17}|(?:\d[\s-]?){9}[\dXx])/)
  if (!match) return null
  return match[0].replace(/[\s]+/g, ' ').trim() || null
}

function extractYear(...values) {
  for (const value of values) {
    if (value == null) continue
    if (typeof value === 'number' && value >= 1000 && value <= 2099) {
      return Math.trunc(value)
    }
    const match = String(value).match(/\b(1[0-9]{3}|20[0-2][0-9])\b/)
    if (match) return Number(match[1])
  }
  return null
}

function normalizeLanguageCode(rawLanguage) {
  if (typeof rawLanguage !== 'string') return null
  const trimmed = rawLanguage.trim().toLowerCase()
  if (!trimmed) return null
  const code = trimmed.split(/[-_]/)[0]
  return (
    LANGUAGE_ALIASES.get(trimmed) ||
    LANGUAGE_ALIASES.get(code) ||
    (SUPPORTED_LANGUAGES.has(code) ? code : null)
  )
}

function scriptLetterCounts(text) {
  if (typeof text !== 'string' || !text) return { arabic: 0, latin: 0 }
  return {
    arabic: (text.match(ARABIC_LETTER_RE) || []).length,
    latin: (text.match(LATIN_LETTER_RE) || []).length,
  }
}

export function detectLanguage(rawLanguage, ...texts) {
  const raw = normalizeLanguageCode(rawLanguage)
  if (raw === 'ar') return 'ar'

  const [primaryTitle = '', ...secondaryTexts] = texts
  const samples = [
    { ...scriptLetterCounts(primaryTitle), weight: 3 },
    ...secondaryTexts.map((text) => ({ ...scriptLetterCounts(text), weight: 1 })),
  ]
  const totalArabic = samples.reduce((sum, sample) => sum + sample.arabic, 0)
  if (totalArabic === 0) return raw || 'en'

  const weightedArabic = samples.reduce(
    (sum, sample) => sum + sample.arabic * sample.weight,
    0,
  )
  const weightedLatin = samples.reduce(
    (sum, sample) => sum + sample.latin * sample.weight,
    0,
  )
  const weightedTotal = weightedArabic + weightedLatin
  if (totalArabic >= 2 && (weightedLatin === 0 || weightedArabic / weightedTotal >= 0.25)) {
    return 'ar'
  }
  return raw || 'en'
}

function filenameMetadata(filePath) {
  const base = path.basename(filePath, path.extname(filePath))
  const cleaned = cleanText(
    base
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\([^)]*(?:z-lib|libgen|anna|download|epub|pdf|mobi)[^)]*\)/gi, ' ')
      .replace(/\s*[([{]\s*(?:19|20)\d{2}\s*[)\]}]/g, ' ')
      .replace(/_+/g, ' ')
      .replace(/\s+-\s+/g, ' - '),
  )

  let title = cleaned
  let author = ''
  const parts = cleaned.split(' - ')
  if (parts.length >= 2) {
    title = cleanText(parts[0])
    author = cleanText(parts.slice(1).join(' - '))
  }
  if (!title) title = 'Untitled'
  return { title, author }
}

function wrapText(text, maxChars, maxLines) {
  const words = cleanText(text).split(' ').filter(Boolean)
  const lines = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length > maxChars && current) {
      lines.push(current)
      current = word
      if (lines.length === maxLines) break
    } else {
      current = candidate
    }
  }
  if (lines.length < maxLines && current) lines.push(current)
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1]
    if (last.length > maxChars - 1) lines[maxLines - 1] = `${last.slice(0, maxChars - 1)}…`
  }
  return lines
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

async function createPlaceholderCover({ fileHash, coversDir, title, author, language }) {
  const palette = COVER_PALETTES[language] || COVER_PALETTES.en
  const isArabic = language === 'ar'
  const titleSize = 32
  const titleX = 200
  const titleLines = wrapText(title || 'Untitled', isArabic ? 18 : 22, 4)
  const authorLines = wrapText(author || '', isArabic ? 20 : 26, 2)
  const titleStartY = 330 - Math.max(0, titleLines.length - 1) * 20

  const titleTspans = titleLines
    .map(
      (line, index) =>
        `<tspan x="${titleX}" dy="${index === 0 ? 0 : titleSize + 8}">${escapeXml(line)}</tspan>`,
    )
    .join('')
  const authorTspans = authorLines
    .map(
      (line, index) =>
        `<tspan x="${titleX}" dy="${index === 0 ? 0 : 24}">${escapeXml(line)}</tspan>`,
    )
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600" role="img" aria-label="${escapeXml(`غلاف كتاب ${title}`)}">
  <rect width="400" height="600" fill="#FAF9F6"/>
  <rect x="14" y="14" width="372" height="572" rx="10" fill="${palette.tint}" stroke="#3B2F2A" stroke-width="6"/>
  <rect x="14" y="14" width="372" height="64" rx="10" fill="${palette.accent}"/>
  <text x="200" y="55" text-anchor="middle" font-family="'Source Code Pro', monospace" font-size="20" letter-spacing="2" fill="#FAF9F6">${escapeXml(isArabic ? language.toUpperCase() + ' · RTL' : language.toUpperCase() + ' · LTR')}</text>
  <g transform="translate(160, 120)" fill="none" stroke="${palette.accent}" stroke-width="10" stroke-linejoin="round">
    <path d="M0 10 Q20 -4 40 8 Q60 -4 80 10 V78 Q60 64 40 76 Q20 64 0 78 Z"/>
    <path d="M40 8 V76"/>
  </g>
  <text x="${titleX}" y="${titleStartY}" text-anchor="middle" direction="${isArabic ? 'rtl' : 'ltr'}" font-family="${isArabic ? "Cairo, 'Noto Naskh Arabic', serif" : 'Georgia, serif'}" font-size="${titleSize}" font-weight="700" fill="#2B2118">${titleTspans}</text>
  ${
    authorLines.length
      ? `<text x="${titleX}" y="${titleStartY + titleLines.length * (titleSize + 8) + 26}" text-anchor="middle" direction="${isArabic ? 'rtl' : 'ltr'}" font-family="${isArabic ? "Cairo, 'Noto Naskh Arabic', sans-serif" : 'Georgia, serif'}" font-size="19" fill="#4A3B30">${authorTspans}</text>`
      : ''
  }
  <line x1="90" y1="520" x2="310" y2="520" stroke="${palette.accent}" stroke-width="3"/>
  <text x="200" y="552" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#3B2F2A">Folio</text>
</svg>
`
  const fileName = `${fileHash}.svg`
  await fsp.writeFile(path.join(coversDir, fileName), svg, 'utf8')
  return `/covers/${fileName}`
}

function sniffImageExt(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg'
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png'
  }
  if (buffer.length >= 3 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return 'gif'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp'
  }
  return null
}

async function saveCoverBuffer({ coversDir, fileHash, buffer, mimeType }) {
  if (!buffer || !buffer.length) return null
  const normalizedMime = String(mimeType || '')
    .toLowerCase()
    .split(';')[0]
    .trim()
  const ext = sniffImageExt(buffer) || MIME_TO_EXT[normalizedMime] || 'jpg'
  const fileName = `${fileHash}.${ext}`
  await fsp.writeFile(path.join(coversDir, fileName), buffer)
  return `/covers/${fileName}`
}

function epubCallback(epub, method, id) {
  return new Promise((resolve, reject) => {
    epub[method](id, (error, data, mimeType) => {
      if (error) reject(error)
      else resolve(method === 'getImage' ? { data, mimeType } : data)
    })
  })
}

const EPUB_IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|svg|bmp|avif)$/i

function safeDecodeUri(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function normalizeEpubHref(href) {
  return safeDecodeUri(String(href || ''))
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .toLowerCase()
}

function buildEpubImageIndex(epub) {
  const byHref = new Map()
  const byBasename = new Map()
  for (const [id, item] of Object.entries(epub.manifest || {})) {
    if (!item) continue
    const mimeType = String(item['media-type'] || item.mediaType || '').toLowerCase()
    const href = normalizeEpubHref(item.href)
    if (!href) continue
    const isImage = mimeType.startsWith('image/') || EPUB_IMAGE_EXT_RE.test(href)
    if (!isImage) continue
    const entry = { id, href, mimeType }
    byHref.set(href, entry)
    const base = path.posix.basename(href)
    if (!byBasename.has(base)) byBasename.set(base, [])
    byBasename.get(base).push(entry)
  }
  return { byHref, byBasename }
}

function resolveEpubImageEntry(src, baseDir, index) {
  const clean = safeDecodeUri(String(src || '').split('#')[0].split('?')[0])
    .trim()
    .replace(/\\/g, '/')
  if (!clean) return null
  const candidates = []
  if (clean.startsWith('/images/')) candidates.push(clean.slice('/images/'.length))
  if (clean.startsWith('/links/')) candidates.push(clean.slice('/links/'.length))
  if (clean.startsWith('/')) candidates.push(clean.slice(1))
  candidates.push(path.posix.join(baseDir || '.', clean))
  candidates.push(clean)
  for (const candidate of candidates) {
    const found = index.byHref.get(normalizeEpubHref(candidate))
    if (found) return found
  }
  const base = path.posix.basename(clean).toLowerCase()
  const matches = index.byBasename.get(base)
  if (matches && matches.length === 1) return matches[0]
  return null
}

async function ensureEpubImageAsset({ epub, entry, bookId, coversDir, assetCache }) {
  if (assetCache.has(entry.id)) return assetCache.get(entry.id)
  try {
    const { data, mimeType } = await epubCallback(epub, 'getImage', entry.id)
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data || '')
    if (!buffer.length) throw new Error('Empty image data')
    const normalizedMime = String(mimeType || entry.mimeType || '')
      .toLowerCase()
      .split(';')[0]
      .trim()
    const hrefExt = path.posix.extname(entry.href).slice(1).toLowerCase()
    const ext =
      sniffImageExt(buffer) ||
      MIME_TO_EXT[normalizedMime] ||
      (hrefExt && hrefExt.length <= 5 ? hrefExt : 'jpg')
    const digest = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 20)
    const fileName = `${digest}.${ext}`
    const assetDir = path.join(coversDir, 'epub-assets', String(bookId))
    const targetPath = path.join(assetDir, fileName)
    let exists = true
    try {
      await fsp.access(targetPath)
    } catch {
      exists = false
    }
    if (!exists) {
      await fsp.mkdir(assetDir, { recursive: true })
      await fsp.writeFile(targetPath, buffer)
    }
    const url = `/covers/epub-assets/${bookId}/${fileName}`
    assetCache.set(entry.id, url)
    return url
  } catch {
    assetCache.set(entry.id, null)
    return null
  }
}

const EPUB_IMG_TAG_RE = /<img\b[^>]*>/gi
const EPUB_IMAGE_TAG_RE = /<image\b[^>]*>/gi

async function rewriteEpubImages({
  html,
  chapterHref,
  index,
  epub,
  bookId,
  coversDir,
  assetCache,
}) {
  if (!html) return ''
  const baseDir = path.posix.dirname(normalizeEpubHref(chapterHref || ''))

  async function rewriteTag(tag, isSvgImage) {
    const attrRe = isSvgImage
      ? /\s(?:xlink:href|href)\s*=\s*(["'])(.*?)\1/i
      : /\ssrc\s*=\s*(["'])(.*?)\1/i
    const match = tag.match(attrRe)
    if (!match) return tag
    const src = match[2].trim()
    if (!src || /^(data:|https?:|\/\/)/i.test(src)) return tag
    if (/^javascript:/i.test(src)) return ''
    const entry = resolveEpubImageEntry(src, baseDir, index)
    if (!entry) return ''
    const url = await ensureEpubImageAsset({ epub, entry, bookId, coversDir, assetCache })
    if (!url) return ''
    return tag.replace(match[0], isSvgImage ? ` href="${url}"` : ` src="${url}"`)
  }

  let output = html
  for (const tag of html.match(EPUB_IMG_TAG_RE) || []) {
    output = output.replace(tag, await rewriteTag(tag, false))
  }
  for (const tag of html.match(EPUB_IMAGE_TAG_RE) || []) {
    output = output.replace(tag, await rewriteTag(tag, true))
  }
  return output
}

function sanitizeEpubHtml(html) {
  if (!html) return ''
  let output = String(html).replace(/\r?\n/g, '\u0000')
  const bodyMatch = output.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch) output = bodyMatch[1].trim()
  output = output
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(
      /<(?:iframe|object|embed|form|input|button|textarea|select|link|meta|base)\b[^>]*>/gi,
      '',
    )
    .replace(/\s(?:skip-)?on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:srcdoc|srcset)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|src)\s*=\s*(["'])\s*javascript:[^"']*\1/gi, '')
    .replace(/\u0000/g, '\n')
  output = output.replace(/<a\b[^>]*>/gi, (tag) =>
    tag.replace(/\shref\s*=\s*(["'])(.*?)\1/gi, (full, quote, href) =>
      href.trim().startsWith('#') ? full : '',
    ),
  )
  return output.trim()
}

function findEpubCoverId(epub) {
  const meta = epub.metadata || {}
  const manifest = epub.manifest || {}
  if (meta.cover && manifest[meta.cover]) return meta.cover
  for (const [id, item] of Object.entries(manifest)) {
    if (!item) continue
    const href = item.href || ''
    const mediaType = item['media-type'] || item.mediaType || ''
    const properties = item.properties || ''
    const isImage = mediaType.startsWith('image/') || /\.(jpe?g|png|gif|webp|svg)$/i.test(href)
    if (!isImage) continue
    if (
      String(properties).includes('cover-image') ||
      /cover/i.test(id) ||
      /cover/i.test(href)
    ) {
      return id
    }
  }
  return null
}

async function parseEpub(filePath, { fileHash, coversDir }) {
  const EPub = await loadEPub()
  const epub = await EPub.createAsync(filePath)
  const meta = epub.metadata || {}
  const fallback = filenameMetadata(filePath)
  const rawTitle = cleanText(meta.title)
  const title = rawTitle && !GENERIC_TITLES.has(rawTitle.toLowerCase()) ? rawTitle : fallback.title
  const rawAuthor = cleanText(meta.creator)
  const author = rawAuthor || fallback.author || 'Unknown Author'
  const description = stripHtml(meta.description)
  const language = detectLanguage(meta.language, title, author, description)

  let subjects = meta.subject
  if (!Array.isArray(subjects)) subjects = subjects ? [subjects] : []
  const tags = [
    ...new Set(
      subjects
        .map((subject) => cleanText(String(subject)))
        .filter((subject) => subject.length > 0 && subject.length <= 40),
    ),
  ].slice(0, 8)

  let coverPath = null
  const coverId = findEpubCoverId(epub)
  if (coverId) {
    try {
      const { data, mimeType } = await epubCallback(epub, 'getImage', coverId)
      coverPath = await saveCoverBuffer({ coversDir, fileHash, buffer: data, mimeType })
    } catch {
      coverPath = null
    }
  }
  if (!coverPath) {
    coverPath = await createPlaceholderCover({ fileHash, coversDir, title, author, language })
  }

  return {
    title,
    author,
    authors: author ? [author] : [],
    language,
    format: 'EPUB',
    isbn: cleanIsbn(meta.ISBN),
    publishedYear: extractYear(meta.date),
    description,
    pageCount: Array.isArray(epub.flow) && epub.flow.length > 0 ? epub.flow.length : null,
    tags,
    coverPath,
  }
}

function readPdfInfo(info, key) {
  if (!info || typeof info !== 'object') return ''
  if (info[key] != null) return info[key]
  const lower = key.toLowerCase()
  const matchedKey = Object.keys(info).find((candidate) => candidate.toLowerCase() === lower)
  return matchedKey ? info[matchedKey] : ''
}

async function parsePdf(filePath, { fileHash, coversDir }) {
  const fallback = filenameMetadata(filePath)
  let info = {}
  let totalPages = null
  let textSample = ''
  let coverPath = null

  try {
    const PDFParse = await loadPDFParse()
    const buffer = await fsp.readFile(filePath)
    const parser = new PDFParse({ data: buffer })
    try {
      const infoResult = await parser.getInfo()
      info = infoResult.info || {}
      totalPages = infoResult.total || null

      try {
        const textResult = await parser.getText({ first: 4 })
        textSample = String(textResult.text || '').slice(0, 4000)
      } catch {
        textSample = ''
      }

      try {
        const screenshot = await parser.getScreenshot({
          first: 1,
          scale: 0.5,
          imageBuffer: true,
          imageDataUrl: false,
        })
        const firstPage = screenshot.pages?.[0]
        if (firstPage?.data?.length) {
          coverPath = await saveCoverBuffer({
            coversDir,
            fileHash,
            buffer: Buffer.from(firstPage.data),
            mimeType: 'image/png',
          })
        }
      } catch {
        coverPath = null
      }
    } finally {
      await parser.destroy().catch(() => {})
    }
  } catch (error) {
    console.warn(
      `[metadata] PDF parse failed for ${path.basename(filePath)}: ${error.message}; using filename fallback.`,
    )
  }

  const rawTitle = cleanText(
    String(readPdfInfo(info, 'Title') || ''),
  )
  const title =
    rawTitle && rawTitle.length >= 2 && !GENERIC_TITLES.has(rawTitle.toLowerCase())
      ? rawTitle
      : fallback.title
  let rawAuthor = cleanText(String(readPdfInfo(info, 'Author') || ''))
  if (!rawAuthor || GENERIC_AUTHORS.has(rawAuthor.toLowerCase())) rawAuthor = ''
  const author = rawAuthor || fallback.author || 'Unknown Author'
  const language = detectLanguage(
    readPdfInfo(info, 'Language'),
    title,
    author,
    textSample,
    path.basename(filePath, path.extname(filePath)),
  )

  if (!coverPath) {
    coverPath = await createPlaceholderCover({
      fileHash,
      coversDir,
      title,
      author,
      language,
    })
  }

  return {
    title,
    author,
    authors: author ? [author] : [],
    language,
    format: 'PDF',
    isbn: cleanIsbn(readPdfInfo(info, 'ISBN')),
    publishedYear:
      extractYear(readPdfInfo(info, 'CreationDate')) ||
      extractYear(path.basename(filePath)),
    description: '',
    pageCount: totalPages,
    tags: [],
    coverPath,
  }
}

export async function detectPdfLanguageFromFile(filePath) {
  const fallback = filenameMetadata(filePath)
  let info = {}
  let textSample = ''
  try {
    const PDFParse = await loadPDFParse()
    const buffer = await fsp.readFile(filePath)
    const parser = new PDFParse({ data: buffer })
    try {
      const infoResult = await parser.getInfo()
      info = infoResult.info || {}
      try {
        const textResult = await parser.getText({ first: 4 })
        textSample = String(textResult.text || '').slice(0, 4000)
      } catch {
        textSample = ''
      }
    } finally {
      await parser.destroy().catch(() => {})
    }
  } catch (error) {
    console.warn(
      `[metadata] PDF language detection failed for ${path.basename(filePath)}: ${error.message}`,
    )
    return null
  }

  const rawTitle = cleanText(String(readPdfInfo(info, 'Title') || ''))
  const title =
    rawTitle && rawTitle.length >= 2 && !GENERIC_TITLES.has(rawTitle.toLowerCase())
      ? rawTitle
      : fallback.title
  let rawAuthor = cleanText(String(readPdfInfo(info, 'Author') || ''))
  if (!rawAuthor || GENERIC_AUTHORS.has(rawAuthor.toLowerCase())) rawAuthor = ''
  const author = rawAuthor || fallback.author || ''
  return detectLanguage(
    readPdfInfo(info, 'Language'),
    title,
    author,
    textSample,
    path.basename(filePath, path.extname(filePath)),
  )
}

async function parseGenericFile(filePath, format, { fileHash, coversDir }) {
  const fallback = filenameMetadata(filePath)
  const title = fallback.title
  const author = fallback.author || 'Unknown Author'
  const language = detectLanguage(null, title, author, path.basename(filePath))
  const coverPath = await createPlaceholderCover({
    fileHash,
    coversDir,
    title,
    author,
    language,
  })
  return {
    title,
    author,
    authors: author ? [author] : [],
    language,
    format,
    isbn: null,
    publishedYear: extractYear(path.basename(filePath)),
    description: '',
    pageCount: null,
    tags: [],
    coverPath,
  }
}

function parseGenericFormat(filePath, context) {
  return parseGenericFile(filePath, context.format, context)
}

const formatPipeline = createFormatPipeline({
  formatByExtension: FORMAT_BY_EXTENSION,
  fallbackFormat: 'EPUB',
  fallbackHandler: parseGenericFormat,
  onError: (error, { filePath }) => {
    console.warn(
      `[metadata] Failed to parse metadata for ${path.basename(filePath)} (${error.message}); using filename fallback.`,
    )
  },
})
  .registerFormat('EPUB', (filePath, context) => parseEpub(filePath, context))
  .registerFormat('PDF', (filePath, context) => parsePdf(filePath, context))
  .registerFormat('MOBI', parseGenericFormat)
  .registerFormat('AZW3', parseGenericFormat)

export async function extractMetadata(filePath, { fileHash, coversDir } = {}) {
  return formatPipeline.extract(filePath, { fileHash, coversDir })
}

function splitLongText(text, chunkSize) {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  const chunks = []
  let current = ''
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length + 2 > chunkSize) {
      chunks.push(current)
      current = paragraph
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph
    }
  }
  if (current) chunks.push(current)
  return chunks.length ? chunks : [text.trim()]
}

export async function extractBookContent(
  filePath,
  format = formatFromPath(filePath),
  { bookId = null, coversDir = null } = {},
) {
  if (format === 'EPUB') {
    const EPub = await loadEPub()
    const epub = await EPub.createAsync(filePath)
    const flow = Array.isArray(epub.flow) ? epub.flow : []
    const imageIndex = buildEpubImageIndex(epub)
    const assetCache = new Map()
    const chapters = []
    for (const item of flow) {
      try {
        const rawHtml = await epubCallback(epub, 'getChapter', item.id)
        const text = htmlToText(rawHtml)
        if (!text) continue
        let richHtml = rawHtml
        if (coversDir) {
          richHtml = await rewriteEpubImages({
            html: rawHtml,
            chapterHref: item.href,
            index: imageIndex,
            epub,
            bookId: bookId ?? 'book',
            coversDir,
            assetCache,
          })
        }
        chapters.push({
          index: chapters.length + 1,
          id: item.id,
          title: cleanText(item.title) || `Chapter ${chapters.length + 1}`,
          text,
          html: sanitizeEpubHtml(richHtml),
        })
      } catch {
        /* skip unreadable chapters */
      }
    }
    return { pages: chapters.length, chapters }
  }

  if (format === 'PDF') {
    const PDFParse = await loadPDFParse()
    const buffer = await fsp.readFile(filePath)
    const parser = new PDFParse({ data: buffer })
    try {
      const result = await parser.getText()
      let pageTexts = (result.pages || [])
        .map((page) => String(page.text || '').replace(/\u0000/g, '').trim())
        .filter(Boolean)
      if (!pageTexts.length) {
        const rawText = String(result.text || '').replace(/\u0000/g, '')
        pageTexts = rawText
          .split(/\f/)
          .map((page) => page.trim())
          .filter(Boolean)
        if (!pageTexts.length && rawText.trim()) pageTexts = [rawText.trim()]
      }
      if (pageTexts.length === 1 && pageTexts[0].length > 3500) {
        pageTexts = splitLongText(pageTexts[0], 3000)
      }
      const chapters = pageTexts.map((text, index) => ({
        index: index + 1,
        id: `page-${index + 1}`,
        title: `Page ${index + 1}`,
        text,
      }))
      return { pages: chapters.length, chapters }
    } finally {
      await parser.destroy().catch(() => {})
    }
  }

  return { pages: 0, chapters: [] }
}

export function formatFromPath(filePath) {
  return formatPipeline.resolveFormat(filePath)
}
