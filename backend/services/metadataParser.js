import fsp from 'node:fs/promises'
import path from 'node:path'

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
const ARABIC_SCRIPT_RE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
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

function detectLanguage(rawLanguage, ...texts) {
  if (typeof rawLanguage === 'string' && rawLanguage.trim()) {
    const code = rawLanguage.trim().toLowerCase().split(/[-_]/)[0]
    if (SUPPORTED_LANGUAGES.has(code)) return code
  }
  const combined = texts.filter((t) => typeof t === 'string').join(' ')
  if (ARABIC_SCRIPT_RE.test(combined)) return 'ar'
  return 'en'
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

export async function extractMetadata(filePath, { fileHash, coversDir }) {
  const ext = path.extname(filePath).toLowerCase()
  const format = FORMAT_BY_EXTENSION[ext] || 'EPUB'
  try {
    if (format === 'EPUB') return await parseEpub(filePath, { fileHash, coversDir })
    if (format === 'PDF') return await parsePdf(filePath, { fileHash, coversDir })
    return await parseGenericFile(filePath, format, { fileHash, coversDir })
  } catch (error) {
    console.warn(
      `[metadata] Failed to parse metadata for ${path.basename(filePath)} (${error.message}); using filename fallback.`,
    )
    return parseGenericFile(filePath, format, { fileHash, coversDir })
  }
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

export async function extractBookContent(filePath, format = formatFromPath(filePath)) {
  if (format === 'EPUB') {
    const EPub = await loadEPub()
    const epub = await EPub.createAsync(filePath)
    const flow = Array.isArray(epub.flow) ? epub.flow : []
    const chapters = []
    for (const item of flow) {
      try {
        const html = await epubCallback(epub, 'getChapter', item.id)
        const text = htmlToText(html)
        if (!text) continue
        chapters.push({
          index: chapters.length + 1,
          id: item.id,
          title: cleanText(item.title) || `Chapter ${chapters.length + 1}`,
          text,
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

function formatFromPath(filePath) {
  return FORMAT_BY_EXTENSION[path.extname(filePath).toLowerCase()] || 'EPUB'
}
