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

const LibraryContext = createContext(null)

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
    const query = searchQuery.trim().toLowerCase()
    if (!query) return books
    return books.filter(
      (book) =>
        book.title.toLowerCase().includes(query) ||
        book.author.toLowerCase().includes(query) ||
        book.format.toLowerCase().includes(query) ||
        book.language.toLowerCase().includes(query),
    )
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
      try {
        await apiUpdateProgress(bookId, clamped, lastLocation ?? null)
      } catch {
        /* offline-first: local state already updated */
      }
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
    try {
      await apiMoveBookToShelf(bookId, shelfId)
    } catch {
      /* offline-first: local state already updated */
    }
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
      setSearchQuery,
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
