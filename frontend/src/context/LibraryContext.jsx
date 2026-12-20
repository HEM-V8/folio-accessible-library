/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  createShelf,
  fetchBooks,
  fetchShelves,
  moveBookToShelf as apiMoveBookToShelf,
  updateBookMetadata as apiUpdateBookMetadata,
  updateProgress as apiUpdateProgress,
} from '../services/api'
import {
  composeAnyPredicates,
  composePredicates,
  createSubstringPredicate,
  normalizeSearchText,
  pipe,
} from '../utils/hof/collectionPipelines'

const LibraryContext = createContext(null)

const SEARCHABLE_BOOK_FIELDS = [
  (book) => book.title,
  (book) => book.author,
  (book) => (Array.isArray(book.authors) ? book.authors.join(' ') : ''),
  (book) => book.language,
  (book) => book.format,
]

function createSearchPredicate(query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean)
  if (tokens.length === 0) return null
  const createTokenPredicate = (token) =>
    composeAnyPredicates(
      SEARCHABLE_BOOK_FIELDS.map((readField) =>
        createSubstringPredicate(readField, token),
      ),
    )
  return composePredicates(tokens.map(createTokenPredicate))
}

export function LibraryProvider({ children }) {
  const [books, setBooks] = useState([])
  const [shelves, setShelves] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [isScanModalOpen, setScanModalOpen] = useState(false)
  const [moveModalBook, setMoveModalBook] = useState(null)
  const [detailsBook, setDetailsBook] = useState(null)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [loadedBooks, loadedShelves] = await Promise.all([fetchBooks(), fetchShelves()])
      if (cancelled) return
      setBooks(loadedBooks)
      setShelves(loadedShelves)
      setIsLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const refreshLibrary = useCallback(async () => {
    fetchBooks.clearCache?.()
    fetchShelves.clearCache?.()
    const [loadedBooks, loadedShelves] = await Promise.all([
      fetchBooks(),
      fetchShelves(),
    ])
    setBooks(loadedBooks)
    setShelves(loadedShelves)
    setIsLoading(false)
  }, [])

  const announce = useCallback((message) => {
    setAnnouncement(message)
  }, [])

  const updateSearchQuery = useCallback((nextQuery) => {
    fetchBooks.clearCache?.()
    setSearchQuery((previous) =>
      typeof nextQuery === 'function' ? nextQuery(previous) : nextQuery,
    )
  }, [])

  const dismissAnnouncement = useCallback(() => {
    setAnnouncement('')
  }, [])

  const openScanModal = useCallback(() => setScanModalOpen(true), [])
  const closeScanModal = useCallback(() => setScanModalOpen(false), [])

  const openMoveModal = useCallback((book) => setMoveModalBook(book), [])
  const closeMoveModal = useCallback(() => setMoveModalBook(null), [])

  const openDetailsDrawer = useCallback((book) => setDetailsBook(book), [])
  const closeDetailsDrawer = useCallback(() => setDetailsBook(null), [])

  const filteredBooks = useMemo(() => {
    const predicate = createSearchPredicate(searchQuery)
    return pipe((items) =>
      predicate ? items.filter(predicate) : items,
    )(books)
  }, [books, searchQuery])

  const booksByShelf = useCallback(
    (shelfId) =>
      filteredBooks.filter((book) => String(book.shelfId) === String(shelfId)),
    [filteredBooks],
  )

  const updateBookProgress = useCallback(
    async (bookId, { progress, currentPage, lastLocation } = {}) => {
      const clamped = Math.min(100, Math.max(0, Number(progress) || 0))
      setBooks((prev) =>
        prev.map((book) =>
          String(book.id) === String(bookId)
            ? {
                ...book,
                progress: clamped,
                currentPage: Number(currentPage) > 0 ? currentPage : book.currentPage,
                lastLocation: lastLocation ?? book.lastLocation ?? null,
              }
            : book,
        ),
      )
      await apiUpdateProgress(bookId, clamped, lastLocation ?? null)
    },
    [],
  )

  const updateBookMetadata = useCallback(
    async (bookId, updates) => {
      const updated = await apiUpdateBookMetadata(bookId, updates)
      if (!updated) {
        announce('تعذّر حفظ بيانات الكتاب. تحقّق من الاتصال بالخادم المحلي.')
        return null
      }
      setBooks((prev) =>
        prev.map((book) => (String(book.id) === String(bookId) ? { ...book, ...updated } : book)),
      )
      setDetailsBook((prev) =>
        prev && String(prev.id) === String(bookId) ? { ...prev, ...updated } : prev,
      )
      announce(`تم حفظ بيانات كتاب «${updated.title}».`)
      return updated
    },
    [announce],
  )

  const moveBookToShelf = useCallback(async (bookId, shelfId) => {
    const shelf = shelves.find((item) => String(item.id) === String(shelfId))
    setBooks((prev) =>
      prev.map((book) =>
        String(book.id) === String(bookId) ? { ...book, shelfId } : book,
      ),
    )
    setMoveModalBook(null)
    if (shelf) {
      announce(`تم نقل الكتاب إلى رف «${shelf.name}».`)
    }
    await apiMoveBookToShelf(bookId, shelfId)
  }, [shelves, announce])

  const addShelf = useCallback(async (name) => {
    const trimmed = String(name || '').trim()
    if (!trimmed) return null
    const shelf = await createShelf(trimmed)
    if (!shelf) {
      announce(`تعذّر إنشاء الرف «${trimmed}». قد يكون الاسم مستخدمًا.`)
      return null
    }
    setShelves((prev) => [...prev, shelf])
    announce(`تم إنشاء رف جديد: «${trimmed}».`)
    return shelf
  }, [announce])

  const value = useMemo(
    () => ({
      books,
      shelves,
      isLoading,
      refreshLibrary,
      searchQuery,
      setSearchQuery: updateSearchQuery,
      filteredBooks,
      booksByShelf,
      isScanModalOpen,
      openScanModal,
      closeScanModal,
      moveModalBook,
      openMoveModal,
      closeMoveModal,
      detailsBook,
      openDetailsDrawer,
      closeDetailsDrawer,
      moveBookToShelf,
      updateBookMetadata,
      updateBookProgress,
      addShelf,
      announcement,
      announce,
      dismissAnnouncement,
    }),
    [
      books,
      shelves,
      isLoading,
      refreshLibrary,
      searchQuery,
      updateSearchQuery,
      filteredBooks,
      booksByShelf,
      isScanModalOpen,
      openScanModal,
      closeScanModal,
      moveModalBook,
      openMoveModal,
      closeMoveModal,
      detailsBook,
      openDetailsDrawer,
      closeDetailsDrawer,
      moveBookToShelf,
      updateBookMetadata,
      updateBookProgress,
      addShelf,
      announcement,
      announce,
      dismissAnnouncement,
    ],
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const context = useContext(LibraryContext)
  if (!context) {
    throw new Error('useLibrary must be used within LibraryProvider')
  }
  return context
}
