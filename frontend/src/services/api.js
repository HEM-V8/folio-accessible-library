import axios from 'axios'
import withAsyncPipeline from '../utils/hof/withAsyncPipeline'

const DEV_API_ORIGIN =
  import.meta.env.VITE_API_ORIGIN || 'http://127.0.0.1:5000'
const PAGE_ORIGIN =
  typeof window !== 'undefined' ? window.location.origin : DEV_API_ORIGIN

export const API_ORIGIN = import.meta.env.DEV ? DEV_API_ORIGIN : PAGE_ORIGIN
export const API_BASE_URL = `${API_ORIGIN}/api`

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
})

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function resolveCoverUrl(cover) {
  if (!cover || typeof cover !== 'string') return ''
  if (/^(https?:|data:|blob:)/i.test(cover)) return cover
  return `${API_ORIGIN}${cover.startsWith('/') ? '' : '/'}${cover}`
}

function parseLastLocation(raw) {
  const candidate = raw ?? null
  if (!candidate) return null
  if (typeof candidate === 'object') return candidate
  try {
    const parsed = JSON.parse(candidate)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function normalizeBook(raw) {
  if (!raw || typeof raw !== 'object') return raw
  const authors = Array.isArray(raw.authors)
    ? raw.authors
    : raw.author
      ? [raw.author]
      : []
  const lastLocation = parseLastLocation(raw.lastLocation ?? raw.last_location)
  const progress = Math.min(
    100,
    Math.max(0, Number(raw.progress ?? raw.reading_progress) || 0),
  )
  const savedPage = Number(lastLocation?.page)
  const currentPage =
    Number.isFinite(savedPage) && savedPage > 0
      ? Math.round(savedPage)
      : Number(raw.currentPage) || 1
  return {
    ...raw,
    author: raw.author || authors.join(' | '),
    authors,
    cover: resolveCoverUrl(raw.cover),
    language: ['ar', 'fr', 'en'].includes(raw.language) ? raw.language : 'en',
    format: raw.format || 'EPUB',
    description: raw.description || '',
    year: raw.year ?? null,
    fileSize: raw.fileSize || '0 KB',
    isbn: raw.isbn || '',
    progress,
    isFavorite: Boolean(raw.isFavorite ?? raw.is_favorite),
    pages: Number(raw.pages) || 0,
    currentPage,
    lastLocation,
    shelfId: raw.shelfId ?? null,
  }
}

export function getBookFileUrl(id) {
  return `${API_BASE_URL}/books/${encodeURIComponent(id)}/file`
}

function normalizeShelf(raw) {
  if (!raw || typeof raw !== 'object') return raw
  return {
    id: raw.id,
    name: raw.name,
    direction: raw.direction === 'rtl' ? 'rtl' : 'ltr',
    colorTheme: raw.colorTheme || raw.color_theme || 'blue',
    bookCount: Number(raw.bookCount) || 0,
  }
}

export const MOCK_SHELVES = [
  { id: 'currently-reading', name: 'Currently Reading', direction: 'ltr', colorTheme: 'blue' },
  { id: 'science-nature', name: 'Science & Nature', direction: 'ltr', colorTheme: 'blue' },
  { id: 'arabic-novels', name: 'الروايات العربية', direction: 'rtl', colorTheme: 'teal' },
  { id: 'philosophy-design', name: 'Philosophy & Design', direction: 'ltr', colorTheme: 'indigo' },
]

export const MOCK_BOOKS = [
  {
    id: 'left-hand',
    title: 'يد الظلام اليسرى',
    author: 'أورسولا ك. لي غوين',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/left-hand.svg',
    year: 1969,
    fileSize: '2.4 MB',
    isbn: '978-0-441-47812-5',
    description:
      'يُرسل مبعوث بشري وحيد إلى كوكب «شتاء» الجليدي، حيث يستطيع السكان اختيار وتغيير جنسهم. وتتمثل مهمته في تمهيد انضمام الكوكب إلى حضارة مجرية متنامية، وبناء جسور التفاهم عبر فجوات ثقافية عميقة.',
    shelfId: 'currently-reading',
    progress: 42,
    pages: 280,
    currentPage: 118,
    addedAt: '2026-11-02',
  },
  {
    id: 'braiding-sweetgrass',
    title: 'Braiding Sweetgrass',
    author: 'Robin Wall Kimmerer',
    language: 'en',
    format: 'EPUB',
    cover: '/mock-covers/braiding-sweetgrass.svg',
    year: 2013,
    fileSize: '3.1 MB',
    isbn: '978-1-57131-356-0',
    description:
      'مزيج من العلم والحكمة الأصلية حول العلاقة بين البشر والنباتات والأرض، ينسج المعرفة النباتية مع التجربة الشخصية.',
    shelfId: 'currently-reading',
    progress: 8,
    pages: 408,
    currentPage: 33,
    addedAt: '2026-11-05',
  },
  {
    id: 'design-everyday',
    title: 'The Design of Everyday Things',
    author: 'Don Norman',
    language: 'en',
    format: 'PDF',
    cover: '/mock-covers/design-everyday.svg',
    year: 1988,
    fileSize: '5.8 MB',
    isbn: '978-0-465-05065-9',
    description:
      'تحليل كلاسيكي لكيفية تصميم الأشياء اليومية بحيث تكون واضحة وسهلة الاستخدام، وأساس لمبادئ التصميم المتمحور حول الإنسان.',
    shelfId: 'currently-reading',
    progress: 0,
    pages: 368,
    currentPage: 1,
    addedAt: '2026-11-06',
  },
  {
    id: 'deep-work',
    title: 'Deep Work',
    author: 'Cal Newport',
    language: 'en',
    format: 'PDF',
    cover: '/mock-covers/deep-work.svg',
    year: 2016,
    fileSize: '2.2 MB',
    isbn: '978-1-4555-8669-1',
    description:
      'كيف تبني تركيزًا عميقًا في عالم مليء بالمشتتات، وأهمية العمل المركز للتميز في الاقتصاد المعرفي.',
    shelfId: 'currently-reading',
    progress: 15,
    pages: 296,
    currentPage: 44,
    addedAt: '2026-11-07',
  },
  {
    id: 'la-main-gauche',
    title: 'La Main gauche de la nuit',
    author: 'Ursula K. Le Guin',
    language: 'fr',
    format: 'EPUB',
    cover: '/mock-covers/la-main-gauche.svg',
    year: 1969,
    fileSize: '2.6 MB',
    isbn: '978-2-253-07627-4',
    description:
      'Un envoyé humain est dépêché sur la planète hivernale Gethen, où les habitants peuvent choisir et changer de sexe. Sa mission : préparer l’adhésion de la planète à une civilisation interstellaire en construction.',
    shelfId: 'currently-reading',
    progress: 63,
    pages: 320,
    currentPage: 202,
    addedAt: '2026-11-08',
  },
  {
    id: 'silent-spring',
    title: 'الربيع الصامت',
    author: 'راشيل كارسون',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/silent-spring.svg',
    year: 1962,
    fileSize: '1.9 MB',
    isbn: '978-0-618-24906-0',
    description:
      'كتاب مؤسِّس في حركة البيئة يوثّق الأثر المدمّر للمبيدات الكيميائية على الطبيعة والإنسان، ويطلق نقاشًا عالميًا حول حماية البيئة.',
    shelfId: 'science-nature',
    progress: 27,
    pages: 400,
    currentPage: 108,
    addedAt: '2026-11-10',
  },
  {
    id: 'cosmos',
    title: 'الكون',
    author: 'كارل ساغان',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/cosmos.svg',
    year: 1980,
    fileSize: '8.4 MB',
    isbn: '978-0-345-53943-4',
    description:
      'رحلة كارل ساغان عبر الكون: من أصول الحياة إلى المجرات البعيدة، بأسلوب علمي وأدبي يجعل العلم في متناول الجميع.',
    shelfId: 'science-nature',
    progress: 71,
    pages: 432,
    currentPage: 306,
    addedAt: '2026-11-12',
  },
  {
    id: 'typography-elements',
    title: 'The Elements of Typographic Style',
    author: 'Robert Bringhurst',
    language: 'en',
    format: 'PDF',
    cover: '/mock-covers/typography-elements.svg',
    year: 1992,
    fileSize: '4.6 MB',
    isbn: '978-0-88179-206-5',
    description:
      'دليل مرجعي في تصميم الحروف والتنسيق الطباعي الراقي، يجمع بين الحس الجمالي والدقة التقنية.',
    shelfId: 'philosophy-design',
    progress: 34,
    pages: 352,
    currentPage: 120,
    addedAt: '2026-11-14',
  },
  {
    id: 'meditations-ar',
    title: 'التأملات',
    author: 'ماركوس أوريليوس',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/meditations-ar.svg',
    year: 180,
    fileSize: '1.2 MB',
    isbn: '978-9953-31-541-8',
    description:
      'تأملات الإمبراطور الروماني ماركوس أوريليوس الشخصية في الفلسفة الرواقية والفضيلة والزهد وضبط النفس.',
    shelfId: 'philosophy-design',
    progress: 100,
    pages: 254,
    currentPage: 254,
    addedAt: '2026-11-15',
  },
  {
    id: 'pensees',
    title: 'Pensées pour moi-même',
    author: 'Marc Aurèle',
    language: 'fr',
    format: 'EPUB',
    cover: '/mock-covers/meditations-ar.svg',
    year: 180,
    fileSize: '1.1 MB',
    isbn: '978-2-08-070808-3',
    description:
      'Les méditations personnelles de l’empereur Marc Aurèle sur la philosophie stoïcienne, la vertu et la maîtrise de soi.',
    shelfId: 'philosophy-design',
    progress: 12,
    pages: 224,
    currentPage: 27,
    addedAt: '2026-11-16',
  },
  {
    id: 'granada-trilogy',
    title: 'ثلاثية غرناطة',
    author: 'رضوى عاشور',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/la-main-gauche.svg',
    year: 1994,
    fileSize: '2.9 MB',
    isbn: '978-9953-89-307-7',
    description: 'ملحمة روائية عن الأندلس وسقوط غرناطة وذاكرة الفلسطينيين.',
    shelfId: 'arabic-novels',
    progress: 0,
    pages: 384,
    currentPage: 1,
    addedAt: '2026-11-17',
  },
  {
    id: 'children-of-our-alley',
    title: 'أولاد حارتنا',
    author: 'نجيب محفوظ',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/meditations-ar.svg',
    year: 1959,
    fileSize: '2.1 MB',
    isbn: '978-977-09-1266-1',
    description: 'رواية رمزية عن البحث عن العدالة في حارة مصرية عبر أجيال متعاقبة.',
    shelfId: 'arabic-novels',
    progress: 56,
    pages: 560,
    currentPage: 314,
    addedAt: '2026-11-17',
  },
  {
    id: 'tantouria',
    title: 'الطنطورية',
    author: 'رضوى عاشور',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/braiding-sweetgrass.svg',
    year: 2010,
    fileSize: '2.7 MB',
    isbn: '978-9953-89-114-1',
    description: 'حكاية عائلة فلسطينية عبر أجيال النكبة والشتات والذاكرة.',
    shelfId: 'arabic-novels',
    progress: 22,
    pages: 320,
    currentPage: 70,
    addedAt: '2026-11-18',
  },
  {
    id: 'season-migration',
    title: 'موسم الهجرة إلى الشمال',
    author: 'الطيب صالح',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/cosmos.svg',
    year: 1966,
    fileSize: '1.6 MB',
    isbn: '978-9953-29-100-2',
    description: 'رواية عن الصدام بين الشرق والغرب وهوية المستعمر السابق.',
    shelfId: 'arabic-novels',
    progress: 78,
    pages: 180,
    currentPage: 140,
    addedAt: '2026-11-18',
  },
  {
    id: 'azazeel',
    title: 'عزازيل',
    author: 'يوسف زيدان',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/silent-spring.svg',
    year: 2008,
    fileSize: '2.3 MB',
    isbn: '978-9953-89-076-2',
    description: 'رواية تاريخية عن الرهبان والصراعات الدينية في مصر البيزنطية.',
    shelfId: 'arabic-novels',
    progress: 5,
    pages: 400,
    currentPage: 20,
    addedAt: '2026-11-19',
  },
  {
    id: 'bamboo-stalk',
    title: 'ساق البامبو',
    author: 'سعود السنعوسي',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/deep-work.svg',
    year: 2012,
    fileSize: '2.8 MB',
    isbn: '978-9953-89-289-6',
    description: 'رواية عن الهوية والاغتراب بين الكويت والفلبين.',
    shelfId: 'arabic-novels',
    progress: 0,
    pages: 424,
    currentPage: 1,
    addedAt: '2026-11-19',
  },
  {
    id: 'forty-rules-love',
    title: 'قواعد العشق الأربعون',
    author: 'إليف شافاق',
    language: 'ar',
    format: 'EPUB',
    cover: '/mock-covers/design-everyday.svg',
    year: 2009,
    fileSize: '3.4 MB',
    isbn: '978-9953-89-142-4',
    description: 'رواية عن التصوف والحب بين الغرب والشرق عبر قرون.',
    shelfId: 'arabic-novels',
    progress: 47,
    pages: 456,
    currentPage: 214,
    addedAt: '2026-11-20',
  },
]

export const fetchBooks = withAsyncPipeline(
  async ({ lang = 'ALL', q = '' } = {}) => {
    const params = {}
    if (lang && lang !== 'ALL') params.lang = lang
    if (q && q.trim()) params.q = q.trim()
    const { data } = await api.get('/books', { params })
    const list = Array.isArray(data) ? data : data?.books
    if (!Array.isArray(list)) throw new Error('Unexpected books response')
    return list.map(normalizeBook)
  },
  {
    cacheTtlMs: 30_000,
    retries: 2,
    onError: (error) =>
      console.warn('[api] fetchBooks failed, using local mock data:', error.message),
    fallbackValue: async () => {
      await delay(120)
      return MOCK_BOOKS.map(normalizeBook)
    },
  },
)

export const fetchShelves = withAsyncPipeline(
  async () => {
    const { data } = await api.get('/shelves')
    const list = Array.isArray(data) ? data : data?.shelves
    if (!Array.isArray(list)) throw new Error('Unexpected shelves response')
    return list.map(normalizeShelf)
  },
  {
    cacheTtlMs: 30_000,
    retries: 2,
    onError: (error) =>
      console.warn('[api] fetchShelves failed, using local mock data:', error.message),
    fallbackValue: async () => {
      await delay(80)
      return MOCK_SHELVES.map(normalizeShelf)
    },
  },
)

export const fetchBook = withAsyncPipeline(
  async (id) => {
    const { data } = await api.get(`/books/${encodeURIComponent(id)}`)
    return normalizeBook(data)
  },
  {
    cacheTtlMs: 30_000,
    retries: 1,
    onError: (error) => console.warn('[api] fetchBook failed:', error.message),
    fallbackValue: (error, id) => {
      const mock = MOCK_BOOKS.find((book) => String(book.id) === String(id))
      if (mock) return normalizeBook(mock)
      throw error
    },
  },
)

export const fetchBookContent = withAsyncPipeline(
  async (id) => {
    const { data } = await api.get(`/books/${encodeURIComponent(id)}/content`)
    return {
      bookId: data?.bookId ?? id,
      title: data?.title || '',
      language: data?.language || 'en',
      format: data?.format || 'EPUB',
      totalPages: Number(data?.totalPages) || 0,
      chapters: Array.isArray(data?.chapters) ? data.chapters : [],
    }
  },
  {
    cacheTtlMs: 30_000,
    retries: 1,
  },
)

export const createShelf = withAsyncPipeline(
  async (name) => {
    const trimmed = String(name || '').trim()
    if (!trimmed) return null
    const { data } = await api.post('/shelves', { name: trimmed })
    if (data?.shelf) return normalizeShelf(data.shelf)
    throw new Error('Unexpected shelf response')
  },
  {
    fallbackValue: (error, name) => {
      const trimmed = String(name || '').trim()
      if (!trimmed) return null
      if (error.status) {
        console.warn(
          '[api] createShelf rejected:',
          error.details?.error || error.message,
        )
        return null
      }
      console.warn('[api] createShelf failed, creating local shelf:', error.message)
      const isArabic = /[\u0600-\u06FF]/.test(trimmed)
      return {
        id: `shelf-${Date.now()}`,
        name: trimmed,
        direction: isArabic ? 'rtl' : 'ltr',
        colorTheme: 'blue',
        bookCount: 0,
        offline: true,
      }
    },
  },
)

const requestFolderScan = withAsyncPipeline(
  async (cleaned) => {
    const { data } = await api.post('/scan', { folders: cleaned })
    const added = Number(data?.added) || 0
    const duplicatesSkipped = Number(data?.duplicatesSkipped) || 0
    return {
      ...data,
      scanned: Number(data?.scanned) || 0,
      added,
      duplicatesSkipped,
      found: added + duplicatesSkipped,
      duplicates: duplicatesSkipped,
      ready: added,
      errors: Array.isArray(data?.errors) ? data.errors : [],
      offline: false,
    }
  },
  {
    fallbackValue: (error) => {
      const message = error.message || 'تعذّر الاتصال بالخادم المحلي.'
      console.warn('[api] scanFolders failed:', message)
      return {
        scanned: 0,
        added: 0,
        duplicatesSkipped: 0,
        found: 0,
        duplicates: 0,
        ready: 0,
        errors: [message],
        offline: true,
      }
    },
  },
)

let uploadRequestSequence = 0

const requestBookUpload = withAsyncPipeline(
  async (files = []) => {
    const formData = new FormData()
    for (const file of files) {
      formData.append('files', file, file.name || 'book')
    }
    const { data } = await api.post('/books/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    })
    const rawBooks = Array.isArray(data?.books)
      ? data.books
      : data?.book
        ? [data.book]
        : []
    const books = rawBooks.map(normalizeBook).filter(Boolean)
    const added = Number(data?.added) || 0
    const duplicatesSkipped = Number(data?.duplicatesSkipped) || 0
    const uploaded = Number(data?.uploaded) || files.length
    const scanned = Number(data?.scanned ?? uploaded) || 0
    const found = Number(data?.found ?? added + duplicatesSkipped) || 0
    return {
      ...data,
      success: data?.success !== false,
      uploaded,
      scanned,
      added,
      duplicatesSkipped,
      duplicates: duplicatesSkipped,
      found,
      ready: Number(data?.ready ?? added) || 0,
      errors: Array.isArray(data?.errors) ? data.errors : [],
      books,
      book: books[0] ?? null,
      offline: false,
    }
  },
  {
    retries: 0,
    cacheKey: () => `upload-${(uploadRequestSequence += 1)}`,
    fallbackValue: (error) => {
      const message = error.message || 'تعذّر الاتصال بالخادم المحلي.'
      console.warn('[api] uploadBooks failed:', message)
      return {
        success: false,
        uploaded: 0,
        scanned: 0,
        added: 0,
        duplicatesSkipped: 0,
        duplicates: 0,
        found: 0,
        ready: 0,
        errors: [message],
        books: [],
        book: null,
        offline: true,
      }
    },
  },
)

export async function uploadBooks(files = []) {
  const list = (Array.isArray(files) ? files : Array.from(files || [])).filter(Boolean)
  if (list.length === 0) {
    return {
      success: false,
      uploaded: 0,
      scanned: 0,
      added: 0,
      duplicatesSkipped: 0,
      duplicates: 0,
      found: 0,
      ready: 0,
      errors: ['يرجى اختيار ملف EPUB أو PDF صالح.'],
      books: [],
      book: null,
      offline: false,
    }
  }
  return requestBookUpload(list)
}

export async function scanFolders(folders = []) {
  const cleaned = (Array.isArray(folders) ? folders : [folders])
    .filter((folder) => typeof folder === 'string' && folder.trim())
    .map((folder) => folder.trim())
  if (cleaned.length === 0) {
    return {
      scanned: 0,
      added: 0,
      duplicatesSkipped: 0,
      found: 0,
      duplicates: 0,
      ready: 0,
      errors: ['لم يتم تحديد أي مجلد للفحص.'],
      offline: false,
    }
  }
  return requestFolderScan(cleaned)
}

export const moveBookToShelf = withAsyncPipeline(
  async (bookId, shelfId) => {
    const { data } = await api.put(
      `/shelves/${encodeURIComponent(shelfId)}/move`,
      { bookId },
    )
    return data
  },
  {
    fallbackValue: (error, bookId, shelfId) => {
      console.warn('[api] moveBookToShelf failed:', error.message)
      return { success: false, bookId, shelfId, error: error.message, offline: true }
    },
  },
)

function normalizeIdList(ids) {
  const list = Array.isArray(ids) ? ids : [ids]
  const normalized = []
  const seen = new Set()
  for (const rawId of list) {
    const id = Number(rawId)
    if (!Number.isInteger(id) || id <= 0) return null
    if (seen.has(id)) continue
    seen.add(id)
    normalized.push(id)
  }
  return normalized.length > 0 ? normalized : null
}

function normalizeRemovalResponse(data, requestedIds = []) {
  const removedIds = Array.isArray(data?.removedIds) ? data.removedIds : requestedIds
  const removedCount = Number(data?.removedCount)
  return {
    ...data,
    success: data?.success !== false,
    removedIds,
    removedCount: Number.isFinite(removedCount) ? removedCount : removedIds.length,
    missingIds: Array.isArray(data?.missingIds) ? data.missingIds : [],
    filesDeleted: false,
  }
}

export const moveBooksToShelf = withAsyncPipeline(
  async (bookIds, shelfId) => {
    const ids = normalizeIdList(bookIds)
    if (!ids) {
      return {
        success: false,
        shelfId,
        bookIds: [],
        movedCount: 0,
        moves: [],
        error: 'No valid book ids provided',
      }
    }
    const { data } = await api.put(
      `/shelves/${encodeURIComponent(shelfId)}/move`,
      { bookIds: ids },
    )
    const moves = Array.isArray(data?.moves) ? data.moves : []
    const movedBookIds = Array.isArray(data?.bookIds) ? data.bookIds : ids
    const movedCount = Number(data?.movedCount)
    return {
      ...data,
      success: data?.success !== false,
      shelfId: data?.shelfId ?? shelfId,
      bookIds: movedBookIds,
      movedCount: Number.isFinite(movedCount) ? movedCount : movedBookIds.length,
      moves,
    }
  },
  {
    fallbackValue: (error, bookIds, shelfId) => {
      console.warn('[api] moveBooksToShelf failed:', error.message)
      return {
        success: false,
        shelfId,
        bookIds: Array.isArray(bookIds) ? bookIds : [bookIds],
        movedCount: 0,
        moves: [],
        error: error.message,
        offline: true,
      }
    },
  },
)

export const removeBook = withAsyncPipeline(
  async (bookId) => {
    const ids = normalizeIdList(bookId)
    if (!ids) {
      return {
        success: false,
        removedIds: [],
        removedCount: 0,
        missingIds: [],
        filesDeleted: false,
        error: 'Invalid book id',
      }
    }
    const { data } = await api.delete(`/books/${ids[0]}`)
    return normalizeRemovalResponse(data, ids)
  },
  {
    fallbackValue: (error, bookId) => {
      console.warn('[api] removeBook failed:', error.message)
      return {
        success: false,
        removedIds: [],
        removedCount: 0,
        missingIds: [],
        filesDeleted: false,
        bookId,
        error: error.message,
        offline: true,
      }
    },
  },
)

export const removeBooks = withAsyncPipeline(
  async (ids) => {
    const normalized = normalizeIdList(ids)
    if (!normalized) {
      return {
        success: false,
        removedIds: [],
        removedCount: 0,
        missingIds: [],
        filesDeleted: false,
        error: 'No valid book ids provided',
      }
    }
    const { data } = await api.post('/books/batch-delete', { ids: normalized })
    return normalizeRemovalResponse(data, normalized)
  },
  {
    fallbackValue: (error, ids) => {
      console.warn('[api] removeBooks failed:', error.message)
      return {
        success: false,
        removedIds: [],
        removedCount: 0,
        missingIds: [],
        filesDeleted: false,
        requestedIds: ids,
        error: error.message,
        offline: true,
      }
    },
  },
)

export const updateProgress = withAsyncPipeline(
  async (bookId, progress, lastLocation = null) => {
    const clamped = Math.min(100, Math.max(0, Number(progress) || 0))
    const payload = { reading_progress: clamped, progress: clamped }
    if (lastLocation && typeof lastLocation === 'object') {
      payload.last_location = lastLocation
    }
    const { data } = await api.patch(
      `/books/${encodeURIComponent(bookId)}/progress`,
      payload,
    )
    return data
  },
  {
    fallbackValue: (error, bookId, progress, lastLocation = null) => {
      const clamped = Math.min(100, Math.max(0, Number(progress) || 0))
      console.warn('[api] updateProgress failed:', error.message)
      return {
        success: false,
        bookId,
        progress: clamped,
        last_location: lastLocation,
        error: error.message,
        offline: true,
      }
    },
  },
)

export const updateBookFavorite = withAsyncPipeline(
  async (bookId, isFavorite) => {
    const flag = Boolean(isFavorite)
    const { data } = await api.patch(
      `/books/${encodeURIComponent(bookId)}/favorite`,
      { isFavorite: flag },
    )
    return {
      ...data,
      success: data?.success !== false,
      bookId: data?.bookId ?? bookId,
      isFavorite:
        typeof data?.isFavorite === 'boolean' ? data.isFavorite : flag,
      book: data?.book ? normalizeBook(data.book) : null,
    }
  },
  {
    fallbackValue: (error, bookId, isFavorite) => {
      console.warn('[api] updateBookFavorite failed:', error.message)
      return {
        success: false,
        bookId,
        isFavorite: Boolean(isFavorite),
        book: null,
        error: error.message,
        offline: true,
      }
    },
  },
)

export const updateBooksFavorite = withAsyncPipeline(
  async (bookIds, isFavorite) => {
    const ids = normalizeIdList(bookIds)
    if (!ids) {
      return {
        success: false,
        isFavorite: Boolean(isFavorite),
        bookIds: [],
        updatedCount: 0,
        missingIds: [],
        error: 'No valid book ids provided',
      }
    }
    const flag = Boolean(isFavorite)
    const { data } = await api.post('/books/batch-favorite', {
      ids,
      isFavorite: flag,
    })
    const updatedIds = Array.isArray(data?.bookIds) ? data.bookIds : ids
    const updatedCount = Number(data?.updatedCount)
    return {
      ...data,
      success: data?.success !== false,
      isFavorite:
        typeof data?.isFavorite === 'boolean' ? data.isFavorite : flag,
      bookIds: updatedIds,
      updatedCount: Number.isFinite(updatedCount)
        ? updatedCount
        : updatedIds.length,
      missingIds: Array.isArray(data?.missingIds) ? data.missingIds : [],
    }
  },
  {
    fallbackValue: (error, bookIds, isFavorite) => {
      console.warn('[api] updateBooksFavorite failed:', error.message)
      return {
        success: false,
        isFavorite: Boolean(isFavorite),
        bookIds: Array.isArray(bookIds) ? bookIds : [bookIds],
        updatedCount: 0,
        missingIds: [],
        error: error.message,
        offline: true,
      }
    },
  },
)

export const updateBookMetadata = withAsyncPipeline(
  async (bookId, updates) => {
    const { data } = await api.patch(
      `/books/${encodeURIComponent(bookId)}`,
      updates,
    )
    if (!data || typeof data !== 'object') return null
    return normalizeBook(data.book || data)
  },
  {
    fallbackValue: (error) => {
      console.warn('[api] updateBookMetadata failed:', error.message)
      return null
    },
  },
)

export default api
